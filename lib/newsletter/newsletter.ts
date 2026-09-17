import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { newsletters, newsletterSubscribers } from "@/lib/db/schema/community";

/**
 * NEWSLETTER (seções 40/45) — fluxo completo com LGPD:
 * inscrição com consentimento registrado, anti-duplicidade,
 * unsubscribe por token (nunca informa sucesso se a gravação falhar).
 */

export type SubscribeResult =
  | { ok: true; status: "inscrito" | "ja_inscrito" }
  | { ok: false; error: string };

export async function subscribeToNewsletter(input: {
  email: string;
  newsletterSlug: string;
}): Promise<SubscribeResult> {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "E-mail inválido." };
  }
  const db = getDb();
  if (!db) return { ok: false, error: "Serviço indisponível no momento." };

  const newsletter = await db.query.newsletters.findFirst({
    where: and(eq(newsletters.slug, input.newsletterSlug), eq(newsletters.isActive, true)),
  });
  if (!newsletter) return { ok: false, error: "Newsletter não encontrada." };

  const existing = await db.query.newsletterSubscribers.findFirst({
    where: and(
      eq(newsletterSubscribers.newsletterId, newsletter.id),
      eq(newsletterSubscribers.email, email)
    ),
  });
  if (existing) {
    if (existing.status === "ativo") {
      return { ok: true, status: "ja_inscrito" };
    }
    // Reinscrição: restaura o status e registra novo consentimento.
    await db
      .update(newsletterSubscribers)
      .set({ status: "ativo", consentAt: new Date(), unsubscribedAt: null })
      .where(eq(newsletterSubscribers.id, existing.id));
    return { ok: true, status: "inscrito" };
  }

  await db.insert(newsletterSubscribers).values({
    newsletterId: newsletter.id,
    email,
    consentAt: new Date(), // LGPD: consentimento registrado com data/hora
  });
  return { ok: true, status: "inscrito" };
}

export async function unsubscribeByToken(token: string): Promise<{ ok: boolean; message: string }> {
  const db = getDb();
  if (!db) return { ok: false, message: "Serviço indisponível no momento." };

  const subscriber = await db.query.newsletterSubscribers.findFirst({
    where: eq(newsletterSubscribers.unsubscribeToken, token),
  });
  if (!subscriber) {
    return { ok: false, message: "Link inválido ou já utilizado." };
  }
  if (subscriber.status === "descadastrado") {
    return { ok: true, message: "Este e-mail já estava descadastrado." };
  }

  await db
    .update(newsletterSubscribers)
    .set({ status: "descadastrado", unsubscribedAt: new Date() })
    .where(eq(newsletterSubscribers.id, subscriber.id));
  return { ok: true, message: "Inscrição cancelada com sucesso." };
}
