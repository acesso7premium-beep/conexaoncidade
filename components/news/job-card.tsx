import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatDatePtBR } from "@/lib/format";
import type { JobSummary } from "@/lib/data/directory";

/**
 * Card de vaga de emprego — usado na busca universal (Fase 3).
 */
export function JobCard({ job }: { job: JobSummary }) {
  return (
    <article className="flex flex-col rounded-xl border border-line bg-background p-4 shadow-card transition-shadow hover:shadow-card-hover">
      <div className="flex flex-wrap gap-1.5">
        {job.city && <Badge variant="neutral" size="sm">{job.city.name}</Badge>}
        {job.type && <Badge variant="category" size="sm">{job.type}</Badge>}
        {job.modality && <Badge variant="neutral" size="sm">{job.modality}</Badge>}
      </div>
      <h2 className="mt-2 font-editorial text-base font-bold leading-snug text-ink">
        {job.cargo}
      </h2>
      <p className="mt-0.5 text-sm font-semibold text-ink-soft">{job.empresa}</p>
      {job.description && (
        <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{job.description}</p>
      )}
      <dl className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-ink-soft">
        {job.salary && (
          <div className="flex gap-2">
            <dt className="font-semibold">Salário:</dt>
            <dd>{job.salary}</dd>
          </div>
        )}
        {job.deadline && (
          <div className="flex gap-2">
            <dt className="font-semibold">Prazo:</dt>
            <dd>{formatDatePtBR(job.deadline)}</dd>
          </div>
        )}
      </dl>
      {job.url && (
        <Link
          href={job.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 text-xs font-bold text-primary-dark hover:underline"
        >
          Ver vaga ↗
        </Link>
      )}
    </article>
  );
}
