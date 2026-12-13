import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siFacebook, siInstagram, siX, siYoutube } from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import { NewsCard } from "@/components/news/news-card";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { JsonLd } from "@/components/seo/json-ld";
import { getAuthorArticles, getAuthorBySlug } from "@/lib/data/author";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const author = await getAuthorBySlug(slug);
  if (!author) return { title: "Autor não encontrado" };
  return buildMetadata({
    title: `${author.name} — autor`,
    description: author.bio ?? `Matérias publicadas por ${author.name}.`,
    path: `/autor/${author.slug}`,
  });
}

/** Página do autor — foto, bio, redes e matérias publicadas (seção 22). */
export default async function AuthorPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [author, articles] = await Promise.all([
    getAuthorBySlug(slug),
    getAuthorArticles(slug),
  ]);
  if (!author) notFound();

  const initials = author.name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const socials: { name: string; href: string; icon: { path: string } }[] = [];
  if (author.socialInstagram) {
    socials.push({ name: "Instagram", href: author.socialInstagram, icon: siInstagram });
  }
  if (author.socialFacebook) {
    socials.push({ name: "Facebook", href: author.socialFacebook, icon: siFacebook });
  }
  if (author.socialX) {
    socials.push({ name: "X", href: author.socialX, icon: siX });
  }
  if (author.socialYoutube) {
    socials.push({ name: "YouTube", href: author.socialYoutube, icon: siYoutube });
  }

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: author.name, path: `/autor/${author.slug}` },
        ])}
      />
      <div className="mx-auto max-w-4xl">
        <Breadcrumb
          items={[
            { label: "Início", href: "/" },
            { label: author.name },
          ]}
        />

        <header className="mt-6 flex flex-col items-start gap-5 border-b border-line pb-8 sm:flex-row sm:items-center">
          {author.photoUrl ? (
            <span className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-primary">
              {/* eslint-disable-next-line @next/next/no-img-element -- imagem externa da biblioteca de mídia */}
              <img src={author.photoUrl} alt={`Foto de ${author.name}`} className="size-full object-cover" />
            </span>
          ) : (
            <span
              aria-hidden
              className="flex size-24 shrink-0 items-center justify-center rounded-full bg-navy font-editorial text-3xl font-bold text-white"
            >
              {initials}
            </span>
          )}
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Autor Conexão
            </p>
            <h1 className="mt-1 font-editorial text-2xl font-bold text-ink md:text-4xl">
              {author.name}
            </h1>
            {author.bio && (
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
                {author.bio}
              </p>
            )}
            {socials.length > 0 && (
              <div className="mt-3 flex gap-2">
                {socials.map((social) => (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${author.name} no ${social.name}`}
                    title={social.name}
                    className="flex size-9 items-center justify-center rounded-full border border-line bg-background text-ink-soft transition-colors hover:border-primary hover:text-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <BrandIcon icon={social.icon} />
                  </a>
                ))}
              </div>
            )}
          </div>
        </header>

        <section aria-labelledby="matérias-autor" className="mt-8">
          <h2 id="matérias-autor" className="font-editorial text-xl font-bold text-ink md:text-2xl">
            Matérias publicadas ({articles.length})
          </h2>
          {articles.length > 0 ? (
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {articles.map((article) => (
                <NewsCard key={article.id} article={article} />
              ))}
            </div>
          ) : (
            <EmptyState
              className="mt-5"
              title="Nenhuma matéria publicada ainda"
              description={`As matérias de ${author.name} aparecerão aqui.`}
            />
          )}
        </section>
      </div>
    </>
  );
}
