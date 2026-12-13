/**
 * PRT 010 FASE K — CENTRAL DE ADAPTAÇÃO GRÁFICA (API).
 * POST multipart: original + formatKey → valida (magic bytes/mime/dimensões),
 * armazena, calcula plano fiel + manifest, audita. Nada é publicado sem o
 * fluxo normal de criativos (aprovação permanece humana).
 */
import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { apiError } from "@/lib/api/response";
import { verifyCsrf } from "@/lib/auth/csrf";
import { getProvider } from "@/lib/providers/registry";
import { writeAuditEvent } from "@/lib/network/audit";
import {
  AD_FORMATS,
  adaptationManifest,
  detectDimensions,
  planAdaptation,
  sha256Hex,
} from "@/lib/ads/adaptation";

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para usar a Central de Adaptação.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const formatKey = String(form.get("format_key") ?? "");
  const format = AD_FORMATS.find((f) => f.key === formatKey);
  if (!format) {
    return apiError("invalid_request", `Formato desconhecido. Válidos: ${AD_FORMATS.map((f) => f.key).join(", ")}.`, 400);
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return apiError("invalid_request", "Envie o arquivo original.", 400);
  }
  if (file.size > MAX_BYTES) {
    return apiError("invalid_request", "Arquivo acima de 8 MB.", 400);
  }
  if (!ALLOWED_MIME.includes(file.type as (typeof ALLOWED_MIME)[number])) {
    return apiError("invalid_request", "Formato não permitido. Use JPEG, PNG, WebP ou GIF.", 400);
  }
  const body = Buffer.from(await file.arrayBuffer());
  const dims = detectDimensions(body);
  if (!dims) {
    return apiError("invalid_request", "Não foi possível identificar as dimensões do arquivo (suportados: PNG, JPEG, GIF, WebP).", 400);
  }
  const storage = getProvider("storage");
  if (!storage) {
    return apiError("unavailable", "Armazenamento indisponível.", 503);
  }
  const hash = sha256Hex(body);
  const extension = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" }[file.type] ?? "";
  const key = `ads/adaptacoes/${randomUUID()}${extension}`;
  const stored = await storage.put(key, body, file.type);

  const plan = planAdaptation(dims, hash, format, null);
  const manifest = adaptationManifest(plan, hash);

  await writeAuditEvent({
    actorUserId: session.userId,
    resource: "ad_creative",
    resourceId: key,
    action: "adaptacao_grafica_plan",
    delta: {
      formatKey,
      source: `${dims.width}x${dims.height}`,
      fit: plan.fit,
      idempotencyKey: plan.idempotencyKey,
    },
  });

  return NextResponse.json(
    { plan, manifest, originalUrl: stored.url, originalHash: hash, uploadedKey: key },
    { status: 201 }
  );
}

/** GET — catálogo de formatos disponíveis (K.3, dimensões reais do Ecossistema). */
export async function GET() {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  return NextResponse.json({ formats: AD_FORMATS });
}

void createHash;
