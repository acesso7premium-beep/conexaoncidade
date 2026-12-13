# Migração — do site atual para o novo portal

> CRÍTICO (seções 50 e 72): o novo site **não pode destruir o SEO
> existente** nem apagar o acervo.

## Sequência obrigatória (seção 72)

1. Mapear aplicação atual (páginas, templates, comportamentos).
2. Mapear banco do site atual.
3. Mapear notícias (contagem, campos, HTML editorial).
4. Mapear imagens (URLs, originais, créditos).
5. Mapear autores.
6. Mapear categorias e tags.
7. Mapear URLs (todas — sitemap, Google Search Console, crawler).
8. Mapear SEO (titles, descriptions, canonicals, dados estruturados).
9. Gerar backup completo (banco + mídia).
10. **Testar restauração** do backup em ambiente isolado.
11. Criar staging com o novo portal.
12. Importar dados pelo formato JSON editorial (docs/EDITORIAL.md §8).
13. Validar conteúdo, imagens e metadados.
14. Testar redirects (item a item).
15. Testar SEO (sitemaps, canonicals, rich results).
16. Testar performance (LCP/INP/CLS).
17. Revisar e validar com o proprietário.
18. Somente então planejar o cutover.

## Importação (Fase 17)

- **Artigos**: `articles` (título, slug, chapéu, subtítulo, conteúdo
  sanitizado, fonte, imagens hero/og/card com crédito e alt, tags,
  SEO, destaque, `generate_web_story`).
- **Autores**: `authors` (nome, slug, bio, foto).
- **Categorias/Tags**: `categories`, `tags` + relacionamentos.
- **Mídia**: `media` com `original_url` e hash — gerar WebP/AVIF sem
  tocar no original (seção 41).
- **URLs antigas**: toda URL que mudar entra em `redirects` com **301**.
- **Validação antes de persistir**: campos obrigatórios, slug único,
  imagens alcançáveis, HTML sanitizado (seção 32).

## Regras inegociáveis

- Nunca apagar o acervo durante a migração.
- Preservar slug, canonical, data, autor, conteúdo, imagens e SEO sempre
  que possível.
- Nenhum 404 para URL que existia no site antigo — 301 ou página viva.
- Cutover com rollback pronto (ver abaixo).

## Estratégia de domínios

- **Agora:** site atual no domínio raiz (`conexaonacidade.com.br`) e novo
  portal em `portal.conexaonacidade.com.br` — convivem sem risco.
- **Cutover:** o domínio raiz passa a apontar para o novo portal; todas as
  URLs antigas que mudarem recebem 301 via tabela `redirects`.
- Canonicals acompanham `NEXT_PUBLIC_SITE_URL` do ambiente de produção.

## Rollback

1. Durante o cutover, o DNS/edge continua reversível (apontar de volta ao
   ambiente antigo em minutos, sem perda de dados).
2. Dados novos produzidos no portal após o cutover são exportados e
   reimportados se necessário (nada é perdido).
3. Decisão de rollback após monitoramento: erros, SEO, performance,
   comportamento do CMS.
