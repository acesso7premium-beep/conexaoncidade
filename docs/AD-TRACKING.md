# Rastreamento de Cliques, Impressões e QR

## Tokens de clique (seção 48)

`createClickToken(campaignId, creativeId)` → `base64url(payload).HMAC`
— token opaco, sem IDs incrementais expostos, sem estado no servidor.
`verifyClickToken` valida a assinatura em tempo constante
(`timingSafeEqual`) antes de resolver o destino. Adulteração ⇒ rejeitado.

Fluxo: criativo aponta para `/ads/click/<token>` → valida → registra
clique (impressão válida nos últimos 7 dias; UA não-bot) → redireciona
apenas para http/https (`safeRedirectTarget` — bloqueia
`javascript:`, `file:`, etc.).

## Impressões (anti-fraude — seções 47/74)

`recordAdImpression`: descarta crawlers/bots; deduplica por sessão +
slot + campanha em 10 min; ignora preview/admin. Métricas honestas.

## QR codes (seção 49)

Token aleatório (`createQrToken`, UUID sem hífen) por campanha em
`ad_qr_codes`. `/ads/qr/<token>` valida, registra `qr_scans` e
redireciona. Sem enumeração possível.

## Auditoria

Toda impressão/clique/scan gravado com timestamps e contexto (slot,
cidade, dispositivo) em tabelas próprias (`ad_impressions`,
`ad_clicks`, `ad_qr_scans`) — base dos relatórios.
