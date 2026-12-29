import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import {
  applyAgendaAction,
  buildCurrentScope,
  checkAgendaAction,
} from "@/lib/comercial/janela2/agenda-routes";
import {
  brtNaiveToUtc,
  parseScheduledIso,
  type AgendaAction,
} from "@/lib/comercial/janela2/agenda";

const ACTIONS: ReadonlySet<AgendaAction> = new Set([
  "agendar",
  "publicar_agora",
  "pausar",
  "retomar",
  "cancelar_agendamento",
  "encerrar",
]);

/**
 * PRT 020 ADENDO 012 — FASE A: ações de publicação/agendamento
 * (POST /api/v1/admin/ads/campanhas/[id]/agenda).
 * Operador autenticado (canManageTaxonomy) + CSRF; aprovação humana é
 * condição técnica: cada ação gera trilha imutável e, quando aplicável,
 * aprovação vinculada ao job. Datas: UTC no armazenamento — a interface
 * envia ISO com offset ou converte BRT→UTC (brtNaiveToUtc, -03:00 fixo).
 */
async function handleRequest(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para agendar/publicar campanhas.", 403);
  }
  const { id } = await params;
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const redirect = (q: string) => adminRedirect(`/redacao/visibility/agendamento?${q}`);

  const action = String(form.get("action") ?? "").trim() as AgendaAction;
  if (!ACTIONS.has(action)) return redirect(`erro=${encodeURIComponent("Ação inválida.")}`);

  // Datas: ISO com offset obrigatório OU "datetime-local" BRT (convertido).
  const readDate = (key: string): Date | null => {
    const raw = String(form.get(key) ?? "").trim();
    if (!raw) return null;
    return parseScheduledIso(raw) ?? brtNaiveToUtc(raw);
  };
  const displayStartsAt = readDate("display_starts_at");
  const displayEndsAt = readDate("display_ends_at");
  const scopeHash = String(form.get("scope_hash") ?? "").trim() || null;
  const reason = String(form.get("reason") ?? "").trim() || null;

  const input = {
    campaignId: id,
    action,
    actor: { userId: session.userId, role: session.role },
    displayStartsAt,
    displayEndsAt,
    scopeHash,
    reason,
  };

  // Pré-check read-only: motivo concreto de bloqueio antes de escrever.
  const pre = await checkAgendaAction(db, {
    campaignId: id,
    action,
    displayStartsAt,
    displayEndsAt,
    scopeHash,
  });
  if (!pre.ok) return redirect(`erro=${encodeURIComponent(`Bloqueado: ${pre.reason}.`)}`);

  const result = await applyAgendaAction(input);
  if (!result.ok) {
    return redirect(`erro=${encodeURIComponent(`Bloqueado: ${result.reason}.`)}`);
  }

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "campanha",
    resourceId: id,
    action: `agenda:${action}`,
    delta: { trailId: result.trailId ?? null, jobId: result.jobId ?? null },
    origin: "web",
  });

  const detail =
    action === "agendar" && result.jobId
      ? `Agendamento registrado (job ${result.jobId}) — execução supervisionada no horário.`
      : action === "publicar_agora"
        ? "Publicação imediata aplicada."
        : `Ação "${action}" aplicada.`;
  return redirect(`ok=${encodeURIComponent(detail)}`);
}

export const POST = handleRequest;
