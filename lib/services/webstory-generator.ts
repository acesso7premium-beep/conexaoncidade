/**
 * GERADOR DE WEB STORIES (seções 2-12) — derivadas da matéria.
 * Usa SOMENTE informações reais da notícia: hero + galeria + resumo +
 * corpo. Condensa texto para o formato visual, nunca inventa fatos.
 * 5-10 telas: capa → lide → informação → detalhe → dados → impacto →
 * CTA final "Leia a notícia completa".
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { webstories, webstorySlides } from "@/lib/db/schema/media";
import { stripHtmlForSpeech } from "@/lib/format";

export interface StorySlide {
  imageUrl: string | null;
  text: string;
  position: number;
  linkUrl: string | null;
}

export interface GenerateWebStoryResult {
  ok: boolean;
  storyId?: string;
  slug?: string;
  error?: string;
}

/** Fatia frases respeitando limites (sem cortar no meio de palavra). */
function sentences(text: string, max: number): string[] {
  const parts = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  let current = "";
  for (const part of parts) {
    if ((current + " " + part).length > max && current) {
      out.push(current);
      current = part;
    } else {
      current = current ? `${current} ${part}` : part;
    }
  }
  if (current) out.push(current);
  return out.slice(0, 12);
}

function cleanHtml(html: string): string {
  return stripHtmlForSpeech(html);
}

export async function generateWebStory(articleId: string): Promise<GenerateWebStoryResult> {
  const db = getDb();
  if (!db) return { ok: false, error: "Banco indisponível." };

  const article = await db.query.articles.findFirst({
    where: eq((await import("@/lib/db/schema/editorial")).articles.id, articleId),
    with: { category: true, city: true },
  });
  if (!article) return { ok: false, error: "Notícia não encontrada." };
  if (article.status !== "publicada") {
    return { ok: false, error: "Somente notícias publicadas geram Web Story." };
  }

  const portalUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://conexaonacidade.com.br";
  const articleUrl = `${portalUrl}/noticia/${article.slug}`;

  // Imagens REAIS apenas (seções 7/60): hero + galeria. Sem inventar URL.
  const galleryImages: { url: string; alt?: string | null; credit?: string | null }[] =
    (article.galleryImages as { url: string; alt?: string | null; credit?: string | null }[]) ?? [];
  const images: string[] = [];
  if (article.imageHero) images.push(article.imageHero);
  for (const g of galleryImages) {
    if (g?.url && !images.includes(g.url)) images.push(g.url);
  }

  // Texto condensado do conteúdo real
  const plain = cleanHtml(article.content ?? "");
  const paragraphChunks = sentences(plain, 160);

  const lide = article.subtitle ?? paragraphChunks[0] ?? "";
  const slides: StorySlide[] = [];

  // Tela 1 — Capa: imagem principal + título
  slides.push({
    imageUrl: images[0] ?? null,
    text: article.title,
    position: 0,
    linkUrl: null,
  });

  // Tela 2 — Lide
  if (lide) {
    slides.push({ imageUrl: images[1] ?? images[0] ?? null, text: lide, position: 1, linkUrl: null });
  }

  // Telas 3-6 — informação/detalhes/dados do corpo real
  const extra = paragraphChunks.filter((c) => c !== lide).slice(0, 4);
  for (const chunk of extra) {
    slides.push({
      imageUrl: images[(slides.length + 1) % Math.max(1, images.length)] ?? images[0] ?? null,
      text: chunk,
      position: slides.length,
      linkUrl: null,
    });
  }

  // Contexto: cidade/categoria reais
  if (article.city?.name || article.category?.name) {
    const context = [
      article.city?.name ? `Em ${article.city.name}` : null,
      article.category?.name ? `Editoria: ${article.category.name}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    if (context) {
      slides.push({
        imageUrl: images[0] ?? null,
        text: context,
        position: slides.length,
        linkUrl: null,
      });
    }
  }

  // Tela final — CTA real (seção 9)
  slides.push({
    imageUrl: null,
    text: "Leia a notícia completa no Portal Conexão na Cidade.",
    position: slides.length,
    linkUrl: articleUrl,
  });

  if (slides.length < 5) {
    return { ok: false, error: "Conteúdo insuficiente para gerar a Web Story." };
  }

  // Persistência idempotente: uma story por notícia (regenera sobre a existente)
  const existing = await db.query.webstories.findFirst({
    where: eq(webstories.articleId, articleId),
  });
  const slug = `${article.slug}-story`;
  let storyId = existing?.id ?? null;

  if (storyId) {
    await db.delete(webstorySlides).where(eq(webstorySlides.webstoryId, storyId));
    await db
      .update(webstories)
      .set({ title: article.title, slug, status: "publicada", publishedAt: new Date() })
      .where(eq(webstories.id, storyId));
  } else {
    const inserted = await db
      .insert(webstories)
      .values({
        articleId,
        title: article.title,
        slug,
        status: "publicada",
        publishedAt: new Date(),
      })
      .returning({ id: webstories.id });
    storyId = inserted[0].id;
  }

  for (const slide of slides) {
    await db.insert(webstorySlides).values({
      webstoryId: storyId!,
      text: slide.text,
      imageUrl: slide.imageUrl,
      position: slide.position,
      linkUrl: slide.linkUrl,
    });
  }

  return { ok: true, storyId: storyId ?? undefined, slug };
}
