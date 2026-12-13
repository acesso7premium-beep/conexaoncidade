# Banco de Dados — Portal Conexão na Cidade

PostgreSQL 16 · Drizzle ORM · `lib/db/schema/*`

## Convenções

- **UUID** como chave primária (`gen_random_uuid()`).
- `created_at` / `updated_at` (com timezone) onde aplicável.
- `snake_case` em colunas; `camelCase` no TypeScript (mapeado pelo Drizzle).
- Slugs únicos com índice dedicado (`*_slug_idx`).
- Enums PostgreSQL para estados controlados (`article_status` etc.).
- JSONB para dados flexíveis validados na camada de aplicação.
- Migrations com `drizzle-kit` — nunca apagar tabela sem migração explícita
  e backup testado.

## Comandos

```bash
docker compose up -d          # PostgreSQL (porta 5434 do host) + Redis
npm run db:generate           # gera migration a partir do schema
npm run db:migrate            # aplica migrations
npm run db:seed               # seed editorial (sem notícias fictícias)
npm run db:studio             # interface visual
```

> **Porta 5434:** o container do projeto expõe o PostgreSQL na porta 5434
> do host porque 5432 e 5433 já são usadas por outros PostgreSQL da
> máquina. `DATABASE_URL=postgres://conexao:conexao@localhost:5434/conexao`.

As relações entre tabelas ficam em `schema/relations.ts` (arquivo separado
para evitar ciclos de importação) — habilitam `db.query.*` com `with`.

## Inventário (42 tabelas)

### Taxonomia — `schema/taxonomy.ts`

| Tabela | Descrição |
|---|---|
| `regions` | Regiões (ex.: Região Metropolitana de SP) |
| `cities` | Cidades de cobertura (lat/lng, ativa) |
| `neighborhoods` | Bairros por cidade |
| `categories` | Editorias (hierárquicas via `parent_id`) |
| `tags` | Tags livres |
| `article_tags` | N:N artigos ↔ tags |
| `topics` | Temas/acompanhamentos ("Chuvas em Cotia") |
| `article_topics` | N:N artigos ↔ temas |
| `authors` | Autores (foto, bio, redes) |

### Editorial — `schema/editorial.ts`

| Tabela | Descrição |
|---|---|
| `articles` | Matéria completa: chapéu, lide, conteúdo sanitizado, `summary_points` (EM RESUMO), `service_info` (SERVIÇO), lat/lng, destaque, status do workflow, SEO, `generate_web_story` |
| `article_versions` | Versionamento — nenhuma versão é destruída (seção 35) |
| `article_updates` | "Atualizada às..." (seção 34) |
| `corrections` | Correções públicas: texto anterior/corrigido, motivo, responsável (seção 36) |
| `sources` | Fontes do Radar: RSS/Atom/HTML/API, frequência, última verificação (seção 37) |
| `organizations` / `people` | Entidades mencionadas |
| `locations` | Locais estruturados (cidade, bairro, logradouro, coordenadas — seção 18) |
| `events` | Agenda da semana (seção 28) |
| `services` | Serviços cadastráveis (seção 9) |
| `jobs` | Empregos estruturados (seção 29) |
| `live_updates` | AO VIVO: horário, cidade, local, categoria, URL, prioridade (seção 6) |
| `redirects` | 301 do site antigo — preservação de SEO (seção 50) |
| `audit_logs` | Trilha de auditoria: quem fez o quê e quando (seções 34/61) |

### Mídia — `schema/media.ts`

| Tabela | Descrição |
|---|---|
| `media` | Original + hash + crédito + dimensões; gerações AVIF/WebP derivadas (seção 41) — original nunca é substituído |
| `galleries` / `gallery_items` | Galerias por matéria |
| `videos` | Conexão TV: YouTube/próprio/streaming, tipos (ao_vivo, reportagem...), embed autorizado (seção 12) |
| `audio` | "Ouça esta notícia": url, voz, duração, status (seção 44) — nunca autoplay |
| `webstories` / `webstory_slides` | Web Stories derivadas com revisão editorial (seção 42) |

### Comunidade — `schema/community.ts`

| Tabela | Descrição |
|---|---|
| `users` | Conexão ID: e-mail/Google (+ provedores futuros), RBAC por `role` |
| `user_preferences` | Minha Cidade, bairros, assuntos, canais |
| `bookmarks` | Notícias salvas |
| `follows` | Seguir cidade/bairro/categoria/tema/autor/evento (seção 20) |
| `alerts` | Alerta Conexão: alvo + canais (push/e-mail/WhatsApp/Telegram) (seção 25) |
| `notifications` | Notificações com read_at |
| `newsletters` | Geral, Minha Cidade, Resumo Diário/Semanal, específicas |
| `newsletter_subscribers` | Consentimento registrado + token de unsubscribe (LGPD, seção 45) |

### Negócios — `schema/business.ts`

| Tabela | Descrição |
|---|---|
| `ad_campaigns` | Campanhas com segmentação (cidade, região, categoria, página, dispositivo, período) |
| `ads` | Criativos identificados como publicidade (seção 46) |
| `analytics_events` | Eventos sem IP cru (LGPD); filtro anti-fraude na coleta (seções 11/47) |

## Migração do acervo antigo (seções 50/72)

Nunca apagar o acervo. O importador (Fase 17) preenche `articles` +
`authors` + `categories` + `tags` + `media` a partir do formato JSON
editorial (docs/EDITORIAL.md) e mapeia URLs antigas em `redirects` com 301.
Ver docs/MIGRATION.md.
