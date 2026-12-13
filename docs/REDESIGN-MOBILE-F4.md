# REDESIGN MOBILE-FIRST — RELATÓRIO FASE 4 (Home mobile)

**Data:** 2026-10-02 · **Portal:** conexaonacidade.com.br (portal-novo, PM2 3250)

## Arquivos alterados
| Arquivo | Mudança |
|---|---|
| `components/layout/main-header.tsx` | ícones de **busca** e **perfil** (→ `/busca`, `/minha-conexao`) no header mobile (`md:hidden`), ao lado do hamburger; desktop intacto |
| `components/home/ultimas-section.tsx` | carrossel horizontal no mobile; lista vertical (divide-y) agora `hidden md:block` — desktop preservado |
| `app/(public)/page.tsx` | + `HomeTabs` (topo, mobile) e + `EventosCarrossel` (após Últimas, antes de TV) |

## Componentes criados
- `components/home/home-tabs.tsx` — abas **Início / Últimas / Cotia / Região / + Editorias** (Início ativo em amarelo; "+" abre o menu completo) — mobile, rolagem horizontal.
- `components/home/ultimas-horizontal.tsx` — carrossel de cards compactos (imagem 16:9, categoria, título, **"há X tempo"** via `timeAgoPtBR`) com swipe por scroll-snap, sem JS de carrossel.
- `components/home/eventos-carrossel.tsx` — **EVENTOS EM COTIA**: carrossel com data (dia+mês), imagem (quando houver), nome, categoria, horário e local, dados reais de `getEvents` (os mesmos da `/agenda`) + link "Ver agenda completa".

## Funcionalidades implementadas
- Destaque principal: **já era carrossel** (ManchetePrincipal tem setas, indicadores amarelos, auto-avanço com `prefers-reduced-motion`) — nada a mudar; requisito atendido pela base existente.
- Seção ÚLTIMAS NOTÍCIAS já tinha CTA "Ver todas" (SectionHeading) — mantido.
- Sem eventos futuros no banco, a seção **não renderiza** (estado honesto, nunca vazio inventado).

## Testes executados
- `npm test`: **81/81 PASS** · `npm run build`: **EXIT=0**.
- Home interna: abas renderizadas, "há 4 h"/"há 8 h"/"há 1 dia" no HTML (SSR do carrossel), snap-x presente.
- Externo: home 200; UA mobile Android mostra ícones Buscar/Área de membros, "+ Editorias" e tempos relativos.
- Banco: tabela `events` está **vazia (0 linhas)** — carrossel aguarda cadastro (painel Eventos).

## Pendências
1. **Cadastrar eventos** no painel (`/redacao` → Eventos) para o carrossel aparecer — ou conectar a fonte da agenda.
2. Validação visual no navegador (320–430px): abas, carrosséis, header com 4 ícones.

## Próximo passo recomendado
**FASE 5 — Perto de Mim** (rota `/perto` com geolocalização só após consentimento; registro no `proxy.ts`; trocar o link provisório da bottom nav e do menu).
