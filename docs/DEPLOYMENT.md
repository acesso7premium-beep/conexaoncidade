# Deployment — Portal Conexão na Cidade

## Ambientes (seção 67)

| Ambiente | Uso | Regra |
|---|---|---|
| development | local (docker-compose) | livre |
| staging | validação antes de produção | obrigatório para alterações relevantes |
| production | **https://portal.conexaonacidade.com.br** | somente via staging |

O domínio raiz (`conexaonacidade.com.br`) segue com o site atual até o
cutover (docs/MIGRATION.md) — o novo portal nasce no subdomínio `portal.`
e assume o domínio raiz quando a migração for aprovada.

## Build e comandos

```bash
npm run dev          # desenvolvimento
npm run lint         # ESLint
npm test             # Vitest (unit)
npm run build        # produção (type check + compile + SSG/ISR)
npm run start        # servir o build
npm run db:generate / db:migrate / db:seed
```

## Variáveis de ambiente

Ver `.env.example`. Produção requer: `DATABASE_URL`, `REDIS_URL` (Fase 3),
`NEXT_PUBLIC_SITE_URL`, segredos de auth (Fase 10), credenciais de storage.
Nunca versionar `.env*` de produção.

## CI (por fase, mínimo)

1. `npm run lint` → 2. `npm test` → 3. `npm run build` → 4. deploy no
staging → 5. smoke tests (fluxos da seção 68) → 6. aprovação → produção.

## Monitoramento (seção 65)

- Health checks: `GET /health` (Site, API, Banco, Storage, Busca, Radar,
  Notificações).
- Error logging e performance monitoring (LCP/INP/CLS) com alertas.
- Painel "Status do Portal" no CMS (Fase 8).

## Backup (seção 66)

Política completa em docs/BACKUP.md — backup automático do PostgreSQL,
backup de mídia, retenção e **restauração testada periodicamente**.
Backup sem teste de restauração não é backup.

## PWA (seção 58)

Manifest já publicado (`/manifest`). Cache básico e push na Fase 13, com
regra explícita: nunca servir notícia antiga como atual sem indicação.
