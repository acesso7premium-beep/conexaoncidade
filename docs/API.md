# API — Portal Conexão na Cidade

> Estado: contrato definido; implementação na Fase 3.
> A mesma API alimenta Site, App, WhatsApp, Telegram, TV, Newsletter e Totem.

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
