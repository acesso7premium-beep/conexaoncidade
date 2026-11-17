import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Images } from "lucide-react";
import { getDb } from "@/lib/db";
import { webstories } from "@/lib/db/schema/media";
import { JsonLd } from "@/components/seo/json-ld";
import { EmptyState } from "@/components/ui/empty-state";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/config";
import { formatDateTimePtBR } from "@/lib/format";

export const revalidate = 300;

/** Índice de Web Stories (S-021.9) — listagem real, sem gerar novas stories. */
export async function generateMetadata(): Promise<Metadata> {
  return buildMetadata({
    title: "Web Stories",
    description:
      "Histórias visuais do Conexão na Cidade — notícias em formato de stories, com imagem, texto curto e navegação por toque.",
    path: "/webstories",
  });
}

export default async function WebStoriesPage() {
  const db = getDb();
  const stories = db
    ? await db.query.webstories.findMany({
        where: eq(webstories.status, "publicada"),
        orderBy: [desc(webstories.publishedAt)],
        columns: { id: true, slug: true, title: true, publishedAt: true },
      })
    : [];

  const pageUrl = `${siteConfig.url}/webstories`;

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Web Stories", path: "/webstories" },
        ])}
      />
      {/* ItemList somente com stories reais publicadas — nunca lista inventada. */}
      {stories.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Web Stories",
            url: pageUrl,
            mainEntity: {
              "@type": "ItemList",
              itemListElement: stories.map((story, index) => ({
                "@type": "ListItem",
                position: index + 1,
                name: story.title,
                url: `${pageUrl}/${story.slug}`,
              })),
            },
          }}
        />
      )}

      <div className="mx-auto w-full max-w-7xl px-4 py-8 md:py-10">
        <header className="border-b-4 border-primary pb-3">
          <p className="text-xs font-bold uppercase tracking-wide text-cnc-red">
            Conexão na Cidade
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-bold text-ink md:text-4xl">
            Web Stories
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-soft">
            Notícias em formato de stories — curtas, visuais e pensadas para o
            celular.
          </p>
        </header>

        {stories.length === 0 ? (
          <div className="mt-10">
            <EmptyState
              icon={Images}
              title="Nenhuma Web Story publicada"
              description="Assim que novas histórias forem publicadas, elas aparecem aqui."
            />
          </div>
        ) : (
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {stories.map((story) => (
              <li key={story.id}>
                <Link
                  href={`/webstories/${story.slug}`}
                  className="group flex h-full flex-col rounded-xl border border-line bg-white p-5 shadow-sm transition hover:border-primary hover:shadow-md"
                >
                  <span
                    aria-hidden
                    className="flex size-11 items-center justify-center rounded-full bg-primary/15 text-primary"
                  >
                    <Images className="size-5" />
                  </span>
                  <span className="mt-4 font-editorial text-lg font-bold leading-snug text-ink group-hover:text-cnc-red">
                    {story.title}
                  </span>
                  {story.publishedAt && (
                    <time
                      dateTime={story.publishedAt.toISOString()}
                      className="mt-2 text-xs tabular-nums text-ink-faint"
                    >
                      Publicada em {formatDateTimePtBR(story.publishedAt)}
                    </time>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
