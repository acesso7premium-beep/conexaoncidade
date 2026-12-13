/**
 * API NETWORK — Franquias (FASE F §11). Escritas com sessão; exclusividade
 * territorial validada no backend; valores SEMPRE parametrizáveis.
 */
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { tenants } from "@/lib/db/schema/network";
import { franchiseContracts, franchisePlans, territoryReservations } from "@/lib/db/schema/franchising";
import {
  createFranchisePlan,
  createContract,
  activateContract,
  suspendFranchise,
  reactivateFranchise,
  reserveTerritory,
  expireReservations,
  franchiseIndicators,
} from "@/lib/network/franchising";
import { apiError } from "@/lib/api/response";

export async function GET(req: NextRequest) {
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  const modulo = req.nextUrl.searchParams.get("modulo");
  switch (modulo) {
    case "planos": {
      const planos = await db.select().from(franchisePlans).where(eq(franchisePlans.active, true));
      // Valores exibidos como parâmetros (nunca definitivos):
      return NextResponse.json({
        planos: planos.map((p) => ({ key: p.key, name: p.name, mensalidadeCents: p.mensalidadeCents, royaltyPercent: p.royaltyPercent, modules: p.modules })),
      });
    }
    case "franquias": {
      const rows = await db.select().from(tenants);
      const franquias = await Promise.all(
        rows.map(async (t) => ({
          id: t.id,
          name: t.name,
          slug: t.slug,
          status: t.status,
          domain: t.domain,
          licenseEndsAt: t.licenseEndsAt,
          indicadores: await franchiseIndicators(t.id),
        }))
      );
      return NextResponse.json({ franquias });
    }
    case "contratos": {
      const contratos = await db.select().from(franchiseContracts);
      return NextResponse.json({ contratos: contratos.map((c) => ({ id: c.id, tenantId: c.tenantId, status: c.status, cofVersion: c.cofVersion, goals: c.goals })) });
    }
    case "reservas": {
      const reservas = await db.select().from(territoryReservations).where(eq(territoryReservations.status, "reservado"));
      return NextResponse.json({ reservas });
    }
    default:
      return apiError("invalid_request", "modulo desconhecido.", 400);
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return apiError("unauthenticated", "Entre para continuar.", 401);
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  const modulo = req.nextUrl.searchParams.get("modulo");
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return apiError("invalid_request", "JSON inválido.", 400);
  }

  switch (modulo) {
    case "plano": {
      const { id } = await createFranchisePlan({
        key: String(body.key),
        name: String(body.name),
        mensalidadeCents: Number(body.mensalidadeCents),
        royaltyPercent: Number(body.royaltyPercent),
        modules: (body.modules as string[]) ?? [],
      });
      return NextResponse.json({ id }, { status: 201 });
    }
    case "contrato": {
      const { id } = await createContract({
        tenantId: String(body.tenantId),
        planKey: String(body.planKey),
        startsAt: body.startsAt ? new Date(String(body.startsAt)) : null,
        endsAt: body.endsAt ? new Date(String(body.endsAt)) : null,
        goals: (body.goals as Record<string, number>) ?? undefined,
        cofVersion: (body.cofVersion as string) ?? null,
      });
      return NextResponse.json({ id }, { status: 201 });
    }
    case "acao": {
      const acao = String(body.acao);
      const tenantId = String(body.tenantId);
      if (acao === "ativar_contrato") {
        await activateContract(String(body.contractId));
        return NextResponse.json({ status: "ativo" });
      }
      if (acao === "suspender") {
        await suspendFranchise(tenantId, (body.motivo as string) ?? null);
        return NextResponse.json({ status: "suspenso" });
      }
      if (acao === "reativar") {
        await reactivateFranchise(tenantId);
        return NextResponse.json({ status: "ativo" });
      }
      if (acao === "expirar_reservas") {
        const n = await expireReservations();
        return NextResponse.json({ expiradas: n });
      }
      return apiError("invalid_request", "acao desconhecida.", 400);
    }
    case "reserva": {
      const { id, expiresAt } = await reserveTerritory({
        territoryId: String(body.territoryId),
        requestedByUserId: session.userId,
        days: body.days ? Number(body.days) : undefined,
      });
      return NextResponse.json({ id, expiresAt }, { status: 201 });
    }
    default:
      return apiError("invalid_request", "modulo desconhecido.", 400);
  }
}
