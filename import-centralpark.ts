/**
 * IMPORTAÇÃO SHOPPING CENTRAL PARK (PROMPT MESTRE) — material local preparado.
 * Lê os JSONs da pasta local (copiada para centralpark-import/), valida o
 * PADRÃO, associa texto+imagens pelos prefixos numéricos, faz upload já
 * realizado em /uploads/centralpark/, cadastra e publica.
 * Uso: npx tsx import-centralpark.ts
 */
import { and, eq } from "drizzle-orm";
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}
import * as fs from "node:fs";
import * as path from "node:path";

import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { authors, categories, cities } from "@/lib/db/schema/taxonomy";
import { slugify, transitionArticle } from "@/lib/services/article-service";
import { getSystemActor, importAndAutoApprove } from "@/lib/editorial/autoapprove";
import { auditEditorial } from "@/lib/editorial/audit";
import { findDuplicateArticle } from "@/lib/radar/duplicates";
import type { ArticleInput } from "@/lib/services/article-service";

const FOLDER = path.join(process.cwd(), "centralpark-import");
const MEDIA_BASE = "/uploads/centralpark";
const CREDITO_PADRAO = "Divulgação: Shopping Central Park";

interface JsonNoticia {
  categoria: string;
  titulo: string;
  slug: string;
  subtitulo?: string;
  chapeu?: string;
  resumo?: string;
  conteudo: string;
  fonte: string;
  imagem: {
    hero: string;
    og?: string;
    card?: string;
    alt?: string;
    credito?: string;
    galeria?: string[];
  };
  tags: string[];
  seo?: { meta_titulo?: string; meta_descricao?: string };
  destaque?: string;
  generateWebStory?: boolean;
}

// Prefixo numérico → chave sanitizada no servidor (mesmo conteúdo compartilha chave)
const IMAGE_MAP: Record<string, string> = {
  "001_01_Páscoa Encantada - Arte.jpg": "001_01.jpg",
  "001_02_Exposição O Mundo de Alice 2.jpg": "001_02.jpg",
  "001_02_Exposição O Mundo de Alice 2(1).jpg": "001_02.jpg",
  "001_03_Baralho.jpg": "001_03.jpg",
  "002_01_Festival Gastronômico - Arte.jpg": "002_01.jpg",
  "002_02_Festival 1.jpg": "002_02.jpg",
  "002_03_Festival 2.jpg": "002_03.jpg",
  "002_04_Festival 3.jpg": "002_04.jpg",
  "002_05_Festival 4.jpg": "002_05.jpg",
  "002_06_Festival 5.jpg": "002_06.jpg",
  "003_01_Festival Gastronômico - Arte.jpg": "002_01.jpg",
  "003_02_Festival 1.jpg": "002_02.jpg",
  "003_02_Festival 1(1).jpg": "002_02.jpg",
  "003_03_Festival 5.jpg": "002_06.jpg",
  "003_03_Festival 5(1).jpg": "002_06.jpg",
  "003_04_Festival 4.jpg": "002_05.jpg",
  "003_04_Festival 4(1).jpg": "002_05.jpg",
  "003_05_Festival 3.jpg": "002_04.jpg",
  "003_05_Festival 3(1).jpg": "002_04.jpg",
  "003_06_Festival 2.jpg": "002_03.jpg",
  "003_06_Festival 2(1).jpg": "002_03.jpg",
  "004_01_Shopping Central Park -AE.jpg": "004_01.jpg",
  "004_01_Shopping Central Park -AE(1).jpg": "004_01.jpg",
  "004_02_Adoção Pet Arte.jpeg": "004_02.jpeg",
  "004_02_Adoção Pet Arte(1).jpeg": "004_02.jpeg",
  "005_01_Shopping Central Park -AE.jpg": "004_01.jpg",
  "005_01_Shopping Central Park -AE(1).jpg": "004_01.jpg",
  "005_02_Lojas Americanas.jpeg": "005_02.jpeg",
  "005_02_Lojas Americanas(1).jpeg": "005_02.jpeg",
  "006_01_Percurso Corrida.jpeg": "006_01.jpeg",
  "006_02_Corrida de rua - Credito - Freepik-IA.jpg": "006_02.jpg",
  "006_03_Shopping Central Park Run.jpg": "006_03.jpg",
};

function dataDaFonte(fonte: string): string | null {
  const m = fonte.match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T00:00:00Z` : null;
}

function mediaUrl(nome: string | undefined | null): string | null {
  if (!nome) return null;
  const key = IMAGE_MAP[nome];
  return key ? `${MEDIA_BASE}/${key}` : null;
}

async function main() {
  const db = getDb();
  if (!db) throw new Error("Banco indisponível.");

  const city = await db.query.cities.findFirst({
    where: eq(cities.slug, "vargem-grande-paulista"),
  });
  if (!city) throw new Error("Cidade vargem-grande-paulista não cadastrada.");

  // Autor padrão do portal
  let authorId = (
    await db.query.authors.findFirst({ where: eq(authors.slug, "benilton-freitas") })
  )?.id;
  if (!authorId) {
    const [novo] = await db.insert(authors).values({
      name: "Benilton Freitas",
      slug: "benilton-freitas",
    }).returning({ id: authors.id });
    authorId = novo.id;
    console.log("Autor Benilton Freitas criado:", novo.id);
  }

  const actor = await getSystemActor();
  const arquivos = fs.readdirSync(FOLDER).filter((f) => f.endsWith(".txt")).sort();
  const relatorio: Record<string, unknown>[] = [];

  for (const arq of arquivos) {
    const num = arq.slice(0, 3);
    try {
      const raw = fs.readFileSync(path.join(FOLDER, arq), "utf-8");
      const data = JSON.parse(raw);
      const n: JsonNoticia = data.noticias?.[0];
      if (!n) {
        relatorio.push({ numero: num, titulo: arq, status: "ERRO DE VALIDAÇÃO", observacoes: ["JSON sem noticias[]"] });
        continue;
      }

      // Duplicidade
      const dup = await findDuplicateArticle({ url: "", title: n.titulo });
      const slugExistente = await db.query.articles.findFirst({ where: eq(articles.slug, n.slug) });
      if (dup || slugExistente) {
        relatorio.push({ numero: num, titulo: n.titulo, arquivo: arq, status: "JÁ EXISTENTE", observacoes: ["Título ou slug já publicados"] });
        console.log(`[${num}] JÁ EXISTENTE — ${n.titulo.slice(0, 60)}`);
        continue;
      }

      const category = await db.query.categories.findFirst({
        where: eq(categories.slug, slugify(n.categoria)),
      });
      if (!category) {
        relatorio.push({ numero: num, titulo: n.titulo, arquivo: arq, status: "ERRO DE VALIDAÇÃO", observacoes: [`Categoria inexistente: ${n.categoria}`] });
        console.log(`[${num}] ERRO — categoria inexistente: ${n.categoria}`);
        continue;
      }

      const hero = mediaUrl(n.imagem.hero);
      const og = mediaUrl(n.imagem.og ?? n.imagem.hero);
      const card = mediaUrl(n.imagem.card ?? n.imagem.hero);
      const galeria = (n.imagem.galeria ?? [])
        .map((g) => mediaUrl(g))
        .filter((u): u is string => Boolean(u));
      // Crédito: explícito no JSON; senão identificação institucional (PADRÃO §19).
      // A imagem 006_02 declara no próprio nome: Crédito Freepik-IA.
      const creditHero = n.imagem.credito || CREDITO_PADRAO;

      const input: ArticleInput = {
        title: n.titulo,
        slug: n.slug,
        content: n.conteudo,
        subtitle: n.subtitulo ?? n.resumo ?? null,
        chapeu: n.chapeu ?? null,
        fonte: n.fonte,
        originalUrl: null,
        originalPublishedAt: dataDaFonte(n.fonte),
        imageCard: card, imageHero: hero, imageOg: og,
        imageAlt: n.imagem.alt ?? (hero ? `Imagem: ${n.titulo}` : null),
        imageCredit: hero ? creditHero : null,
        galleryImages: galeria.map((u) => ({
          url: u,
          alt: null,
          credit: u.includes("006_02") ? "Freepik-IA" : CREDITO_PADRAO,
        })),
        categoryId: category.id,
        cityId: city.id,
        authorId,
        tagNames: n.tags,
        seoMetaTitle: n.seo?.meta_titulo || null,
        seoMetaDescription: n.seo?.meta_descricao || null,
        destaque: "none",
        generateWebStory: n.generateWebStory ?? false,
        summaryPoints: null,
      };

      const audit = auditEditorial({
        hasSource: true,
        originalPublishedAt: input.originalPublishedAt ?? null,
        title: n.titulo,
        content: n.conteudo,
        imageBelongsToArticle: Boolean(hero),
        hasImage: Boolean(hero),
        categoryValid: true,
        tags: n.tags,
        seoMetaDescription: input.seoMetaDescription ?? null,
        seoMetaTitle: input.seoMetaTitle ?? null,
        htmlHasScript: false,
        duplicate: false,
        excerpt: n.resumo ?? null,
      });

      const result = await importAndAutoApprove({
        sourceId: null,
        normalizedInput: input,
        title: n.titulo,
        url: n.fonte, // snapshot usa a identificação da fonte
        audit,
        actor,
      });
      if (!result.ok || !result.articleId) {
        relatorio.push({ numero: num, titulo: n.titulo, arquivo: arq, status: "ERRO DE CADASTRO", observacoes: [result.reason] });
        console.log(`[${num}] ERRO DE CADASTRO — ${result.reason}`);
        continue;
      }

      const pub = await transitionArticle(actor, result.articleId, "publicar");
      if (pub.error) {
        relatorio.push({ numero: num, titulo: n.titulo, arquivo: arq, status: "ERRO DE CADASTRO", observacoes: [`publicação: ${pub.error}`] });
        console.log(`[${num}] ERRO AO PUBLICAR — ${pub.error}`);
        continue;
      }

      relatorio.push({
        numero: num,
        titulo: n.titulo,
        arquivo: arq,
        data_original: input.originalPublishedAt,
        cidade: "Vargem Grande Paulista",
        imagens: [hero, ...galeria].filter(Boolean),
        imagem_principal: hero,
        status: "PUBLICADA",
        id: result.articleId,
        slug: n.slug,
        url: `https://conexaonacidade.com.br/noticia/${n.slug}`,
        observacoes: [],
      });
      console.log(`[${num}] PUBLICADA — ${n.titulo.slice(0, 60)}`);
    } catch (e) {
      relatorio.push({ numero: num, titulo: arq, status: "ERRO DE VALIDAÇÃO", observacoes: [e instanceof Error ? e.message : String(e)] });
      console.log(`[${num}] ERRO — ${e instanceof Error ? e.message : "desconhecido"}`);
    }
  }

  fs.writeFileSync(path.join(FOLDER, "resultado-importacao.json"), JSON.stringify(relatorio, null, 2));
  console.log("RESUMO:", relatorio.map((r) => `${r.numero}:${r.status}`).join(" "));
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
