import { NewsCard } from "@/components/news/news-card";
import { SectionHeading } from "@/components/ui/section-heading";
import type { ArticleLite } from "@/lib/types/content";

export interface RelatedSectionProps {
  articles: ArticleLite[];
}

/**
 * MATÉRIAS RELACIONADAS (seção 21) — relacionamento por cidade, bairro
 * (via cidade), tags, entidades, categoria e tema; nunca apenas as mais
 * recentes da mesma categoria (scoring em lib/data/article.ts).
 */
export function RelatedSection({ articles }: RelatedSectionProps) {
  if (articles.length === 0) return null;
  return (
    <section aria-labelledby="relacionadas-titulo">
      <SectionHeading
        id="relacionadas-titulo"
        eyebrow="Continue lendo"
        title="Matérias relacionadas"
      />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {articles.map((article) => (
          <NewsCard key={article.id} article={article} />
        ))}
      </div>
    </section>
  );
}
