import { NextResponse } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, isNull } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { advertisers } from "@/lib/db/schema/business";
import {
  fiscalAdvertiserProfiles,
  fiscalEmissions,
  fiscalPayments,
  fiscalShares,
  fiscalConfig,
  insertionOrders,
} from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import {
  buildPedidoFiscal,
  conferirXmlComPi,
  extrairValoresXml,
  fiscalEmissionDedupKey,
  validarPerfilFiscal,
  type PiFiscalView,
} from "@/lib/comercial/janela2/fiscal-portal";
import { resolverClienteFiscal } from "@/lib/comercial/janela2/fiscal-client";
import { enviarESincronizar } from "@/lib/comercial/janela2/fiscal-service";
import {
  cifrarConfig,
  decifrarConfig,
  FISCAL_SENSITIVE_KEYS,
  isFiscalConfigKey,
  validarParametrosContador,
} from "@/lib/comercial/janela2/fiscal-crypto";

/**
 * PORTAL MÓDULO FISCAL (0039, DEV) — rotas administrativas.
 * Cadastro fiscal de anunciantes; PREPARAÇÃO de emissões (nunca emissão
 * real — cliente MOCK, marca "MOCK/SIMULATED" obrigatória); importação
 * PRIVADA de XML/PDF com hash; conferência automática indicativa;
 * vencimentos/pagamentos; compartilhamento autorizado com contador.
 * Dados exclusivamente fictícios em DEV.
 */
async function guard(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return { session: null, response };
  if (!canManageTaxonomy(session.role)) {
    return { session: null, response: apiError("forbidden", "Sem permissão fiscal.", 403) };
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return { session: null, response: apiError("invalid_csrf", "Token de segurança inválido.", 403) };
  }
  return { session, response: null, form };
}

export async function GET() {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão fiscal.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const [perfis, emissoes, vencimentos, shares, pis, configs] = await Promise.all([
    db.query.fiscalAdvertiserProfiles.findMany({ limit: 100 }),
    db.query.fiscalEmissions.findMany({ orderBy: [desc(fiscalEmissions.createdAt)], limit: 100 }),
    db.query.fiscalPayments.findMany({ limit: 300 }),
    db.query.fiscalShares.findMany({ limit: 200 }),
    db.query.insertionOrders.findMany({ orderBy: [desc(insertionOrders.createdAt)], limit: 50 }),
    db.query.fiscalConfig.findMany({ limit: 50 }),
  ]);

  return NextResponse.json({
    perfis,
    emissoes: emissoes.map((e) => ({ ...e, marca_mock: e.marcaMock, xml_sha256: e.xmlSha256, pdf_sha256: e.pdfSha256 })),
    vencimentos,
    compartilhamentos: shares,
    pis: pis.map((p) => ({ id: p.id, piNumber: p.piNumber, competencia: p.competencia, status: p.status, grossCents: p.grossCents, netContractCents: p.netContractCents, commissionCents: p.commissionCents })),
    config: configs.map((c) => ({
      chave: c.chave,
      valor: c.valorCifrado ? (decifrarConfig(c.valorCifrado) ?? null) : c.publico,
      sensivel: c.valorCifrado !== null,
    })),
    aviso:
      "Ambiente DEV — NENHUMA emissão/cancelamento/transmissão fiscal real. Todo resultado de emissão carrega marca MOCK/SIMULATED.",
  });
}

export async function POST(request: Request) {
  const { session, response, form } = await guard(request);
  if (!session || response || !form) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const action = String(form.get("action") ?? "").trim();
  const text = (k: string) => {
    const v = form.get(k);
    return v === null ? null : String(v).trim() || null;
  };

  /* ---------- 1) CADASTRO FISCAL DE ANUNCIANTE ---------- */
  if (action === "salvar_perfil") {
    const advertiserId = text("advertiser_id");
    if (!advertiserId) return apiError("invalid_param", "Anunciante obrigatório.", 400);
    const profile = {
      cnpj: text("cnpj"),
      inscricaoMunicipal: text("inscricao_municipal"),
      razaoSocial: text("razao_social"),
      regime: text("regime"),
      municipio: text("municipio"),
      enderecoFiscal: text("endereco_fiscal"),
      emailFiscal: text("email_fiscal"),
    };
    const check = validarPerfilFiscal(profile);
    if (!check.ok) return apiError("invalid_param", check.reason, 400);
    const adv = await db.query.advertisers.findFirst({ where: eq(advertisers.id, advertiserId) });
    if (!adv) return apiError("not_found", "Anunciante não encontrado.", 404);

    await db
      .insert(fiscalAdvertiserProfiles)
      .values({ advertiserId, ...profile, status: "confirmado", updatedBy: session.userId || null })
      .onConflictDoUpdate({
        target: fiscalAdvertiserProfiles.advertiserId,
        set: { ...profile, status: "confirmado", updatedBy: session.userId || null, updatedAt: new Date() },
      });
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "perfil_fiscal",
      resourceId: advertiserId,
      action: "salvar_perfil",
      origin: "web",
    });
    return NextResponse.json({ ok: true });
  }

  /* ---------- 2) PREPARAR EMISSÃO A PARTIR DA PI ---------- */
  if (action === "preparar_emissao") {
    const piId = text("pi_id");
    if (!piId) return apiError("invalid_param", "PI obrigatória.", 400);
    const piRow = await db.query.insertionOrders.findFirst({ where: eq(insertionOrders.id, piId) });
    if (!piRow) return apiError("not_found", "PI não encontrada.", 404);

    const pi: PiFiscalView = {
      id: piRow.id,
      piNumber: piRow.piNumber,
      campaignName: piRow.campaignName,
      advertiserName: piRow.advertiserName,
      agencyName: piRow.agencyName,
      periodStart: piRow.periodStart,
      periodEnd: piRow.periodEnd,
      grossCents: piRow.grossCents,
      commissionCents: piRow.commissionCents,
      netContractCents: piRow.netContractCents,
      dueDate: piRow.dueDate,
      competencia: piRow.competencia,
    };

    const dedupKey = fiscalEmissionDedupKey(piId, pi.competencia);
    const existente = await db.query.fiscalEmissions.findFirst({
      where: eq(fiscalEmissions.chaveIdempotencia, dedupKey),
    });
    if (existente) {
      return apiError("conflict", `Emissão já preparada para esta PI+competência (${existente.status}).`, 409);
    }

    const pedido = buildPedidoFiscal(pi, session.userId, {
      nome: pi.advertiserName,
      cnpj: null, // tomador preenchido manualmente no perfil/cadastro — nunca inferido
    });
    const [emission] = await db
      .insert(fiscalEmissions)
      .values({
        id: randomUUID(),
        piId,
        campaignId: text("campaign_id") ?? undefined,
        status: "preparado",
        chaveIdempotencia: dedupKey,
        competencia: pi.competencia,
        valorBrutoCents: pedido.dados.valor_bruto_cents ?? undefined,
        valorLiquidoCents: pedido.dados.valor_liquido_cents ?? undefined,
        comissaoCents: pedido.dados.comissao_cents ?? undefined,
        tomadorNome: pedido.dados.tomador_nome ?? undefined,
        tomadorCnpj: pedido.dados.tomador_cnpj ?? undefined,
        storageRef: `uploads/fiscal/privados/${randomUUID()}`,
      })
      .returning({ id: fiscalEmissions.id });

    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "emissao_fiscal",
      resourceId: emission.id,
      action: "preparar",
      delta: { piId, competencia: pi.competencia ?? null },
      origin: "web",
    });
    return NextResponse.json({ ok: true, emissionId: emission.id, aviso: "Preparação apenas — NENHUMA emissão real." });
  }

  /* ---------- 3) ENVIAR AO MOTOR FISCAL (MOCK/HTTP-mock — sincronizado) ---------- */
  if (action === "enviar_emissor") {
    const emissionId = text("emission_id");
    if (!emissionId) return apiError("invalid_param", "Emissão obrigatória.", 400);
    const emission = await db.query.fiscalEmissions.findFirst({ where: eq(fiscalEmissions.id, emissionId) });
    if (!emission) return apiError("not_found", "Emissão não encontrada.", 404);

    const client = resolverClienteFiscal();
    const cenario = text("cenario") as "sucesso" | "rejeicao" | "indisponivel" | "timeout" | null;
    const resultado = await enviarESincronizar(
      db,
      client,
      emissionId,
      session.userId,
      cenario && cenario !== "sucesso" ? cenario : "sucesso"
    );

    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "emissao_fiscal",
      resourceId: emissionId,
      action: "enviar_emissor",
      delta: { status: resultado.status, cliente: client.nome, retryavel: resultado.retryavel },
      origin: "web",
    });
    if (!resultado.ok && !resultado.retryavel) {
      return NextResponse.json({ ...resultado, aviso: "Bloqueado — ver motivo (nenhuma emissão real)." }, { status: 409 });
    }
    return NextResponse.json({ ...resultado, cliente: client.nome, aviso: "SIMULADO — nenhuma transmissão fiscal real." });
  }

  /* ---------- 4) IMPORTAR XML AUTORIZADO (privado + hash + conferência) ---------- */
  if (action === "importar_xml" || action === "importar_pdf") {
    const emissionId = text("emission_id");
    const file = form.get("arquivo");
    if (!emissionId || !(file instanceof File)) return apiError("invalid_param", "Emissão e arquivo obrigatórios.", 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) {
      return apiError("invalid_param", "Arquivo vazio ou acima de 2 MB.", 400);
    }
    const emission = await db.query.fiscalEmissions.findFirst({ where: eq(fiscalEmissions.id, emissionId) });
    if (!emission) return apiError("not_found", "Emissão não encontrada.", 404);

    const isXml = action === "importar_xml";
    const head = new TextDecoder().decode(bytes.slice(0, Math.min(bytes.length, 200)));
    const looksXml = head.trimStart().startsWith("<?xml") || head.includes("<") ;
    const looksPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    if (isXml && !looksXml) return apiError("invalid_param", "Conteúdo não parece XML.", 400);
    if (!isXml && !looksPdf) return apiError("invalid_param", "Conteúdo não é PDF (%PDF esperado).", 400);

    const sha256 = createHash("sha256").update(Buffer.from(bytes)).digest("hex");
    const baseDir = emission.storageRef && emission.storageRef.startsWith("uploads/") ? emission.storageRef : `uploads/fiscal/privados/${emissionId}`;
    const outDir = path.join(process.cwd(), baseDir);
    await mkdir(outDir, { recursive: true });
    const ext = isXml ? "xml" : "pdf";
    const fileName = `${isXml ? "nota-autorizada" : "danfse"}-${sha256.slice(0, 16)}.${ext}`;
    await writeFile(path.join(outDir, fileName), Buffer.from(bytes));

    let divergencias: { codigo: string; detalhe: string }[] = [];
    if (isXml) {
      const xml = new TextDecoder().decode(bytes);
      const valores = extrairValoresXml(xml);
      const pi = emission.piId ? await db.query.insertionOrders.findFirst({ where: eq(insertionOrders.id, emission.piId) }) : null;
      if (pi) {
        const perfil = (await db.query.fiscalAdvertiserProfiles.findMany({ limit: 1 }))[0];
        const piView: PiFiscalView = {
          id: pi.id, piNumber: pi.piNumber, campaignName: pi.campaignName,
          advertiserName: pi.advertiserName, agencyName: pi.agencyName,
          periodStart: pi.periodStart, periodEnd: pi.periodEnd,
          grossCents: pi.grossCents, commissionCents: pi.commissionCents,
          netContractCents: pi.netContractCents, dueDate: pi.dueDate,
          competencia: pi.competencia,
        };
        const conf = conferirXmlComPi(valores, piView, { cnpj: perfil?.cnpj ?? null });
        divergencias = conf.divergencias;
      }
    }

    await db
      .update(fiscalEmissions)
      .set(isXml ? { xmlSha256: sha256, updatedAt: new Date() } : { pdfSha256: sha256, updatedAt: new Date() })
      .where(eq(fiscalEmissions.id, emissionId));

    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "emissao_fiscal",
      resourceId: emissionId,
      action: isXml ? "importar_xml" : "importar_pdf",
      delta: { sha256: sha256.slice(0, 16), divergencias: divergencias.length },
      origin: "web",
    });
    return NextResponse.json({ ok: true, sha256, divergencias, aviso: isXml ? "Conferência INDICATIVA — não substitui validação oficial." : null });
  }

  /* ---------- 5) VENCIMENTOS / PAGAMENTOS ---------- */
  if (action === "registrar_vencimento" || action === "registrar_pagamento") {
    const emissionId = text("emission_id");
    if (!emissionId) return apiError("invalid_param", "Emissão obrigatória.", 400);
    const emission = await db.query.fiscalEmissions.findFirst({ where: eq(fiscalEmissions.id, emissionId) });
    if (!emission) return apiError("not_found", "Emissão não encontrada.", 404);
    const dueRaw = text("due_at");
    const dueAt = dueRaw ? new Date(dueRaw) : null;
    if (action === "registrar_vencimento") {
      if (!dueAt || Number.isNaN(dueAt.getTime())) return apiError("invalid_param", "Vencimento inválido.", 400);
      await db.insert(fiscalPayments).values({ emissionId, dueAt, status: "pendente", obs: text("obs") ?? undefined });
    } else {
      await db
        .update(fiscalPayments)
        .set({ paidAt: new Date(), status: "pago", metodo: text("metodo") ?? undefined })
        .where(and(eq(fiscalPayments.emissionId, emissionId), eq(fiscalPayments.status, "pendente")));
    }
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "emissao_fiscal",
      resourceId: emissionId,
      action,
      origin: "web",
    });
    return NextResponse.json({ ok: true });
  }

  /* ---------- 6) COMPARTILHAMENTO AUTORIZADO (contador) ---------- */
  if (action === "compartilhar" || action === "revogar_compartilhamento") {
    const emissionId = text("emission_id");
    if (!emissionId) return apiError("invalid_param", "Emissão obrigatória.", 400);
    const emission = await db.query.fiscalEmissions.findFirst({ where: eq(fiscalEmissions.id, emissionId) });
    if (!emission) return apiError("not_found", "Emissão não encontrada.", 404);
    if (action === "compartilhar") {
      const recipient = text("recipient_user_id");
      if (!recipient) return apiError("invalid_param", "Destinatário obrigatório.", 400);
      const validUntil = text("valid_until");
      await db.insert(fiscalShares).values({
        emissionId,
        recipientUserId: recipient,
        papel: "contador",
        grantedBy: session.userId || null,
        validUntil: validUntil ? new Date(validUntil) : null,
      });
    } else {
      await db
        .update(fiscalShares)
        .set({ revokedAt: new Date() })
        .where(and(eq(fiscalShares.emissionId, emissionId), isNull(fiscalShares.revokedAt)));
    }
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "emissao_fiscal",
      resourceId: emissionId,
      action,
      origin: "web",
    });
    return NextResponse.json({ ok: true });
  }

  /* ---------- 7) CONFIGURAÇÃO FISCAL (cofre cifrado) ---------- */
  if (action === "salvar_config") {
    const chave = text("chave");
    if (!chave || !isFiscalConfigKey(chave)) return apiError("invalid_param", "Chave de configuração inválida.", 400);
    const valor = text("valor");
    if (valor === null) return apiError("invalid_param", "Valor obrigatório.", 400);
    if (chave === "parametros_contador") {
      const v = validarParametrosContador(valor);
      if (!v.ok) return apiError("invalid_param", v.reason, 400);
    }
    const sensivel = FISCAL_SENSITIVE_KEYS.has(chave);
    const cifrado = sensivel ? cifrarConfig(valor) : null;
    await db
      .insert(fiscalConfig)
      .values({
        chave,
        valorCifrado: cifrado?.valor ?? null,
        publico: sensivel ? null : valor,
        atualizadoPor: session.userId || null,
      })
      .onConflictDoUpdate({
        target: fiscalConfig.chave,
        set: {
          valorCifrado: cifrado?.valor ?? null,
          publico: sensivel ? null : valor,
          atualizadoPor: session.userId || null,
          updatedAt: new Date(),
        },
      });
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "config_fiscal",
      resourceId: chave,
      action: "salvar_config",
      origin: "web",
    });
    return NextResponse.json({ ok: true, sensivel });
  }

  return apiError("invalid_param", "Ação desconhecida.", 400);
}
