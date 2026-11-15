# DIAGNÓSTICO TÉCNICO — REDESIGN MOBILE-FIRST (CONEXÃO NA CIDADE)

**Data:** 2026-10-02 · **Base:** portal vivo `/opt/conexao/projetos/portal-novo` (Next.js 16, PM2 porta 3250)
**Escopo:** PROMPT MESTRE Redesign Mobile-First — auditoria pré-implementação (§25). Nenhum arquivo foi alterado nesta etapa.

---

## 1. DIAGNÓSTICO DO ESTADO ATUAL

### 1.1 Stack (mapeada)
- Next.js **16.3.5** (App Router, `proxy.ts` no lugar de middleware, Cache Components), React **19.2.8**, Tailwind CSS **v4** (`@theme inline` com tokens), drizzle-orm 0.45 + Postgres (`postgres` driver), **lucide-react** (ícones), next-themes (dark mode), sanitize-html. Sem framework de UI externo — componentes próprios em `components/ui`.
- Deploy: PM2 (`portal-conexao`, porta 3250) + nginx reverso (80/443, vhost `conexaonacidade.com.br`).

### 1.2 Estrutura de pastas
- `app/(public)/` — 34 rotas públicas: `/busca`, `/agenda`, `/ultimas`, `/agora`, `/servicos`, `/conexoes`, `/empregos`, `/anuncie`, `/noticia/[slug]`, `/en/news/[slug]`, `/es/noticia/[slug]`, `/webstories/[slug]`, `/categoria/*`, `/cidades`, `/[cidade]`, `/tema/*`, `/tempo/*`, `/tv`, `/newsletter`, etc.
- `app/(conta)/minha-conexao` — **placeholder** (sem login real).
- `app/(redacao)/` — painel admin (cookie+CSRF+RBAC) + `app/api/v1/*` (admin, analytics, health, distribution…).
- `components/` — `layout` (header/menu/nav/footer), `home` (seções), `article`, `news`, `live`, `ads`, `seo`, `pages`, `ui` (16 componentes base).
- `lib/` — `config.ts` (menus, cidades, serviços, shortcuts), `auth` (admin), `data` (queries), `db/schema`, `services` (tradução/distribuição), `jobs` (fila), `seo`.

### 1.3 Menu mobile atual
- `components/ui/drawer.tsx` — gaveta lateral esquerda (w-80, overlay, **X de fechar ✓**, Esc ✓, trava scroll ✓, ARIA dialog ✓).
- `components/layout/editorial-nav.tsx` — monta o drawer com: `SearchBox` → lista vertical de `menuItems` (12 itens) → chips "Conexão" (`shortcutItems`, 9 chips coloridos) → botão amarelo **"Entrar na sua Conexão"** → link "Criar conta" (`/minha-conexao`).
- **Não tem:** header com logo+localização no drawer, grid 2×2 de atalhos, seção "REDE CONEXÃO" com cards, estados autenticados.
- `nav-context.tsx` — estado `menuOpen` compartilhado header ↔ bottom nav ✓.

### 1.4 Header / top bar
- `header.tsx` = 3 camadas: `TopBar` (amarela: cidade+data | Acessibilidade, dark mode, Conexões, **"Entrar"**) + `MainHeader` (hamburger mobile, logo oficial CNC V3 — ícone no mobile, horizontal no desktop —, busca desktop, "Ao vivo agora") + `EditorialNav` (menu editorial desktop + chips de atalhos + drawer mobile).

### 1.5 Bottom navigation (já existe!)
- `components/layout/bottom-nav.tsx` — fixa, `md:hidden`, safe-area iOS ✓, min-h-14 ✓, 5 posições: **Início / Agora / Minha Cidade / Serviços / Menu**.
- Divergência vs prompt §15: pedido é **Início / Explorar / Perto / Conexão / Menu**.
- Convive com `MobileAnchor` (âncora de anúncio fixa) — verificar empilhamento na implementação.

### 1.6 Busca
- `SearchBox` (form GET → `/busca?q=`) + página `/busca` com `queryArticles` (título, chapéu, subtítulo, conteúdo) + filtros cidade/categoria. **Escopo atual: só notícias.**
- `lib/data/articles.ts` centraliza a query — ponto de extensão natural para busca universal multi-fonte (empresas/eventos/serviços). DB já tem `business` (empresas/guia), `events`, `analytics_events`.

### 1.7 Autenticação
- `lib/auth/` é **autenticação do PAINEL** (redação): session cookie + CSRF + RBAC. **Não existe conta de usuário final no portal.**
- `/minha-conexao` é placeholder "Conexão ID (Fase 10)".
- **Conexão ID** = serviço externo (FastAPI porta 8102, JWT, `/opt/conexao/projetos/backend`). O portal hoje só **publica notícias para ele** (X-Service-Key). **Não há SSO/login integrado.**
- ⚠️ Dependências críticas para a Área de Membros: (1) mapear a API de auth/conta do Conexão ID (login JWT, cadastro, perfil, benefícios); (2) o serviço tem pendências conhecidas — `CONEXAO_ID_SERVICE_KEY` vazia no `.env` (ação do usuário) e drift `news_articles.category_id` (feed 500). Nada disso impede a UI do menu, mas o login real depende disso.

### 1.8 CMS/API
- Painel `/redacao` completo (notícias, anúncios, eventos, guia, radar, notícias-AI, distribuição, webstories). APIs em `app/api/v1/*` com `guardAdminApi` (CSRF+RBAC).
- Menus hoje vêm de `lib/config.ts` com a nota "administrável pelo CMS na Fase 8" — **já existe o ponto de extensão previsto**.

### 1.9 Analytics
- **Sem GA4/gtag.** Existe analytics próprio: `POST /api/v1/analytics/event` com `EVENT_ALLOWLIST` (article_*) e rate-limit por IP, sem PII + `/api/v1/analytics/view`. → Instrumentação §22 = estender a allowlist + disparar eventos client-side (padrão já estabelecido no article-share/audio).

### 1.10 Acessibilidade
- Skip-link ✓, drawer com ARIA/Esc/focus ✓, `prefers-reduced-motion` parcial, barra de acessibilidade na página de notícia (A−/A+, contraste, modo leitura, áudio) ✓.
- **VLibras** montado **apenas na página de notícia** (`components/article/vlibras.tsx`) — fixo, pode sobrepor a bottom nav; resolver z-index/posicionamento.
- Pontos a ampliar: `focus-visible` consistente, zoom/font-scaling global, safe-area também no menu (drawer) e na barra do VLibras.

### 1.11 Componentes reutilizáveis (reaproveitar, §29)
`Drawer`, `SearchBox`, `Button`, `Card`, `Badge`, `Tag`, `Tabs`, `Skeleton`, `SectionHeading`, `EmptyState`, `IconButton`, `Breadcrumb`, `Pagination`, `ShareButton`, `Dropdown` + seções da home (`hero-section`, `ultimas-section`, `servicos-section`, `mais-lidas-section`) + `article-grid`/cards de notícia existentes.

### 1.12 Design tokens
- `app/globals.css` `@theme inline`: `--color-primary` **#FFC20A** (amarelo conexão) + primary-dark/light/soft, `navy`, `ink/ink-soft/ink-faint`, `background/surface/surface-strong/line`, `success/warning/danger/info/live`, `cnc-yellow/red/black/white/surface`. Dark mode via `:root[data-theme]`.
- Fontes: `Inter` (UI) + **Tipo Brasil Rounded** (editorial, localFont OTF 400/600/700/850).
- ⚠️ `cnc-red` existe nos tokens (identidade V3) — o prompt pede amarelo/preto/branco/cinza; manter vermelho apenas nos usos atuais (não expandir).

### 1.13 Riscos técnicos identificados
- **proxy.ts** tem whitelist de segmentos — **qualquer rota nova (`/perto`, `/rede-conexao`, `/explorar`…) precisa ser adicionada lá ou dá 404** (lição consolidada das sessões anteriores).
- `(conta)` group + `/minha-conexao`: mudar labels/CTAs não quebra URL; criar rotas novas exige proxy.ts.
- Bottom nav + MobileAnchor + VLibras = 3 elementos fixos no mobile — empilhar com z-index definido.
- SEO: não alterar slugs; preservar canonical/hreflang/JSON-LD (páginas de notícia têm estrutura própria já auditada).

---

## 2. PLANO DE ALTERAÇÃO (por fase, incremental, sem quebrar o que funciona)

### FASE 1 — Menu mobile + Rede Conexão + Área de Membros
1. **`lib/config.ts`**: evoluir `ShortcutItem` → estrutura completa da Rede Conexão (`name, icon, description, href, color, order, active/status, role/permissão, profile`) mantendo compatibilidade com `getActiveShortcuts()` (usado no desktop). Renomear seção "Conexão" → **"REDE CONEXÃO"**.
2. **Novo `components/layout/mobile-menu-content.tsx`** (ou evoluir `editorial-nav.tsx`): conteúdo do drawer redesenhado — header com logo + "Cotia/SP" + tagline "Notícias • Serviços • Pessoas • Negócios • Oportunidades"; **busca com placeholder "O que você procura em Cotia?"** (placeholder complementar); **grid 2×2** Notícias / Perto de mim / Empresas / Eventos (ícone+título+descrição, área clicável, feedback de toque); editorias compactadas (Início, Últimas, Cotia, Região + "+ Editorias" expansível com as 8 restantes, animação suave); **REDE CONEXÃO** em grid 2 colunas com os 10 cards do mockup (Conexão Premiada, Compre em Cotia, Você no Google, Conexão ID, Conexões, Escolar/Educa, Imóveis, ENEM, Guia Comercial, "Ver todos os serviços"); **ÁREA DE MEMBROS** (CTA amarelo "Entrar / Login na sua Conta Conexão") + **"CRIAR MINHA CONTA CONEXÃO"** ("Gratuito e com benefícios") — substituindo "Entrar na sua Conexão".
3. `drawer.tsx`: manter (já tem X, Esc, ARIA) — só ajustar largura/header.
4. Estados autenticado/anônimo: componente condicional lendo sessão futura; **Fase 1 entrega o estado anônimo**; autenticado fica pronto para quando o SSO Conexão ID existir (sem mock — estado honesto, como o padrão do projeto).
5. Desktop: preservar editorial nav + chips (nenhuma quebra); "Entrar" da TopBar troca label para "Área de membros" (URL mantida).

### FASE 2 — Bottom navigation
Reescrever `bottom-nav.tsx` para **Início / Explorar / Perto / Conexão / Menu** (ícones: casa, busca, localização, rede, hamburger; "Explorar" → `/busca` ou nova rota de explorar; "Perto" → rota `/perto` futura; "Conexão" → abre menu/seção Rede Conexão). Safe-area ✓ já existe; garantir z-index vs MobileAnchor/VLibras.

### FASE 3 — Busca universal
Nova rota `/busca` ampliada: indexar notícias + empresas (`business`/guia) + eventos + serviços em resultados unificados (abas ou seções). Arquitetura: query multi-fonte em `lib/data/` (sem reindexar nada pesado — busca direta por tabela, evoluir para índice se necessário). NÃO limitar estruturalmente à notícia.

### FASE 4 — Home mobile
Header mobile (logo + busca + perfil), tabs Início/Últimas/Cotia/Região/+; destaque principal (carrossel com indicador); seção ÚLTIMAS NOTÍCIAS com cards horizontais compactos (imagem, título, categoria, "há X tempo") + "Ver todas"; **carrossel EVENTOS EM COTIA** (swipe horizontal, dados reais de `/agenda` via `getEvents`).

### FASE 5 — Perto de Mim
Rota `/perto` (proxy.ts!) com geolocalização **somente após consentimento** (botão explícito); sem localização → listas por cidade padrão (nunca bloqueia). Resultados: empresas, eventos, serviços públicos, promoções, notícias da região.

### FASE 6 — Personalização por Conexão ID
Depende do SSO (Fase 1-Área de Membros) — preferências (bairro, categorias, favoritos) nunca obrigatórias.

### FASE 7 — Analytics e otimizações
Estender `EVENT_ALLOWLIST` (menu_open/close, search_*, near_me_click, network_service_click, member_area_click, login_*, signup_*, bottom_nav_click, event_click) + disparo client-side; lazy loading, skeleton, imagens responsivas.

### FASE 8 — PWA (se vantajoso)
Manifest existente? Avaliar installability + cache.

---

## 3. ARQUIVOS QUE SERÃO MODIFICADOS
| Fase | Arquivo |
|---|---|
| 1 | `lib/config.ts`, `components/layout/editorial-nav.tsx`, `components/layout/top-bar.tsx`, `components/ui/drawer.tsx` (ajustes), `components/ui/search-box.tsx` (placeholder) |
| 2 | `components/layout/bottom-nav.tsx` |
| 3 | `app/(public)/busca/page.tsx`, `lib/data/*` (novo módulo multi-fonte) |
| 4 | `components/home/*`, `app/(public)/page.tsx` (home), header mobile |
| 5–8 | rotas novas + `proxy.ts` (whitelist), `app/api/v1/analytics/event/route.ts` (allowlist) |

## 4. ARQUIVOS NOVOS (previstos)
`components/layout/mobile-menu-content.tsx` (conteúdo do drawer), `components/layout/rede-conexao.tsx` (cards dinâmicos), `components/home/eventos-carrossel.tsx`, `components/home/ultimas-compacto.tsx` (se necessário, reusando cards), `app/(public)/perto/page.tsx` (F5), `lib/data/universal-search.ts` (F3).

## 5. RISCOS
1. **proxy.ts** — toda rota nova precisa de whitelist (404 silencioso se esquecer).
2. Conexão ID (SSO real) tem pendências externas (service key + feed) — a Fase 1 entrega UI honesta, sem login falso.
3. Três elementos fixos no mobile (bottom nav, âncora de anúncio, VLibras) — z-index/empilhamento.
4. Dark mode — todos os novos componentes precisam usar tokens (não cores fixas).
5. SEO — não mexer em slugs/canonical/hreflang; mudanças só de labels/UI.
6. Cache ISR (revalidate 300) — mudanças de home aparecem em ≤5 min em produção.

## 6. BACKUP / ROLLBACK
- **Antes da Fase 1**: `tar czf /root/portal-novo-bak-mobilef1-$(date +%Y%m%d-%H%M%S).tgz` do projeto + backup do banco (diário já ativo às 03:00).
- Rollback: restaurar o tgz + `pm2 restart portal-conexao --update-env`; nenhuma migration nova é necessária nas Fases 1–4 (só UI/config) — banco intocado.
- Deploy por fase: `npm run build` (com `npm test` antes) → `pm2 restart` → validação HTTP externa.

---
**Status:** Auditoria concluída. Nenhum arquivo alterado. Aguardando autorização para iniciar a Fase 1.
