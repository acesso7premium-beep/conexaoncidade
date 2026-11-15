import Link from "next/link";
import { MapPin } from "lucide-react";
import { getEvents } from "@/lib/data/directory";
import { SectionHeading } from "@/components/ui/section-heading";
import { Badge } from "@/components/ui/badge";

const MONTHS = [
  "jan", "fev", "mar", "abr", "mai", "jun",
  "jul", "ago", "set", "out", "nov", "dez",
];

/**
 * EVENTOS EM COTIA (Fase 4) — carrossel horizontal com swipe (scroll-snap),
 * dados reais da agenda (`getEvents`, mesmos da página /agenda).
 * Card: data, imagem (quando houver), nome, categoria e local.
 * Sem eventos futuros, a seção não renderiza (nunca mostra vazio inventado).
 */
export async function EventosCarrossel() {
  const events = await getEvents();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const upcoming = events.filter((event) => event.date >= today).slice(0, 8);
  if (upcoming.length === 0) return null;

  return (
    <section aria-labelledby="eventos-home-titulo">
      <SectionHeading
        id="eventos-home-titulo"
        eyebrow="Agenda da cidade"
        title="Eventos em Cotia"
        link={{ href: "/agenda", label: "Ver agenda completa" }}
      />
      <div className="scroll-x -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
        {upcoming.map((event) => {
          const [, m, d] = event.date.split("-").map(Number);
          const day = Number.isFinite(d) ? d : "";
          const month = MONTHS[(m ?? 0) - 1] ?? "";
          return (
            <article
              key={event.id}
              className="flex w-60 shrink-0 snap-start flex-col overflow-hidden rounded-xl border border-line bg-background transition-shadow hover:shadow-card-hover"
            >
              {event.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- imagem externa do evento
                <img
                  src={event.imageUrl}
                  alt=""
                  loading="lazy"
                  className="h-24 w-full object-cover"
                />
              )}
              <div className="flex flex-1 flex-col p-3">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="flex w-11 shrink-0 flex-col items-center rounded-lg bg-primary-soft px-1 py-1.5 text-black"
                  >
                    <span className="text-base font-extrabold leading-none">{day}</span>
                    <span className="mt-0.5 text-[9px] font-bold uppercase leading-none">
                      {month}
                    </span>
                  </span>
                  <div className="flex min-w-0 flex-wrap gap-1">
                    {event.category && (
                      <Badge variant="category" size="sm">
                        {event.category.name}
                      </Badge>
                    )}
                  </div>
                </div>
                <h3 className="mt-2 line-clamp-2 text-sm font-bold leading-snug text-ink">
                  {event.url ? (
                    <Link
                      href={event.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      {event.name}
                    </Link>
                  ) : (
                    event.name
                  )}
                </h3>
                {event.timeStart && (
                  <p className="mt-1 text-xs font-bold text-primary-dark">
                    {event.timeStart}
                  </p>
                )}
                {event.local && (
                  <p className="mt-auto flex items-center gap-1 pt-1.5 text-xs text-ink-faint">
                    <MapPin className="size-3 shrink-0" aria-hidden />
                    <span className="truncate">{event.local}</span>
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
