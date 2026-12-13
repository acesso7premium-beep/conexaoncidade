import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { ArticleForm } from "@/components/admin/article-form";
import { StatusBadge } from "@/components/admin/status-badge";
import { CsrfInput } from "@/components/admin/csrf-input";
import { getArticleFormOptions } from "@/lib/data/admin-options";
import { getSession } from "@/lib/auth/session";
import {
  can,
  canTransition,
  type ArticleStatus,
  type TransitionAction,
} from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import { articles, articleVersions } from "@/lib/db/schema/editorial";
import { articleTags, tags } from "@/lib/db/schema/taxonomy";
import { formatDateTimePtBR, stripHtmlForSpeech } from "@/lib/format";
import { getLinkCandidates } from "@/lib/seo/diagnostic";
import {
  buildInternalLinkSuggestions,
  computeSeoPatch,
  seoMissingFields,
} from "@/lib/seo/optimizer";

export const metadata: Metadata = { title: "Editar notícia — Redação Conexão" };

export const dynamic = "force-dynamic";

const TRANSITION_ACTIONS: { action: TransitionAction; label: string }[] = [
  { action: "enviar_revisao", label: "Enviar para revisão" },
  { action: "aprovar", label: "Aprovar" },
  { action: "agendar", label: "Agendar publicação" },
  { action: "publicar", label: "Publicar agora" },
  { action: "atualizar", label: "Publicar atualização" },
  { action: "desarquivar", label: "Desarquivar" },
  { action: "arquivar", label: "Arquivar" },
];

/** Edição de notícia + painel de workflow (ações conforme o perfil). */
export default async function EditarNoticiaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string; ok?: string; criado?: string; salvo?: string }>;
}) {
  const session = await getSession();
  if (!session) notFound();

  const { id } = await params;
  const { erro, ok, criado, salvo } = await searchParams;
  const db = getDb();
  if (!db) notFound();

  const article = await db.query.articles.findFirst({ where: eq(articles.id, id) });
  if (!article) notFound();

  const [tagRows, versions, options, candidatosLinks] = await Promise.all([
    db
      .select({ name: tags.name })
      .from(articleTags)
      .innerJoin(tags, eq(articleTags.tagId, tags.id))
      .where(eq(articleTags.articleId, article.id)),
    db.query.articleVersions.findMany({
      where: eq(articleVersions.articleId, article.id),
      orderBy: [desc(articleVersions.version)],
      limit: 6,
    }),
    getArticleFormOptions(),
    article.status === "publicada" ? getLinkCandidates(db, article.id) : Promise.resolve([]),
  ]);

  // PRT 023 §5 — sugestões SEO determinísticas (somente leitura; nada é gravado aqui).
  const fonteSeo = {
    title: article.title,
    subtitle: article.subtitle,
    summaryPoints: article.summaryPoints,
    content: article.content,
    seoMetaTitle: article.seoMetaTitle,
    seoMetaDescription: article.seoMetaDescription,
    imageAlt: article.imageAlt,
    imageHero: article.imageHero,
  };
  const camposPendentes = seoMissingFields(fonteSeo);
  const patchProposto = computeSeoPatch(fonteSeo);
  const linksSugeridos =
    article.status === "publicada"
      ? buildInternalLinkSuggestions({
          current: {
            categoryName:
              options.categories.find((c) => c.id === article.categoryId)?.label ?? null,
            cityName: options.cities.find((c) => c.id === article.cityId)?.label ?? null,
            contentText: stripHtmlForSpeech(article.content ?? ""),
          },
          candidates: candidatosLinks,
        })
      : [];

  const CAMPO_LABELS: Record<string, string> = {
    seo_meta_titulo: "Título SEO",
    seo_meta_descricao: "Meta descrição",
    summary_points: "EM RESUMO",
    image_alt: "Alt da imagem",
  };

  const availableTransitions = TRANSITION_ACTIONS.filter(({ action }) =>
    canTransition(session.role, article.status, action).allowed
  );
  const canPublishLike = can(session.role, "publicar");

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-editorial text-2xl font-bold text-ink">Editar notícia</h1>
            <StatusBadge status={article.status as ArticleStatus} />
          </div>
          <p className="mt-1 text-xs text-ink-faint">
            {article.slug && (
              <Link
                href={`/noticia/${article.slug}`}
                target="_blank"
                className="font-semibold text-primary-dark hover:underline"
              >
                /noticia/{article.slug} ↗
              </Link>
            )}
          </p>
        </div>
      </div>

      {erro && (
        <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">
          {erro}
        </p>
      )}
      {ok && (
        <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
          {ok}
        </p>
      )}
      {criado && (
        <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
          Notícia criada como rascunho. Agora é só editar e seguir o fluxo editorial.
        </p>
      )}
      {salvo && (
        <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
          Alterações salvas — uma nova versão foi registrada no histórico.
        </p>
      )}

      {/* Painel de workflow */}
      {availableTransitions.length > 0 && (
        <div className="mt-5 rounded-xl border border-primary/40 bg-primary-soft p-4">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary-darker">
            Workflow editorial
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {availableTransitions.map(({ action, label }) => (
              <form key={action} method="post" action={`/api/v1/admin/articles/${id}/transition`}>
                <CsrfInput />
                <input type="hidden" name="acao" value={action} />
                {action === "agendar" && (
                  <input
                    type="datetime-local"
                    name="scheduled_at"
                    required
                    aria-label="Data e hora de publicação"
                    className="mr-2 rounded-lg border border-line bg-background px-2 py-1.5 text-xs text-ink"
                  />
                )}
                {action === "atualizar" && (
                  <input
                    type="text"
                    name="update_note"
                    required
                    placeholder="Nota de atualização (o que mudou?)"
                    aria-label="Nota de atualização"
                    className="mr-2 w-56 rounded-lg border border-line bg-background px-2 py-1.5 text-xs text-ink"
                  />
                )}
                <button
                  type="submit"
                  className={
                    action === "publicar"
                      ? "rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
                      : action === "arquivar"
                        ? "rounded-lg border border-danger/50 bg-background px-4 py-2 text-sm font-bold text-danger transition-colors hover:bg-danger hover:text-white"
                        : "rounded-lg border border-line bg-background px-4 py-2 text-sm font-bold text-ink transition-colors hover:border-primary hover:text-primary-dark"
                  }
                >
                  {label}
                </button>
              </form>
            ))}
          </div>
          {canPublishLike && article.status === "aprovada" && (
            <p className="mt-2 text-xs text-ink-soft">
              Dica: aprove a matéria e use &quot;Agendar publicação&quot; para programar o horário.
            </p>
          )}
        </div>
      )}

      <div className="mt-6">
        <ArticleForm
          action={`/api/v1/admin/articles/${id}`}
          data={{
            title: article.title,
            slug: article.slug,
            chapeu: article.chapeu,
            subtitle: article.subtitle,
            content: article.content,
            summaryPoints: article.summaryPoints,
            serviceInfo: article.serviceInfo,
            fonte: article.fonte,
            originalUrl: article.originalUrl,
            imageHero: article.imageHero,
            imageOg: article.imageOg,
            imageCard: article.imageCard,
            imageAlt: article.imageAlt,
            imageCredit: article.imageCredit,
            seoMetaTitle: article.seoMetaTitle,
            seoMetaDescription: article.seoMetaDescription,
            destaque: article.destaque,
            generateWebStory: article.generateWebStory,
            categoryId: article.categoryId,
            cityId: article.cityId,
            authorId: article.authorId,
            topicId: article.topicId,
            latitude: article.latitude,
            longitude: article.longitude,
            galleryImages: article.galleryImages,
            nature: article.nature,
            natureReason: article.natureReason,
            tagNames: tagRows.map((t) => t.name),
          }}
          categories={options.categories}
          cities={options.cities}
          authors={options.authors}
          topics={options.topics}
          submitLabel="Salvar alterações"
        />
      </div>

      {/* PRT 023 §5 — sugestões SEO determinísticas (somente leitura) */}
      <section
        aria-labelledby="seo-sugestoes-titulo"
        className="mt-8 rounded-xl border border-line bg-background p-5 shadow-card"
      >
        <h2 id="seo-sugestoes-titulo" className="text-sm font-bold text-ink">
          Sugestões SEO
        </h2>
        {camposPendentes.length > 0 ? (
          <p className="mt-2 text-xs text-ink-soft">
            Campos pendentes:{" "}
            <strong>{camposPendentes.map((c) => CAMPO_LABELS[c] ?? c).join(", ")}</strong>.
          </p>
        ) : (
          <p className="mt-2 text-xs text-ink-soft">Campos SEO completos.</p>
        )}
        {patchProposto && (
          <div className="mt-3 space-y-1.5 rounded-lg border border-line bg-surface/50 p-3 text-xs text-ink">
            <p className="font-bold uppercase tracking-wide text-ink-faint">
              Valores propostos (derivados do próprio texto — nada é gravado aqui)
            </p>
            {patchProposto.seoMetaTitle && (
              <p><strong>Título SEO:</strong> {patchProposto.seoMetaTitle}</p>
            )}
            {patchProposto.seoMetaDescription && (
              <p><strong>Meta descrição:</strong> {patchProposto.seoMetaDescription}</p>
            )}
            {patchProposto.summaryPoints && (
              <p>
                <strong>EM RESUMO ({patchProposto.summaryPoints.length} pontos):</strong>{" "}
                {patchProposto.summaryPoints.slice(0, 2).join(" · ")}
                {patchProposto.summaryPoints.length > 2 ? " · …" : ""}
              </p>
            )}
            {patchProposto.imageAlt && (
              <p><strong>Alt da imagem:</strong> {patchProposto.imageAlt}</p>
            )}
          </div>
        )}
        {linksSugeridos.length > 0 && (
          <div className="mt-3">
            <p className="text-xs font-bold uppercase tracking-wide text-ink-faint">
              Links internos sugeridos
            </p>
            <ul className="mt-2 divide-y divide-line">
              {linksSugeridos.map((s) => (
                <li key={s.articleId} className="flex items-center justify-between gap-3 py-1.5 text-xs">
                  <span className="text-ink">
                    {s.title}{" "}
                    <span className="text-ink-faint">({s.reason})</span>
                  </span>
                  <Link
                    href={`/noticia/${s.slug}`}
                    target="_blank"
                    className="shrink-0 font-semibold text-primary-dark hover:underline"
                  >
                    /noticia/{s.slug} ↗
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="mt-3 text-[11px] text-ink-faint">
          Sugestões determinísticas a partir de conteúdo real (PRT 023): a aplicação ao
          acervo acontece pelo runner <code>seo-otimizar-acervo.ts</code>, nunca por esta tela.
        </p>
      </section>

      {/* Histórico de versões (seção 35) */}
      <section aria-labelledby="versoes-titulo" className="mt-8 rounded-xl border border-line bg-background p-5 shadow-card">
        <h2 id="versoes-titulo" className="text-sm font-bold text-ink">
          Histórico de versões ({versions.length > 0 ? `v${versions[0].version}` : "v1"})
        </h2>
        {versions.length > 0 ? (
          <ul className="mt-3 divide-y divide-line">
            {versions.map((version) => (
              <li key={version.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-ink">
                  <strong>v{version.version}</strong>{" "}
                  <span className="text-ink-soft">
                    {String((version.metadata as { acao?: string } | null)?.acao ?? "edição")}
                  </span>
                </span>
                <time dateTime={version.createdAt.toISOString()} className="text-xs tabular-nums text-ink-faint">
                  {formatDateTimePtBR(version.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-ink-faint">Nenhuma versão registrada ainda.</p>
        )}
        <p className="mt-3 text-[11px] text-ink-faint">
          Toda alteração gera uma versão — nenhuma versão anterior é destruída (seção 35).
          Comparação lado a lado chega em evolução posterior.
        </p>
      </section>
    </div>
  );
}
