import type { Metadata } from "next";
import { ArticleForm } from "@/components/admin/article-form";
import { getArticleFormOptions } from "@/lib/data/admin-options";

export const metadata: Metadata = { title: "Nova notícia — Redação Conexão" };

export const dynamic = "force-dynamic";

/** Nova notícia — criada como rascunho (workflow, seção 34). */
export default async function NovaNoticiaPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const { erro } = await searchParams;
  const options = await getArticleFormOptions();

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-editorial text-2xl font-bold text-ink">Nova notícia</h1>
      <p className="mt-1 text-sm text-ink-soft">
        A matéria nasce como <strong>rascunho</strong> e segue o fluxo editorial:
        redação → revisão → aprovação → publicação.
      </p>

      {erro && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger"
        >
          {erro}
        </p>
      )}

      <div className="mt-6">
        <ArticleForm
          action="/api/v1/admin/articles"
          categories={options.categories}
          cities={options.cities}
          authors={options.authors}
          topics={options.topics}
          submitLabel="Salvar rascunho"
        />
      </div>
    </div>
  );
}
