import { Fragment } from "react";
import Link from "next/link";
import { CalendarDays, Clock } from "lucide-react";
import { formatDateTimePtBR, readingTimeMinutes } from "@/lib/format";
import type { ArticleDetail } from "@/lib/types/content";

export interface ArticleHeaderProps {
  article: ArticleDetail;
  hasUpdates: boolean;
}

/**
 * CABEÇALHO EDITORIAL (referência: Agência Brasil — seções 6-8).
 * Chapéu discreto → Título grande → linha fina → autoria/data/leitura.
 * UMA única data principal: a publicação EFETIVA no portal (publishedAt) —
 * a data original da fonte permanece armazenada no banco (nunca alterada),
 * mas não é mais exibida em linha própria. Atualização só aparece quando
 * houve mudança editorial após a publicação.
 */
export function ArticleHeader({ article, hasUpdates }: ArticleHeaderProps) {
  const published = new Date(article.publishedAt);
  const updated = article.updatedAt ? new Date(article.updatedAt) : null;
  const wasUpdated =
    hasUpdates || (updated !== null && updated.getTime() - published.getTime() > 60_000);

  const byline =
    article.author?.name ??
    "Redação Conexão na Cidade";

  const readingMin = readingTimeMinutes(article.content ?? "");

  return (
    <header>
      {/* Chapéu / editoria — discreto, sem caixas */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-bold uppercase tracking-[0.12em]">
        {article.chapeu && (
          <Link
            href={article.category ? `/categoria/${article.category.slug}` : "#"}
            className="text-cnc-red hover:underline"
          >
            {article.chapeu}
          </Link>
        )}
        {article.city && (
          <Link href={`/${article.city.slug}`} className="text-ink hover:underline">
            {article.city.name}
          </Link>
        )}
        {article.category && article.chapeu !== article.category.name && (
          <Link
            href={`/categoria/${article.category.slug}`}
            className="text-ink-faint hover:underline"
          >
            {article.category.name}
          </Link>
        )}
      </div>

      {/* Título — hierarquia editorial clara */}
      <h1 className="mt-3 font-editorial text-[clamp(2rem,4vw,3.3rem)] font-bold leading-[1.12] tracking-tight text-ink">
        {article.title}
      </h1>

      {/* Linha fina / subtítulo */}
      {article.subtitle && (
        <p className="mt-4 max-w-3xl font-editorial text-[clamp(1.15rem,2vw,1.5rem)] leading-relaxed text-ink-soft">
          {article.subtitle}
        </p>
      )}

      {/* Autoria · cidade · data única do portal · tempo de leitura —
          separadores literais "·" (o texto copiado permanece legível). */}
      <div className="mt-5 flex flex-wrap items-center gap-y-1.5 text-[14px] text-ink-soft">
        <span className="font-semibold text-ink">{byline}</span>
        {article.city && (
          <Fragment>
            <Separator />
            <span>
              {article.city.name}, {article.city.state ?? "SP"}
            </span>
          </Fragment>
        )}
        <Fragment>
          <Separator />
          <span
            className="flex items-center gap-1.5"
            title="Data e hora da publicação no portal"
          >
            <CalendarDays className="size-4 text-ink-faint" aria-hidden />
            <time dateTime={article.publishedAt}>
              {formatDateTimePtBR(article.publishedAt)}
            </time>
          </span>
        </Fragment>
        <Fragment>
          <Separator />
          <span className="flex items-center gap-1.5" title="Tempo estimado de leitura">
            <Clock className="size-4 text-ink-faint" aria-hidden />
            {readingMin} min de leitura
          </span>
        </Fragment>
      </div>

      {/* Atualização — somente quando houve mudança editorial após a
          publicação; horário formatado UMA única vez. */}
      {wasUpdated && updated && (
        <p className="mt-1.5 text-xs text-ink-faint">
          Atualizada em{" "}
          <time dateTime={updated.toISOString()}>
            {formatDateTimePtBR(updated.toISOString())}
          </time>
        </p>
      )}
    </header>
  );
}

function Separator() {
  return (
    <span aria-hidden className="mx-1.5 text-ink-faint">
      ·
    </span>
  );
}
