import type { Metadata } from "next";
import { Map } from "lucide-react";
import { CityCard } from "@/components/news/city-card";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { JsonLd } from "@/components/seo/json-ld";
import { getActiveCities } from "@/lib/data/cities";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Todas as cidades",
  description:
    "Escolha sua cidade e acompanhe a cobertura hiperlocal do Portal Conexão na Cidade.",
  path: "/cidades",
});

/** Todas as cidades — grade visual de cobertura (Fase 6). */
export default async function CidadesPage() {
  const cities = await getActiveCities();

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Cidades", path: "/cidades" },
        ])}
      />
      <div className="mx-auto max-w-6xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Cidades" }]} />

        <header className="mt-4 flex items-center gap-3 md:mt-6">
          <span
            aria-hidden
            className="flex size-12 items-center justify-center rounded-xl bg-primary text-white"
          >
            <Map className="size-6" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Território
            </p>
            <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
              Todas as cidades
            </h1>
          </div>
        </header>

        <p className="mt-3 max-w-2xl text-sm text-ink-soft">
          Escolha a sua cidade para ver notícias, agenda e serviços locais — e
          use o recurso <strong className="text-ink">Minha Cidade</strong> para
          priorizar o conteúdo dela na página inicial.
        </p>

        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {cities.map((city) => (
            <CityCard key={city.slug} city={city} />
          ))}
        </div>
      </div>
    </>
  );
}
