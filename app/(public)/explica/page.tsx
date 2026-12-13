import type { Metadata } from "next";
import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { queryArticles } from "@/lib/data/articles";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { formatDatePtBR } from "@/lib/format";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Conexão Explica",
  description:
    "Temas complexos explicados de forma clara: Tarifa Zero, serviços públicos, causas de alagamento e muito mais.",
  path: "/explica",
});

/** CONEXÃO EXPLICA (seções 13/22) — guias e explicações da redação. */
export default async function ExplicaPage() {
  const result = await queryArticles({ categorySlug: "explica", page: 1, limit: 24 });

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Conexão Explica", path: "/explica" },
        ])}
      />
      <div className="mx-auto max-w-6xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Conexão Explica" }]} />

        <header className="mt-4 rounded-xl bg-navy p-6 md:p-8">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-12 items-center justify-center rounded-xl bg-white/10 text-primary-light"
            >
              <Lightbulb className="size-6" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary-light">
                Entenda o assunto
              </p>
              <h1 className="font-editorial text-2xl font-bold text-white md:text-3xl">
                Conexão Explica
              </h1>
            </div>
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/80">
            Guias, perguntas frequentes e explicações sobre temas complexos da
            região: programas públicos, serviços, mobilidade e mais — sempre com
            a linguagem mais clara possível.
          </p>
        </header>

        {result.items.length > 0 ? (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((article) => (
              <article
                key={article.id}
                className="group rounded-xl border border-line bg-background p-5 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-card-hover"
              >
                <Link
                  href={`/noticia/${article.slug}`}
                  className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <Lightbulb className="size-5 text-primary" aria-hidden />
                  <h2 className="mt-2 font-editorial text-lg font-bold leading-snug text-ink group-hover:text-primary-dark">
                    {article.title}
                  </h2>
                </Link>
                {article.subtitle && (
                  <p className="mt-1.5 line-clamp-2 text-sm text-ink-soft">
                    {article.subtitle}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {article.city && <Badge variant="neutral" size="sm">{article.city.name}</Badge>}
                  <time dateTime={article.publishedAt} className="text-[11px] text-ink-faint">
                    {formatDatePtBR(article.publishedAt)}
                  </time>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            className="mt-6"
            icon={Lightbulb}
            title="Explicações em preparação"
            description="Guias como 'Como funciona o Tarifa Zero?' e 'Como solicitar um serviço' chegam em breve — feitos pela redação."
          />
        )}
      </div>
    </>
  );
}
