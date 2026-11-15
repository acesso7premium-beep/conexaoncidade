# Distribuição Multicanal

Notícia → Web Story · Traduções EN/ES · Telegram · WhatsApp · Conexão ID ·
Newsletter · Conexão Agora · Facebook · Instagram · LinkedIn · X.

## Estado atual (v0.10.1 — 2026-09-30)

### Em produção (funcionalidade real, sem mock)

- **Fila própria** (`distribution_jobs`): UNIQUE(article_id, channel) =
  idempotência; backoff 1/5/30/60/120 min; máx. 5 tentativas → dead-letter;
  runner via cron `*/2` (`lib/jobs/runner.ts`). Enfileiramento no hook de
  publicação — nunca bloqueia a matéria.
- **Telegram**: publisher real (bot token apenas no .env do servidor).
- **WhatsApp**: publisher real via Evolution API; envio restrito ao
  `WHATSAPP_DISTRIBUTION_NUMBER` (consentimento/anti-spam).
- **Conexão ID**: publisher real — `POST /api/content/news` com
  `X-Service-Key`.
- **Traduções EN/ES**: serviço DeepSeek; rotas `/en/news/[slug]` e
  `/es/noticia/[slug]`; hreflang simétrico; PT nunca é sobrescrito.
- **Web Stories**: gerador (5–10 telas só com dados reais) + página
  pública com player + sitemap dedicado `/sitemap-webstories.xml`.
- **Conexão Agora**: módulo real (home + `/agora`, polling 60s).
- **Newsletter**: fluxo real (consentimento LGPD, anti-duplicidade,
  unsubscribe por token).
- **Painel**: `/redacao/distribuicao` (modos OFF/MANUAL/AUTO por canal,
  status por notícia, Reenviar/Regenerar, auditoria) e
  `/redacao/webstories`.
- **Health**: `GET /api/v1/health` inclui `queue.jobs_pending/processing/failed`.

### Estados honestos por canal (nunca fingir publicação)

| Canal | Estado | Para ativar |
|---|---|---|
| Telegram | DISABLED (canal OFF no painel) | editor ativa o modo no painel |
| WhatsApp | WAITING_CONFIGURATION | definir `WHATSAPP_DISTRIBUTION_NUMBER` |
| Conexão ID | WAITING_CONFIGURATION | sincronizar `CONEXAO_ID_SERVICE_KEY` no serviço (ação externa) |
| Facebook/Instagram | WAITING_CREDENTIAL | `META_ACCESS_TOKEN` oficial |
| LinkedIn | WAITING_CREDENTIAL | `LINKEDIN_ACCESS_TOKEN` oficial |
| X | WAITING_CREDENTIAL | `X_ACCESS_TOKEN` oficial |

401/403 nas APIs dos canais são classificados como não-tentáveis
(`nao_configurado`) em vez de esgotar o backoff — ver
`lib/services/distribution.ts`.

O compartilhamento manual via URL oficial de cada rede funciona
independentemente das credenciais de API.

## Operação

- Painel: `/redacao/distribuicao` — modos por canal e reenvio por job
  (CSRF + RBAC).
- Diagnóstico: `GET /api/v1/health` — contadores da fila.
- Backups e restauração: `docs/BACKUP.md` (registro de backups reais
  com sha256).
