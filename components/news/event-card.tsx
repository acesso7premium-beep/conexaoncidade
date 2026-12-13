"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatDatePtBR } from "@/lib/format";
import { trackEvent } from "@/lib/analytics/track";
import type { EventSummary } from "@/lib/types/content";

/**
 * Card de evento — markup real da /agenda, extraído para reuso na busca
 * universal (Fase 3), /perto (Fase 5) e futuros carrosséis (Fase 4).
 * Clique no link externo registra event_click (Fase 7).
 */
export function EventCard({ event }: { event: EventSummary }) {
  return (
    <article className="flex flex-col rounded-xl border border-line bg-background p-5 shadow-card transition-shadow hover:shadow-card-hover">
      <div className="flex flex-wrap gap-1.5">
        {event.category && (
          <Badge variant="category" size="sm">
            {event.category.name}
          </Badge>
        )}
        {event.city && <Badge variant="neutral" size="sm">{event.city.name}</Badge>}
      </div>
      <h2 className="mt-2 font-editorial text-lg font-bold leading-snug text-ink">
        {event.name}
      </h2>
      <p className="mt-1 text-xs font-bold tabular-nums text-primary-dark">
        <time dateTime={event.date}>
          {formatDatePtBR(event.date)}
          {event.timeStart && ` às ${event.timeStart}`}
        </time>
      </p>
      {event.description && (
        <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{event.description}</p>
      )}
      <dl className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-ink-soft">
        {event.local && (
          <div className="flex gap-2">
            <dt className="font-semibold">Local:</dt>
            <dd>{event.local}</dd>
          </div>
        )}
        {event.price && (
          <div className="flex gap-2">
            <dt className="font-semibold">Preço:</dt>
            <dd>{event.price}</dd>
          </div>
        )}
      </dl>
      {event.url && (
        <Link
          href={event.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackEvent("event_click", { payload: { eventId: event.id } })
          }
          className="mt-3 text-xs font-bold text-primary-dark hover:underline"
        >
          Mais informações ↗
        </Link>
      )}
    </article>
  );
}
