# REDESIGN MOBILE-FIRST — RELATÓRIO FASE 1

**Data:** 2026-10-02 · **Portal:** conexaonacidade.com.br (portal-novo, PM2 3250)

## Arquivos alterados
| Arquivo | Mudança |
|---|---|
| `lib/config.ts` | + `siteConfig.menuSearchPlaceholder` ("O que você procura em Cotia?"); + `MenuShortcut`/`menuShortcuts` (grid 2×2); + `NetworkService`/`networkServices` (9 produtos da REDE CONEXÃO, dinâmico: nome, ícone, descrição, URL, cor, ordem, status, público) + `getActiveNetworkServices()` |
| `components/layout/editorial-nav.tsx` | gaveta agora usa `MobileMenuContent`; desktop (menu editorial + chips) **inalterado** |
| `components/ui/search-box.tsx` | + prop `placeholder` (menu usa o placeholder novo; desktop mantém o atual) |
| `components/layout/top-bar.tsx` | "Entrar" → "Área de membros" (URL preservada) |

## Componentes criados
- `components/layout/mobile-menu-content.tsx` — conteúdo completo do menu mobile: marca + Cotia/SP + tagline "Notícias • Serviços • Pessoas • Negócios • Oportunidades"; busca universal; atalhos 2×2 (Notícias / Perto de mim / Empresas / Eventos); editorias compactadas (Início, Últimas, Cotia, Região + "+ Editorias" expansível com animação suave e `inert` quando fechado — acessibilidade de foco); seção REDE CONEXÃO; ÁREA DE MEMBROS (CTA amarelo "Entrar / Login na sua Conta Conexão" + "Criar minha conta Conexão — Gratuito e com benefícios").
- `components/layout/rede-conexao.tsx` — grid 2 colunas dinâmico + "Ver todos os serviços". Cards: Conexão Premiada, Compre em Cotia, Você no Google, Conexão ID, Conexões, Escolar/Educa, Imóveis, ENEM, Guia Comercial.

## Funcionalidades implementadas
- Nomenclatura "Conexão" → **REDE CONEXÃO**; remoção de "Entrar na sua Conexão" → **Área de Membros**.
- Estrutura de dados dinâmica (config/array, caminho para CMS) — novo produto = 1 linha de config.
- URLs **honestas**: cards com página real apontam para ela (`/anuncie`, `/minha-conexao`, `/conexoes`, `/servicos/educacao`, `/agenda`, `/ultimas`, `/servicos`); cards sem página dedicada apontam para a **busca real** (`/busca?q=…`) — nenhuma URL inventada.
- Toque: área clicável total, min-h ≥44px, `active:scale` + `active:bg` (feedback), safe-area herdada do Drawer; tokens V3 (dark mode OK).
- Estado autenticado: estrutura pronta (seção condicional futura); hoje apenas estado anônimo, **sem mock**.

## Testes executados
- `npm test`: **81/81 PASS**.
- `npm run build`: **EXIT=0** (type-check passou).
- HTTP interno: home 200, `/ultimas`, `/agenda`, `/servicos`, `/anuncie`, `/busca?q=Compre em Cotia`, `/busca?q=Conexão Premiada`, `/minha-conexao`, `/conexoes`, `/servicos/educacao` — todos **200**.
- HTTP externo: home 200, UA mobile Android 200, `/ultimas` 200.
- Bundle publicado contém "REDE CONEXÃO", "O que você procura em Cotia?", "Conexão Premiada".

## Pendências
1. **Validação visual no navegador** (regra de ouro do projeto): abrir o menu mobile em 320/360/390/412/430px — verificar layout do grid, expansão das editorias, contraste no dark mode.
2. Cards sem página dedicada (Conexão Premiada, Compre em Cotia, Imóveis, ENEM, Guia Comercial) — criar as verticais nas fases futuras e trocar o href (1 linha de config cada).
3. "Perto de mim" provisoriamente em `/servicos` até a rota `/perto` (Fase 5).
4. Área de membros com login real depende do SSO Conexão ID (chave de serviço + feed 500 pendentes — ações do usuário).

## Melhorias possíveis
- Ícones: hoje por nome lucide com mapa no componente; quando o CMS gerenciar a Rede Conexão, o campo `icon` vira string do CMS (padrão já usado em `serviceItems`).
- Microinterações (transição de entrada da gaveta) e foco automático na busca ao abrir o menu.

## Próximo passo recomendado
**FASE 2 — Bottom navigation** (Início / Explorar / Perto / Conexão / Menu) + ajuste de z-index com MobileAnchor/VLibras.
