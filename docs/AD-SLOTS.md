# Mapa de Posições Publicitárias (AD Slots)

Mapa estável seedado na migração 0004 — novos slots criados no CMS
entram no mapa. 17 posições:

| Código | Nome | Página | Desktop | Tablet | Mobile |
|---|---|---|---|---|---|
| AD-HOME-01 | Impacto Premium | home | 970x250/970x90/728x90 | 728x90 | 320x100/320x50 |
| AD-HOME-02 | Destaque | home | 970x90/728x90 | 728x90 | 320x100/320x50 |
| AD-HOME-03 | Impacto Lateral | home (sidebar) | 300x600/300x250 | 300x250 | 300x250 |
| AD-HOME-04 | Conexão Destaque | home (nativo) | — | — | — |
| AD-HOME-05 | TV / Destaque | home | 970x90/728x90 | 728x90 | 320x100 |
| AD-ARTICLE-01 | In-article 1 | article | 336x280/300x250 | 300x250 | 300x250 |
| AD-ARTICLE-02 | In-article 2 | article | 336x280/300x250 | 300x250 | 300x250 |
| AD-ARTICLE-03 | In-article 3 | article | 336x280/300x250 | 300x250 | 300x250 |
| AD-ARTICLE-04 | In-article 4 | article | 336x280/300x250 | 300x250 | 300x250 |
| AD-CATEGORY-01 | Topo de editoria | category | 970x90/728x90 | 728x90 | 320x100 |
| AD-CATEGORY-02 | Feed de editoria | category | 336x280/300x250 | 300x250 | 300x250 |
| AD-CATEGORY-03 | Sidebar de editoria | category | 300x600/300x250 | 300x250 | 300x250 |
| AD-CITY-01 | Topo da cidade | city | 970x90/728x90 | 728x90 | 320x100 |
| AD-CITY-02 | Feed da cidade | city | 336x280/300x250 | 300x250 | 300x250 |
| AD-CITY-03 | Sidebar da cidade | city | 300x600/300x250 | 300x250 | 300x250 |
| AD-NEWSLETTER-01 | Newsletter topo | newsletter | 728x90 | — | — |
| AD-NEWSLETTER-02 | Newsletter rodapé | newsletter | 728x90 | — | — |

## Regras

- Todo slot renderiza pelo `<AdSlot code="...">` (server component).
- `collapse_when_empty` = true em todos: sem anúncio, sem espaço.
- Slots de matéria respeitam o fluxo do texto (nunca cortam o lide).
- Rótulo PUBLICIDADE sempre; formato nativo usa PATROCINADO.


## 0.9.0 — Expansão (2026-09-21)

### Novas posições (migration 0005)
- `AD-TV-01` (ativa) — banner do player no Conexão TV.
- `AD-MOBILE-ANCHOR` (ativa) — âncora mobile: barra fixa inferior, fechável,
  veiculada só em dispositivo móvel, com frequency cap do motor.
- `AD-TV-PREROLL` / `AD-TV-MIDROLL` (INATIVAS — infraestrutura): vídeo
  publicitário antes/no meio do conteúdo; ativam somente com integração de
  player (16:9, duração, skippable/skip_after — seção 29/30 do prompt mestre).
- `AD-INTERSTITIAL` (INATIVA — infraestrutura): exige frequency cap,
  allowlist/blocklist de páginas e intervalo mínimo antes de qualquer
  ativação; nunca bloqueia páginas críticas (seção 32).

### Inserção segura na matéria (seções 21-24)
`lib/ads/article-insertion.ts` — algoritmo que fatia o HTML editorial em
pontos seguros (só após `</p>` de nível superior; nunca no lide, nunca
entre heading e parágrafo, nunca dentro de lista/tabela/blockquote) e
distribui `AD-ARTICLE-01..04` conforme o tamanho do conteúdo:
curta ≤1, média ≤2, longa ≤3, muito longa ≤4, com distância mínima.

### Patrocínio visual (seções 13/14/62)
`AdSlot sponsorship` — selo discreto "Oferecimento: [anunciante]" nas
páginas de categoria e cidade, alimentado pelas campanhas dos produtos
`patrocinio-editoria`/`patrocinio-cidade` (novo `selectSponsorshipForSlot`
no motor). Nunca altera a identidade editorial da página.

### AdProvider (seções 65/66)
`lib/ads/providers.ts` — abstração de veiculação: `DirectAdsProvider`
(padrão, motor próprio) + `GoogleAdManagerProvider` (preparado; só ativa
com `AD_PROVIDER=google-ad-manager` E `GAM_NETWORK_CODE` reais).
Venda direta mantém prioridade configurável.

### Área do anunciante (seção 52)
Arquitetura preparada: os dados já carregam `advertiser_id` em campanhas e
eventos; o dashboard público do anunciante depende do login Conexão ID
(autenticação de anunciante + isolamento RBAC por advertiser_id) — pendência
externa, documentada, sem mocks no frontend.

### Newsletter (seção 78)
`AD-NEWSLETTER-01/02` permanecem reservadas para o template de e-mail;
o render é feito no envio (server-side) quando houver campanha ativa.
