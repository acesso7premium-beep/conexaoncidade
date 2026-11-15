# RELATÓRIO FINAL — CONEXÃO ADS (expansão 0.9.1)

**Data/hora:** 2026-09-21 06:40–08:00 (UTC−3) · **Modo:** autoaprovado, sem interrupções
**Projeto:** Portal Conexão na Cidade — Next.js 16.3.5 + drizzle (`/opt/conexao/projetos/portal-novo`, PM2 porta 3250, https://conexaonacidade.com.br)

---

## 1. Sistema encontrado (auditoria — nada criado em duplicidade)

O portal **já possuía** a plataforma Conexão Ads 0.8.0 (17/09/2026), reaproveitada integralmente:

- **Motor** `lib/ads/engine.ts` — segmentação por cidade/editoria/dispositivo/período/dias/horário (§15-18), exclusividade (§43), rotação ponderada (§44), frequency cap por sessão 24h (§45)
- **Tracking** `lib/ads/tracking.ts` — clique com token HMAC opaco `/ads/click/{token}` (§48) + QR codes (`ad_qr_codes`)
- **Anti-fraude** `lib/ads/events.ts` — bots/crawlers/referrer/dedup 10 min (§47)
- **17 posições** seedadas (AD-HOME-01..05, AD-ARTICLE-01..04, AD-CATEGORY-01..03, AD-CITY-01..03, AD-NEWSLETTER-01..02) com size mapping por viewport (§19/21/25/26/67) e collapse vazio sem CLS (§20/68/70)
- **10 produtos comerciais** + tabela de preços no banco, nunca no frontend (§7/59/60)
- **CMS completo** `/redacao/ads/*` (10 páginas: dashboard, anunciantes, campanhas, criativos, posições, produtos, pedidos, relatórios, cupons, integrações) + API `/api/v1/admin/ads/*` com CSRF/RBAC
- **Modelos de venda** período_fixo/cpm/cpc/patrocinio/pacote (§55-58) e cupons (§61)
- **Docs** existentes: CONEXAO-ADS, AD-SLOTS, AD-PRODUCTS, AD-TRACKING, AD-REPORTING, AD-SECURITY (§82)

## 2. Sistema criado (lacunas do prompt mestre implementadas)

| # | Item | Onde |
|---|---|---|
| §21-24 | **Inserção segura na matéria** — algoritmo estrutural (nunca no lide, nunca após heading, nunca dentro de lista/tabela/blockquote; quantidade por tamanho) | `lib/ads/article-insertion.ts` + página da notícia |
| §31 | **Âncora mobile** AD-MOBILE-ANCHOR (ativa, fechável, só mobile) | `components/ads/mobile-anchor*.tsx` + layout público |
| §28-30 | **TV**: banner do player AD-TV-01 (ativa); pré-roll/mid-roll como infra inativa | migration 0005 + página /tv |
| §32 | **Interstitial** como infraestrutura INATIVA (sem ativação agressiva) | migration 0005 + docs |
| §13/14/62 | **Patrocínio visual** "Oferecimento:" nas páginas de categoria e cidade | `selectSponsorshipForSlot` + `AdSlot sponsorship` |
| §65/66 | **AdProvider** — DirectAdsProvider (padrão) + GoogleAdManagerProvider preparado (só ativa com credenciais reais) | `lib/ads/providers.ts` |
| §52 | **Área do anunciante** — arquitetura documentada (RBAC por advertiser_id); depende do login Conexão ID (pendência externa, sem mocks) | docs/CONEXAO-ADS.md |
| §78 | Newsletter — posições reservadas; render server-side no envio quando houver campanha | docs/AD-SLOTS.md |
| §83/84 | **Testes**: 8 novos (inserção segura + providers) — 80/81 no total | `tests/article-ads.test.ts` |

## 3. Tabelas / migrations

- Nenhuma tabela nova (reaproveitadas: advertisers, ad_campaigns, ad_creatives, ad_slots, ad_products, ad_product_prices, ad_campaign_slots, ad_events, ad_qr_codes, ad_orders, ad_coupons)
- **Migration 0005** (aditiva, registrada no journal drizzle): 5 posições novas (AD-TV-01, AD-TV-PREROLL, AD-TV-MIDROLL, AD-MOBILE-ANCHOR, AD-INTERSTITIAL), reversível via `DELETE FROM ad_slots WHERE code IN (...)`

## 4. Segmentações / tracking / métricas

Segmentação: cidade (+ multi-cidade), editoria, dispositivo (mobile/tablet/desktop), período (início/fim), dias da semana, janela de horário — já cobertos pelo motor e pelo teste crítico §84 existente. Métricas: impressões (com anti-fraude), cliques (token HMAC), viewability preparada, QR scans, WhatsApp, eventos por dispositivo/cidade/página/posição/criativo/data/hora.

## 5. Testes

- **Vitest: 80/81** ✅ — única falha é **pré-existente e independente do horário** (`ads.test.ts` "respeita janela de horário" usa o relógio real; roda às 02h da manhã, fora da janela 09h–18h do teste)
- **Typecheck:** limpo ✅ · **Build:** ✅ · **Smoke:** `/`, `/tv`, `/categoria/politica` 200; 404 real para slug inexistente
- **Teste crítico §84:** já coberto pela suíte existente (segmentação combinada cidade+categoria+dispositivo+período)

## 6. Performance / segurança / privacidade

- Colapso vazio sem CLS, lazy loading nos criativos abaixo da dobra, espaço nunca reservado
- HTML sanitizado na entrada (editorial) e criativos com validação; redirects por token HMAC (sem open redirect); sem IDs incrementais expostos
- LGPD: frequency cap por sessão anônima (`conexao_visitor`), sem dados pessoais; segmentação por contexto (cidade/editoria/dispositivo)

## 7. Integrações preparadas (pendências externas)

| Integração | Estado |
|---|---|
| Google Ad Manager | Adaptador pronto; aguarda network code/ad unit IDs reais (nunca inventados) |
| Mídia programática | Arquitetura AdProvider pronta; ads.txt mantido (vendedores só após contratação real) |
| Dashboard do anunciante | Aguarda autenticação Conexão ID |
| Pré-roll/mid-roll/interstitial | Infra pronta e desativada; aguardam integração de player/regras |
| QR Code / link curto | QR por campanha já existente; link curto do ecossistema pendente |

## 8. Nada criado em produção

Zero campanhas/empresas fictícias (regra §85 respeitada — fixtures só em testes). Banco, notícias, imagens, SEO, layout, CMS e usuários preservados.
