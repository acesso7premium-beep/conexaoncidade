import { desc, eq, sql } from "drizzle-orm";
import { apiError, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { leads } from "@/lib/db/schema/indexnow";
import { adProposals, adSlotPrices } from "@/lib/db/schema/comercial";
import { adSlots } from "@/lib/db/schema/business";
import { proposalTotal, resolvePrice } from "@/lib/comercial/service";

/**
 * PRT 019 B07 — POST /api/v1/ads/orcamento (público).
 * Honeypot + consentimento LGPD + limite anti-spam (reusa leads).
 * Cria proposta versão 1 com SNAPSHOT dos preços vigentes; qualquer item
 * sem preço ⇒ total "Sob consulta" (null). Nenhuma reserva/cobrança.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  if (String(form.get("website") ?? "").trim() !== "") {
    return apiError("invalid_input", "Requisição inválida.", 400);
  }
  const consent = form.get("consent") === "on";
  if (!consent) {
    return apiError("consent_required", "O consentimento LGPD é obrigatório.", 400);
  }
  const origin = String(form.get("origin") ?? "catalogo-publicidade").trim().slice(0, 60);
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const contact = String(form.get("contact") ?? "").trim().slice(0, 160);
  const slotsRaw = String(form.get("slots") ?? "").trim();
  const message = String(form.get("message") ?? "").trim().slice(0, 2000);
  if (!name || !contact || !slotsRaw) {
    return apiError("invalid_input", "Nome, contato e ao menos um espaço são obrigatórios.", 400);
  }
  const requested = [...new Set(slotsRaw.split(",").map((x) => x.trim()).filter(Boolean))].map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 999).slice(0, 20);
  if (requested.length === 0) {
    return apiError("invalid_input", "Nenhum número de espaço válido.", 400);
  }

  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  // anti-spam rudimentar (reusa leads)
  const recent = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(leads)
    .where(sql`${leads.origin} = ${origin} AND ${leads.createdAt} >= now() - interval '10 minutes'`);
  if ((recent[0]?.n ?? 0) >= 20) {
    return apiError("rate_limited", "Muitas solicitações. Tente novamente em instantes.", 429);
  }

  const slots = await db.query.adSlots.findMany({
    where: (t, { inArray, eq }) => inArray(t.number, requested) && eq(t.active, true),
  });
  const found = new Map(slots.map((s) => [s.number, s]));

  const prices = await db.query.adSlotPrices.findMany({
    orderBy: [desc(adSlotPrices.validFrom)],
    limit: 300,
  });
  const now = new Date();
  const items = slots.map((s) => {
    const priceCents = resolvePrice(
      prices.map((p) => ({
        slotId: p.slotId,
        territorySlug: p.territorySlug,
        priceCents: p.priceCents,
        validFrom: p.validFrom,
        validTo: p.validTo,
      })),
      s.id,
      null,
      now
    );
    return { numero: s.number, codigo: s.code, nome: s.name, periodoDias: 30, priceCents };
  });
  const missing = requested.filter((n) => !found.has(n));
  const totalCents = proposalTotal(items.map((i) => ({ slotId: i.codigo, periodDays: i.periodoDias, priceCents: i.priceCents })));

  const idem = `${origin}:${name}:${contact}:${requested.join("-")}:${new Date().toISOString().slice(0, 16)}`;
  const [proposal] = await db
    .insert(adProposals)
    .values({
      origin,
      items: { itens: items, naoEncontrados: missing, observacoes: message || null },
      totalCents,
      status: "solicitado",
      idempotencyKey: idem,
      validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    })
    .onConflictDoNothing({ target: adProposals.idempotencyKey })
    .returning({ id: adProposals.id });

  await db
    .insert(leads)
    .values({ origin, kind: "orcamento-publicidade", name, contact, message: message || null, consent: true })
    .onConflictDoNothing();

  // PRT 020 C05 — vínculo lead→proposta (jornada; aditivo, sem efeito
  // quando o lead já existia).
  if (proposal?.id) {
    const [lead] = await db
      .select({ id: leads.id })
      .from(leads)
      .where(eq(leads.contact, contact))
      .orderBy(desc(leads.createdAt))
      .limit(1);
    if (lead) {
      await db
        .update(adProposals)
        .set({ leadId: lead.id })
        .where(eq(adProposals.id, proposal.id));
    }
  }

  return ok({
    propostaId: proposal?.id ?? null,
    total: totalCents === null ? "Sob consulta" : `R$ ${(totalCents / 100).toFixed(2).replace(".", ",")}`,
    espacos: items.map((i) => `${String(i.numero).padStart(2, "0")} ${i.nome}`),
    naoEncontrados: missing,
  });
}
