# Segurança do Conexão Ads

## Clique e redirecionamento

- Tokens HMAC opacos (`createClickToken`) — sem IDs incrementais,
  verificação em tempo constante, sem estado servidor.
- `safeRedirectTarget`: somente `http:`/`https:`; nenhum `javascript:`,
  `data:`, `file:` (testado).
- QR: token aleatório não enumerável.

## Anti-fraude de impressão

- Bots/crawlers descartados (regra de UA + ausência de UA).
- Sessão + campanha + slot deduplicados em 10 min.
- Preview/admin não geram métricas.

## Criativos

- Upload: apenas JPEG/PNG/WebP/GIF até 3 MB; hash de conteúdo.
- `html_safe`: HTML sanitizado (allowlist) — nunca JS arbitrário.
- Nada entra em veiculação sem validação no CMS.

## Dados

- RBAC: só perfis autorizados (`canManageTaxonomy`) criam/alteram
  campanhas, criativos e posições — com CSRF em toda mutação.
- Tabelas de eventos somente-appenda no motor; relatórios em rota
  autenticada.
- Anunciantes não veem métricas de outros anunciantes (filtro por
  `advertiser_id`).

## Limites

- Programática (Google Ad Manager) NÃO integrada: `ads.txt` sem
  sellers (BLOQUEADO POR CREDENCIAL — seções 65/66).
- Pagamentos: sem gateway até credenciais (BLOQUEADO POR CREDENCIAL).
