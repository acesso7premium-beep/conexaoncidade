import { ListChecks } from "lucide-react";

export interface ResumoBoxProps {
  points: string[];
}

/**
 * EM RESUMO (seção 16) — 3 a 5 pontos factuais armazenados separadamente
 * no banco; nunca substitui o conteúdo integral da matéria.
 */
export function ResumoBox({ points }: ResumoBoxProps) {
  if (points.length === 0) return null;
  return (
    <section
      aria-labelledby="em-resumo-titulo"
      className="rounded-xl border-l-4 border-primary bg-primary-soft p-4 md:p-5"
    >
      <h2
        id="em-resumo-titulo"
        className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary-darker"
      >
        <ListChecks className="size-4" aria-hidden />
        Em resumo
      </h2>
      <ul className="mt-3 space-y-2">
        {points.map((point, index) => (
          <li key={index} className="flex items-start gap-2 text-sm leading-relaxed text-ink">
            <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
            {point}
          </li>
        ))}
      </ul>
    </section>
  );
}
