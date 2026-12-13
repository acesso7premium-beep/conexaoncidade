import { sql } from "drizzle-orm";
import { apiError, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { leads } from "@/lib/db/schema/indexnow";

/**
 * PRT 012 — POST /api/v1/leads (público, consentimento LGPD obrigatório).
 * Proteções: honeypot (campo "website" preenchido = bot), limite de 20
 * leads/10min por origem (anti-spam rudimentar), tamanhos máximos e
 * consentimento obrigatório. Nenhum dado sensível.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  // honeypot — humanos nunca veem este campo
  if (String(form.get("website") ?? "").trim() !== "") {
    return apiError("invalid_input", "Requisição inválida.", 400);
  }
  const consent = form.get("consent") === "on";
  if (!consent) {
    return apiError("consent_required", "O consentimento LGPD é obrigatório para enviar.", 400);
  }
  const origin = String(form.get("origin") ?? "").trim().slice(0, 60);
  const kind = String(form.get("kind") ?? "").trim().slice(0, 30);
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const contact = String(form.get("contact") ?? "").trim().slice(0, 160);
  const message = String(form.get("message") ?? "").trim().slice(0, 2000);
  if (!origin || !kind || !name || !contact) {
    return apiError("invalid_input", "Nome e contato são obrigatórios.", 400);
  }

  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);

  // anti-spam rudimentar: máx. 20 leads por origem em 10 minutos
  const recent = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(leads)
    .where(sql`${leads.origin} = ${origin} AND ${leads.createdAt} >= now() - interval '10 minutes'`);
  if ((recent[0]?.n ?? 0) >= 20) {
    return apiError("rate_limited", "Muitas solicitações. Tente novamente em instantes.", 429);
  }

  const [lead] = await db
    .insert(leads)
    .values({ origin, kind, name, contact, message: message || null, consent: true })
    .returning({ id: leads.id });

  return ok({ id: lead.id, status: "recebido" });
}
