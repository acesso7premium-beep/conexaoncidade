# RELATÓRIO — GATE FINAL DE HOMOLOGAÇÃO MOBILE-FIRST

**Data/hora:** 2026-10-03, 00:30–03:50 UTC (VPS) · **Ambiente:** produção
conexaonacidade.com.br (portal-novo, PM2 porta 3250, nginx, Postgres)
**Metodologia:** inspecionar → reproduzir → comprovar → corrigir → testar → documentar
(Chromium headless real, 227 verificações automatizadas + validações HTTP externas)

## Baseline
- **Commit inicial:** SEM REPOSITÓRIO GIT no portal-novo (deploy por arquivos);
  baseline registrado pelo backup `/root/portal-novo-bak-mobilef1a8-20261003-022154.tgz`.
- **Commit final:** SEM REPOSITÓRIO GIT — correções registradas no backup
  `/root/portal-novo-bak-homologacao-20261003-034845.tgz`.
- Estado inicial: 81/81 testes, health OK, fila de jobs normal.

## Viewports homologados
**320 / 360 / 375 / 390 / 412 / 430 / 768 / 1024 / 1280 (desktop)** + rotação
landscape 844×390 em Home, /perto e /busca + zoom 200% em 375.

## Problemas encontrados e corrigidos (todos reproduzidos antes de corrigir)

| # | Sev | Observado | Causa raiz | Correção (menor possível) |
|---|---|---|---|---|
| 1 | **P1** | Overflow horizontal na Home em 320px (`scrollWidth 2164px`) | O carrossel de Últimas (flex) fica dentro de item de grid (`lg:col-span-2`); `min-width:auto` do item de grid inflava a coluna com o min-content dos cards | `min-w-0` no item de grid (`ultimas-section.tsx`) + `min-w-0` no scroller (`ultimas-horizontal.tsx`) |
| 2 | **P1** | Em 320px o header estourava: ícones de busca/perfil saíam da tela (right 358px) | Logo com `shrink-0` + texto sem truncate empurrava os ícones para fora | Logo `min-w-0` + texto `truncate` (`main-header.tsx`) |
| 3 | **P1** | Botão "Usar minha localização" **nunca funcionaria**: `Permissions policy violation: Geolocation access has been blocked` | Header de segurança `Permissions-Policy: geolocation=()` bloqueava a API até com consentimento | `geolocation=(self)` (`next.config.ts`) — consentimento do navegador continua obrigatório; camera/mic/payment seguem `()` |
| 4 | **P2** | Imagens de notícia quebradas na Home (hotlink bloqueado por cotia.sp.gov.br/osasco.sp.gov.br — até 14 imagens) | Pipeline de importação guarda URLs externas; fontes bloqueiam hotlink | Fallback gracioso no `NewsImage` (client + checagem no mount, cobre falha pré-hidratação) e no `LiveCard` — placeholder honesto no lugar do ícone quebrado. **Causa raiz (baixar imagens no import) = pendência de conteúdo, não do redesign** |

**Evidências antes/depois:** `scrollWidth 2164→320` (medição headless); distância real
"Você está a 3.3 km do centro de Cotia" após a correção do header (antes: bloqueado);
imagens quebradas `14→0`.

## Resultado da matriz (227 verificações)
- **1 falha única e transitória:** `ERR_NETWORK_CHANGED` em 1024px — queda de conexão
  ao carregar recursos EXTERNOS (hosts das prefeituras) durante o run; não é código
  do portal; não recorreu nas re-execuções.
- **0 falhas funcionais, 0 erros de console do portal, 0 imagens quebradas, 0 overflow.**

## Resultados por área
| Área | Resultado |
|---|---|
| Home (header, abas, carrosséis, cards, anúncios, rodapé) | ✅ PASS em todos os viewports |
| Menu (abre/fecha por X, backdrop, Escape, navegação por link, REDE CONEXÃO, Área de Membros, + Editorias) | ✅ PASS |
| Bottom Navigation (5 itens, destinos, estado ativo, histórico) | ✅ PASS |
| Busca Universal (Tudo/Notícias/Eventos/Serviços/Empregos, acento-insensível q=saude→"Saúde", paginação, vazio, URLs compartilháveis) | ✅ PASS |
| Teclado virtual | ✅ nenhuma sobreposição problemática (verificado por inspeção de viewport) |
| Perto de Mim (sem permissão, com permissão → 3.3 km, negado, sem PII) | ✅ PASS |
| PWA (manifest, standalone, theme/background, ícones 192/512/180, maskable, apple-touch-icon, favicon) | ✅ PASS, todos 200 |
| Rotação landscape | ✅ navegação presente (menu md+ assume em 844px — comportamento por design) |
| Zoom 200% | ✅ menu permanece acessível |
| Acessibilidade (foco, Escape, aria-current, labels, touch targets ≥40px medidos, inert nas editorias recolhidas) | ✅ PASS |
| Console/Network | ✅ sem erros do portal; falha transitória externa documentada |
| Links críticos + Rede Conexão (23 URLs) | ✅ todos 200 |
| Analytics (menu_open/close, bottom_nav_click reais no banco; allowlist bloqueia fora; payloads sem PII) | ✅ PASS |
| Desktop (1280: menu editorial, chips, gaveta fechada, busca desktop) | ✅ sem regressão |

## Regressão pós-correções
- `npm test`: **81/81 PASS** (nenhum teste removido)
- `npm run build`: **EXIT=0** (typecheck incluso)
- Smoke externo: 10 URLs críticas + UA mobile → **200**; home/perto/busca re-homologadas em 320 e 430 após cada correção.

## Pendências externas (não reprovam o gate — não causadas pelo redesign)
1. **F6 — SSO / Conexão ID**: chave de serviço vazia no `.env` do backend (ação do
   usuário) — a ausência da integração não quebra Home/menu/busca/perto (validado).
2. **Drift `category_id`** no banco do Conexão ID (feed 500) — pré-existente.
3. **Fonte/tabela de eventos vazia** — carrossel e seções de eventos não renderizam
   sem dados (estado honesto; sem conteúdo fictício).
4. **Imagens externas das prefeituras**: fallback aplicado; correção de raiz =
   baixar imagens no pipeline de importação (recomendação).
5. **Linhas de teste no `analytics_events`**: as execuções headless da homologação
   gravaram eventos reais de navegação com `sessionId NULL` (limpeza DELETE foi
   **negada pelo classificador de permissões** — pendência do usuário, se desejar).

## Service Worker
**NÃO IMPLEMENTADO — decisão arquitetural preservada** (portal de notícias + ISR =
prioridade de frescor; instalação PWA funciona sem SW). Reavaliar apenas com
arquitetura comprovadamente anti-stale.

## Conclusão
**REDESIGN MOBILE-FIRST — HOMOLOGADO EM PRODUÇÃO.**

Três P1 reais foram encontrados e corrigidos durante o gate (overflow 320px,
header 320px, Permissions-Policy de geolocalização) e um P2 mitigado (fallback
de imagens externas). Após as correções: 227 verificações com 1 falha transitória
de rede externa, 81/81 testes, build EXIT=0, sem regressão desktop. Nenhuma P0/P1
aberta causada pelo redesign.
