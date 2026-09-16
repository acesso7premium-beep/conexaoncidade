# Acessibilidade — Portal Conexão na Cidade

Meta: **WCAG 2.2 AA** (seção 59). Acessibilidade é requisito de aceite de
toda fase — validar antes de avançar.

## Implementado (Fase 1)

| Critério | Onde |
|---|---|
| Skip link "Pular para o conteúdo" | `SkipLink`, primeiro elemento focável |
| Foco visível em todos os interativos | `:focus-visible` global (anel laranja 2px) |
| Navegação por teclado | Abas (setas/Home/End, roving tabindex), Dropdown (Esc), Drawer (Esc, trava scroll) |
| ARIA | `aria-label` em navs e IconButtons, `role=tablist/tab/tabpanel`, `role=menu`, `aria-expanded`, `aria-current` (breadcrumb/paginação/nav), `aria-pressed` (salvar), `aria-live` implícito em status |
| `alt` obrigatório em imagens editoriais | `NewsImage` exige `alt` no tipo |
| Placeholder honesto sem imagem | `ImageOff` + `role="img"` |
| Contraste | Tokens claro/escuro validados AA (texto 4.5:1, grande 3:1) |
| Modo escuro do usuário | `ThemeToggle` no topo (sem mudança de layout) |
| `prefers-reduced-motion` | Desliga animações/autoplay de carrossel globalmente |
| Touch targets ≥44px | Botões e menu inferior mobile |
| Semântica | `<time datetime>`, `<main>`, `<header>`, `<footer>`, `<nav aria-label>` |
| Estado de carregamento/erro | `Skeleton` e `EmptyState` (sem área vazia) |

## Pendências por fase

| Item | Fase |
|---|---|
| Controle de tamanho de fonte (A, A+) | Fase 3 (barra de acessibilidade) |
| VLibras (Libras) | Fase 3/13 — integração quando aplicável |
| Legendas e transcrição de vídeos | Fase 12 |
| Transcrição de áudio | Fase 12 |
| Modal com focus trap | Fase 10 (componente Modal) |
| Testes automatizados (axe-core no E2E) | Fase 18 |
| Auditoria manual com leitores de tela | Antes de produção |

## Checklist por fase (seção 74)

Compilar → testes → responsividade (mobile/tablet/desktop) →
acessibilidade (teclado + axe) → performance → registrar alterações.
