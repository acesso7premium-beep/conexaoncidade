/**
 * IMPORTAÇÃO JSON DE PUBLICIDADE (PRT 024 FASE E — E2).
 *
 * Implementa o contrato 06-FASE-E-03-CONTRATO-JSON-PUBLICIDADE.md,
 * compatível 1:1 com as tabelas EXISTENTES de lib/db/schema/business.ts.
 * Nenhuma tabela nova, nenhuma migração especulativa.
 *
 * Regras:
 * - Idempotência por chave natural (reimportar não duplica).
 * - Nunca apaga nem sobrescreve: conflitos são ignorados/reportados.
 * - Resposta honesta: importados/ignorados/erros por item.
 * - Toda gravação é auditada (auditLogs, entityType "ad_import").
 * - Pedidos/QR/eventos são transacionais — fora do contrato (documentado).
 */

import { and, eq, isNull, sql } from "drizzle-orm";
import { auditLogs } from "@/lib/db/schema/editorial";
import { getDb } from "@/lib/db";
import {
  adCampaigns,
  adCampaignSlots,
  adCoupons,
  adCreatives,
  adProductPrices,
  adProducts,
  adSlots,
  advertisers,
} from "@/lib/db/schema/business";

export const ADS_IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const ADS_IMPORT_MAX_ITEMS = 200;

const CAMPAIGN_STATUS = [
  "rascunho",
  "aguardando",
  "agendada",
  "ativa",
  "pausada",
  "encerrada",
  "cancelada",
  "sem_criativo",
  "erro",
] as const;

const CREATIVE_TYPES = ["banner", "card", "native", "sidebar", "interstitial", "video"] as const;
const CREATIVE_VIEWPORTS = ["all", "desktop", "tablet", "mobile"] as const;
const CAMPAIGN_MODELS = ["periodo_fixo", "cpm", "cpc", "patrocinio", "pacote"] as const;
const PAGE_TYPES = ["home", "artigo", "categoria", "municipio"] as const;

interface ImportActor {
  actorId: string;
  actorRole: string;
}

export interface ImportIssue {
  tipo: string;
  chave: string;
  motivo: string;
}

export interface AdsImportResult {
  ok: boolean;
  importados: Record<string, number>;
  ignorados: ImportIssue[];
  erros: ImportIssue[];
}

type JsonValue = Record<string, unknown>;

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}
function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}
function iso(v: unknown): Date | null {
  const s = str(v);
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
function list(v: unknown, max: number): unknown[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, max);
}

const EMPTY_COUNTS = {
  anunciantes: 0,
  posicoes: 0,
  produtos: 0,
  precos: 0,
  campanhas: 0,
  criativos: 0,
  vinculos: 0,
  cupons: 0,
};

/**
 * Valida a forma do documento (sem tocar no banco). Erros de forma são
 * fatais (400 no chamador); itens individuais são validados na importação.
 */
export function validateAdsImportShape(payload: unknown): { ok: true } | { ok: false; error: string } {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return { ok: false, error: "Documento deve ser um objeto JSON." };
  }
  const doc = payload as JsonValue;
  if (doc.versao !== 1) {
    return { ok: false, error: "Campo 'versao' deve ser 1." };
  }
  for (const sec of [
    "anunciantes",
    "posicoes",
    "produtos",
    "precos",
    "campanhas",
    "cupons",
  ]) {
    const v = doc[sec];
    if (v !== undefined && !Array.isArray(v)) {
      return { ok: false, error: `Seção "${sec}" deve ser uma lista.` };
    }
  }
  return { ok: true };
}

/** Valida um item de seção — retorna o motivo ou null (válido). */
function itemError(tipo: string, item: unknown, required: string[]): string | null {
  if (typeof item !== "object" || item === null || Array.isArray(item)) {
    return "item não é objeto";
  }
  const obj = item as JsonValue;
  for (const key of required) {
    if (str(obj[key]) === null && num(obj[key]) === null) {
      return `campo "${key}" é obrigatório`;
    }
  }
  return null;
}

/**
 * Importa o documento inteiro (ordem topológica: anunciantes → posições →
 * produtos → preços → campanhas(+criativos+vínculos) → cupons).
 */
export async function importAdsJson(
  actor: ImportActor,
  payload: unknown
): Promise<AdsImportResult> {
  const result: AdsImportResult = {
    ok: true,
    importados: { ...EMPTY_COUNTS },
    ignorados: [],
    erros: [],
  };

  const shape = validateAdsImportShape(payload);
  if (!shape.ok) {
    result.ok = false;
    result.erros.push({ tipo: "documento", chave: "-", motivo: shape.error });
    return result;
  }
  const doc = payload as JsonValue;

  const db = getDb();
  if (!db) {
    result.ok = false;
    result.erros.push({ tipo: "documento", chave: "-", motivo: "Banco indisponível." });
    return result;
  }

  const issue = (tipo: string, chave: string, motivo: string) => {
    result.erros.push({ tipo, chave, motivo });
  };
  const skip = (tipo: string, chave: string, motivo: string) => {
    result.ignorados.push({ tipo, chave, motivo });
  };
  const audit = async (entityId: string, details: Record<string, unknown>) => {
    await db.insert(auditLogs).values({
      actorId: actor.actorId,
      action: "ads:import_json",
      entityType: "ad_import",
      entityId,
      details,
    });
  };

  /* ── anunciantes ── */
  const advertiserIds = new Map<string, string>(); // chave (documento|nome) → id
  for (const raw of list(doc.anunciantes, ADS_IMPORT_MAX_ITEMS)) {
    const err = itemError("anunciante", raw, ["nome"]);
    const item = (raw ?? {}) as JsonValue;
    const chave = str(item.documento) ?? str(item.nome) ?? "?";
    if (err) {
      issue("anunciante", chave, err);
      continue;
    }
    const document = str(item.documento);
    const name = str(item.nome)!;
    const existing = document
      ? await db.query.advertisers.findFirst({ where: eq(advertisers.document, document) })
      : await db.query.advertisers.findFirst({ where: eq(advertisers.name, name) });
    if (existing) {
      skip("anunciante", chave, "já existe (chave natural)");
      advertiserIds.set(chave, existing.id);
      continue;
    }
    const inserted = await db.insert(advertisers).values({
      name,
      legalName: str(item.razao_social),
      document,
      contact: str(item.contato),
      email: str(item.email),
      phone: str(item.telefone),
      whatsapp: str(item.whatsapp),
      website: str(item.site),
      city: str(item.cidade),
      logoUrl: str(item.logo_url),
      notes: str(item.observacoes),
      status: "ativo",
    }).returning({ id: advertisers.id });
    advertiserIds.set(chave, inserted[0].id);
    result.importados.anunciantes++;
    await audit(inserted[0].id, { tipo: "anunciante", chave });
  }

  /* ── posições ── */
  const slotIds = new Map<string, string>();
  for (const raw of list(doc.posicoes, ADS_IMPORT_MAX_ITEMS)) {
    const err = itemError("posicao", raw, ["codigo", "nome"]);
    const item = (raw ?? {}) as JsonValue;
    const chave = str(item.codigo) ?? "?";
    if (err) {
      issue("posicao", chave, err);
      continue;
    }
    const code = chave;
    const pageType = str(item.pagina) ?? "home";
    if (!(PAGE_TYPES as readonly string[]).includes(pageType)) {
      issue("posicao", chave, `pagina inválida (${pageType})`);
      continue;
    }
    const existing = await db.query.adSlots.findFirst({ where: eq(adSlots.code, code) });
    if (existing) {
      skip("posicao", chave, "já existe (chave natural)");
      slotIds.set(code, existing.id);
      continue;
    }
    const inserted = await db.insert(adSlots).values({
      code,
      name: str(item.nome)!,
      pageType,
      description: str(item.descricao),
    }).returning({ id: adSlots.id });
    slotIds.set(code, inserted[0].id);
    result.importados.posicoes++;
    await audit(inserted[0].id, { tipo: "posicao", chave });
  }

  /* ── produtos ── */
  const productIds = new Map<string, string>();
  for (const raw of list(doc.produtos, ADS_IMPORT_MAX_ITEMS)) {
    const err = itemError("produto", raw, ["nome", "slug"]);
    const item = (raw ?? {}) as JsonValue;
    const chave = str(item.slug) ?? "?";
    if (err) {
      issue("produto", chave, err);
      continue;
    }
    const existing = await db.query.adProducts.findFirst({ where: eq(adProducts.slug, chave) });
    if (existing) {
      skip("produto", chave, "já existe (chave natural)");
      productIds.set(chave, existing.id);
      continue;
    }
    const inserted = await db.insert(adProducts).values({
      name: str(item.nome)!,
      slug: chave,
      description: str(item.descricao),
    }).returning({ id: adProducts.id });
    productIds.set(chave, inserted[0].id);
    result.importados.produtos++;
    await audit(inserted[0].id, { tipo: "produto", chave });
  }

  /* ── preços ── */
  for (const raw of list(doc.precos, ADS_IMPORT_MAX_ITEMS)) {
    const err = itemError("preco", raw, ["produto_slug"]);
    const item = (raw ?? {}) as JsonValue;
    const slug = str(item.produto_slug) ?? "?";
    const productId = productIds.get(slug);
    if (err || !productId) {
      issue("preco", slug, err ?? "produto_slug não existe no documento");
      continue;
    }
    const periodDays = num(item.periodo_dias) ?? 30;
    const priceCents = num(item.preco_centavos);
    if (priceCents === null || priceCents < 0) {
      issue("preco", slug, "preco_centavos deve ser número ≥ 0");
      continue;
    }
    const city = str(item.cidade);
    const chave = `${slug}@${city ?? "-"}`;
    const existing = await db.query.adProductPrices.findFirst({
      where: and(
        eq(adProductPrices.productId, productId),
        city ? eq(adProductPrices.city, city) : isNull(adProductPrices.city),
        eq(adProductPrices.periodDays, periodDays),
        eq(adProductPrices.priceCents, priceCents)
      ),
    });
    if (existing) {
      skip("preco", chave, "já existe (chave natural)");
      continue;
    }
    const inserted = await db.insert(adProductPrices).values({
      productId,
      city,
      periodDays,
      priceCents,
      promotion: str(item.promocao),
      validUntil: iso(item.valido_ate),
    }).returning({ id: adProductPrices.id });
    result.importados.precos++;
    await audit(inserted[0].id, { tipo: "preco", chave });
  }

  /* ── campanhas (+criativos+vínculos) ── */
  for (const raw of list(doc.campanhas, ADS_IMPORT_MAX_ITEMS)) {
    const err = itemError("campanha", raw, ["nome"]);
    const item = (raw ?? {}) as JsonValue;
    const name = str(item.nome) ?? "?";
    if (err) {
      issue("campanha", name, err);
      continue;
    }
    const advDoc = str(item.anunciante_documento);
    const advName = str(item.anunciante_nome);
    const advKey = advDoc ?? advName;
    let advertiserId = advKey ? advertiserIds.get(advKey) : undefined;
    if (advKey && !advertiserId) {
      // anunciante não veio no documento — resolve no banco (não grava novo)
      const found = advDoc
        ? await db.query.advertisers.findFirst({ where: eq(advertisers.document, advDoc) })
        : await db.query.advertisers.findFirst({ where: eq(advertisers.name, advName!) });
      if (!found) {
        issue("campanha", name, `anunciante "${advKey}" não encontrado`);
        continue;
      }
      advertiserId = found.id;
    }
    const productId = str(item.produto_slug)
      ? productIds.get(str(item.produto_slug)!)
      : null;
    if (str(item.produto_slug) && !productId) {
      issue("campanha", name, "produto_slug não existe no documento");
      continue;
    }
    const status = str(item.status) ?? "rascunho";
    if (!(CAMPAIGN_STATUS as readonly string[]).includes(status)) {
      issue("campanha", name, `status inválido (${status})`);
      continue;
    }
    const model = str(item.modelo) ?? "periodo_fixo";
    if (!(CAMPAIGN_MODELS as readonly string[]).includes(model)) {
      issue("campanha", name, `modelo inválido (${model})`);
      continue;
    }
    const startsAt = iso(item.inicio);
    const endsAt = iso(item.fim);
    if (str(item.inicio) && !startsAt) {
      issue("campanha", name, "inicio não é data ISO válida");
      continue;
    }
    if (str(item.fim) && !endsAt) {
      issue("campanha", name, "fim não é data ISO válida");
      continue;
    }

    // Pré-valida vínculos (contrato: posição inexistente → campanha NÃO gravada).
    const positionCodes = list(item.posicoes, ADS_IMPORT_MAX_ITEMS)
      .map((p) => str(p))
      .filter((p): p is string => Boolean(p));
    const resolvedSlots: string[] = [];
    let posicaoInvalida: string | null = null;
    for (const code of positionCodes) {
      let slotId = slotIds.get(code);
      if (!slotId) {
        const inDb = await db.query.adSlots.findFirst({ where: eq(adSlots.code, code) });
        slotId = inDb?.id;
      }
      if (!slotId) {
        posicaoInvalida = code;
        break;
      }
      resolvedSlots.push(slotId);
    }
    if (posicaoInvalida) {
      issue("campanha", name, `posição "${posicaoInvalida}" não existe (documento nem banco)`);
      continue;
    }

    const existing = advertiserId
      ? await db.query.adCampaigns.findFirst({
          where: and(eq(adCampaigns.name, name), eq(adCampaigns.advertiserId, advertiserId)),
        })
      : await db.query.adCampaigns.findFirst({ where: eq(adCampaigns.name, name) });
    if (existing) {
      skip("campanha", name, "já existe (chave natural)");
      continue;
    }

    const inserted = await db.insert(adCampaigns).values({
      name,
      advertiserId,
      productId,
      status: status as (typeof CAMPAIGN_STATUS)[number],
      startsAt,
      endsAt,
      model,
      budget: num(item.orcamento),
      priority: num(item.prioridade) ?? 5,
      isExclusive: bool(item.exclusiva, false),
      weight: num(item.peso) ?? 1,
      frequencyCap: num(item.frequencia_max),
      urlTarget: str(item.url_destino),
      whatsapp: str(item.whatsapp),
      utm: str(item.utm),
    }).returning({ id: adCampaigns.id });
    const campaignId = inserted[0].id;
    result.importados.campanhas++;
    await audit(campaignId, { tipo: "campanha", chave: name });

    for (const craw of list(item.criativos, ADS_IMPORT_MAX_ITEMS)) {
      const cerr = itemError("criativo", craw, ["nome"]);
      const citem = (craw ?? {}) as JsonValue;
      const cname = str(citem.nome) ?? "?";
      if (cerr) {
        issue("criativo", `${name}/${cname}`, cerr);
        continue;
      }
      const type = str(citem.tipo) ?? "banner";
      if (!(CREATIVE_TYPES as readonly string[]).includes(type)) {
        issue("criativo", `${name}/${cname}`, `tipo inválido (${type})`);
        continue;
      }
      const viewport = str(citem.viewport) ?? "all";
      if (!(CREATIVE_VIEWPORTS as readonly string[]).includes(viewport)) {
        issue("criativo", `${name}/${cname}`, `viewport inválido (${viewport})`);
        continue;
      }
      const cexisting = await db.query.adCreatives.findFirst({
        where: and(eq(adCreatives.campaignId, campaignId), eq(adCreatives.name, cname)),
      });
      if (cexisting) {
        skip("criativo", `${name}/${cname}`, "já existe (chave natural)");
        continue;
      }
      const cinserted = await db.insert(adCreatives).values({
        campaignId,
        name: cname,
        type: type as (typeof CREATIVE_TYPES)[number],
        viewport,
        width: num(citem.largura),
        height: num(citem.altura),
        aspectRatio: str(citem.proporcao),
        fileUrl: str(citem.arquivo_url),
        alt: str(citem.alt),
        cta: str(citem.cta),
        htmlSafe: str(citem.html_seguro),
        active: bool(citem.ativo, true),
      }).returning({ id: adCreatives.id });
      result.importados.criativos++;
      await audit(cinserted[0].id, { tipo: "criativo", chave: `${name}/${cname}` });
    }

    for (const slotId of [...new Set(resolvedSlots)]) {
      const code = positionCodes[resolvedSlots.indexOf(slotId)] ?? "?";
      const vexisting = await db.query.adCampaignSlots.findFirst({
        where: and(eq(adCampaignSlots.campaignId, campaignId), eq(adCampaignSlots.slotId, slotId)),
      });
      if (vexisting) {
        skip("vinculo", `${name}/${code}`, "já existe (chave natural)");
        continue;
      }
      await db.insert(adCampaignSlots).values({ campaignId, slotId });
      result.importados.vinculos++;
      await audit(campaignId, { tipo: "vinculo", chave: `${name}/${code}` });
    }
  }

  /* ── cupons ── */
  for (const raw of list(doc.cupons, ADS_IMPORT_MAX_ITEMS)) {
    const err = itemError("cupom", raw, ["codigo"]);
    const item = (raw ?? {}) as JsonValue;
    const chave = str(item.codigo) ?? "?";
    if (err) {
      issue("cupom", chave, err);
      continue;
    }
    const existing = await db.query.adCoupons.findFirst({ where: eq(adCoupons.code, chave) });
    if (existing) {
      skip("cupom", chave, "já existe (chave natural)");
      continue;
    }
    const slug = str(item.produto_slug);
    const productId = slug ? productIds.get(slug) : undefined;
    if (slug && !productId) {
      issue("cupom", chave, "produto_slug não existe no documento");
      continue;
    }
    const validUntil = iso(item.validade);
    if (str(item.validade) && !validUntil) {
      issue("cupom", chave, "validade não é data ISO válida");
      continue;
    }
    const inserted = await db.insert(adCoupons).values({
      code: chave,
      discount: str(item.desconto),
      productId,
      validUntil,
      limit: num(item.limite),
      active: bool(item.ativo, true),
    }).returning({ id: adCoupons.id });
    result.importados.cupons++;
    await audit(inserted[0].id, { tipo: "cupom", chave });
  }

  return result;
}

/** Visão geral de leitura para a ponte (nada é processado aqui). */
export async function adsOverview() {
  const db = getDb();
  if (!db) return null;
  const count = async (table: "advertisers" | "ad_campaigns" | "ad_creatives" | "ad_slots" | "ad_products" | "ad_coupons") => {
    const rows = await db.execute(
      sql`select count(*)::int as count from ${sql.raw(table)}`
    );
    return Number((rows as unknown as { count: number }[])[0]?.count ?? 0);
  };
  const [anunciantes, campanhas, criativos, posicoes, produtos, cupons] = await Promise.all([
    count("advertisers"),
    count("ad_campaigns"),
    count("ad_creatives"),
    count("ad_slots"),
    count("ad_products"),
    count("ad_coupons"),
  ]);
  return {
    contagens: {
      anunciantes,
      campanhas,
      criativos,
      posicoes,
      produtos,
      cupons,
    },
    ultimasCampanhas: (
      await db.query.adCampaigns.findMany({
        orderBy: (t, { desc }) => [desc(t.createdAt)],
        limit: 10,
      })
    ).map((c) => ({
      id: c.id,
      nome: c.name,
      status: c.status,
      inicio: c.startsAt,
      fim: c.endsAt,
    })),
  };
}
