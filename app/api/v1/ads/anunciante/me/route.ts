import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { advertiserMemberships } from "@/lib/db/schema/comercial";
import { adCampaigns } from "@/lib/db/schema/business";
import { PANEL_PERMISSIONS } from "@/lib/comercial/panel";

/**
 * PRT 020 ADENDO 007 — D02: dados do painel do anunciante (isolados).
 * Sessão autenticada → vínculos ATIVOS → anunciantes → campanhas
 * PRÓPRIAS. Acesso cruzado retorna vazio (nunca dados de terceiros).
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: { code: "nao_autenticado" } }, { status: 401 });
  }
  const db = getDb();
  if (!db) return NextResponse.json({ error: { code: "database_unavailable" } }, { status: 503 });

  const memberships = await db.query.advertiserMemberships.findMany({
    where: and(eq(advertiserMemberships.userId, session.userId), eq(advertiserMemberships.status, "ativa")),
  });
  if (memberships.length === 0) {
    return NextResponse.json({ vinculos: [], campanhas: [], aviso: "Nenhum vínculo ativo — solicite o onboarding." });
  }
  const advertiserIds = [...new Set(memberships.map((m) => m.advertiserId))];
  const campaigns = advertiserIds.length
    ? await db.query.adCampaigns.findMany({
        where: (t, { inArray: ia }) => ia(t.advertiserId, advertiserIds),
        limit: 100,
      })
    : [];

  return NextResponse.json({
    vinculos: memberships.map((m) => ({ anuncianteId: m.advertiserId, papel: m.role, permissoes: PANEL_PERMISSIONS[m.role as keyof typeof PANEL_PERMISSIONS] ?? [] })),
    campanhas: campaigns.map((c) => ({
      id: c.id,
      nome: c.name,
      status: String(c.status),
      inicio: c.startsAt,
      fim: c.endsAt,
    })),
  });
}
