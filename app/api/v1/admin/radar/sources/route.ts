import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sources } from "@/lib/db/schema/editorial";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError, ok } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { parseFeed } from "@/lib/radar/parser";

/**
 * GET  /api/v1/admin/radar/sources — fontes cadastradas
 * POST /api/v1/admin/radar/sources — cadastra fonte (editor+)
 * Valida o feed ANTES de salvar (não cadastra fonte quebrada).
 */
export async function GET() {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  const rows = await db.query.sources.findMany({ orderBy: [asc(sources.name)] });
  return ok({
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      url: row.url,
      type: row.type,
      isActive: row.isActive,
      frequencyMinutes: row.frequencyMinutes,
      lastCheckedAt: row.lastCheckedAt?.toISOString() ?? null,
      lastError: row.lastError,
    })),
  });
}

export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar fontes.", 403);
  }

  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  const name = String(form.get("name") ?? "").trim();
  const url = String(form.get("url") ?? "").trim();
  const type = String(form.get("type") ?? "rss");
  if (!name || !url) {
    return adminRedirect("/redacao/radar?erro=" + encodeURIComponent("Informe nome e URL da fonte."));
  }
  if (!["rss", "atom", "html", "api"].includes(type)) {
    return adminRedirect("/redacao/radar?erro=" + encodeURIComponent("Tipo de fonte inválido."));
  }

  // HTML/API: extratores chegam em evolução posterior — não aceitar ainda.
  if (type !== "rss" && type !== "atom") {
    return adminRedirect("/redacao/radar?erro=" + encodeURIComponent("Tipos HTML/API entram em evolução posterior — cadastre feeds RSS/Atom por enquanto.")
    );
  }

  // Valida o feed antes de salvar
  try {
    const responseFetch = await fetch(url, {
      signal: AbortSignal.timeout(15_000),
      headers: { "User-Agent": "ConexaoRadar/1.0 (+https://portal.conexaonacidade.com.br)" },
    });
    if (!responseFetch.ok) throw new Error(`HTTP ${responseFetch.status}`);
    const feed = parseFeed(await responseFetch.text());
    if (feed.items.length === 0) throw new Error("Feed sem itens.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao validar o feed.";
    return adminRedirect("/redacao/radar?erro=" + encodeURIComponent(`Feed inválido: ${message}`)
    );
  }

  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const mode = String(form.get("publication_mode") ?? "manual");
  await db.insert(sources).values({
    name,
    url,
    type: type as "rss" | "atom",
    frequencyMinutes: Math.min(1440, Math.max(5, Number.parseInt(String(form.get("frequency") ?? "30"), 10) || 30)),
    publicationMode: ["manual", "supervisionada", "autoaprovada"].includes(mode)
      ? (mode as "manual" | "supervisionada" | "autoaprovada")
      : "manual",
  });

  return adminRedirect("/redacao/radar?fonte=1");
}

/** Verifica se uma fonte está ativa — helper exportado para as demais rotas. */
export async function isSourceActive(sourceId: string): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const row = await db.query.sources.findFirst({ where: eq(sources.id, sourceId) });
  return row?.isActive ?? false;
}
