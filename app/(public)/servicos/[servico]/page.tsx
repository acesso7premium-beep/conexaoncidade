import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Shapes } from "lucide-react";
import { getServicesData } from "@/lib/data/directory";
import { getActiveCities } from "@/lib/data/cities";
import { ArticleGrid } from "@/components/pages/article-grid";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { JsonLd } from "@/components/seo/json-ld";
import { NewsImage } from "@/components/news/news-image";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { queryArticles } from "@/lib/data/articles";
import { serviceItems } from "@/lib/config";
import { licensedServicePhotoOf } from "@/lib/editorial/licensed-photos";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ servico: string }>;
}): Promise<Metadata> {
  const { servico } = await params;
  const services = await getServicesData();
  const service =
    services.find((s) => s.slug === servico) ??
    serviceItems.find((s) => s.slug === servico);
  if (!service) return { title: "Serviço não encontrado" };
  return buildMetadata({
    title: service.name,
    description:
      service.description ?? `Informações sobre ${service.name} na região.`,
    path: `/servicos/${service.slug}`,
  });
}

/** Página de serviço (seções 9/18) — informações + notícias relacionadas. */
export default async function ServicoPage({
  params,
  searchParams,
}: {
  params: Promise<{ servico: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { servico } = await params;
  const { page: pageParam } = await searchParams;
  const services = await getServicesData();
  const service =
    services.find((s) => s.slug === servico) ??
    serviceItems.find((s) => s.slug === servico);
  if (!service) notFound();
  const servicePhoto = licensedServicePhotoOf(servico);

  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const result = await queryArticles({
    page,
    limit: 12,
    q: service.name,
  });
  const cities = await getActiveCities();

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Serviços", path: "/servicos" },
          { name: service.name, path: `/servicos/${service.slug}` },
        ])}
      />
      <div className="mx-auto max-w-6xl">
        <Breadcrumb
          items={[
            { label: "Início", href: "/" },
            { label: "Serviços", href: "/servicos" },
            { label: service.name },
          ]}
        />

        <header className="mt-4 flex items-center gap-3">
          <span
            aria-hidden
            className="flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary-dark"
          >
            <Shapes className="size-6" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Serviço
            </p>
            <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
              {service.name}
            </h1>
          </div>
        </header>

        {service.description && (
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
            {service.description}
          </p>
        )}

        {/* Foto licenciada do serviço (PRT 019 · MÓDULO A/B) — apenas
            quando o catálogo Wikimedia Commons tem foto com licença e
            autoria verificadas; a atribuição é obrigatória (CC BY*). */}
        {servicePhoto && (
          <figure className="mt-5 max-w-4xl overflow-hidden rounded-xl border border-line bg-surface">
            <NewsImage
              src={servicePhoto.localPath}
              alt={servicePhoto.alt}
              className="aspect-[21/9]"
              sizes="(max-width: 1024px) 100vw, 56rem"
            />
            <figcaption className="px-3 py-2 text-[11px] text-ink-faint">
              <a
                href={servicePhoto.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-line underline-offset-2 hover:text-ink-soft"
              >
                Foto: {servicePhoto.author} · Wikimedia Commons · {servicePhoto.license}
              </a>
            </figcaption>
          </figure>
        )}

        {cities.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2" aria-label="Ver por cidade">
            {cities.slice(0, 10).map((city) => (
              <Link
                key={city.slug}
                href={`/busca?q=${encodeURIComponent(service.name)}&cidade=${city.slug}`}
                className="rounded-full border border-line bg-background px-3 py-1 text-xs font-semibold text-ink-soft transition-colors hover:border-primary hover:text-primary-dark"
              >
                {city.name}
              </Link>
            ))}
          </div>
        )}

        <div className="mt-8">
          <ArticleGrid
            eyebrow="Conteúdo relacionado"
            title={`${service.name} em notícias`}
            items={result.items}
            page={page}
            pages={result.pages}
            hrefBuilder={(p) => `/servicos/${service.slug}?page=${p}`}
            emptyMessage={`Ainda não há notícias relacionadas a ${service.name}.`}
          />
        </div>
      </div>
    </>
  );
}
