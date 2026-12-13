import type { Metadata } from "next";
import Link from "next/link";
import { Geolocalizar } from "@/components/perto/geolocalizar";
import { ServiceCard } from "@/components/news/service-card";
import { EventCard } from "@/components/news/event-card";
import { ArticleGrid } from "@/components/pages/article-grid";
import { SectionHeading } from "@/components/ui/section-heading";
import { EmptyState } from "@/components/ui/empty-state";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { JsonLd } from "@/components/seo/json-ld";
import { getEvents, getServicesData } from "@/lib/data/directory";
import { queryArticles } from "@/lib/data/articles";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Perto de mim",
  description:
    "Serviços públicos, eventos e notícias perto de você em Cotia e região. Use sua localização (só com a sua permissão) para saber a distância até o centro da cidade.",
  path: "/perto",
});

/**
 * PERTO DE MIM (Fase 5) — geolocalização somente após consentimento.
 * Sem permissão (ou sem suporte), a página continua funcionando com os
 * resultados da cidade padrão — nunca bloqueia o portal.
 */
export default async function PertoPage() {
  const [services, events, news] = await Promise.all([
    getServicesData(),
    getEvents(),
    queryArticles({ page: 1, limit: 6, citySlug: "cotia" }),
  ]);

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const upcoming = events.filter((event) => event.date >= today).slice(0, 6);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Perto de mim", path: "/perto" },
        ])}
      />
      <div className="mx-auto max-w-5xl space-y-10">
        <div>
          <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Perto de mim" }]} />
          <h1 className="mt-4 font-editorial text-2xl font-bold text-ink md:text-3xl">
            Perto de mim
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            Serviços, eventos e notícias de Cotia e região — com a sua
            localização (opcional) calculamos a distância até o centro da cidade.
          </p>
          <div className="mt-5 max-w-xl">
            <Geolocalizar />
          </div>
        </div>

        <section aria-labelledby="perto-servicos-titulo">
          <SectionHeading
            id="perto-servicos-titulo"
            eyebrow="Serviços públicos"
            title="Serviços de Cotia e região"
            link={{ href: "/servicos", label: "Todos os serviços" }}
          />
          {services.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {services.map((service) => (
                <ServiceCard
                  key={service.slug}
                  service={{
                    slug: service.slug,
                    name: service.name,
                    description: service.description,
                    icon: service.icon ?? "FileText",
                    href: service.url ?? `/servicos/${service.slug}`,
                  }}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              compact
              title="Serviços em atualização"
              description="A lista de serviços públicos volta em instantes."
            />
          )}
        </section>

        <section aria-labelledby="perto-eventos-titulo">
          <SectionHeading
            id="perto-eventos-titulo"
            eyebrow="Agenda"
            title="Eventos perto de você"
            link={{ href: "/agenda", label: "Agenda completa" }}
          />
          {upcoming.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          ) : (
            <EmptyState
              compact
              title="Nenhum evento futuro cadastrado"
              description="Assim que a agenda receber eventos, eles aparecem aqui."
              action={
                <Link
                  href="/agenda"
                  className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-black transition-colors hover:bg-primary-dark"
                >
                  Ver agenda
                </Link>
              }
            />
          )}
        </section>

        <section aria-labelledby="perto-noticias-titulo">
          <SectionHeading
            id="perto-noticias-titulo"
            eyebrow="Informação"
            title="Notícias da região"
            link={{ href: "/ultimas", label: "Ver todas" }}
          />
          {news.items.length > 0 ? (
            <ArticleGrid
              eyebrow="Notícias de Cotia"
              title=""
              items={news.items}
              page={1}
              pages={1}
              hrefBuilder={() => "/ultimas"}
              emptyMessage=""
            />
          ) : (
            <EmptyState
              compact
              title="Nenhuma notícia publicada ainda"
              description="O feed da região aparece aqui assim que houver conteúdo."
            />
          )}
        </section>

        <section aria-labelledby="perto-empresas-titulo">
          <h2 id="perto-empresas-titulo" className="sr-only">
            Empresas e promoções
          </h2>
          <EmptyState
            compact
            title="Empresas e promoções perto de você"
            description="O guia comercial ainda não tem páginas públicas — as empresas aparecem aqui quando o cadastro for liberado. Enquanto isso, use a busca do portal."
            action={
              <Link
                href="/busca?q=Compre em Cotia"
                className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-black transition-colors hover:bg-primary-dark"
              >
                Buscar empresas
              </Link>
            }
          />
        </section>
      </div>
    </>
  );
}
