import type { Metadata } from "next";
import { asc, desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adSlots } from "@/lib/db/schema/business";
import { adReservations, adSlotPrices, adProposals } from "@/lib/db/schema/comercial";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, SelectInput, TextInput } from "@/components/admin/field";
import { formatPrice } from "@/lib/comercial/service";

export const metadata: Metadata = { title: "Central Comercial — Visibility Engine" };
export const dynamic = "force-dynamic";

/**
 * PRT 019 — CENTRAL COMERCIAL ADMIN (FASE B).
 * Preços VERSIONADOS (cada registro é uma nova versão; price null = Sob consulta),
 * reservas com máquina de estados (CONFIRMADA exige ação humana) e propostas.
 * Nenhum preço inventado: tabela vazia ⇒ tudo "Sob consulta".
 */
export default async function ComercialPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; ok?: string }>;
}) {
  const { erro, ok } = await searchParams;
  const db = getDb();
  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;

  const [slots, prices, reservations, proposals] = await Promise.all([
    db.query.adSlots.findMany({ orderBy: [asc(adSlots.number), asc(adSlots.code)] }),
    db.query.adSlotPrices.findMany({ orderBy: [desc(adSlotPrices.validFrom)], limit: 100 }),
    db.query.adReservations.findMany({ orderBy: [desc(adReservations.createdAt)], limit: 50 }),
    db.query.adProposals.findMany({ orderBy: [desc(adProposals.createdAt)], limit: 50 }),
  ]);
  const slotById = new Map(slots.map((s) => [s.id, s]));

  const fmt = (d: Date | null) =>
    d ? d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="font-editorial text-2xl font-bold text-ink">Central Comercial</h1>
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

      {/* PREÇOS */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Preços (versões — valor vazio = Sob consulta)</h2>
        <form method="post" action="/api/v1/admin/ads/precos" className="mt-2 grid gap-3 md:grid-cols-6">
          <CsrfInput />
          <Field label="Espaço" htmlFor="p-slot">
            <SelectInput id="p-slot" name="slot_id" defaultValue={slots[0]?.id ?? ""}>
              {slots.map((s) => (
                <option key={s.id} value={s.id}>
                  {String(s.number ?? "??").padStart(2, "0")} · {s.code}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Período (dias)" htmlFor="p-dias">
            <TextInput id="p-dias" name="period_days" type="number" min={1} max={3660} defaultValue={30} />
          </Field>
          <Field
            label="Preço em centavos (vazio = sob consulta)"
            htmlFor="p-cents"
            hint="ex.: 49700 = R$ 497,00"
          >
            <TextInput id="p-cents" name="price_cents" type="number" min={0} placeholder="vazio = sob consulta" />
          </Field>
          <Field label="Válido até (vazio = sem prazo)" htmlFor="p-valido">
            <TextInput id="p-valido" name="valid_to" type="datetime-local" />
          </Field>
          <div className="flex items-end">
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary-dark"
            >
              Publicar versão
            </button>
          </div>
        </form>
        <ul className="mt-3 space-y-1 text-xs text-ink-soft">
          {prices.map((p) => {
            const slot = slotById.get(p.slotId);
            return (
              <li key={p.id} className="font-mono">
                {String(slot?.number ?? "??").padStart(2, "0")} {slot?.code ?? "—"} · {p.periodDays}d ·{" "}
                <b>{formatPrice(p.priceCents)}</b> · desde {fmt(p.validFrom)}
                {p.validTo ? ` até ${fmt(p.validTo)}` : ""}
              </li>
            );
          })}
          {prices.length === 0 && (
            <li className="text-ink-faint">
              Nenhum preço publicado — todos os espaços estão &ldquo;Sob consulta&rdquo;.
            </li>
          )}
        </ul>
      </section>

      {/* RESERVAS */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Reservas (confirmação humana obrigatória)</h2>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-faint">
          <span>
            {reservations.filter((r) => r.status === "SOLICITADA").length} solicitadas ·{" "}
            {reservations.filter((r) => r.status === "EM_ANALISE").length} em análise ·{" "}
            {reservations.filter((r) => r.status === "HOLD").length} em HOLD ·{" "}
            {reservations.filter((r) => r.status === "CONFIRMADA").length} confirmadas
          </span>
          <form method="post" action="/api/v1/admin/ads/reservas/expirar">
            <CsrfInput />
            <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 font-bold text-ink-soft hover:bg-surface">
              Expirar HOLDs vencidos
            </button>
          </form>
        </div>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
                <th className="px-3 py-2 font-bold">Espaço</th>
                <th className="px-3 py-2 font-bold">Solicitante</th>
                <th className="px-3 py-2 font-bold">Período</th>
                <th className="px-3 py-2 font-bold">Status</th>
                <th className="px-3 py-2 font-bold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {reservations.map((r) => {
                const slot = slotById.get(r.slotId);
                return (
                  <tr key={r.id} className="hover:bg-surface/60">
                    <td className="px-3 py-2 font-mono text-xs">
                      {String(slot?.number ?? "??").padStart(2, "0")} {slot?.code ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-xs text-ink">{r.orgName ?? "—"}</td>
                    <td className="px-3 py-2 text-xs text-ink-soft">
                      {fmt(r.periodStart)} → {fmt(r.periodEnd)}
                    </td>
                    <td className="px-3 py-2 text-xs font-bold text-ink">{r.status}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1.5">
                        {r.status === "SOLICITADA" && (
                          <form method="post" action={`/api/v1/admin/ads/reservas/${r.id}`}>
                            <CsrfInput />
                            <input type="hidden" name="action" value="em_analise" />
                            <button type="submit" className="rounded-md bg-info/15 px-2 py-1 text-[11px] font-bold text-info hover:bg-info/25">
                              Em análise
                            </button>
                          </form>
                        )}
                        {(r.status === "EM_ANALISE" || r.status === "HOLD") && (
                          <>
                            <form method="post" action={`/api/v1/admin/ads/reservas/${r.id}`}>
                              <CsrfInput />
                              <input type="hidden" name="action" value="confirmar" />
                              <button type="submit" className="rounded-md bg-success/15 px-2 py-1 text-[11px] font-bold text-success hover:bg-success/25">
                                Confirmar
                              </button>
                            </form>
                            <form method="post" action={`/api/v1/admin/ads/reservas/${r.id}`}>
                              <CsrfInput />
                              <input type="hidden" name="action" value="rejeitar" />
                              <button type="submit" className="rounded-md bg-danger/15 px-2 py-1 text-[11px] font-bold text-danger hover:bg-danger/25">
                                Rejeitar
                              </button>
                            </form>
                          </>
                        )}
                        {["SOLICITADA", "EM_ANALISE", "HOLD"].includes(r.status) && (
                          <form method="post" action={`/api/v1/admin/ads/reservas/${r.id}`}>
                            <CsrfInput />
                            <input type="hidden" name="action" value="cancelar" />
                            <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 text-[11px] font-bold text-ink-soft hover:bg-surface">
                              Cancelar
                            </button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {reservations.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-ink-faint">
                    Nenhuma reserva registrada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* PROPOSTAS */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Propostas (snapshot versionado — jornada com aceite explícito)</h2>
        <ul className="mt-2 space-y-2 text-xs text-ink-soft">
          {proposals.map((p) => {
            const snap = p.items as { itens?: unknown[] };
            return (
              <li key={p.id} className="rounded-lg border border-line bg-surface px-3 py-2">
                <p className="font-bold text-ink">
                  {p.origin} · {p.status} ·{" "}
                  <b>{p.totalCents === null ? "Sob consulta" : formatPrice(p.totalCents)}</b>
                </p>
                <p className="mt-1 font-mono text-[10px] text-ink-faint">
                  itens: {snap.itens?.length ?? 0} · criada {fmt(p.createdAt)} · válida até {fmt(p.validUntil)}
                  {p.acceptedAt ? ` · aceita ${fmt(p.acceptedAt)}` : ""}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {p.status === "solicitado" && (
                    <form method="post" action={`/api/v1/admin/ads/propostas/${p.id}`}>
                      <CsrfInput />
                      <input type="hidden" name="action" value="em_analise" />
                      <button type="submit" className="rounded-md bg-info/15 px-2 py-1 text-[11px] font-bold text-info hover:bg-info/25">Em análise</button>
                    </form>
                  )}
                  {p.status === "em_analise" && (
                    <>
                      <form method="post" action={`/api/v1/admin/ads/propostas/${p.id}`}>
                        <CsrfInput />
                        <input type="hidden" name="action" value="enviar" />
                        <button type="submit" className="rounded-md bg-success/15 px-2 py-1 text-[11px] font-bold text-success hover:bg-success/25">Enviar proposta</button>
                      </form>
                      <form method="post" action={`/api/v1/admin/ads/propostas/${p.id}`}>
                        <CsrfInput />
                        <input type="hidden" name="action" value="recusar" />
                        <button type="submit" className="rounded-md bg-danger/15 px-2 py-1 text-[11px] font-bold text-danger hover:bg-danger/25">Recusar</button>
                      </form>
                    </>
                  )}
                  {p.status === "enviado" && (
                    <>
                      <form method="post" action={`/api/v1/admin/ads/propostas/${p.id}`}>
                        <CsrfInput />
                        <input type="hidden" name="action" value="aceitar" />
                        <button type="submit" className="rounded-md bg-success/15 px-2 py-1 text-[11px] font-bold text-success hover:bg-success/25">Registrar aceite</button>
                      </form>
                      <form method="post" action={`/api/v1/admin/ads/propostas/${p.id}`}>
                        <CsrfInput />
                        <input type="hidden" name="action" value="recusar" />
                        <button type="submit" className="rounded-md bg-danger/15 px-2 py-1 text-[11px] font-bold text-danger hover:bg-danger/25">Recusar</button>
                      </form>
                      <form method="post" action={`/api/v1/admin/ads/propostas/${p.id}`}>
                        <CsrfInput />
                        <input type="hidden" name="action" value="expirar" />
                        <button type="submit" className="rounded-md bg-surface-strong px-2 py-1 text-[11px] font-bold text-ink-soft hover:bg-surface">Expirar</button>
                      </form>
                    </>
                  )}
                </div>
              </li>
            );
          })}
          {proposals.length === 0 && <li className="text-ink-faint">Nenhuma proposta ainda.</li>}
        </ul>
      </section>
    </div>
  );
}
