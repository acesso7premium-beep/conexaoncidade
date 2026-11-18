import sanitizeHtml from "sanitize-html";

/**
 * SANITIZAÇÃO DO HTML EDITORIAL (seção 15 do prompt mestre).
 *
 * Allowlist exata do padrão atual do portal:
 * <p> <h2> <blockquote> <strong> <ul> <li>
 * O lide com <p><strong>…</strong></p> é preservado.
 *
 * Regras:
 * - Sanitizar na ENTRADA (criação/importação), nunca na renderização.
 * - O conteúdo jornalístico NÃO é alterado na renderização — o que for
 *   permitido permanece intacto; o que não for permitido é descartado
 *   (nunca reinterpretado).
 */

const ALLOWED_TAGS = ["p", "h2", "blockquote", "strong", "ul", "li"];

const ALLOWED_ATTRIBUTES: Record<string, string[]> = {};

const ALLOWED_SCHEMES: string[] = [];

export function sanitizeEditorialHtml(input: string): string {
  return sanitizeHtml(input, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTRIBUTES,
    allowedSchemes: ALLOWED_SCHEMES,
    // Nunca aplicar protocolos relativos em atributos (não há atributos
    // permitidos, mas a regra permanece para evolução futura).
    allowProtocolRelative: false,
    // Conteúdo não permitido é descartado mantendo o texto interno
    // (ex.: <div>texto</div> vira "texto"), preservando a notícia.
    disallowedTagsMode: "discard",
  });
}

/**
 * RÓTULOS DE WIDGETS DE ACESSIBILIDADE DE SITES-FONTE (PRT 024 FASE F — F2).
 *
 * Importadores municipais às vezes raspam o RÓTULO do widget de
 * acessibilidade do site de origem como se fosse conteúdo jornalístico
 * (ex.: parágrafo solto "Accessibility Toolbar" após "Ouvidoria").
 *
 * Filtro de IMPORTAÇÃO, cirúrgico e honesto:
 * - remove SOMENTE parágrafos cujo texto integral é um rótulo conhecido
 *   de widget (exato, sem diferenciar maiúsculas, tolerante a tags
 *   internas e &nbsp;);
 * - parágrafos com qualquer outro conteúdo são preservados;
 * - a barra de acessibilidade PRÓPRIA do Portal (ArticleAccessibility)
 *   não passa por aqui — isto não é filtro de renderização; a
 *   funcionalidade de a11y do Portal permanece intacta.
 */
const WIDGET_LABELS = [
  "accessibility toolbar",
  "toolbar de acessibilidade",
  "barra de acessibilidade",
];

export function stripWidgetNoise(html: string): string {
  return html.replace(/<p>([\s\S]*?)<\/p>/gi, (match, inner: string) => {
    const text = inner
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&#160;/gi, " ")
      .trim();
    if (WIDGET_LABELS.includes(text.toLowerCase())) return "";
    return match;
  });
}
