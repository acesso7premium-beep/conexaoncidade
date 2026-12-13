/**
 * PRT 012 ADENDO 003 — O13 — NEWSLETTER (núcleo) — REUSO da estrutura existente
 * (tabelas `newsletters` e `newsletter_subscribers` da linha editorial).
 *
 * Consentimento explícito obrigatório; double opt-in (token de confirmação
 * armazenado APENAS como SHA-256); descadastro pelo token UUID existente;
 * deduplicação por (newsletter, e-mail) via índice único existente.
 * Envio real = sandbox/gate (nenhum transporte ativado aqui).
 */
import { createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { newsletterSubscribers, newsletters } from "@/lib/db/schema/community";

export type SubscriberStatus = "pendente_confirmacao" | "ativo" | "descadastrado";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface SubscribeInput {
  email: string;
  city?: string | null;
  newsletterSlug?: string;
}

export interface SubscribeResult {
  ok: boolean;
  reason?: "email_invalido" | "ja_cadastrado" | "banco_indisponivel";
  confirmToken?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function getNewsletterId(slug: string): Promise<string | null> {
  const db = getDb();
  if (!db) return null;
  const existing = await db.query.newsletters.findFirst({ where: eq(newsletters.slug, slug) });
  if (existing) return existing.id;
  const created = await db
    .insert(newsletters)
    .values({ name: "Newsletter Conexão na Cidade", slug, description: "Conteúdo municipal do Ecossistema Conexão.", isActive: true })
    .returning({ id: newsletters.id });
  return created[0]?.id ?? null;
}

export async function subscribeNewsletter(input: SubscribeInput): Promise<SubscribeResult> {
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, reason: "email_invalido" };
  const newsletterId = await getNewsletterId(input.newsletterSlug ?? "geral");
  if (!newsletterId) return { ok: false, reason: "banco_indisponivel" };
  const db = getDb();
  if (!db) return { ok: false, reason: "banco_indisponivel" };

  const existing = await db.query.newsletterSubscribers.findFirst({
    where: and(eq(newsletterSubscribers.newsletterId, newsletterId), eq(newsletterSubscribers.email, email)),
  });
  const token = randomBytes(24).toString("hex");
  if (existing) {
    if (existing.status === "ativo") return { ok: false, reason: "ja_cadastrado" };
    // pendente/descadastrado: reutiliza o registro (dedup por índice único)
    await db
      .update(newsletterSubscribers)
      .set({
        status: "pendente_confirmacao",
        confirmTokenHash: hashToken(token),
        city: input.city ?? null,
        consentAt: new Date(),
      })
      .where(eq(newsletterSubscribers.id, existing.id));
    return { ok: true, confirmToken: token };
  }
  await db.insert(newsletterSubscribers).values({
    newsletterId,
    email,
    city: input.city ?? null,
    status: "pendente_confirmacao",
    confirmTokenHash: hashToken(token),
    consentAt: new Date(),
  });
  return { ok: true, confirmToken: token };
}

export async function confirmNewsletter(token: string): Promise<{ ok: boolean }> {
  const db = getDb();
  if (!db) return { ok: false };
  const h = hashToken(token);
  const rows = await db
    .update(newsletterSubscribers)
    .set({ status: "ativo" })
    .where(and(eq(newsletterSubscribers.confirmTokenHash, h), eq(newsletterSubscribers.status, "pendente_confirmacao")))
    .returning({ id: newsletterSubscribers.id });
  return { ok: rows.length > 0 };
}

export async function unsubscribeNewsletter(token: string): Promise<{ ok: boolean }> {
  const db = getDb();
  if (!db) return { ok: false };
  const rows = await db
    .update(newsletterSubscribers)
    .set({ status: "descadastrado", unsubscribedAt: new Date() })
    .where(eq(newsletterSubscribers.unsubscribeToken, token))
    .returning({ id: newsletterSubscribers.id });
  return { ok: rows.length > 0 };
}

export async function newsletterStats(): Promise<{ ativos: number; pendentes: number; descadastrados: number; total: number }> {
  const db = getDb();
  if (!db) return { ativos: 0, pendentes: 0, descadastrados: 0, total: 0 };
  const all = await db.select({ status: newsletterSubscribers.status }).from(newsletterSubscribers);
  const s = { ativos: 0, pendentes: 0, descadastrados: 0, total: all.length };
  for (const r of all) {
    if (r.status === "ativo") s.ativos += 1;
    if (r.status === "pendente_confirmacao") s.pendentes += 1;
    if (r.status === "descadastrado") s.descadastrados += 1;
  }
  return s;
}
