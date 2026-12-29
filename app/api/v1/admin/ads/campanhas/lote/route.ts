import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import {
  applyAgendaAction,
  checkAgendaAction,
} from "@/lib/comercial/janela2/agenda-routes";
import {
  brtNaiveToUtc,
  parseScheduledIso,
  type AgendaAction,
} from "@/lib/comercial/janela2/agenda";

interface BatchItem {
  campaignId: string;
  action: AgendaAction;
  displayStartsAt?: string;
  displayEndsAt?: string;
  scopeHash?: string;
}

/**
 * PRT 020 ADENDO 012 — FASE A: AÇÕES EM LOTE (seleção explícita).
 * POST /api/v1/admin/ads/campanhas/lote — campo "items" = JSON de
 * [{campaignId, action, displayStartsAt?, displayEndsAt?, scopeHash?}].
 * PRÉ-VALIDAÇÃO TOTAL antes de qualquer escrita: se UM item bloqueia,
 * NADA é aplicado (motivos listados). Aplicação sequencial; cada item
 * gera trilha e aprovação próprias (aprovação vinculada aos itens).
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para ações em lote.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const redirect = (q: string) => adminRedirect(`/redacao/visibility/agendamento?${q}`);

  let items: BatchItem[];
  try {
    const parsed = JSON.parse(String(form.get("items") ?? ""));
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 20) {
      return redirect(`erro=${encodeURIComponent("Lote vazio, inválido ou acima de 20 itens.")}`);
    }
    items = parsed as BatchItem[];
  } catch {
    return redirect(`erro=${encodeURIComponent("Campo items não é JSON válido.")}`);
  }

  const readDate = (value?: string): Date | null => {
    const raw = (value ?? "").trim();
    if (!raw) return null;
    return parseScheduledIso(raw) ?? brtNaiveToUtc(raw);
  };

  // PRÉ-VALIDAÇÃO TOTAL (read-only) — nenhum item aplicado se houver bloqueio.
  const failures: Array<{ campaignId: string; reason: string }> = [];
  const prepared: Array<Parameters<typeof applyAgendaAction>[0]> = [];
  for (const item of items) {
    const displayStartsAt = readDate(item.displayStartsAt);
    const displayEndsAt = readDate(item.displayEndsAt);
    const check = await checkAgendaAction(db, {
      campaignId: item.campaignId,
      action: item.action,
      displayStartsAt,
      displayEndsAt,
      scopeHash: item.scopeHash ?? null,
    });
    if (!check.ok) {
      failures.push({ campaignId: item.campaignId, reason: check.reason });
      continue;
    }
    prepared.push({
      campaignId: item.campaignId,
      action: item.action,
      actor: { userId: session.userId, role: session.role },
      displayStartsAt,
      displayEndsAt,
      scopeHash: item.scopeHash ?? null,
    });
  }

  if (failures.length > 0) {
    return redirect(
      `erro=${encodeURIComponent(
        `Lote bloqueado (nada aplicado): ${failures
          .map((f) => `${f.campaignId}:${f.reason}`)
          .join(" | ")}.`
      )}`
    );
  }

  const applied: string[] = [];
  const failed: string[] = [];
  for (const input of prepared) {
    const result = await applyAgendaAction(input);
    if (result.ok) {
      applied.push(`${input.campaignId}:${input.action}`);
    } else {
      failed.push(`${input.campaignId}:${result.reason}`);
    }
  }

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "campanha",
    resourceId: "lote",
    action: "agenda:lote",
    delta: { aplicados: applied, falhas: failed },
    origin: "web",
  });

  const msg = `Lote: ${applied.length} aplicado(s)${failed.length ? `, ${failed.length} falha(s): ${failed.join(" | ")}` : ""}.`;
  return redirect(`ok=${encodeURIComponent(msg)}`);
}
