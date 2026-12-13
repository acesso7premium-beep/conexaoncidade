# Portal Conexão na Cidade

**portal.conexaonacidade.com.br** — plataforma jornalística regional,
hiperlocal e inteligente: notícias em tempo real, serviços, agenda, vídeo,
áudio, Web Stories, alertas e inteligência artificial, com CMS próprio e
Conexão ID.

*Tudo que acontece. Onde acontece. E como isso afeta você.*

## Stack

Next.js 16 · TypeScript · Tailwind CSS v4 · PostgreSQL 16 (Drizzle ORM) ·
Redis · Storage S3-compatível · Vitest

## Começando

```bash
npm install
cp .env.example .env.local
docker compose up -d        # PostgreSQL + Redis
npm run db:generate && npm run db:migrate && npm run db:seed
npm run dev                 # http://localhost:3000
```

## Scripts

| Comando | Descrição |
|---|---|
| `npm run dev` / `build` / `start` | Desenvolvimento / build / produção |
| `npm run lint` | ESLint |
| `npm test` | Vitest (unit) |
| `npm run db:generate` / `db:migrate` / `db:seed` | Drizzle (migrations/seed) |
| `npm run db:studio` | Interface visual do banco |

## Status do projeto

| Fase | Descrição | Status |
|---|---|---|
| 0 | Auditoria | ✅ |
| 1 | Design System | ✅ núcleo |
| 2 | Banco e modelos (42 tabelas) | ✅ |
| 3 | API + dados reais | ⬜ próxima |
| 4–19 | Home real → Produção | ⬜ planejadas |

Rotas de fases futuras já existem com estados honestos — nenhum link
leva a 404. Detalhes em `docs/CHANGELOG.md`.

## Política de conteúdo

Este projeto **não usa conteúdo fictício**: sem lorem ipsum, sem notícias
inventadas, sem URLs de imagem falsas, sem analytics fingidos. Seções sem
dados renderizam estados vazios claros até a fase correspondente conectar.

## Distribuição Multicanal

Web Stories, traduções EN/ES, Telegram, WhatsApp (Evolution) e Conexão ID
rodam em fila própria com backoff e auditoria — ver `docs/DISTRIBUICAO.md`.
Canais sem credenciais (Meta/LinkedIn/X) aparecem com estado honesto no
painel `/redacao/distribuicao` e nunca simulam publicação.

## Documentação

`docs/` — ARCHITECTURE, DATABASE, DESIGN-SYSTEM, EDITORIAL, API, CMS, SEO,
ACCESSIBILITY, SECURITY, MIGRATION, DEPLOYMENT, BACKUP, DISTRIBUICAO,
CHANGELOG.
