/**
 * OTIMIZADOR SEO DETERMINÍSTICO (PRT 023 §3/§4).
 *
 * Regras inegociáveis:
 * - ZERO invenção: todo valor deriva de conteúdo editorial REAL já existente
 *   (título, subtítulo, EM RESUMO ou corpo da matéria). Nada de IA, fatos,
 *   fontes, autores, datas ou imagens inventados.
 * - ZERO alteração de conteúdo: nunca toca title, slug, content, datas,
 *   status, fonte, URLs de imagem, créditos ou traduções. Só PREENCHE
 *   campos SEO vazios (seo_meta_titulo, seo_meta_descricao, summary_points,
 *   image_alt).
 * - IDEMPOTENTE: reexecutar sobre o mesmo registro não altera nada
 *   (computeSeoPatch retorna null quando não há o que preencher).
 * - FAIL-OPEN (§4): qualquer erro aqui nunca bloqueia a publicação.
 * - Usado em 3 lugares: runner do acervo (§3), fluxo de publicação (§4,
 *   via article-service) e diagnóstico do painel (§5).
 */

import { stripHtmlForSpeech } from "@/lib/format";

export const SEO_TITLE_MAX = 65;
export const SEO_DESCRIPTION_MAX = 155;
export const SUMMARY_POINT_MIN = 40;
export const SUMMARY_POINT_MAX = 160;
export const SUMMARY_MAX_POINTS = 5;
export const IMAGE_ALT_MAX = 125;

/** Campos lidos (nunca escritos) para decidir o preenchimento. */
export interface SeoSource {
  title: string | null;
  subtitle: string | null;
  summaryPoints: string[] | null;
  content: string | null;
  seoMetaTitle: string | null;
  seoMetaDescription: string | null;
  imageAlt: string | null;
  imageHero: string | null;
}

/** Campos que o otimizador pode preencher — apenas quando vazios. */
export interface SeoPatch {
  seoMetaTitle?: string;
  seoMetaDescription?: string;
  summaryPoints?: string[];
  imageAlt?: string;
}

/**
 * Trunca em limite de palavras, sem cortar palavra ao meio.
 * Acima do limite, adiciona "…" (recorte honesto de texto real).
 */
export function truncateAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max + 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut.slice(0, max);
  return base.trimEnd() + "…";
}

/** Título SEO: o título real da matéria, truncado em limite de palavra. */
export function buildSeoTitle(title: string): string {
  return truncateAtWord(title.trim(), SEO_TITLE_MAX);
}

/** Primeiro parágrafo do corpo (texto real, sem HTML). */
export function firstParagraph(html: string): string {
  const blocks = html
    .split(/<\/p>|<br\s*\/?>/i)
    .map((b) => stripHtmlForSpeech(b).replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return blocks[0] ?? stripHtmlForSpeech(html).trim();
}

/**
 * Meta descrição: 1º subtítulo (editorial) → 2º EM RESUMO → 3º primeiro
 * parágrafo. Sempre texto real da própria matéria.
 */
export function buildSeoDescription(s: SeoSource): string | null {
  const subtitle = s.subtitle?.trim();
  if (subtitle) return truncateAtWord(subtitle, SEO_DESCRIPTION_MAX);
  const summary = (s.summaryPoints ?? []).filter((p) => p.trim());
  if (summary.length > 0) {
    return truncateAtWord(summary.join(" "), SEO_DESCRIPTION_MAX);
  }
  if (s.content) {
    const p = firstParagraph(s.content);
    if (p) return truncateAtWord(p, SEO_DESCRIPTION_MAX);
  }
  return null;
}

/**
 * EM RESUMO: até 5 primeiras frases reais do corpo (o lead jornalístico —
 * 5W1H). Ignora fragmentos curtos (< 40 chars, ex.: "Veja:") e trunca cada
 * ponto em limite de palavra. Menos pontos reais > pontos inventados.
 */
export function buildSummaryPoints(html: string): string[] {
  const text = stripHtmlForSpeech(html);
  if (!text.trim()) return [];
  const sentences = text.split(/(?<=[.!?])\s+/);
  const points: string[] = [];
  for (const raw of sentences) {
    const sentence = raw.replace(/\s+/g, " ").trim();
    if (sentence.length < SUMMARY_POINT_MIN) continue;
    points.push(truncateAtWord(sentence, SUMMARY_POINT_MAX));
    if (points.length >= SUMMARY_MAX_POINTS) break;
  }
  return points.filter((p, i) => i === 0 || p !== points[i - 1]);
}

/** Alt da imagem: título real da matéria (texto já existente). */
export function buildImageAlt(title: string): string {
  return truncateAtWord(title.trim(), IMAGE_ALT_MAX);
}

/**
 * Calcula o patch idempotente. Retorna null quando nada está pendente —
 * garante que reexecuções não alterem registros já otimizados.
 */
export function computeSeoPatch(s: SeoSource): SeoPatch | null {
  const patch: SeoPatch = {};
  if (!s.seoMetaTitle?.trim() && s.title?.trim()) {
    patch.seoMetaTitle = buildSeoTitle(s.title);
  }
  if (!s.seoMetaDescription?.trim()) {
    const desc = buildSeoDescription(s);
    if (desc) patch.seoMetaDescription = desc;
  }
  if ((!s.summaryPoints || s.summaryPoints.length === 0) && s.content) {
    const points = buildSummaryPoints(s.content);
    if (points.length > 0) patch.summaryPoints = points;
  }
  if (!s.imageAlt?.trim() && s.imageHero?.trim() && s.title?.trim()) {
    patch.imageAlt = buildImageAlt(s.title);
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/** Campos SEO pendentes (para diagnóstico §5 — nomes reais das colunas). */
export function seoMissingFields(s: SeoSource): string[] {
  const missing: string[] = [];
  if (!s.seoMetaTitle?.trim()) missing.push("seo_meta_titulo");
  if (!s.seoMetaDescription?.trim()) missing.push("seo_meta_descricao");
  if (!s.summaryPoints || s.summaryPoints.length === 0) missing.push("summary_points");
  if (!s.imageAlt?.trim() && s.imageHero?.trim()) missing.push("image_alt");
  return missing;
}

export function isSeoComplete(s: SeoSource): boolean {
  return seoMissingFields(s).length === 0;
}

/* ------------------------------------------------------------------ */
/* SUGESTÕES DE LINKS INTERNOS (§3/§5) — apenas SUGESTÃO editorial.    */
/* Nunca gravadas no conteúdo (content é sanitizado e imutável na      */
/* renderização — seção 15). O editor decide no painel.                */
/* ------------------------------------------------------------------ */

export interface LinkCandidate {
  articleId: string;
  slug: string;
  title: string;
  categoryName: string | null;
  cityName: string | null;
}

export interface InternalLinkSuggestion extends LinkCandidate {
  reason: string;
}

const PT_STOPWORDS = new Set([
  "sobre", "para", "como", "mais", "uma", "sua", "seu", "pelo", "pela",
  "aos", "das", "dos", "não", "nao", "com", "entre", "desde", "durante",
  "ainda", "quando", "porque", "nessa", "nesse", "dessa", "desse",
  "segundo", "contra", "através", "atraves", "também", "tambem", "após",
  "apos", "será", "sera", "está", "esta", "foram", "sendo", "cidade",
]);

function significantWords(text: string): Set<string> {
  const words = text.toLowerCase().match(/[a-zà-úç]{5,}/g) ?? [];
  return new Set(words.filter((w) => !PT_STOPWORDS.has(w)));
}

/**
 * Ranqueia candidatos reais (mesma editoria > mesma cidade > termos em
 * comum no título). Determinístico; máximo 3 por matéria.
 */
export function buildInternalLinkSuggestions(opts: {
  current: { categoryName: string | null; cityName: string | null; contentText: string };
  candidates: LinkCandidate[];
  max?: number;
}): InternalLinkSuggestion[] {
  const { current, candidates, max = 3 } = opts;
  const terms = significantWords(current.contentText);
  const scored = candidates
    .map((c) => {
      let score = 0;
      const reasons: string[] = [];
      if (current.categoryName && c.categoryName === current.categoryName) {
        score += 3;
        reasons.push("mesma editoria");
      }
      if (current.cityName && c.cityName === current.cityName) {
        score += 2;
        reasons.push("mesma cidade");
      }
      const overlap = [...significantWords(c.title)].filter((w) => terms.has(w)).length;
      if (overlap > 0) {
        score += overlap * 2;
        reasons.push("termos em comum");
      }
      return { c, score, reason: reasons.join(" + ") };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max);
  return scored.map((s) => ({ ...s.c, reason: s.reason }));
}
