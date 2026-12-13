import type { ArticleInput } from "@/lib/services/article-service";

/** Converte FormData do CMS em ArticleInput (compartilhado criar/editar). */

export function nullable(value: FormDataEntryValue | null): string | null {
  const text = value ? String(value).trim() : "";
  return text === "" ? null : text;
}

export function textareaToList(value: FormDataEntryValue | null): string[] | null {
  const text = value ? String(value).trim() : "";
  if (!text) return null;
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

const SERVICE_FIELDS = [
  "Data",
  "Horário",
  "Local",
  "Endereço",
  "Preço",
  "Inscrição",
  "Prazo",
  "Telefone",
  "WhatsApp",
  "Site oficial",
] as const;

export const SERVICE_FIELD_LIST = SERVICE_FIELDS;

export function serviceInfoFromForm(form: FormData): Record<string, string> | null {
  const service: Record<string, string> = {};
  for (const field of SERVICE_FIELDS) {
    const value = String(form.get(`service_${field}`) ?? "").trim();
    if (value) service[field] = value;
  }
  return Object.keys(service).length > 0 ? service : null;
}

/** "url | alt | crédito" por linha — converte a galeria do formulário. */
function galleryFromForm(value: FormDataEntryValue | null): { url: string; alt?: string | null; credit?: string | null }[] | null {
  const text = value ? String(value).trim() : "";
  if (!text) return null;
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [url, alt, credit] = line.split("|").map((part) => part.trim());
      return { url, alt: alt || null, credit: credit || null };
    })
    .filter((item) => item.url);
}

export function articleInputFromForm(form: FormData): ArticleInput {
  return {
    title: String(form.get("title") ?? ""),
    slug: String(form.get("slug") ?? ""),
    chapeu: nullable(form.get("chapeu")),
    subtitle: nullable(form.get("subtitle")),
    content: String(form.get("content") ?? ""),
    summaryPoints: textareaToList(form.get("summary_points")),
    serviceInfo: serviceInfoFromForm(form),
    fonte: nullable(form.get("fonte")),
    originalUrl: nullable(form.get("original_url")),
    imageHero: nullable(form.get("image_hero")),
    imageOg: nullable(form.get("image_og")),
    imageCard: nullable(form.get("image_card")),
    imageAlt: nullable(form.get("image_alt")),
    imageCredit: nullable(form.get("image_credit")),
    seoMetaTitle: nullable(form.get("seo_meta_titulo")),
    seoMetaDescription: nullable(form.get("seo_meta_descricao")),
    destaque: (form.get("destaque") as ArticleInput["destaque"]) ?? "none",
    generateWebStory: form.get("generate_web_story") === "on",
    categoryId: nullable(form.get("category_id")),
    cityId: nullable(form.get("city_id")),
    authorId: nullable(form.get("author_id")),
    topicId: nullable(form.get("topic_id")),
    latitude: nullable(form.get("latitude")),
    longitude: nullable(form.get("longitude")),
    galleryImages: galleryFromForm(form.get("gallery_images")),
    // MÓDULO B — correção manual da natureza editorial.
    nature: (form.get("nature") as ArticleInput["nature"]) ?? null,
    natureReason: nullable(form.get("nature_reason")),
    tagNames: String(form.get("tags") ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  };
}
