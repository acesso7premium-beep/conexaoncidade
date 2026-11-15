# RELATÓRIO — REDESIGN DA PÁGINA DE NOTÍCIA (padrão Agência Brasil)

**Data/hora:** 2026-09-30 (UTC−3) · Portal Conexão na Cidade — Next.js 16.3.5 (`/opt/conexao/projetos/portal-novo`, PM2 porta 3250)

## 1. Situação encontrada / arquitetura anterior
Página única em `app/(public)/noticia/[slug]/page.tsx` (server component, ISR 300s) com cabeçalho "estilo blog" (badges, fontes pequenas, bordas), sem áudio, sem barra de acessibilidade, sem galeria interativa, compartilhamento parcial (3 redes), sem tempo de leitura. Fontes: Inter (interface) + Lora (editorial). Dados via `lib/data/article.ts` (getArticleDetail, related, timeline, correções, atualizações).

## 2. Fonte identificada na Agência Brasil (técnica)
Inspecionado o CSS real do site: **`Tipo Brasil Rounded`** — família oficial EBC/Gov.br, pesos **400/600/700/850**, arquivos OTF self-hosted no próprio site (copiados para `public/fonts/`; licença aberta do design system Gov.br). Fallback declarado pela própria Agência Brasil: `Inter`. Implementada via `next/font/local` com `font-display: swap`; token `--font-editorial` centralizado (nenhum nome de fonte espalhado em componentes).

## 3. Componentes criados
| Componente | Função |
|---|---|
| `article-header` | Chapéu, título (clamp), linha fina, autoria (autor ?? "Redação"), data original + "Atualizada em", cidade, tempo de leitura |
| `article-accessibility` (client) | A−/A+ (90–130%, `--article-font-scale`, localStorage), alto contraste, modo leitura, restaurar |
| `article-audio-player` (client) | Web Speech pt-BR: play/pause/retomar, progresso, velocidade 1x–2x, posição lembrada por notícia |
| `article-share` | WhatsApp, Facebook, X, LinkedIn (SVG próprio), Telegram, copiar link com "Link copiado", Web Share API |
| `article-hero` | imagem.hero com alt/legenda/crédito; otimizador do Next para fontes oficiais; sem lazy no LCP |
| `article-gallery` (client) | Grid + modal com teclado/touch/setas; não repete a hero |
| `language-switcher` | POR (ativo) | ENG | ESP (estruturado; rotas futuras /en/news/, /es/noticia/ documentadas) |
| `vlibras` | Widget oficial Gov.br, acima da âncora mobile, CSP liberada só para vlibras.gov.br/jsdelivr |
| `lib/analytics/article-events.ts` + `POST /api/v1/analytics/event` | Eventos do artigo (allowlist, sem PII, rate limit) |

## 4. Arquivos modificados
`app/(public)/noticia/[slug]/page.tsx` (reestrutura completa), `app/layout.tsx` (fontes), `app/globals.css` (tokens tipográficos + estilos do corpo + alto contraste + modo leitura + impressão), `app/(public)/layout.tsx` (ids site-header/site-footer), `lib/format.ts` (tempo de leitura + texto p/ narração), `lib/data/article.ts` (getRecentArticles), `components/ui/ad-slot.tsx` + `components/ads/mobile-anchor.tsx` (data-ads-slot), `next.config.ts` (remotePatterns + CSP), `docs/CHANGELOG.md`.

## 5. Acessibilidade implementada
A−/A+ persistente, alto contraste, modo leitura, skip-link, foco visível em todos os controles, ARIA validada (100 no Lighthouse), VLibras sem sobreposição, navegação por teclado na galeria/player.

## 6. SEO/Schema
canonical, Open Graph (imagem.og → fallback hero), Twitter/X cards, NewsArticle (headline/description/image/datePublished/dateModified/author/publisher), BreadcrumbList, title/description explícitos; data original jamais substituída; URLs preservadas (nenhum slug alterado).

## 7. Testes executados
- Typecheck: limpo · Build: OK · Vitest: **80/81** (falha única pré-existente dependente de relógio em `ads.test.ts`)
- Smoke: artigo 200, home 200, /ultimas 200
- Screenshots Chrome headless: desktop 1440×4000 e mobile 390×3200 — estrutura editorial completa, sem overflow horizontal
- **Lighthouse (artigo, 3 rodadas)**: Acessibilidade **100** · SEO **92–100** · Best Practices **92–96** · Performance **59–70**

## 8. Problemas restantes (honestos)
- **Performance < 90**: TBT (660ms), JS não usado e hidratação React/Next (framework, pré-existente); LCP afetado por imagens externas do feed (2,7MB na origem — o otimizador reduz, mas o fetch da origem permanece). Recomendação futura: proxy de imagens próprio (imgproxy já existe no stack Supabase) + code-splitting das seções.
- **Best Practices 96**: alerta de aspect-ratio vem da IMAGEM INTERNA do widget VLibras (terceiro, não corrigível aqui).
- **Idiomas EN/ES**: estrutura e rotas prontas; traduções dependem de conteúdo derivado cadastrado (nunca automático sobre o original).
- **Áudio**: Web Speech (fallback sustentável do navegador); TTS de servidor plugável quando houver orçamento/chave.
- Teste pré-existente `ads.test.ts` (relógio real).

## 9. Recomendações futuras
1. Proxy/redimensionador de imagens próprio (imgproxy) para feeds externos → LCP estável.
2. Code-splitting das seções do fim da matéria (galeria/relacionadas).
3. Pipeline de tradução derivada (pt→en/es) com revisão humana, quando demandado.
4. TTS de servidor (ElevenLabs ou open) para áudio com qualidade de voz consistente.
