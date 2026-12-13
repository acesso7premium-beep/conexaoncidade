# REDESIGN MOBILE-FIRST — RELATÓRIO FASE 5 (Perto de Mim)

**Data:** 2026-10-02 · **Portal:** conexaonacidade.com.br (portal-novo, PM2 3250)

## Arquivos alterados
| Arquivo | Mudança |
|---|---|
| `proxy.ts` | segmento `perto` adicionado à whitelist (rota nova obriga registro — sem isso dava 404) |
| `lib/config.ts` | atalho "Perto de mim" do menu → `/perto` (era provisório `/servicos`) |
| `components/layout/bottom-nav.tsx` | aba **Perto** → `/perto` (+ estado ativo) |

## Componentes/rotas criados
- `app/(public)/perto/page.tsx` — página **Perto de mim**: geolocalização consentida + serviços públicos (ServiceCard), eventos futuros (EventCard), notícias da região (Cotia) e nota honesta sobre o guia de empresas (ainda sem páginas públicas). SEO completo (metadata, breadcrumb, JSON-LD).
- `components/perto/geolocalizar.tsx` (client) — botão **"Usar minha localização"**: `navigator.geolocation` só dispara **após o toque** (nunca automático); distância até o centro de Cotia calculada **no navegador** (haversine) — coordenadas nunca vão ao servidor (LGPD). Negado/erro/sem suporte → mensagem clara e a página segue com os resultados da cidade padrão.

## Funcionalidades implementadas
- "Perto" em todos os pontos de entrada (bottom nav + menu) com a rota real.
- Portal **nunca bloqueia** sem localização (requisito §16).
- Seções com dados reais apenas: serviços (tabela), eventos (agenda), notícias (query com cidade). Empresas/promoções: estado honesto com link para a busca — sem mock.

## Testes executados
- `npm test`: **81/81 PASS** · `npm run build`: **EXIT=0**.
- `/perto` interno e externo → **200**; seções renderizadas (título, botão de localização, serviços, eventos, notícias, nota de empresas).
- Bundle publicado contém `/perto` (bottom nav atualizada).

## Pendências
1. Guia comercial público (empresas) — seção ganha dados quando a tabela tiver leitura pública.
2. Validação visual: botão de geolocalização em Chrome Android/Safari iOS (fluxo permitir/negar) e layout 320–430px.

## Próximo passo recomendado
**FASE 6 — Personalização por Conexão ID** — depende do SSO do Conexão ID (login real), que ainda tem pendências externas (chave de serviço vazia no `.env` do backend + drift `category_id`). Alternativa recomendada enquanto isso: **FASE 7 — Analytics** (estender a allowlist de eventos e instrumentar menu/busca/nav), que não depende de terceiros.
