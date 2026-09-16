import Link from "next/link";
import { History } from "lucide-react";
import { FollowButton } from "@/components/ui/follow-button";
import { formatDatePtBR, formatTimePtBR } from "@/lib/format";

export interface TimelineItem {
  slug: string;
  title: string;
  publishedAt: string;
}

export interface TimelineSectionProps {
  topicName?: string | null;
  items: TimelineItem[];
}

/**
 * ENTENDA O ASSUNTO (seção 19) — linha do tempo do tema com as matérias
 * correspondentes + "Acompanhar assunto" (requer Conexão ID, seção 20).
 */
export function TimelineSection({ topicName, items }: TimelineSectionProps) {
  if (items.length === 0) return null;

  return (
    <section
      aria-labelledby="entenda-titulo"
      className="rounded-xl border border-line bg-surface p-4 md:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="entenda-titulo"
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary-dark"
          >
            <History className="size-4" aria-hidden />
            Entenda o assunto
          </h2>
          {topicName && (
            <p className="mt-1 font-editorial text-base font-bold text-ink">{topicName}</p>
          )}
        </div>
        <FollowButton label="Acompanhar assunto" />
      </div>
      <ol className="mt-3 space-y-0">
        {items.map((item) => (
          <li key={item.slug} className="relative border-l-2 border-line pl-4 pb-4 last:pb-0">
            <span
              aria-hidden
              className="absolute -left-[5px] top-1.5 size-2 rounded-full bg-primary"
            />
            <p className="text-xs font-bold tabular-nums text-primary-dark">
              <time dateTime={item.publishedAt}>
                {formatDatePtBR(item.publishedAt)} às {formatTimePtBR(item.publishedAt)}
              </time>
            </p>
            <Link
              href={`/noticia/${item.slug}`}
              className="mt-0.5 block text-sm font-semibold leading-snug text-ink hover:text-primary-dark hover:underline"
            >
              {item.title}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
