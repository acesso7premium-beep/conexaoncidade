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
