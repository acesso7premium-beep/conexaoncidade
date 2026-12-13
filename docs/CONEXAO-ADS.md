# Conexão Ads — Plataforma de Publicidade

> Implementado. Motor de anúncios próprio com segmentação, rotação,
> controle de frequência, rastreamento anti-fraude e CMS completo —
> SEM dependência de rede externa. Mídia programática (Google Ad
> Manager) permanece BLOQUEADO POR CREDENCIAL (seções 65/66); o
> `ads.txt` não lista nenhum vendedor enquanto isso.

## Componentes

| Camada | Onde |
|---|---|
| Segmentação pura | `lib/ads/engine.ts` (`matchesTargeting`, `selectAdForSlot`) |
| Tokens HMAC de clique/QR | `lib/ads/tracking.ts` |
| Impressões/anti-fraude/cliques | `lib/ads/events.ts` |
| Componente de slot (SSR, colapsa vazio) | `components/ui/ad-slot.tsx` |
| Rotas de clique e QR | `/ads/click/[token]`, `/ads/qr/[token]` |
| CMS | `/redacao/ads/*` (dashboard, anunciantes, campanhas, criativos, posições, produtos, relatórios, pedidos, cupons, integrações) |
| API | `/api/v1/admin/ads/*` |

## Decisão de veiculação (`selectAdForSlot`)

1. Campanha ativa dentro do período (status `ativa`, `starts_at`/`ends_at`).
2. Segmentação compatível: cidade, editoria, dispositivo, faixa de horário.
3. **Exclusividade** de produto vence tudo.
4. Rotação ponderada (`weight`) entre as demais.
5. Frequency cap por sessão e por campanha (default configurável).
6. Sessão por cookie (`sessionKeyForAds`); cache por 2 min na página.

## Integridade

- Slot sem anúncio ⇒ **colapsa** (nada de CLS, nada de espaço vazio).
- Rótulo PUBLICIDADE/PATROCINADO sempre presente, inclusive nativo.
- Criativo responsivo por viewport (`all`/`desktop`/`tablet`/`mobile`).
- Mime/3 MB/HTML sanitizado antes de ativar criativo.
- Editor admin vê o código do slot (conferência); visitante só o criativo.

## Métricas honestas (seções 47/72)

Bots/crawlers descartados; preview/admin não contam; refresh e recarga
dentro de 10 min na mesma sessão não contam novamente. Relatórios por
campanha, criativo, posição e dia (impressões, cliques, CTR, QR scans).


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
