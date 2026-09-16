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
