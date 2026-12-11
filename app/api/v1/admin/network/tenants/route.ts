/**
 * API ADMIN — CENTRAL CONEXÃO NETWORK: tenants (PRT 006).
 * GET lista/pesquisa (admin) · POST cria SEMPRE em homologação.
 */
import { NextRequest, NextResponse } from "next/server";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { writeAuditEvent } from "@/lib/network/audit";
import { createTenantHomologacao, listTenants } from "@/lib/network/central";
import { multitenantEnabled } from "@/lib/network/proxy-tenant";

export async function GET(req: NextRequest) {
  const guard = await guardAdminApi();
  if (!guard.session) return guard.response;
  if (!multitenantEnabled()) return apiError("disabled", "Central desativada (MULTITENANT_ENABLED=0).", 403);
  const search = req.nextUrl.searchParams.get("q") ?? undefined;
  const rows = await listTenants(search);
  return NextResponse.json({
    tenants: rows.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      status: t.status,
      domain: t.domain,
      territory: t.territory ? { id: t.territory.id, name: t.territory.name, ibgeCode: t.territory.ibgeCode } : null,
      licenseEndsAt: t.licenseEndsAt,
      createdAt: t.createdAt,
    })),
    total: rows.length,
  });
}

export async function POST(req: NextRequest) {
  const guard = await guardAdminApi();
  if (!guard.session) return guard.response;
  if (!multitenantEnabled()) return apiError("disabled", "Central desativada (MULTITENANT_ENABLED=0).", 403);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return apiError("invalid_request", "JSON inválido.", 400);
  }
  try {
    const id = await createTenantHomologacao({
      name: String(body.name ?? ""),
      slug: String(body.slug ?? ""),
      territoryId: String(body.territoryId ?? ""),
      domain: typeof body.domain === "string" && body.domain.trim() ? body.domain.trim().toLowerCase() : null,
      branding: typeof body.branding === "object" && body.branding ? (body.branding as Record<string, unknown>) : undefined,
      settings: typeof body.settings === "object" && body.settings ? (body.settings as Record<string, unknown>) : undefined,
      licenseEndsAt: typeof body.licenseEndsAt === "string" ? body.licenseEndsAt : null,
    });
    await writeAuditEvent({
      actorUserId: guard.session.userId,
      actorRole: "admin_franquia",
      resource: "tenant",
      resourceId: id,
      action: "create_homologacao",
      origin: "web",
    });
    return NextResponse.json({ tenant: { id } }, { status: 201 });
  } catch (error) {
    return apiError("validation", error instanceof Error ? error.message : "Falha ao criar tenant.", 400);
  }
}
