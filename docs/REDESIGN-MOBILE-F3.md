# REDESIGN MOBILE-FIRST — RELATÓRIO FASE 3 (Busca Universal)

**Data:** 2026-10-02 · **Portal:** conexaonacidade.com.br (portal-novo, PM2 3250)

## Arquivos alterados
| Arquivo | Mudança |
|---|---|
| `app/(public)/busca/page.tsx` | reescrita — abas **Tudo / Notícias / Eventos / Serviços / Empregos** (links server-side, `?tipo=`, ativa em amarelo, contagens por aba); visão "Tudo" com seções por fonte e "Ver todas (n) →"; notícias preservam paginação e filtros; estado vazio global; sugestões rápidas mantidas |
| `lib/data/universal-search.ts` | **novo** — busca multi-fonte: notícias (query existente), eventos, serviços e empregos (filtro case/acento-insensível pt-BR: "saude" encontra "Saúde"); eventos futuros primeiro; limites por aba; cidade filtra notícias + eventos + empregos |
| `components/news/event-card.tsx` | **novo** — card de evento extraído do markup real da `/agenda` (reuso) |
| `components/news/job-card.tsx` | **novo** — card de vaga (empresa, cargo, tipo, modalidade, salário, prazo) |

## Funcionalidades implementadas
- Busca deixa de ser só notícias: **notícias + eventos + serviços + empregos** numa só consulta.
- Arquitetura não limitada a notícias — novas fontes (empresas/guia comercial quando a tabela existir, locais, profissionais) entram como +1 bloco em `universal-search.ts` e +1 aba (o banco ainda não tem tabela pública de empresas — sem mock, sem aba vazia).
- URLs compartilháveis por aba (`/busca?q=x&tipo=eventos`); SEO preservado (metadata/breadcrumb/JSON-LD idênticos).
- Reuso: `ServiceCard`, `ArticleGrid`, `EmptyState`, `SearchBox`, dados de `directory.ts`.

## Testes executados
- `npm test`: **81/81 PASS** · `npm run build`: **EXIT=0**.
- `q=saude` → "Tudo" renderiza as 4 seções; abas eventos/serviços/empregos/notícias (página 2) → 200.
- `q=xyzabc123` → estado vazio global ✓ · `q=saúde` encontra "Saúde" (acento-insensível) ✓.
- Externo: `/busca?q=cotia` e `/busca?q=evento` → 200 com abas renderizadas; home 200.

## Pendências
1. Fonte "Empresas" aguarda a tabela do Guia Comercial (painel) ganhar leitura pública — aba entra na hora.
2. Validação visual das abas e das seções no navegador (320–430px e desktop).

## Próximo passo recomendado
**FASE 4 — Home mobile** (tabs Início/Últimas/Cotia/Região, destaque carrossel, Últimas compactas, carrossel EVENTOS EM COTIA).
