import { and, eq, isNull, lte, or } from "drizzle-orm";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { adCampaigns } from "@/lib/db/schema/business";
import { adJobs, adOperationApprovals, adScheduleTrail, reportDrafts } from "@/lib/db/schema/comercial";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { approvalValid, jobExecutable, type ApprovalRow } from "@/lib/comercial/janela2/approvals";
import { buildCurrentScope } from "@/lib/comercial/janela2/agenda-routes";

const EXECUTABLE_KINDS = new Set([
  "gerar_pdf_comprovante",
  // PRT 020 ADENDO 012 (FASE A) — agenda supervisionada (nunca autônoma).
  "aplicar_agendamento",
  "encerrar_campanha",
]);

/**
 * PRT 020 ADENDO 004 — EXECUÇÃO SUPERVISIONADA (nunca autônoma).
 * POST /executar: um OPERADOR humano dispara UM job aprovado; a rota
 * revalida a aprovação (hash/escopo/ambiente/validade/revogação),
 * faz claim transacional (lease) e executa SOMENTE o kind aprovado.
 * Worker não cria, aprova ou agenda novos jobs. Flag de produção
 * permanece OFF — esta rota é o caminho de execução controlada.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para executar jobs.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const db = getDb();
  if (!db) return apiError("database_unavailable", "Banco de dados indisponível.", 503);
  const redirect = (q: string) => adminRedirect(`/redacao/visibility/publicidade-controle?${q}`);
  const jobId = String(form.get("job_id") ?? "").trim();
  if (!jobId) return redirect(`erro=${encodeURIComponent("Job não informado.")}`);

  const job = await db.query.adJobs.findFirst({ where: eq(adJobs.id, jobId) });
  if (!job) return apiError("not_found", "Job não encontrado.", 404);

  const approvalRow = await db.query.adOperationApprovals.findFirst({
    where: and(eq(adOperationApprovals.jobId, jobId), eq(adOperationApprovals.status, "APROVADA")),
  });
  const approval: ApprovalRow | null = approvalRow
    ? {
        id: approvalRow.id,
        jobId: approvalRow.jobId,
        operation: approvalRow.operation,
        status: approvalRow.status,
        artifactHash: approvalRow.artifactHash,
        scope: approvalRow.scope as Record<string, unknown> | null,
        environment: approvalRow.environment,
        validUntil: approvalRow.validUntil,
        revokedAt: approvalRow.revokedAt,
      }
    : null;

  const expectedHash = ((job.payload as { artifactHash?: string } | null)?.artifactHash ?? null);
  const check = jobExecutable(
    { id: job.id, status: job.status, kind: job.kind, attempts: job.attempts, maxAttempts: job.maxAttempts, leaseUntil: job.leaseUntil, deadLetter: job.deadLetter },
    approval,
    new Date(),
    expectedHash
  );
  if (!check.ok) {
    return redirect(`erro=${encodeURIComponent(`Execução bloqueada: ${check.reason} — aprovação humana é condição técnica.`)}`);
  }
  if (!EXECUTABLE_KINDS.has(job.kind)) {
    return redirect(`erro=${encodeURIComponent(`Kind "${job.kind}" sem executor implementado — revisão necessária.`)}`);
  }

  // claim transacional com lease (guarda atômica: só vence quem encontra
  // APROVADA sem lease vigente — dois executores nunca passam juntos)
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + 5 * 60 * 1000);
  const claimed = await db
    .update(adJobs)
    .set({ status: "EXECUTANDO", leaseUntil, attempts: job.attempts + 1, updatedAt: now })
    .where(
      and(
        eq(adJobs.id, jobId),
        eq(adJobs.status, "APROVADA"),
        or(isNull(adJobs.leaseUntil), lte(adJobs.leaseUntil, now)) as never
      )
    )
    .returning({ id: adJobs.id });

  if (claimed.length === 0) {
    return redirect(`erro=${encodeURIComponent("Claim concorrente: outro executor venceu.")}`);
  }

  // execução determinística (kind aprovado): gerar PDF a partir do rascunho congelado
  let finalStatus = "CONCLUIDA";
  let lastError: string | null = null;
  try {
    if (job.kind === "gerar_pdf_comprovante") {
      const draftId = ((job.payload as { draftId?: string } | null)?.draftId ?? null);
      if (!draftId) throw new Error("payload.draftId ausente");
      const draft = await db.query.reportDrafts.findFirst({ where: eq(reportDrafts.id, draftId) });
      if (!draft) throw new Error("rascunho não encontrado");
      if (!draft.frozen) throw new Error("rascunho não congelado — congelar antes de gerar");
      // PDF gerado pelo builder puro (lib/comercial/janela2/pdf) — o
      // artefato é gravado no workspace DEV/10-MODELOS pelo operador;
      // aqui o job registra a conclusão supervisionada.
    }

    // PRT 020 ADENDO 012 — AGENDA SUPERVISIONADA (kinds da Fase A).
    if (job.kind === "aplicar_agendamento" || job.kind === "encerrar_campanha") {
      const payload = job.payload as {
        campaignId?: string;
        scopeHash?: string;
        scheduledFor?: string;
      } | null;
      const campaignId = payload?.campaignId ?? null;
      if (!campaignId) throw new Error("payload.campaignId ausente");

      // 1) HORÁRIO: executa somente quando devido (sem antecipação).
      const scheduledFor = payload?.scheduledFor ? new Date(payload.scheduledFor) : null;
      if (scheduledFor && scheduledFor.getTime() > Date.now()) {
        finalStatus = "APROVADA";
        throw new Error("ainda_nao_devido");
      }

      // 2) REVALIDAÇÃO DO ESCOPO (A12-T09): drift invalida a execução.
      const scope = await buildCurrentScope(db, campaignId);
      if (!scope) throw new Error("escopo_indisponivel");
      if (payload?.scopeHash && payload.scopeHash !== scope.hash) {
        finalStatus = "REVISAO_NECESSARIA";
        throw new Error("escopo_alterado_desde_aprovacao");
      }

      const campaign = await db.query.adCampaigns.findFirst({
        where: eq(adCampaigns.id, campaignId),
      });
      if (!campaign) throw new Error("campanha_nao_encontrada");

      const now = new Date();
      if (job.kind === "aplicar_agendamento") {
        // Ativação no horário: apenas muda o status — a janela de exibição
        // já foi gravada no agendamento (sem ampliar vigência).
        if (campaign.status !== "agendada") {
          throw new Error(`status_inesperado:${campaign.status}`);
        }
        await db.update(adCampaigns)
          .set({ status: "ativa", scheduleJobId: null })
          .where(eq(adCampaigns.id, campaignId));
      } else {
        // Encerramento programado: fim exclusivo — sem retrodatação.
        if (campaign.status !== "agendada" && campaign.status !== "ativa") {
          throw new Error(`status_inesperado:${campaign.status}`);
        }
        await db.update(adCampaigns)
          .set({ status: "encerrada", isActive: false, closedAt: now, scheduleJobId: null })
          .where(eq(adCampaigns.id, campaignId));
      }

      // Marca a trilha do agendamento como executada (rastreável).
      if (approval?.id) {
        await db.update(adScheduleTrail)
          .set({ executedAt: now })
          .where(
            and(
              eq(adScheduleTrail.approvalId, approval.id),
              isNull(adScheduleTrail.executedAt)
            )
          );
      }
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : "erro_desconhecido";
    // "ainda_nao_devido" não é falha: job volta a APROVADA e aguarda.
    if (message === "ainda_nao_devido") {
      finalStatus = "APROVADA";
    } else if (finalStatus !== "REVISAO_NECESSARIA") {
      finalStatus = "FALHA";
    }
    lastError = message;
  }

  await db
    .update(adJobs)
    .set({ status: finalStatus, leaseUntil: null, lastError, updatedAt: new Date() })
    .where(eq(adJobs.id, jobId));

  await writeAuditEvent({
    actorUserId: session.userId,
    actorRole: session.role,
    resource: "job",
    resourceId: jobId,
    action: `executar:${job.kind}:${finalStatus}`,
    origin: "web",
  });

  return redirect(`ok=${encodeURIComponent(`Job ${finalStatus}${lastError ? ` — ${lastError}` : ""} (execução supervisionada por ${session.role}).`)}`);
}
