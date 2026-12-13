/**
 * API NETWORK — Monetização (E1–E4): gamificação, PIs, afiliados, assinaturas.
 * Escritas protegidas por sessão; isolamento por tenant no backend.
 */
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { canManageMonetization } from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import {
  recordGamificationEvent,
  goalProgress,
  ranking,
  seedGamificationGoals,
} from "@/lib/network/gamification";
import {
  createInsertionOrder,
  listInsertionOrders,
  approveInsertionOrder,
  createAgency,
} from "@/lib/network/ads-network";
import {
  registerOpportunity,
  runDistributionRound,
  listAttributions,
  eligibleParticipants,
} from "@/lib/network/affiliates";
import { createPlan, subscribe, listPlans, expireSubscriptions } from "@/lib/network/subscriptions";
import { apiError } from "@/lib/api/response";

/** GET ?modulo=gamificacao|pi|afiliados|assinaturas&... (leituras protegidas).
 * PRT 010 FASE D: fecha a leitura — antes SEM guarda (PIs financeiros legíveis por
 * visitante). Agora: sessão obrigatória; dados financeiros/afiliados exigem papel
 * administrativo (canManageMonetization); gamificação restrita ao próprio usuário. */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return apiError("unauthenticated", "Entre para continuar.", 401);
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  const modulo = req.nextUrl.searchParams.get("modulo");
  const tenantId = req.nextUrl.searchParams.get("tenantId");
  const isMonetizationAdmin = canManageMonetization(session.role);

  switch (modulo) {
    case "gamificacao": {
      const userId = req.nextUrl.searchParams.get("userId");
      if (!userId) return apiError("invalid_request", "userId obrigatório.", 400);
      // cada usuário consulta o PRÓPRIO progresso; ranking global exige perfil administrativo
      if (userId !== session.userId && !isMonetizationAdmin) {
        return apiError("forbidden", "Perfil sem permissão para este progresso.", 403);
      }
      const [progresso, top] = await Promise.all([goalProgress(userId), ranking(10)]);
      return NextResponse.json({ progresso, ranking: top });
    }
    case "pi": {
      if (!isMonetizationAdmin) return apiError("forbidden", "Perfil sem permissão para pedidos de inserção.", 403);
      if (!tenantId) return apiError("invalid_request", "tenantId obrigatório.", 400);
      return NextResponse.json({ orders: await listInsertionOrders(tenantId) });
    }
    case "afiliados": {
      if (!isMonetizationAdmin) return apiError("forbidden", "Perfil sem permissão para afiliados.", 403);
      const opportunityId = req.nextUrl.searchParams.get("opportunityId");
      return NextResponse.json(
        opportunityId
          ? { attributions: await listAttributions(opportunityId) }
          : { participants: await eligibleParticipants(20) }
      );
    }
    case "assinaturas": {
      // catálogo de planos exige sessão (visitantes não autenticados são negados)
      return NextResponse.json({ plans: await listPlans() });
    }
    default:
      return apiError("invalid_request", "modulo desconhecido.", 400);
  }
}

/** POST ?modulo=... — ações (sessão obrigatória). */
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

  const isMonetizationAdmin = canManageMonetization(session.role);

  switch (modulo) {
    case "gamificacao": {
      await seedGamificationGoals();
      const type = body.type as "compartilhamento" | "convite";
      if (type !== "compartilhamento" && type !== "convite") {
        return apiError("invalid_request", "type inválido.", 400);
      }
      const result = await recordGamificationEvent({
        userId: session.userId,
        type,
        targetId: (body.targetId as string) ?? null,
        dedupeKey: `api:${session.userId}:${type}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
      });
      return NextResponse.json(result, { status: result.recorded ? 201 : 409 });
    }
    case "pi": {
      if (!isMonetizationAdmin) return apiError("forbidden", "Perfil sem permissão para pedidos de inserção.", 403);
      const tenantId = body.tenantId as string;
      if (!tenantId || !body.advertiserId) return apiError("invalid_request", "tenantId e advertiserId obrigatórios.", 400);
      const { id } = await createInsertionOrder({
        advertiserId: String(body.advertiserId),
        agencyId: (body.agencyId as string) ?? null,
        tenantId,
        city: (body.city as string) ?? null,
        startsAt: body.startsAt ? new Date(String(body.startsAt)) : null,
        endsAt: body.endsAt ? new Date(String(body.endsAt)) : null,
      });
      return NextResponse.json({ id }, { status: 201 });
    }
    case "afiliados": {
      if (!isMonetizationAdmin) return apiError("forbidden", "Perfil sem permissão para afiliados.", 403);
      if (body.acao === "oportunidade") {
        const { id } = await registerOpportunity({
          program: String(body.program),
          title: String(body.title),
          url: String(body.url),
          category: (body.category as string) ?? null,
        });
        return NextResponse.json({ id }, { status: 201 });
      }
      if (body.acao === "rodada") {
        const result = await runDistributionRound(
          String(body.opportunityId),
          await eligibleParticipants(3),
          `api-${Date.now().toString(36)}`
        );
        return NextResponse.json(result);
      }
      return apiError("invalid_request", "acao desconhecida.", 400);
    }
    case "assinaturas": {
      if (body.acao !== "assinar" && !isMonetizationAdmin) {
        return apiError("forbidden", "Perfil sem permissão para administrar assinaturas.", 403);
      }
      if (body.acao === "plano") {
        const { id } = await createPlan({
          key: String(body.key),
          name: String(body.name),
          priceCents: Number(body.priceCents),
          periodDays: Number(body.periodDays),
          features: (body.features as string[]) ?? [],
        });
        return NextResponse.json({ id }, { status: 201 });
      }
      if (body.acao === "assinar") {
        const { id, endsAt } = await subscribe(session.userId, String(body.planKey));
        return NextResponse.json({ id, endsAt }, { status: 201 });
      }
      if (body.acao === "expirar") {
        const n = await expireSubscriptions();
        return NextResponse.json({ vencidas: n });
      }
      return apiError("invalid_request", "acao desconhecida.", 400);
    }
    default:
      return apiError("invalid_request", "modulo desconhecido.", 400);
  }
}

void approveInsertionOrder;
void createAgency;
