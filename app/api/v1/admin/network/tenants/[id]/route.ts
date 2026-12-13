/**
 * API ADMIN — CENTRAL CONEXÃO NETWORK: tenant por id (PRT 006).
 * PATCH edita configurações/status com auditoria.
 */
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { getDb } from "@/lib/db";
import { tenants, territories } from "@/lib/db/schema/network";
import { writeAuditEvent } from "@/lib/network/audit";
import { updateTenant } from "@/lib/network/central";
import { multitenantEnabled } from "@/lib/network/proxy-tenant";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await guardAdminApi();
  if (!guard.session) return guard.response;
  const db = getDb();
  if (!db) return apiError("unavailable", "Banco indisponível.", 503);
  const { id } = await ctx.params;
  const tenant = await db.query.tenants.findFirst({ where: eq(tenants.id, id) });
  if (!tenant) return apiError("not_found", "Tenant não encontrado.", 404);
  const territory = tenant.territoryId
    ? await db.query.territories.findFirst({ where: eq(territories.id, tenant.territoryId) })
    : null;
  return NextResponse.json({
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status,
      domain: tenant.domain,
      branding: tenant.branding,
      settings: tenant.settings,
      licenseEndsAt: tenant.licenseEndsAt,
      territory: territory ? { id: territory.id, name: territory.name, ibgeCode: territory.ibgeCode } : null,
      createdAt: tenant.createdAt,
    },
  });
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await guardAdminApi();
  if (!guard.session) return guard.response;
  if (!multitenantEnabled()) return apiError("disabled", "Central desativada (MULTITENANT_ENABLED=0).", 403);
  const { id } = await ctx.params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return apiError("invalid_request", "JSON inválido.", 400);
  }
  try {
    await updateTenant(id, {
      name: typeof body.name === "string" ? body.name : undefined,
      branding: typeof body.branding === "object" && body.branding ? (body.branding as Record<string, unknown>) : undefined,
      settings: typeof body.settings === "object" && body.settings ? (body.settings as Record<string, unknown>) : undefined,
      licenseEndsAt: typeof body.licenseEndsAt === "string" ? body.licenseEndsAt : body.licenseEndsAt === null ? null : undefined,
      status:
        body.status === "provisao" || body.status === "homologacao" || body.status === "suspenso"
          ? body.status
          : undefined,
    });
    await writeAuditEvent({
      actorUserId: guard.session.userId,
      actorRole: "admin_franquia",
      resource: "tenant",
      resourceId: id,
      action: "update",
      delta: {
        name: typeof body.name === "string" ? true : undefined,
        status: typeof body.status === "string" ? body.status : undefined,
        branding: body.branding !== undefined,
        settings: body.settings !== undefined,
      },
      origin: "web",
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError("validation", error instanceof Error ? error.message : "Falha ao atualizar tenant.", 400);
  }
}
