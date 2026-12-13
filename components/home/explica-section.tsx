import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { SectionHeading } from "@/components/ui/section-heading";
import { EmptyState } from "@/components/ui/empty-state";
import { getExplains } from "@/lib/data/home";

/** CONEXÃO EXPLICA — temas complexos explicados de forma clara (seção 13). */
export async function ExplicaSection() {
  const { items, status } = await getExplains();

  return (
    <section aria-labelledby="explica-titulo" className="rounded-xl bg-navy p-6 md:p-8">
      <SectionHeading
        id="explica-titulo"
        eyebrow="Conexão Explica"
        title="Entenda o assunto"
        description="Tarifa Zero, programas públicos, alagamentos... o que é complexo vira explicação clara."
        link={{ href: "/explica", label: "Todos os explica" }}
        className="[&_h2]:text-white [&_p:not(:first-child)]:text-white/80"
      />
      {status === "ok" && items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((topic) => (
            <Link
              key={topic.slug}
              href={`/tema/${topic.slug}`}
              className="group rounded-xl bg-white/10 p-4 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Lightbulb className="size-5 text-primary-light" aria-hidden />
              <p className="mt-2 font-editorial text-base font-bold text-white group-hover:underline">
                {topic.name}
              </p>
              {topic.description && (
                <p className="mt-1 line-clamp-2 text-xs text-white/75">{topic.description}</p>
              )}
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Lightbulb}
          title="Explicações em preparação"
          description="Guias como 'Como funciona o Tarifa Zero?' e 'Como solicitar um serviço' chegam em breve — feitos pela redação."
          className="border-white/20 bg-white/5 [&_p]:text-white/80"
        />
      )}
    </section>
  );
}
