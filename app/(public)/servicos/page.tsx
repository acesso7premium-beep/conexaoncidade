import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Shapes } from "lucide-react";
import { getServicesData } from "@/lib/data/directory";
import { ServiceCard } from "@/components/news/service-card";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { serviceItems } from "@/lib/config";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Serviços para você",
  description:
    "Empregos, concursos, saúde, trânsito, educação, eventos, documentos, benefícios e cursos.",
  path: "/servicos",
});

/** SERVIÇOS PARA VOCÊ (seções 9/18) — serviços cadastrados no banco. */
export default async function ServicosPage() {
  const services = await getServicesData();

  // Banco é a fonte; sem registros (banco sem seed ainda), cai para a
  // configuração inicial — nenhum card fica sem destino.
  const items = services.length > 0
    ? services.map((s) => ({
        slug: s.slug,
        name: s.name,
        description: s.description,
        icon: s.icon ?? "FileText",
        href: s.url ?? `/servicos/${s.slug}`,
      }))
    : serviceItems;

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Serviços", path: "/servicos" },
        ])}
      />
      <div className="mx-auto max-w-6xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Serviços" }]} />

        <header className="mt-4 flex items-center gap-3">
          <span
            aria-hidden
            className="flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary-dark"
          >
            <Shapes className="size-6" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Serviço público
            </p>
            <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
              Serviços para você
            </h1>
          </div>
        </header>
        <p className="mt-3 max-w-2xl text-sm text-ink-soft">
          Informações úteis e organizadas pela redação para o dia a dia na
          região metropolitana.
        </p>

        {items.length > 0 ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {items.map((service) => (
              <ServiceCard key={service.slug} service={service} />
            ))}
          </div>
        ) : (
          <EmptyState
            className="mt-6"
            title="Serviços em organização"
            description="A redação está organizando os serviços da região — volte em breve."
          />
        )}

        <div className="mt-8 rounded-xl border border-line bg-surface p-5">
          <p className="text-sm font-semibold text-ink">
            Não encontrou o que procurava?
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            Use a busca do portal ou fale com a redação.
          </p>
          <Link
            href="/busca"
            className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-primary-dark hover:underline"
          >
            Buscar no portal <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </>
  );
}
