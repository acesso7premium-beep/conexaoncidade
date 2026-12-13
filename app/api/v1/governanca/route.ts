/**
 * PRT 015 — API de governança administrativa.
 * Central de Aprovações/Pendências/Autorizações/Notificações/Decisões.
 * Sessão Conexão ID obrigatória; decisões exigem perfil administrativo (STAFF_ROLES).
 */
import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { STAFF_ROLES } from "@/lib/auth/permissions";
import { governanceItems } from "@/lib/db/schema/governance";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ erro: "Entre para continuar." }, { status: 401 });
  const db = getDb();
  if (!db) return NextResponse.json({ erro: "Banco indisponível." }, { status: 503 });
  const tipo = req.nextUrl.searchParams.get("tipo");
  const estado = req.nextUrl.searchParams.get("estado");
  const condicoes = [
    ...(tipo ? [eq(governanceItems.tipo, tipo)] : []),
    ...(estado ? [eq(governanceItems.estado, estado)] : []),
  ];
  const itens = await db
    .select()
    .from(governanceItems)
    .where(condicoes.length ? and(...condicoes) : undefined)
    .orderBy(desc(governanceItems.criadoEm))
    .limit(200);
  const naoLidas = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(governanceItems)
    .where(sql`tipo = 'notificacao' AND lida_em IS NULL`);
  return NextResponse.json({ itens, naoLidas: naoLidas[0]?.n ?? 0, papeis: session.role });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ erro: "Entre para continuar." }, { status: 401 });
  if (!STAFF_ROLES.includes(session.role)) {
    return NextResponse.json({ erro: "Perfil sem permissão administrativa." }, { status: 403 });
  }
  const db = getDb();
  if (!db) return NextResponse.json({ erro: "Banco indisponível." }, { status: 503 });
  const corpo = await req.json().catch(() => ({})) as {
    tipo?: string; titulo?: string; descricao?: string; modulo?: string;
    prioridade?: string; estado?: string; prtOrigem?: string;
  };
  if (!corpo.titulo || !["aprovacao", "pendencia", "autorizacao", "notificacao"].includes(corpo.tipo ?? "")) {
    return NextResponse.json({ erro: "titulo e tipo válido são obrigatórios." }, { status: 400 });
  }
  const [criado] = await db
    .insert(governanceItems)
    .values({
      tipo: corpo.tipo!, titulo: corpo.titulo, descricao: corpo.descricao ?? null,
      modulo: corpo.modulo ?? "portal", prioridade: corpo.prioridade ?? "media",
      estado: corpo.estado ?? "ABERTA", prtOrigem: corpo.prtOrigem ?? null,
      criadoPor: session.userId,
    })
    .returning();
  return NextResponse.json({ ok: true, id: criado.id }, { status: 201 });
}

/** POST /api/v1/governanca/lote — decisão em lote (mesma validação; itens críticos NÃO entram em lote genérico). */
export async function decisaoLote(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ erro: "Entre para continuar." }, { status: 401 });
  if (!STAFF_ROLES.includes(session.role)) {
    return NextResponse.json({ erro: "Perfil sem permissão administrativa." }, { status: 403 });
  }
  const db = getDb();
  if (!db) return NextResponse.json({ erro: "Banco indisponível." }, { status: 503 });
  const corpo = await req.json().catch(() => ({})) as { ids?: string[]; estado?: string; justificativa?: string };
  const estadosValidos = ["RESOLVIDA", "HOMOLOGADA", "REPROVADA", "CORRECAO_SOLICITADA", "ARQUIVADA"];
  if (!corpo.estado || !estadosValidos.includes(corpo.estado) || !Array.isArray(corpo.ids) || !corpo.ids.length) {
    return NextResponse.json({ erro: "ids e estado válido são obrigatórios." }, { status: 400 });
  }
  // pendências críticas não entram em lote genérico (decisão específica obrigatória)
  const criticas = await db.select({ id: governanceItems.id }).from(governanceItems)
    .where(sql`id = ANY(${corpo.ids}::uuid[]) AND prioridade = 'critica'`);
  const idsCriticos = new Set(criticas.map((c) => c.id));
  const ids = corpo.ids.filter((i) => !idsCriticos.has(i));
  if (!ids.length) return NextResponse.json({ erro: "Itens críticos exigem decisão individual." }, { status: 400 });
  const res = await db.update(governanceItems)
    .set({ estado: corpo.estado, decididoPor: session.userId, decididoEm: new Date(), atualizadoEm: new Date(),
      metadados: sql`COALESCE(metadados, '{}'::jsonb) || ${JSON.stringify({ justificativa: corpo.justificativa ?? null, lote: true })}::jsonb` })
    .where(sql`id = ANY(${ids}::uuid[])`)
    .returning({ id: governanceItems.id });
  return NextResponse.json({ ok: true, processados: res.length, ignoradosCriticos: idsCriticos.size });
}

/** POST /api/v1/governanca/ler-todas — marca todas as notificações como lidas. */
export async function lerTodas(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ erro: "Entre para continuar." }, { status: 401 });
  const db = getDb();
  if (!db) return NextResponse.json({ erro: "Banco indisponível." }, { status: 503 });
  await db.update(governanceItems)
    .set({ lidaEm: new Date(), atualizadoEm: new Date() })
    .where(sql`tipo = 'notificacao' AND lida_em IS NULL`);
  return NextResponse.json({ ok: true });
}

/** GET /api/v1/governanca/saude — indicadores REAIS do servidor (sem sudo; dados indisponíveis = null). */
export async function saude(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ erro: "Entre para continuar." }, { status: 401 });
  if (!STAFF_ROLES.includes(session.role)) {
    return NextResponse.json({ erro: "Perfil sem permissão administrativa." }, { status: 403 });
  }
  const db = getDb();
  if (!db) return NextResponse.json({ erro: "Banco indisponível." }, { status: 503 });
  const disco = await new Promise<string | null>((resolve) => {
    const { execFile } = require("node:child_process") as typeof import("node:child_process");
    execFile("df", ["-k", "/"], { timeout: 5000 }, (_e, stdout) => {
      try { resolve(stdout.trim().split("\n")[1]?.split(/\s+/)[2] ?? null); } catch { resolve(null); }
    });
  });
  const checar = async (url: string) => {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
      return r.ok ? "OK" : `HTTP ${r.status}`;
    } catch {
      return null; // indisponível (não zero)
    }
  };
  const [portal, sites, conexaoId] = await Promise.all([
    checar("https://portal.conexaonacidade.com.br/api/health"),
    checar("https://sites.conexaonacidade.com.br/api/health"),
    checar("https://id.conexaonacidade.com.br/health"),
  ]);
  const pend = await db.select({ n: sql<number>`count(*)::int` }).from(governanceItems)
    .where(sql`tipo = 'pendencia' AND estado NOT IN ('RESOLVIDA','HOMOLOGADA','ARQUIVADA')`);
  const autorizacoes = await db.select({ n: sql<number>`count(*)::int` }).from(governanceItems)
    .where(sql`tipo = 'autorizacao' AND valido_ate IS NOT NULL AND valido_ate < now() AND estado NOT IN ('EXECUTADA','EXPIRADA','REVOGADA')`);
  return NextResponse.json({
    coletado_em: new Date().toISOString(),
    disco_raiz_kb_usado: disco,
    servicos: { portal, sites, conexao_id: conexaoId },
    db: db ? "OK" : null,
    pendencias_abertas: pend[0]?.n ?? 0,
    autorizacoes_expiradas_ativas: autorizacoes[0]?.n ?? 0,
    build_id: null, // preenchido pelo cliente a partir do manifesto, se disponível
  });
}

/** POST /api/v1/governanca/[id]/decisao — registra decisão administrativa auditada. */
export async function decisao(req: NextRequest, id: string) {
  const session = await getSession();
  if (!session) return NextResponse.json({ erro: "Entre para continuar." }, { status: 401 });
  if (!STAFF_ROLES.includes(session.role)) {
    return NextResponse.json({ erro: "Perfil sem permissão administrativa." }, { status: 403 });
  }
  const db = getDb();
  if (!db) return NextResponse.json({ erro: "Banco indisponível." }, { status: 503 });
  const corpo = await req.json().catch(() => ({})) as { estado?: string; justificativa?: string };
  const estadosValidos = ["RESOLVIDA", "HOMOLOGADA", "REPROVADA", "CORRECAO_SOLICITADA", "ARQUIVADA", "REABERTA", "EM_EXECUCAO"];
  if (!corpo.estado || !estadosValidos.includes(corpo.estado)) {
    return NextResponse.json({ erro: "estado inválido." }, { status: 400 });
  }
  const [atualizado] = await db
    .update(governanceItems)
    .set({
      estado: corpo.estado,
      decididoPor: session.userId,
      decididoEm: new Date(),
      atualizadoEm: new Date(),
      metadados: sql`COALESCE(metadados, '{}'::jsonb) || ${JSON.stringify({ justificativa: corpo.justificativa ?? null })}::jsonb`,
    })
    .where(eq(governanceItems.id, id))
    .returning();
  if (!atualizado) return NextResponse.json({ erro: "Item não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true, estado: atualizado.estado });
}

/** POST /api/v1/governanca/[id]/ler — marca notificação como lida. */
export async function marcarLida(req: NextRequest, id: string) {
  const session = await getSession();
  if (!session) return NextResponse.json({ erro: "Entre para continuar." }, { status: 401 });
  const db = getDb();
  if (!db) return NextResponse.json({ erro: "Banco indisponível." }, { status: 503 });
  await db.update(governanceItems).set({ lidaEm: new Date(), atualizadoEm: new Date() }).where(eq(governanceItems.id, id));
  return NextResponse.json({ ok: true });
}
