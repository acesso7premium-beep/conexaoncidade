import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adCampaigns } from "@/lib/db/schema/business";
import { adImportLotes } from "@/lib/db/schema/comercial";
import { CsrfInput } from "@/components/admin/csrf-input";

export const metadata: Metadata = { title: "Ingestão Inteligente — Visibility Engine" };
export const dynamic = "force-dynamic";

const KIND_LABEL: Record<string, string> = {
  exato: "Exato",
  proporcional: "Proporcional",
  letterbox: "Letterbox",
  crop_sob_revisao: "Crop sob revisão",
  incompativel_agencia: "Incompatível (agência)",
  incompativel: "Incompatível",
};

const KIND_CLASS: Record<string, string> = {
  exato: "text-success",
  proporcional: "text-success",
  letterbox: "text-amber-700",
  crop_sob_revisao: "text-danger",
  incompativel_agencia: "text-danger",
  incompativel: "text-danger",
};

interface LoteReport {
  cobertura?: { totalFiles?: number; compatible?: number; reviewExceptions?: number };
  dedup?: { sha256: string; names: string[] }[];
  classificacoes?: Array<{
    file: string;
    slotNumber: number;
    device: string;
    kind: string;
    confidence: number;
    justification: string;
    width: number;
    height: number;
  }>;
  propostas?: Array<{
    file: string;
    sha256: string;
    best: {
      slotNumber: number;
      slotCode: string;
      device: string;
      kind: string;
      confidence: number;
      justification: string;
      width: number;
      height: number;
    } | null;
    requiresHuman: boolean;
    humanReason: string | null;
    capacityNote: string | null;
  }>;
  previews?: Array<{
    origemSha256: string;
    origemNome: string;
    origemAnimated: boolean;
    gerados: Array<{
      label: string;
      width: number;
      height: number;
      sha256: string;
      fileName: string;
      videoPoster: boolean;
      animationDropped: boolean;
      note: string;
    }>;
  }>;
}

/**
 * PRT 020 ADENDO 012 — FASE B: INGESTÃO INTELIGENTE.
 * Upload em lote (ZIP seguro, MIME real, zip-bomb, dedup), classificação
 * por razão racional com confiança/justificativa, propostas de alocação
 * SEM vínculo automático e previews rotulados (nunca contam como
 * comercial). Originais e previews são PRIVADOS (servidos só pela rota
 * protegida do lote).
 */
export default async function IngestaoPage({
  searchParams,
}: {
  searchParams: Promise<{ lote?: string; erro?: string; ok?: string }>;
}) {
  const { lote: loteId, erro, ok } = await searchParams;
  const db = getDb();
  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;

  const [campanhas, lotes, loteSel] = await Promise.all([
    db.query.adCampaigns.findMany({ orderBy: [desc(adCampaigns.createdAt)], limit: 100, columns: { id: true, name: true } }),
    db.query.adImportLotes.findMany({ orderBy: [desc(adImportLotes.createdAt)], limit: 20, columns: { id: true, status: true, createdAt: true } }),
    loteId ? db.query.adImportLotes.findFirst({ where: eq(adImportLotes.id, loteId) }) : Promise.resolve(null),
  ]);

  const report = (loteSel?.report ?? {}) as LoteReport;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div className="flex items-center justify-between">
        <h1 className="font-editorial text-2xl font-bold text-ink">Ingestão Inteligente de Peças</h1>
        <Link href="/redacao/visibility/publicidade-controle" className="text-sm font-semibold text-primary hover:underline">
          ← Central de Controle
        </Link>
      </div>
      <p className="text-xs text-ink-soft">
        Extensão NÃO basta: MIME real (magic bytes), dimensões por inteiros, animação, limites,
        zip-bomb, dedup por SHA-256. Classificação por razão racional com confiança e justificativa.
        Previews são ROTULADOS e nunca contam como comercial; originais ficam PRIVADOS.
        490×150 ≠ 480×150 — nº 24 segue bloqueado sem a agência.
      </p>

      {erro && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">{erro}</p>}
      {ok && <p role="status" className="rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">{ok}</p>}

      {/* UPLOAD */}
      <section className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Novo lote (imagens, GIF, WebP, MP4/WebM ou ZIP)</h2>
        <form method="post" action="/api/v1/admin/ads/automacao/lotes" encType="multipart/form-data" className="mt-3 space-y-3">
          <CsrfInput />
          <label className="block text-xs font-semibold text-ink">
            Campanha (identificação por seleção — nunca inferida de nomes)
            <select name="campaign_id" required className="mt-1 w-full max-w-md rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink">
              <option value="">— selecionar —</option>
              {campanhas.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-ink">
            Arquivos (máx. 200; 15 MB por arquivo; ZIP com até 250 MB descompactados)
            <input type="file" name="files" multiple accept=".png,.jpg,.jpeg,.gif,.webp,.mp4,.webm,.zip" className="mt-1 w-full text-sm text-ink" />
          </label>
          <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-dark">
            Analisar lote
          </button>
        </form>
      </section>

      {/* LOTES */}
      <section className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <div className="rounded-xl border border-line bg-background p-4 shadow-card">
          <h2 className="font-bold text-ink">Lotes recentes</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {lotes.length === 0 && <li className="text-ink-soft">Nenhum lote.</li>}
            {lotes.map((l) => (
              <li key={l.id}>
                <Link
                  href={`/redacao/visibility/ingestao?lote=${l.id}`}
                  className={`block rounded-md px-2 py-1.5 hover:bg-surface ${loteId === l.id ? "bg-surface font-bold text-primary" : "text-ink"}`}
                >
                  {l.status} · {l.id.slice(0, 8)} · {l.createdAt.toLocaleDateString("pt-BR")}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* DETALHE */}
        <div className="space-y-4">
          {!loteSel && (
            <div className="rounded-xl border border-line bg-background p-6 text-sm text-ink-soft shadow-card">
              Selecione um lote para ver classificação, propostas de alocação e previews.
            </div>
          )}

          {loteSel && (
            <>
              <div className="rounded-xl border border-line bg-background p-4 shadow-card">
                <h2 className="font-bold text-ink">
                  Lote {loteSel.id} <span className="text-sm font-normal text-ink-soft">({loteSel.status})</span>
                </h2>
                <p className="mt-1 text-xs text-ink-soft">
                  {report.cobertura?.totalFiles ?? 0} arquivo(s) · {report.cobertura?.compatible ?? 0} compatível(is) ·{" "}
                  {(report.dedup ?? []).length} duplicata(s) detectada(s) por SHA-256
                </p>
              </div>

              {(report.dedup ?? []).length > 0 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
                  <h3 className="text-sm font-bold text-ink">Duplicatas (mantidas uma vez)</h3>
                  <ul className="mt-1 text-xs text-ink-soft">
                    {report.dedup!.map((d) => (
                      <li key={d.sha256}>{d.sha256.slice(0, 12)}… → {d.names.join(", ")}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-xl border border-line bg-background p-4 shadow-card">
                <h2 className="font-bold text-ink">Propostas de alocação (sugestão — sem vínculo)</h2>
                {(report.propostas ?? []).length === 0 && <p className="mt-1 text-sm text-ink-soft">Sem propostas.</p>}
                <ul className="mt-2 space-y-2">
                  {(report.propostas ?? []).map((p) => (
                    <li key={`${p.file}:${p.sha256.slice(0, 8)}`} className="rounded-lg border border-line bg-surface p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-ink">{p.file}</span>
                        {p.best ? (
                          <span className={`font-bold ${KIND_CLASS[p.best.kind] ?? ""}`}>
                            {KIND_LABEL[p.best.kind] ?? p.best.kind} · confiança {(p.best.confidence * 100).toFixed(0)}% · nº {p.best.slotNumber} ({p.best.device} {p.best.width}×{p.best.height})
                          </span>
                        ) : (
                          <span className="font-bold text-danger">Sem formato compatível</span>
                        )}
                      </div>
                      {p.best && <p className="mt-1 text-xs text-ink-soft">{p.best.justification}</p>}
                      {p.requiresHuman && p.humanReason && (
                        <p className="mt-1 text-xs font-semibold text-danger">⚠ {p.humanReason}</p>
                      )}
                      {p.capacityNote && <p className="mt-1 text-xs font-semibold text-amber-700">{p.capacityNote}</p>}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-line bg-background p-4 shadow-card">
                <h2 className="font-bold text-ink">Previews (rotulados — não contam como comercial)</h2>
                {(report.previews ?? []).length === 0 && <p className="mt-1 text-sm text-ink-soft">Sem previews neste lote.</p>}
                <div className="mt-2 space-y-4">
                  {(report.previews ?? []).map((pv) => (
                    <div key={`${pv.origemSha256}:${pv.origemNome}`} className="rounded-lg border border-line bg-surface p-3">
                      <p className="text-sm font-bold text-ink">
                        {pv.origemNome} <span className="font-normal text-ink-soft">(origem {pv.origemSha256.slice(0, 12)}…{pv.origemAnimated ? " · animado" : ""})</span>
                      </p>
                      <div className="mt-2 flex flex-wrap items-start gap-3">
                        {pv.gerados.map((g) => (
                          <figure key={g.fileName} className="text-center">
                            <div className="flex items-center justify-center rounded border border-line bg-white p-2" style={{ width: 240, height: 120 }}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/v1/admin/ads/automacao/lotes/${loteSel.id}/arquivo?tipo=preview&nome=${encodeURIComponent(g.fileName)}`}
                                alt={`PREVIEW ${g.label} ${g.width}×${g.height} — não é veiculação comercial`}
                                className="max-h-full max-w-full object-contain"
                                loading="lazy"
                              />
                            </div>
                            <figcaption className="mt-1 text-[11px] text-ink-soft">
                              PREVIEW {g.label} {g.width}×{g.height}
                              {g.videoPoster ? " · poster de vídeo" : ""}
                              {g.animationDropped ? " · estático (animação só no original)" : ""}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                      <p className="mt-1 text-[11px] text-ink-soft">{pv.gerados[0]?.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
