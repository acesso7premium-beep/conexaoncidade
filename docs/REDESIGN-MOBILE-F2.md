# REDESIGN MOBILE-FIRST — RELATÓRIO FASE 2 (Bottom Navigation)

**Data:** 2026-10-02 · **Portal:** conexaonacidade.com.br (portal-novo, PM2 3250)

## Arquivos alterados
| Arquivo | Mudança |
|---|---|
| `components/layout/bottom-nav.tsx` | reescrita — itens **Início / Explorar / Perto / Conexão / Menu** (ícones casa, busca, localização, rede, hamburger); indicador amarelo de item ativo; botão Menu agora alterna abrir/fechar (`aria-expanded`, `aria-haspopup="dialog"`); safe-area mantida; toque ≥44px mantido |
| `components/ads/mobile-anchor-client.tsx` | **correção de empilhamento**: âncora movida para `bottom-[calc(3.5rem+env(safe-area-inset-bottom))]` — antes ficava em `bottom-0` **atrás da bottom nav (z-40 > z-30)** e o anúncio ficava parcialmente coberto |
| `components/article/vlibras.tsx` | widget subiu para `bottom-[calc(8.5rem+env(safe-area-inset-bottom))]` — nunca cobre nav, âncora, botões, cards ou textos |
| `components/layout/footer.tsx` | rodapé ganhou `pb-36 md:pb-12` — conteúdo final não fica escondido atrás de nav + âncora no mobile |

## Funcionalidades implementadas
- Navegação inferior persistente com os 5 itens do mockup.
- **Explorar** → `/busca` (busca real) · **Perto** → `/servicos` provisório (troca para `/perto` na Fase 5 — 1 linha) · **Conexão** → `/conexoes` (comunidade/rede).
- Empilhamento mobile resolvido em definitivo: nav (z-40, base) → âncora de anúncio acima da nav → VLibras acima de tudo → drawer (z-50) cobre tudo quando aberto.
- Anúncio âncora volta a ficar **visível** (regressão corrigida de uma sessão anterior).

## Testes executados
- `npm test`: **81/81 PASS** · `npm run build`: **EXIT=0**.
- HTTP interno: `/`, `/busca`, `/servicos`, `/conexoes`, `/agora` → 200; health OK (fila inalterada).
- HTTP externo: home 200, UA iPhone 200, `/busca` 200.
- Bundle publicado contém os novos itens ("Explorar", "Perto").

## Pendências
1. Validação visual no navegador: 5 itens em 320/360/390/412/430px; âncora de anúncio **acima** da nav com campanha ativa; VLibras sem sobreposição na página de notícia.
2. "Perto" → `/perto` real na Fase 5.

## Próximo passo recomendado
**FASE 3 — Busca universal** (resultados multi-fonte: notícias + empresas + eventos + serviços).
