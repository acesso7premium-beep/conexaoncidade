"use client";

import { useState } from "react";

export interface MapSlot {
  number: number;
  code: string;
  name: string;
  pageType: string;
  sizes: { desktop: string; tablet: string; mobile: string } | null;
  status: string;
  active: boolean;
}

interface Props {
  slots: MapSlot[];
  groups: { pageType: string; label: string; order: number }[];
}

/**
 * PRT 020 C01 — seleção por número com teclado/foco; preview isolado
 * NÃO contabiliza impressão (nada aqui registra eventos).
 */
export default function MapaInterativo({ slots, groups }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const slot = slots.find((s) => s.number === selected) ?? null;

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        {groups
          .sort((a, b) => a.order - b.order)
          .map((g) => (
            <section key={g.pageType} aria-label={g.label} className="mb-5">
              <h2 className="border-b border-line pb-1 text-sm font-bold uppercase tracking-wide text-ink-soft">
                {g.label}
              </h2>
              <ul className="mt-2 flex flex-wrap gap-2" role="list">
                {slots
                  .filter((s) => s.pageType === g.pageType)
                  .map((s) => (
                    <li key={s.number}>
                      <button
                        type="button"
                        onClick={() => setSelected(s.number)}
                        aria-pressed={selected === s.number}
                        aria-label={`Espaço ${String(s.number).padStart(2, "0")} — ${s.name}${s.active ? "" : " (inativo)"}`}
                        className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                          selected === s.number
                            ? "border-primary bg-primary/10 text-ink"
                            : s.active
                              ? "border-line bg-surface text-ink hover:border-primary/50"
                              : "border-line bg-surface/50 text-ink-faint"
                        }`}
                      >
                        <span className="font-mono font-bold">{String(s.number).padStart(2, "0")}</span>
                        <span className="ml-1.5">{s.name}</span>
                        {!s.active && <span className="ml-1.5 rounded bg-surface-strong px-1 text-[10px] font-bold text-ink-faint">inativo</span>}
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
      </div>

      <aside
        aria-live="polite"
        className="h-fit rounded-xl border border-line bg-background p-4 shadow-card"
      >
        {slot ? (
          <>
            <h3 className="font-bold text-ink">
              {String(slot.number).padStart(2, "0")} · {slot.code}
            </h3>
            <p className="mt-1 text-sm text-ink-soft">{slot.name}</p>
            <dl className="mt-3 space-y-1.5 text-xs text-ink-soft">
              <div><dt className="inline font-bold text-ink">Superfície:</dt> <dd className="inline">{slot.pageType}</dd></div>
              {slot.sizes && (
                <>
                  <div><dt className="inline font-bold text-ink">Desktop:</dt> <dd className="inline">{slot.sizes.desktop}</dd></div>
                  <div><dt className="inline font-bold text-ink">Tablet:</dt> <dd className="inline">{slot.sizes.tablet}</dd></div>
                  <div><dt className="inline font-bold text-ink">Mobile:</dt> <dd className="inline">{slot.sizes.mobile}</dd></div>
                </>
              )}
              <div>
                <dt className="inline font-bold text-ink">Situação:</dt>{" "}
                <dd className="inline">{slot.active ? "disponível para comercialização" : "inativo (não comercializável)"}</dd>
              </div>
            </dl>
            {slot.active && (
              <a
                href={`/publicidade?espaco=${slot.number}`}
                className="mt-4 block rounded-lg bg-primary px-3 py-2 text-center text-sm font-bold text-white hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Solicitar orçamento
              </a>
            )}
            <p className="mt-2 text-[10px] text-ink-faint">
              Pré-visualização isolada — não registra impressões.
            </p>
          </>
        ) : (
          <p className="text-sm text-ink-faint">
            Selecione um espaço pelo número para ver posição, dimensões e situação.
          </p>
        )}
      </aside>
    </div>
  );
}
