import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError, ok } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { advertisers } from "@/lib/db/schema/business";
import { canManageTaxonomy } from "@/lib/auth/permissions";

/**
 * GET/POST /api/v1/admin/ads/anunciantes — anunciantes (seção 34).
 * Apenas nome obrigatório; demais campos opcionais.
 */
export async function GET() {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const rows = await db.query.advertisers.findMany({ orderBy: [advertisers.name] });
  return ok({ items: rows });
}

export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para gerenciar anunciantes.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }

  const name = String(form.get("name") ?? "").trim();
  if (!name) {
    return adminRedirect(`/redacao/ads/anunciantes?erro=${encodeURIComponent("Nome é obrigatório.")}`);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  await db.insert(advertisers).values({
    name,
    legalName: String(form.get("legal_name") ?? "") || null,
    contact: String(form.get("contact") ?? "") || null,
    email: String(form.get("email") ?? "") || null,
    phone: String(form.get("phone") ?? "") || null,
    whatsapp: String(form.get("whatsapp") ?? "") || null,
    website: String(form.get("website") ?? "") || null,
    city: String(form.get("city") ?? "") || null,
    notes: String(form.get("notes") ?? "") || null,
  });
  return adminRedirect("/redacao/ads/anunciantes?criado=1");
}
