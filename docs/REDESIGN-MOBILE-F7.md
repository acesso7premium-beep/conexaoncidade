# REDESIGN MOBILE-FIRST — RELATÓRIO FASE 7 (Analytics e otimizações)

**Data:** 2026-10-02 · **Portal:** conexaonacidade.com.br (portal-novo, PM2 3250)

> A FASE 6 (personalização por Conexão ID) depende do SSO do Conexão ID
> (pendências externas) — Fase 7 executada antes, conforme recomendação
> aprovada. A Fase 6 fica registrada como bloqueada por dependência externa.

## Arquivos alterados
| Arquivo | Mudança |
|---|---|
| `app/api/v1/analytics/event/route.ts` | allowlist estendida com os eventos do §22: `menu_open/close`, `search_open/query/result_click`, `near_me_click`, `network_service_click`, `member_area_click`, `login_start/success`, `signup_start/success`, `article_click`, `event_click`, `bottom_nav_click` |
| `components/layout/nav-context.tsx` | `menu_open`/`menu_close` no estado compartilhado (qualquer origem: hamburger, bottom nav, "+ Editorias") |
| `components/layout/bottom-nav.tsx` | `bottom_nav_click` com o item no payload |
| `components/ui/search-box.tsx` | `search_open` (foco, 1× por montagem) + `search_query` no submit com `source` (menu/header/pagina) — **sem o termo buscado** (LGPD); prop `source`; diretiva `"use client"` adicionada |
| `components/layout/rede-conexao.tsx` | `network_service_click` com o slug do serviço |
| `components/layout/mobile-menu-content.tsx` | `member_area_click` (login/signup); busca do menu com source=menu |
| `components/perto/geolocalizar.tsx` | `near_me_click` |
| `components/home/ultimas-horizontal.tsx` | `article_click` com articleId + contexto |
| `components/news/event-card.tsx` | virou client + `event_click` no link externo |

## Criado
- `lib/analytics/track.ts` — `trackEvent()`: POST leve com `keepalive`, falha silenciosa (analytics nunca derruba a UI), sem PII.

## Privacidade (regra §22)
- Nenhum termo de busca, nome ou dado pessoal vai para o servidor — só tipos de evento, ids internos (uuid) e contexto.
- Geolocalização continua 100% no cliente (nenhuma coordenada é enviada).
- Rate-limit por IP preservado (120/min); evento fora da allowlist → 400 (testado).

## Testes executados
- `npm test`: **81/81 PASS** · `npm run build`: **EXIT=0**.
- E2E real: POST `menu_open` → `{"ok":true}` e gravado no banco; `bottom_nav_click` com payload `{item:"Início"}` gravado; evento não permitido → **400**.
- Linhas de teste removidas do banco após a validação (2 removidas).
- Externo: home, /perto, /busca e UA mobile → 200.

## Performance (verificado, já existente na base)
- `NewsImage` com `sizes`/`priority` no LCP (manchete), `loading=lazy` nos demais; skeleton na manchete; ISR 300s; fontes locais (`localFont`, sem CDN); `prefers-reduced-motion` no carrossel. Nada a adicionar nesta fase.

## Pendências
1. `search_result_click` e `login_*`/`signup_*`: reservados na allowlist; disparam quando os cards da página /busca ganharem instrumentação e quando o SSO Conexão ID existir (sem mock).
2. GA4/Search Console: ainda não há propriedades configuradas — o analytics próprio já coleta; conectar quando houver credenciais.

## Próximo passo recomendado
**FASE 6 — Personalização por Conexão ID** quando o SSO existir, ou **FASE 8 — PWA** (manifest/installability — avaliar vantagem técnica antes).
