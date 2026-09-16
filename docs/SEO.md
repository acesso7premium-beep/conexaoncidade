# SEO — Portal Conexão na Cidade

## Domínio (atualizado 2026-09-16)

O novo portal é publicado em **https://portal.conexaonacidade.com.br**.
Canonicals, sitemaps e JSON-LD seguem `NEXT_PUBLIC_SITE_URL` (por
ambiente) — ao assumir o domínio raiz no cutover, basta trocar a
variável no ambiente de produção, junto com os 301s do site antigo
(docs/MIGRATION.md).

## URLs limpas (seção 49)

```
/noticia/{slug}          /cotia            /cotia/saude
/itapevi                 /categoria/saude  /tema/chuvas
/autor/{slug}            /agenda           /empregos
/tv                      /explica          /agora
/servicos/{servico}      /tempo/{cidade}   /busca
```

Slugs desconhecidos → `notFound()` (404 real), nunca página fantasma.

## Metadados e estruturados

- `lib/seo.ts` centraliza `buildMetadata`, canonical, OpenGraph e Twitter
  Cards.
- JSON-LD apenas com schema compatível com o conteúdo real:
  `NewsMediaOrganization` (no layout), `NewsArticle`, `BreadcrumbList`,
  `Person` (autor), `VideoObject`, `Event`, `JobPosting` nas fases
  correspondentes. **Nunca schema enganoso para forçar rich result.**

## Sitemaps e feeds

| Artefato | Rota | Status |
|---|---|---|
| Sitemap XML | `/sitemap.xml` | ✅ estático atual |
| News Sitemap | `/news-sitemap.xml` | Fase 3 |
| Image/Video Sitemap | Fase 12 | Planejado |
| RSS | `/rss.xml` | Fase 3 |

## Redirecionamento do site antigo (seção 50 — CRÍTICO)

1. Antes do cutover: inventariar **todas** as URLs atuais do site antigo.
2. Preencher `redirects` (`old_url → new_url`, status 301).
3. Preservar slug, canonical, data, autor, conteúdo, imagens e SEO sempre
   que possível.
4. Nunca apagar o acervo durante a migração.
5. Validar cada 301 em staging antes de produção.
Ver docs/MIGRATION.md.

## Performance como fator de ranking (seção 56)

Metas: **LCP < 2,5 s · INP < 200 ms · CLS < 0,1**.
Práticas: lazy loading, imagens responsivas (`fill` + `sizes`), code
splitting, fontes com `next/font` + `display: swap`, preload criterioso,
zero script desnecessário.
