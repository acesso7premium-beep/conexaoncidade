/**
 * VALIDAÇÃO DO FORMATO EDITORIAL JSON (seção 32).
 *
 * Compatível com o fluxo Notícias AI (Cadastro, Cadastro Manual, JSON,
 * Link, Lote). Toda importação passa por esta camada ANTES de persistir —
 * nunca gravar payload não validado.
 */

export interface ValidationError {
  path: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationError[];
}

export type NewsItemDestaque = "none" | "manchete" | "secundaria" | "destaque";

export interface NewsItemInput {
  categoria?: unknown;
  titulo?: unknown;
  slug?: unknown;
  subtitulo?: unknown;
  chapeu?: unknown;
  resumo?: unknown;
  conteudo?: unknown;
  fonte?: unknown;
  imagem?: unknown;
  tags?: unknown;
  seo?: unknown;
  destaque?: unknown;
  generateWebStory?: unknown;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VALID_DESTAQUES: NewsItemDestaque[] = ["none", "manchete", "secundaria", "destaque"];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateItem(item: unknown, index: number): ValidationError[] {
  const errors: ValidationError[] = [];
  const base = `noticias[${index}]`;

  if (!isObject(item)) {
    return [{ path: base, message: "deve ser um objeto" }];
  }

  const news = item as NewsItemInput;

  // Obrigatórios
  if (typeof news.titulo !== "string" || news.titulo.trim() === "") {
    errors.push({ path: `${base}.titulo`, message: "obrigatório (texto não vazio)" });
  }
  if (typeof news.slug !== "string" || !SLUG_PATTERN.test(news.slug)) {
    errors.push({
      path: `${base}.slug`,
      message: "obrigatório — apenas minúsculas, números e hífens (ex.: chuva-fecha-avenida)",
    });
  }
  if (typeof news.conteudo !== "string" || news.conteudo.trim() === "") {
    errors.push({ path: `${base}.conteudo`, message: "obrigatório (HTML editorial não vazio)" });
  }

  // Opcionais com tipo
  const stringFields: (keyof NewsItemInput)[] = [
    "categoria",
    "subtitulo",
    "chapeu",
    "resumo",
    "fonte",
  ];
  for (const field of stringFields) {
    const value = news[field];
    if (value !== undefined && value !== null && typeof value !== "string") {
      errors.push({ path: `${base}.${field}`, message: "deve ser texto" });
    }
  }

  // Imagem
  if (news.imagem !== undefined && news.imagem !== null) {
    if (!isObject(news.imagem)) {
      errors.push({ path: `${base}.imagem`, message: "deve ser um objeto" });
    } else {
      const image = news.imagem as Record<string, unknown>;
      for (const field of ["hero", "og", "card", "alt", "credito"]) {
        const value = image[field];
        if (value !== undefined && value !== null && typeof value !== "string") {
          errors.push({ path: `${base}.imagem.${field}`, message: "deve ser texto" });
        }
      }
      if (
        image.galeria !== undefined &&
        image.galeria !== null &&
        !Array.isArray(image.galeria)
      ) {
        errors.push({ path: `${base}.imagem.galeria`, message: "deve ser uma lista" });
      }
    }
  }

  // Tags
  if (news.tags !== undefined && news.tags !== null) {
    if (!Array.isArray(news.tags) || news.tags.some((t) => typeof t !== "string")) {
      errors.push({ path: `${base}.tags`, message: "deve ser uma lista de textos" });
    }
  }

  // SEO
  if (news.seo !== undefined && news.seo !== null) {
    if (!isObject(news.seo)) {
      errors.push({ path: `${base}.seo`, message: "deve ser um objeto" });
    } else {
      const seo = news.seo as Record<string, unknown>;
      for (const field of ["meta_titulo", "meta_descricao"]) {
        const value = seo[field];
        if (value !== undefined && value !== null && typeof value !== "string") {
          errors.push({ path: `${base}.seo.${field}`, message: "deve ser texto" });
        }
      }
    }
  }

  // Destaque
  if (news.destaque !== undefined && news.destaque !== null) {
    if (!VALID_DESTAQUES.includes(news.destaque as NewsItemDestaque)) {
      errors.push({
        path: `${base}.destaque`,
        message: `deve ser um de: ${VALID_DESTAQUES.join(", ")}`,
      });
    }
  }

  // Web Story
  if (
    news.generateWebStory !== undefined &&
    typeof news.generateWebStory !== "boolean"
  ) {
    errors.push({ path: `${base}.generateWebStory`, message: "deve ser true ou false" });
  }

  return errors;
}

/** Valida o payload completo { noticias: [...] }. */
export function validateNewsImportPayload(payload: unknown): ValidationResult {
  if (!isObject(payload) || !Array.isArray((payload as { noticias?: unknown }).noticias)) {
    return {
      ok: false,
      errors: [{ path: "noticias", message: "obrigatório — lista de notícias" }],
    };
  }

  const noticias = (payload as { noticias: unknown[] }).noticias;
  if (noticias.length === 0) {
    return {
      ok: false,
      errors: [{ path: "noticias", message: "não pode ser vazio" }],
    };
  }

  const errors = noticias.flatMap((item, index) => validateItem(item, index));

  // Slugs duplicados dentro do mesmo lote
  const slugs = new Map<string, number[]>();
  noticias.forEach((item, index) => {
    if (isObject(item) && typeof (item as NewsItemInput).slug === "string") {
      const slug = (item as NewsItemInput).slug as string;
      slugs.set(slug, [...(slugs.get(slug) ?? []), index]);
    }
  });
  for (const [slug, indexes] of slugs) {
    if (indexes.length > 1) {
      errors.push({
        path: `noticias[${indexes[1]}].slug`,
        message: `slug "${slug}" duplicado neste lote`,
      });
    }
  }

  return { ok: errors.length === 0, errors };
}
