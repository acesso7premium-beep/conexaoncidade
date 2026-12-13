import { and, desc, isNull, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { articles } from "@/lib/db/schema/editorial";
import { articleVisibilitySql } from "@/lib/editorial/visibility";
import { siteConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

/** PRT 016 B04 — exportação CSV da auditoria SEO (somente leitura). */
export async function GET() {
  const db = getDb();
  if (!db) return new Response("banco indisponível", { status: 503 });
  const rows = await db.query.articles.findMany({
    where: and(
      articleVisibilitySql(new Date().toISOString()),
      or(isNull(articles.seoMetaDescription), isNull(articles.summaryPoints), isNull(articles.imageAlt))!
    ),
    orderBy: [desc(articles.publishedAt)],
    limit: 500,
    columns: { slug: true, title: true, seoMetaDescription: true, summaryPoints: true, imageAlt: true },
  });
  const header = "slug;titulo;sem_meta_descricao;sem_em_resumo;sem_alt_imagem;url";
  const lines = rows.map((a) =>
    [a.slug, `"${a.title.replaceAll('"', "'")}"`, !a.seoMetaDescription, !a.summaryPoints || a.summaryPoints.length === 0, !a.imageAlt, `${siteConfig.url}/noticia/${a.slug}`].join(";")
  );
  return new Response(`﻿${header}\n${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="auditoria-seo.csv"',
    },
  });
}
