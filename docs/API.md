# API — Portal Conexão na Cidade

> Estado: **implementada na Fase 3** — endpoints públicos em `/api/v1/*`
> prontos e validados com banco real. Autenticação (Conexão ID) e escrita
> (CMS) entram nas Fases 8/10.
> A mesma API alimenta Site, App, WhatsApp, Telegram, TV, Newsletter e Totem.

## Implementado (Fase 3)

| Endpoint | Descrição |
|---|---|
| `GET /api/v1/health` | Status do portal (banco verificado) |
| `GET /api/v1/articles` | Lista com `?cidade=&categoria=&tema=&q=&destaque=&page=&limit=` |
| `GET /api/v1/articles/{slug}` | Matéria completa: conteúdo, EM RESUMO, SERVIÇO, tags, localização |
| `GET /api/v1/live-updates` | AO VIVO cronológico (`?limit=`, máx. 30) |
| `GET /api/v1/cities` · `categories` · `services` · `authors` | Taxonomia ativa |
| `GET /api/v1/events` | Agenda (`?data=YYYY-MM-DD&a_partir_de=&cidade=`) |
| `GET /api/v1/jobs` | Empregos (`?cidade=`) |
| `GET /api/v1/videos` | Conexão TV (`?tipo=`) |
| `GET /api/v1/search?q=` | Busca ILIKE (título, chapéu, subtítulo, conteúdo) |
| `GET /api/v1/most-read?periodo=` | Honesto "unconfigured" até a Fase 15 |
| `GET /api/v1/weather/{cidade}` | 503 honesto até configurar o WeatherProvider |
| `GET /rss.xml` | RSS 2.0 das últimas notícias |
| `GET /news-sitemap.xml` | News Sitemap (publicações de 2 dias, até 1000) |

## Convenções

- Prefixo `/api/v1/*`, JSON, UTF-8.
- Erros: `{ "error": { "code", "message" } }` com HTTP apropriado
  (400 validação, 401 não autenticado, 403 sem permissão, 404, 429 limite).
- Paginação: `?page=1&limit=20` → `{ "items": [], "total", "page", "pages" }`.
- Rate limiting por IP/chave (seção 61).
- Autenticação: sessão httpOnly + CSRF (Conexão ID — Fase 10);
  endpoints públicos sem token.
- Datas sempre ISO 8601 com timezone.

## Recursos (mapa previsto)

| Recurso | Endpoints | Observações |
|---|---|---|
| Artigos | `GET /articles`, `GET /articles/{slug}`, `GET /articles?cidade=&categoria=&tema=&tag=` | Campos públicos em `lib/types/content.ts` |
| Ao vivo | `GET /live-updates` | Ordem cronológica, prioridade |
| Cidades | `GET /cities`, `GET /cities/{slug}` | + bairros e utilidade pública |
| Categorias/Temas | `GET /categories`, `GET /topics/{slug}` | Tema inclui linha do tempo |
| Autores | `GET /authors/{slug}` | Bio, redes, matérias |
| Agenda | `GET /events?data=&cidade=&categoria=` | Filtros Hoje/Amanhã/FDS/Semana |
| Empregos | `GET /jobs?cidade=&tipo=` | Ordenado por prazo |
| Serviços | `GET /services` | Cadastráveis pelo CMS |
| Vídeos | `GET /videos?tipo=` | Ao vivo, reportagens... |
| Web Stories | `GET /webstories/{slug}` | Fase 12 |
| Áudio | `GET /articles/{slug}/audio` | Nunca autoplay |
| Busca | `GET /search?q=&filtros=` | FTS (Fase 7) → vetorial (Fase 16) |
| Mais lidas | `GET /analytics/most-read?periodo=agora\|24h\|7d\|30d` | Anti-fraude na coleta |
| Clima | `GET /weather/{cidade}` | Via WeatherProvider |
| Conexão ID | `POST /auth/login`, `POST /auth/google`, `GET /me`, `PUT /me/preferences`, `GET/PUT/DELETE /me/bookmarks`, `/me/follows`, `/me/alerts`, `/me/notifications` | Fase 10 |
| Newsletters | `POST /newsletters/subscribe`, `GET /newsletters/unsubscribe?token=` | Consentimento + unsubscribe |
| Redação (CMS) | `/admin/*` com RBAC | Fase 8; audit_logs em toda escrita |
| Health | `GET /health` | Status do portal (seção 65) |

## Abstrações (seção 53)

Rotas nunca chamam fornecedor diretamente — sempre
`getProvider("weather" | "search" | "ai" | ...)`.

## Comportamento com banco indisponível

Endpoints retornam 503 com `{ "error": { "code": "unavailable" } }`;
as páginas públicas renderizam estados vazios — nunca páginas quebradas.
