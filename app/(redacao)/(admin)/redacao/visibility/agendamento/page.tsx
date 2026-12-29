import type { Metadata } from "next";
import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns } from "@/lib/db/schema/business";
import { CsrfInput } from "@/components/admin/csrf-input";
import {
  actionAllowed,
  computeCampaignPhase,
  type CampaignPhase,
} from "@/lib/comercial/janela2/agenda";
import {
  buildCurrentScope,
  fetchSlotOccupancy,
  listDueScheduleJobs,
} from "@/lib/comercial/janela2/agenda-routes";
import { slotConflictSummary } from "@/lib/comercial/janela2/agenda";

export const metadata: Metadata = { title: "Agendamento Publicitário — Visibility Engine" };
export const dynamic = "force-dynamic";

const TZ = "America/Sao_Paulo";

const PHASE_LABEL: Record<CampaignPhase, string> = {
  CORTESIA: "Cortesia",
  CONTRATUAL: "Contratual",
  HISTORICA: "Histórica",
  FORA_DE_JANELA: "Fora da janela",
  SEM_VIGENCIA: "Sem vigência",
};

const PHASE_CLASS: Record<CampaignPhase, string> = {
  CORTESIA: "bg-amber-500/15 text-amber-700",
  CONTRATUAL: "bg-success/15 text-success",
  HISTORICA: "bg-ink-faint/15 text-ink-soft",
  FORA_DE_JANELA: "bg-sky-500/15 text-sky-700",
  SEM_VIGENCIA: "bg-ink-faint/15 text-ink-soft",
};

const STATUS_CLASS: Record<string, string> = {
  rascunho: "text-ink-soft",
  agendada: "text-sky-700",
  ativa: "text-success",
  restaurada: "text-success",
  pausada: "text-amber-700",
  encerrada: "text-ink-soft",
  cancelada: "text-danger",
  arquivada: "text-ink-soft",
};

function fmtDateTime(d: Date | null): string {
  if (!d) return "—";
  return d.toLocaleString("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDay(d: Date | null): string {
  if (!d) return "—";
  return d.toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" });
}

/**
 * PRT 020 ADENDO 012 — FASE A: CENTRAL DE AGENDAMENTO.
 * Calendário mensal (America/Sao_Paulo), lista com fase cortesia/
 * contratual/histórica e controles reais: Publicar agora, Agendar,
 * Pausar, Retomar, Cancelar agendamento e Encerrar. Cada confirmação
 * leva o hash do snapshot exibido — alteração posterior bloqueia
 * (motivo concreto na mensagem). Execução de agenda = supervisionada.
 */
export default async function AgendamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; ok?: string }>;
}) {
  const { erro, ok } = await searchParams;
  const db = getDb();
  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;

  const now = new Date();
  const campaigns = await db.query.adCampaigns.findMany({
    orderBy: [desc(adCampaigns.createdAt)],
    limit: 80,
  });

  const rows = campaigns.map((c) => {
    const phase = computeCampaignPhase({
      now,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      displayStartsAt: c.displayStartsAt,
    });
    const windowEnd = c.displayStartsAt != null ? c.displayEndsAt : c.endsAt;
    const allowed = {
      publicar_agora: actionAllowed(c.status, "publicar_agora", { windowEnd, now }),
      agendar: actionAllowed(c.status, "agendar", { windowEnd, now }),
      pausar: actionAllowed(c.status, "pausar", { windowEnd, now }),
      retomar: actionAllowed(c.status, "retomar", { windowEnd, now }),
      cancelar_agendamento: actionAllowed(c.status, "cancelar_agendamento", { windowEnd, now }),
      encerrar: actionAllowed(c.status, "encerrar", { windowEnd, now }),
    };
    return { campaign: c, phase, allowed };
  });

  // Snapshot/hash e conflitos SOMENTE para campanhas com ação disponível.
  const actionable = rows.filter(
    (r) => r.allowed.agendar.ok || r.allowed.publicar_agora.ok
  );
  const scopeByCampaign = new Map<string, { hash: string | null; conflictNote: string | null }>();
  await Promise.all(
    actionable.map(async (r) => {
      const c = r.campaign;
      const scope = await buildCurrentScope(db, c.id);
      const occupancy = await fetchSlotOccupancy(
        db,
        c.id,
        c.displayStartsAt,
        c.displayStartsAt != null ? c.displayEndsAt : c.endsAt
      );
      const summary = slotConflictSummary(occupancy);
      const conflictNote =
        summary.items.find((i) => i.state === "conflito")?.detail ??
        summary.items.find((i) => i.state === "sob_consulta")?.detail ??
        null;
      scopeByCampaign.set(c.id, { hash: scope?.hash ?? null, conflictNote });
    })
  );

  const dueJobs = await listDueScheduleJobs(db, now);

  // CALENDÁRIO DO MÊS (America/Sao_Paulo)
  const nowBrt = new Date(now.toLocaleString("en-US", { timeZone: TZ }));
  const year = nowBrt.getFullYear();
  const month = nowBrt.getMonth();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const campaignsByDay = new Map<number, Array<{ name: string; phase: CampaignPhase }>>();
  for (const r of rows) {
    const c = r.campaign;
    const start = c.displayStartsAt ?? c.startsAt;
    const end = c.displayStartsAt != null ? c.displayEndsAt : c.endsAt;
    if (!start && !end) continue;
    const from = start ? start.getTime() : Number.MIN_SAFE_INTEGER;
    const to = end ? end.getTime() : Number.MAX_SAFE_INTEGER;
    for (let day = 1; day <= daysInMonth; day++) {
      const dayStartUtc = Date.UTC(year, month, day) + 3 * 60 * 60 * 1000; // BRT→UTC
      const dayEndUtc = dayStartUtc + 24 * 60 * 60 * 1000;
      if (from < dayEndUtc && dayStartUtc < to) {
        const list = campaignsByDay.get(day) ?? [];
        if (list.length < 3) list.push({ name: c.name, phase: r.phase });
        campaignsByDay.set(day, list);
      }
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div className="flex items-center justify-between">
        <h1 className="font-editorial text-2xl font-bold text-ink">
          Central de Agendamento Publicitário
        </h1>
        <Link
          href="/redacao/visibility/publicidade-controle"
          className="text-sm font-semibold text-primary hover:underline"
        >
          ← Central de Controle
        </Link>
      </div>
      <p className="text-xs text-ink-soft">
        Horários exibidos em America/Sao_Paulo (UTC no armazenamento). Agendamento autorizado =
        autorização do snapshot (peças/hashes, período, posições, destino) — execução no horário
        SEM nova confirmação apenas com escopo íntegro e gates não revogados.
      </p>

      {erro && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">
          {erro}
        </p>
      )}
      {ok && (
        <p role="status" className="rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
          {ok}
        </p>
      )}

      {/* CALENDÁRIO */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">
          {new Date(now.toLocaleString("en-US", { timeZone: TZ })).toLocaleDateString("pt-BR", {
            month: "long",
            year: "numeric",
          })}
        </h2>
        <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
          {["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map((d) => (
            <div key={d} className="font-bold uppercase text-ink-faint">{d}</div>
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const items = campaignsByDay.get(day) ?? [];
            return (
              <div
                key={day}
                className={`min-h-[52px] rounded-md border border-line p-1 ${
                  items.length > 0 ? "bg-surface" : "bg-background"
                }`}
              >
                <div className="font-bold text-ink">{day}</div>
                {items.map((it, idx) => (
                  <div
                    key={idx}
                    className={`mt-0.5 truncate rounded px-1 text-[10px] font-semibold ${PHASE_CLASS[it.phase]}`}
                    title={`${it.name} (${PHASE_LABEL[it.phase]})`}
                  >
                    {it.name.slice(0, 18)}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </section>

      {/* JOBS DEVIDOS (execução supervisionada) */}
      {dueJobs.length > 0 && (
        <section className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
          <h2 className="font-bold text-ink">
            Agenda devida — {dueJobs.length} job(s) aguardando execução supervisionada
          </h2>
          <ul className="mt-2 space-y-2">
            {dueJobs.map((j) => (
              <li key={j.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-background px-3 py-2 text-sm">
                <span className="text-ink">
                  <span className="font-bold">{j.kind}</span> ·{" "}
                  {(j.payload as { campaignId?: string } | null)?.campaignId?.slice(0, 8)}… · devido{" "}
                  {fmtDateTime(new Date(((j.payload as { scheduledFor?: string } | null)?.scheduledFor ?? "")))}
                </span>
                <form method="post" action="/api/v1/admin/ads/jobs/executar">
                  <CsrfInput />
                  <input type="hidden" name="job_id" value={j.id} />
                  <button type="submit" className="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-dark">
                    Executar agora
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* LISTA DE CAMPANHAS */}
      <section className="space-y-3">
        <h2 className="font-bold text-ink">Campanhas</h2>
        {rows.length === 0 && <p className="text-sm text-ink-soft">Nenhuma campanha cadastrada.</p>}
        {rows.map(({ campaign: c, phase, allowed }) => {
          const scope = scopeByCampaign.get(c.id);
          return (
            <div key={c.id} className="rounded-xl border border-line bg-background p-4 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-ink">{c.name}</p>
                  <p className="text-xs text-ink-soft">
                    status: <span className={`font-semibold ${STATUS_CLASS[c.status] ?? ""}`}>{c.status}</span>{" "}
                    · fase: <span className={`rounded px-1.5 py-0.5 font-semibold ${PHASE_CLASS[phase]}`}>{PHASE_LABEL[phase]}</span>
                  </p>
                  <p className="text-xs text-ink-soft">
                    exibição: {fmtDateTime(c.displayStartsAt)} → {fmtDateTime(c.displayEndsAt)} · contrato: {fmtDay(c.startsAt)} → {fmtDay(c.endsAt)}
                  </p>
                  {scope?.conflictNote && (
                    <p className="mt-1 text-xs font-semibold text-amber-700">⚠ {scope.conflictNote}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {allowed.publicar_agora.ok && (
                    <form method="post" action={`/api/v1/admin/ads/campanhas/${c.id}/agenda`}>
                      <CsrfInput />
                      <input type="hidden" name="action" value="publicar_agora" />
                      <input type="hidden" name="scope_hash" value={scope?.hash ?? ""} />
                      <button type="submit" className="rounded-md bg-success px-3 py-1.5 text-xs font-bold text-white hover:brightness-95">
                        Publicar agora
                      </button>
                    </form>
                  )}
                  {allowed.pausar.ok && (
                    <form method="post" action={`/api/v1/admin/ads/campanhas/${c.id}/agenda`}>
                      <CsrfInput />
                      <input type="hidden" name="action" value="pausar" />
                      <button type="submit" className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:brightness-95">
                        Pausar
                      </button>
                    </form>
                  )}
                  {allowed.retomar.ok && (
                    <form method="post" action={`/api/v1/admin/ads/campanhas/${c.id}/agenda`}>
                      <CsrfInput />
                      <input type="hidden" name="action" value="retomar" />
                      <button type="submit" className="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-dark">
                        Retomar
                      </button>
                    </form>
                  )}
                  {allowed.cancelar_agendamento.ok && (
                    <form method="post" action={`/api/v1/admin/ads/campanhas/${c.id}/agenda`}>
                      <CsrfInput />
                      <input type="hidden" name="action" value="cancelar_agendamento" />
                      <button type="submit" className="rounded-md bg-ink-soft px-3 py-1.5 text-xs font-bold text-white hover:brightness-95">
                        Cancelar agendamento
                      </button>
                    </form>
                  )}
                  {allowed.encerrar.ok && (
                    <form method="post" action={`/api/v1/admin/ads/campanhas/${c.id}/agenda`}>
                      <CsrfInput />
                      <input type="hidden" name="action" value="encerrar" />
                      <button type="submit" className="rounded-md bg-danger px-3 py-1.5 text-xs font-bold text-white hover:brightness-95">
                        Encerrar
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {allowed.agendar.ok && (
                <form
                  method="post"
                  action={`/api/v1/admin/ads/campanhas/${c.id}/agenda`}
                  className="mt-3 grid gap-2 rounded-lg border border-line bg-surface p-3 sm:grid-cols-[1fr_1fr_auto]"
                >
                  <CsrfInput />
                  <input type="hidden" name="action" value="agendar" />
                  <input type="hidden" name="scope_hash" value={scope?.hash ?? ""} />
                  <label className="text-xs font-semibold text-ink">
                    Início (America/Sao_Paulo)
                    <input
                      type="datetime-local"
                      name="display_starts_at"
                      required
                      className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink"
                    />
                  </label>
                  <label className="text-xs font-semibold text-ink">
                    Fim (opcional — America/Sao_Paulo)
                    <input
                      type="datetime-local"
                      name="display_ends_at"
                      className="mt-1 w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm text-ink"
                    />
                  </label>
                  <div className="flex items-end">
                    <button type="submit" className="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-dark">
                      Agendar
                    </button>
                  </div>
                  <p className="text-[11px] text-ink-soft sm:col-span-3">
                    Revisão: o hash do escopo atual ({scope?.hash?.slice(0, 12) ?? "indisponível"}…) é
                    enviado junto — qualquer alteração de peças/slots/links/periodo após esta tela
                    bloqueia a confirmação. Capacidade sem configuração = sob consulta (registrada,
                    não bloqueia).
                  </p>
                </form>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
