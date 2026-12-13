import { TriangleAlert } from "lucide-react";
import { formatDatePtBR } from "@/lib/format";
import type { ArticleCorrection } from "@/lib/data/article";

export interface CorrectionsBoxProps {
  corrections: ArticleCorrection[];
}

/**
 * CORREÇÕES (seção 36) — nota pública com texto anterior, corrigido,
 * motivo e data. Transparência obrigatória; jamais edição silenciosa.
 */
export function CorrectionsBox({ corrections }: CorrectionsBoxProps) {
  if (corrections.length === 0) return null;
  return (
    <section
      aria-labelledby="correcoes-titulo"
      className="rounded-xl border border-warning/50 bg-warning/10 p-4 md:p-5"
    >
      <h2
        id="correcoes-titulo"
        className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-warning"
      >
        <TriangleAlert className="size-4" aria-hidden />
        Correção
      </h2>
      <ul className="mt-3 space-y-3">
        {corrections.map((correction) => (
          <li key={correction.id} className="text-sm leading-relaxed text-ink">
            <p>
              <time className="font-semibold">
                {formatDatePtBR(correction.createdAt)} —{" "}
              </time>
              <s className="text-ink-faint">{correction.originalText}</s>
              <span aria-hidden> → </span>
              <strong>{correction.correctedText}</strong>
            </p>
            {correction.reason && (
              <p className="mt-0.5 text-xs text-ink-soft">Motivo: {correction.reason}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
