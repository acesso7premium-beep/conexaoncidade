import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ServiceCard } from "@/components/news/service-card";
import { SectionHeading } from "@/components/ui/section-heading";
import { serviceItems } from "@/lib/config";

/** SERVIÇOS PARA VOCÊ — grade de ícones (seção 9). Itens cadastráveis pelo CMS. */
export function ServicosSection() {
  return (
    <section aria-labelledby="servicos-titulo">
      <SectionHeading
        id="servicos-titulo"
        eyebrow="Serviço público"
        title="Serviços para você"
        link={{ href: "/servicos", label: "Todos os serviços" }}
      />
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-10">
        {serviceItems.map((service) => (
          <ServiceCard key={service.slug} service={service} />
        ))}
        <Link
          href="/servicos"
          className="group flex flex-col items-center justify-center gap-2 rounded-xl border border-primary bg-primary p-4 text-center transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span
            aria-hidden
            className="flex size-11 items-center justify-center rounded-xl bg-black/10 text-black md:size-12"
          >
            <ArrowRight className="size-5 md:size-6" />
          </span>
          <span className="text-xs font-bold leading-tight text-black md:text-sm">
            Todos os serviços
          </span>
        </Link>
      </div>
    </section>
  );
}
