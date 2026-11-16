import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, Shapes } from "lucide-react";
import { ArticleGrid } from "@/components/pages/article-grid";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { AdSlot } from "@/components/ui/ad-slot";
import { JsonLd } from "@/components/seo/json-ld";
import { NewsImage } from "@/components/news/news-image";
import { queryArticles } from "@/lib/data/articles";
import { getActiveCategories } from "@/lib/data/categories";
import { getCityBySlugData, getCityEvents } from "@/lib/data/cities";
import { getWeather } from "@/lib/data/home";
import { WeatherCard } from "@/components/news/weather-card";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { formatDatePtBR } from "@/lib/format";
import { serviceItems, utilityPhones } from "@/lib/config";
import { licensedCityPhotoOf } from "@/lib/editorial/licensed-photos";

export const revalidate = 300;

const PAGE_SIZE = 12;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ cidade: string }>;
}): Promise<Metadata> {
  const { cidade } = await params;
  const city = await getCityBySlugData(cidade);
  if (!city) return { title: "Cidade não encontrada" };
  return buildMetadata({
    title: `Notícias de ${city.name}`,
    description: `Notícias, serviços e agenda de ${city.name} (${city.state}).`,
    path: `/${city.slug}`,
  });
}

/** Página da cidade (Fase 6) — cobertura hiperlocal completa. */
export default async function CityPage({
  params,
  searchParams,
}: {
  params: Promise<{ cidade: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { cidade } = await params;
  const { page: pageParam } = await searchParams;
  const city = await getCityBySlugData(cidade);
  if (!city) notFound();
  const cityPhoto = licensedCityPhotoOf(city.slug);

  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const [result, categories, events, weather] = await Promise.all([
    queryArticles({ page, limit: PAGE_SIZE, citySlug: city.slug }),
    getActiveCategories(),
    getCityEvents(city.slug, 4),
    getWeather(city.slug),
  ]);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: city.name, path: `/${city.slug}` },
        ])}
      />
      <div className="mx-auto max-w-7xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: city.name }]} />

        <header className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5 md:mt-6">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-12 items-center justify-center rounded-xl bg-primary text-white"
            >
              <MapPin className="size-6" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
                Cobertura local
              </p>
              <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
                {city.name}
                <span className="text-ink-faint"> · {city.state}</span>
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.slice(0, 6).map((category) => (
              <Link
                key={category.slug}
                href={`/${city.slug}/${category.slug}`}
                className="rounded-full border border-line bg-background px-3 py-1 text-xs font-semibold text-ink-soft transition-colors hover:border-primary hover:text-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {category.name}
              </Link>
            ))}
            <Link
              href="/servicos"
              className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary-darker transition-colors hover:bg-primary hover:text-white"
            >
              Serviços
            </Link>
          </div>
        </header>

        {/* Foto licenciada da cidade (PRT 019 · MÓDULO A/B) — apenas
            quando o catálogo Wikimedia Commons tem foto com licença e
            autoria verificadas; atribuição obrigatória (CC BY*). */}
        {cityPhoto && (
          <figure className="mt-5 max-w-4xl overflow-hidden rounded-xl border border-line bg-surface">
            <NewsImage
              src={cityPhoto.localPath}
              alt={cityPhoto.alt}
              className="aspect-[21/9]"
              sizes="(max-width: 1024px) 100vw, 56rem"
            />
            <figcaption className="px-3 py-2 text-[11px] text-ink-faint">
              <a
                href={cityPhoto.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-line underline-offset-2 hover:text-ink-soft"
              >
                Foto: {cityPhoto.author} · Wikimedia Commons · {cityPhoto.license}
              </a>
            </figcaption>
          </figure>
        )}

        <div className="mt-8">
          <AdSlot code="AD-CITY-01" page="city" citySlug={city.slug} className="mb-8" sponsorship />
          <AdSlot code="AD-CITY-01" page="city" citySlug={city.slug} className="mb-8" />
          {/* PRT 020 A1 — religação: nativo de cidade (AD-CITY-02) entre o
              topo e a grade de notícias. Colapsa sem campanha. */}
          <AdSlot code="AD-CITY-02" page="city" citySlug={city.slug} className="mb-8" />
        </div>

        <div className="mt-4 grid gap-10 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ArticleGrid
              eyebrow="Últimas"
              title={`Notícias de ${city.name}`}
              items={result.items}
              page={page}
              pages={result.pages}
              hrefBuilder={(p) => `/${city.slug}?page=${p}`}
              emptyMessage={`Nenhuma notícia publicada em ${city.name} ainda`}
            />
          </div>

          <aside className="space-y-6 lg:col-span-1">
            {weather && <WeatherCard data={weather} />}

            {/* Agenda da cidade */}
            <section
              aria-labelledby="agenda-cidade"
              className="rounded-xl border border-line bg-background p-4 shadow-card"
            >
              <h2 id="agenda-cidade" className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary-dark">
                  <CalendarDays className="size-4" aria-hidden />
                  Agenda em {city.name}
                </span>
                <Link href="/agenda" className="text-xs font-semibold text-primary-dark hover:underline">
                  Ver agenda
                </Link>
              </h2>
              {events.length > 0 ? (
                <ul className="mt-3 divide-y divide-line">
                  {events.map((event) => (
                    <li key={event.id} className="py-2.5">
                      <p className="text-xs font-bold tabular-nums text-primary-dark">
                        <time dateTime={event.date}>
                          {formatDatePtBR(event.date)}
                          {event.timeStart && ` às ${event.timeStart}`}
                        </time>
                      </p>
                      <p className="mt-0.5 text-sm font-semibold leading-snug text-ink">
                        {event.name}
                      </p>
                      {event.local && (
                        <p className="mt-0.5 text-xs text-ink-faint">{event.local}</p>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-ink-faint">
                  Sem eventos cadastrados no momento.
                </p>
              )}
            </section>

            {/* Serviços da cidade */}
            <section
              aria-labelledby="servicos-cidade"
              className="rounded-xl border border-line bg-background p-4 shadow-card"
            >
              <h2 id="servicos-cidade" className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary-dark">
                  <Shapes className="size-4" aria-hidden />
                  Serviços em {city.name}
                </span>
                <Link href="/servicos" className="text-xs font-semibold text-primary-dark hover:underline">
                  Todos
                </Link>
              </h2>
              <ul className="mt-3 space-y-1.5">
                {serviceItems.slice(0, 6).map((service) => (
                  <li key={service.slug}>
                    <Link
                      href={service.href}
                      className="text-sm font-medium text-ink-soft transition-colors hover:text-primary-dark hover:underline"
                    >
                      {service.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            {/* Utilidade pública (administrável por cidade na Fase 11) */}
            <section
              aria-labelledby="utilidade-cidade"
              className="rounded-xl border border-line bg-background p-4 shadow-card"
            >
              <h2 id="utilidade-cidade" className="text-xs font-bold uppercase tracking-[0.14em] text-primary-dark">
                Telefones úteis
              </h2>
              <ul className="mt-3 space-y-2">
                {utilityPhones.map((item) => (
                  <li key={item.phone} className="flex items-center justify-between text-sm">
                    <span className="text-ink-soft">{item.name}</span>
                    <a
                      href={`tel:${item.phone}`}
                      className="font-editorial text-base font-bold tabular-nums text-ink hover:text-primary-dark"
                    >
                      {item.phone}
                    </a>
                  </li>
                ))}
              </ul>
            </section>

            <AdSlot code="AD-CITY-03" page="city" citySlug={city.slug} className="min-h-[250px]" />
          </aside>
        </div>
      </div>
    </>
  );
}
