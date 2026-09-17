import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { getEvents } from "@/lib/data/directory";
import { getActiveCities } from "@/lib/data/cities";
import { getActiveCategories } from "@/lib/data/categories";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { formatDatePtBR } from "@/lib/format";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Agenda da semana",
  description:
    "Eventos de hoje, amanhã, fim de semana e esta semana em Cotia e região metropolitana.",
  path: "/agenda",
});

const WHEN_FILTERS = [
  { value: "", label: "Todos" },
  { value: "hoje", label: "Hoje" },
  { value: "amanha", label: "Amanhã" },
  { value: "fds", label: "Fim de semana" },
  { value: "semana", label: "Esta semana" },
];

/** AGENDA DA SEMANA (seções 28/46) — filtros Hoje/Amanhã/FDS/Semana/Cidade/Categoria. */
export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ quando?: string; cidade?: string; categoria?: string }>;
}) {
  const { quando, cidade, categoria } = await searchParams;
  const [events, cities, categories] = await Promise.all([
    getEvents({ when: quando, citySlug: cidade, categorySlug: categoria }),
    getActiveCities(),
    getActiveCategories(),
  ]);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Agenda", path: "/agenda" },
        ])}
      />
      {events.slice(0, 20).map((event) => (
        <JsonLd
          key={event.id}
          data={{
            "@context": "https://schema.org",
            "@type": "Event",
            name: event.name,
            ...(event.description ? { description: event.description } : {}),
            startDate: event.timeStart ? `${event.date}T${event.timeStart}:00` : event.date,
            ...(event.local
              ? { location: { "@type": "Place", name: event.local, ...(event.address ? { address: event.address } : {}) } }
              : {}),
            ...(event.imageUrl ? { image: [event.imageUrl] } : {}),
            ...(event.price ? { offers: { "@type": "Offer", price: event.price.replace(/[^\d.,]/g, ""), priceCurrency: "BRL" } } : {}),
            ...(event.url ? { url: event.url } : {}),
            ...(event.organizer
              ? { organizer: { "@type": "Organization", name: event.organizer } }
              : {}),
            eventStatus: "https://schema.org/EventScheduled",
          }}
        />
      ))}

      <div className="mx-auto max-w-6xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Agenda" }]} />

        <header className="mt-4 flex items-center gap-3">
          <span
            aria-hidden
            className="flex size-12 items-center justify-center rounded-xl bg-primary text-white"
          >
            <CalendarDays className="size-6" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              O que fazer
            </p>
            <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
              Agenda da semana
            </h1>
          </div>
        </header>

        {/* Filtros */}
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap gap-2" aria-label="Filtrar por período">
            {WHEN_FILTERS.map((filter) => (
              <a
                key={filter.value}
                href={`/agenda?${new URLSearchParams({
                  ...(filter.value ? { quando: filter.value } : {}),
                  ...(cidade ? { cidade } : {}),
                  ...(categoria ? { categoria } : {}),
                })}`}
                aria-current={quando === filter.value ? "page" : undefined}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                  quando === filter.value
                    ? "bg-primary text-white"
                    : "bg-surface text-ink-soft hover:bg-surface-strong"
                }`}
              >
                {filter.label}
              </a>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Filtrar por cidade">
            {cities.map((city) => (
              <a
                key={city.slug}
                href={`/agenda?${new URLSearchParams({
                  ...(quando ? { quando } : {}),
                  ...(categoria ? { categoria } : {}),
                  cidade: city.slug,
                })}`}
                aria-current={cidade === city.slug ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  cidade === city.slug
                    ? "border-primary bg-primary-soft text-primary-dark"
                    : "border-line bg-background text-ink-soft hover:border-primary"
                }`}
              >
                {city.name}
              </a>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Filtrar por categoria">
            {categories.map((category) => (
              <a
                key={category.slug}
                href={`/agenda?${new URLSearchParams({
                  ...(quando ? { quando } : {}),
                  ...(cidade ? { cidade } : {}),
                  categoria: category.slug,
                })}`}
                aria-current={categoria === category.slug ? "page" : undefined}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  categoria === category.slug
                    ? "bg-navy text-white"
                    : "bg-surface text-ink-soft hover:bg-surface-strong"
                }`}
              >
                {category.name}
              </a>
            ))}
          </div>
        </div>

        {events.length > 0 ? (
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <article
                key={event.id}
                className="flex flex-col rounded-xl border border-line bg-background p-5 shadow-card transition-shadow hover:shadow-card-hover"
              >
                <div className="flex flex-wrap gap-1.5">
                  {event.category && (
                    <Badge variant="category" size="sm">{event.category.name}</Badge>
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
                    className="mt-3 text-xs font-bold text-primary-dark hover:underline"
                  >
                    Mais informações ↗
                  </Link>
                )}
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            className="mt-6"
            icon={CalendarDays}
            title="Nenhum evento com estes filtros"
            description="Tente outro período ou cidade — ou volte em breve, a agenda é atualizada pela redação."
          />
        )}
      </div>
    </>
  );
}
