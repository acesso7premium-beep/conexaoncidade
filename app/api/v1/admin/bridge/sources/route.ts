import { NextResponse, type NextRequest } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sources } from "@/lib/db/schema/editorial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { authAdminActor, forbidden } from "@/lib/admin-bridge/route-helpers";
import { parseFeed } from "@/lib/radar/parser";

export const dynamic = "force-dynamic";

/**
 * GET  /api/v1/admin/bridge/sources — fontes reais (incl. publicationMode).
 * POST /api/v1/admin/bridge/sources — cadastra fonte (editor+, paridade
 * com a rota nativa: feed validado ANTES de salvar, tipos rss/atom,
 * frequência 5–1440, modos manual/supervisionada/autoaprovada).
 *
 * Form-data: name, url, type, publication_mode, frequency
 */
export async function GET(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }

  const rows = await db.query.sources.findMany({ orderBy: [asc(sources.name)] });
  return NextResponse.json({
    ok: true,
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      url: row.url,
      type: row.type,
      isActive: row.isActive,
      publicationMode: row.publicationMode,
      frequencyMinutes: row.frequencyMinutes,
      lastCheckedAt: row.lastCheckedAt ? new Date(row.lastCheckedAt).toISOString() : null,
      lastError: row.lastError,
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await authAdminActor(request);
  if (!auth.ok) return auth.response;
  if (!canManageTaxonomy(auth.ctx.actorRole)) return forbidden();

  const form = await request.formData();
  const name = String(form.get("name") ?? "").trim();
  const url = String(form.get("url") ?? "").trim();
  const type = String(form.get("type") ?? "rss");

  if (!name || !url) {
    return NextResponse.json(
      { ok: false, error: "Informe nome e URL da fonte." },
      { status: 400 }
    );
  }
  if (!["rss", "atom", "html", "api"].includes(type)) {
    return NextResponse.json({ ok: false, error: "Tipo de fonte inválido." }, { status: 400 });
  }
  // HTML/API: extratores chegam em evolução posterior — não aceitar ainda
  // (paridade com a rota nativa).
  if (type !== "rss" && type !== "atom") {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Tipos HTML/API entram em evolução posterior — cadastre feeds RSS/Atom por enquanto.",
      },
      { status: 400 }
    );
  }

  // Valida o feed antes de salvar (não cadastra fonte quebrada).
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
    return NextResponse.json({ ok: false, error: `Feed inválido: ${message}` }, { status: 400 });
  }

  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }

  const mode = String(form.get("publication_mode") ?? "manual");
  const [row] = await db
    .insert(sources)
    .values({
      name,
      url,
      type: type as "rss" | "atom",
      frequencyMinutes: Math.min(
        1440,
        Math.max(5, Number.parseInt(String(form.get("frequency") ?? "30"), 10) || 30)
      ),
      publicationMode: ["manual", "supervisionada", "autoaprovada"].includes(mode)
        ? (mode as "manual" | "supervisionada" | "autoaprovada")
        : "manual",
    })
    .returning({ id: sources.id, name: sources.name, url: sources.url });

  return NextResponse.json({ ok: true, source: row }, { status: 201 });
}
