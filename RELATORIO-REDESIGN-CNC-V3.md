# RELATÓRIO — REDESIGN CNC V3

**Data/hora:** 2026-09-21 05:00–06:30 (UTC−3)
**Projeto analisado:** Portal Conexão na Cidade — Next.js 16.3.5 + React 19 + Tailwind v4 + drizzle (`/opt/conexao/projetos/portal-novo`, servido por PM2 na porta 3250, domínio principal conexaonacidade.com.br)
**Commit inicial:** não versionado por git no servidor → backup tar em `/root/portal-novo-bak-20260920-2152.tgz` (126 MB)

---

## 1. Logos oficiais encontrados (`/home/oem/Imagens/LOGO-CNCV3`)

| # | Arquivo | Formato | Dimensões |
|---|---|---|---|
| 01 | Logo Principal — Fundo Amarelo | PNG RGB | 1672×941 |
| 02 | Logo Principal — Fundo Branco | PNG RGB | 1672×941 |
| 03 | Logo Flat — Fundo Amarelo | PNG RGB | 1672×941 |
| 04 | Logo Flat — Fundo Branco | PNG RGB | 1672×941 |
| 05 | Logo Ícone — Fundo Branco | PNG RGB | 1254×1254 |
| 06 | Logo Ícone — Fundo Amarelo | PNG RGB | 1254×1254 |
| 07 | Logo Ícone — Fundo Preto | PNG RGB | 1254×1254 |
| 08 | Logo Ícone — Fundo Vermelho | PNG RGB | 1254×1254 |
| 09 | Logo Horizontal — Fundo Branco | PNG RGB | 2172×724 |
| 10 | Logo Horizontal — Fundo Amarelo | PNG RGB | 2172×724 |
| 11 | Favicon — Fundo Amarelo (mestre) | PNG RGB | 1254×1254 |

(+ 2 imagens de referência do ChatGPT — não usadas como assets)
**Cores extraídas dos arquivos:** amarelo do logo `#FED803` (token oficial do prompt `#FFC20A`), **vermelho oficial `#EB0201`**, preto `#000000`, branco `#FFFFFF`. Originais preservados e não renomeados.

## 2. Assets copiados para `public/brand/`

- `logo/` — 6 versões (principal/flat/horizontal, fundos amarelo/branco) + otimizadas `.webp`
- `icon/` — 4 versões (branco/amarelo/preto/vermelho) + otimizadas `.webp`
- `favicon/` — mestre 512 + conjunto gerado
- `social/` — `og-default-1200x630.jpg` (37 KB)

Otimização web: PNGs de ~1 MB → WebP de 1–25 KB (economia de **1.669 KiB** apontada pelo Lighthouse, eliminada).

## 3. Favicons gerados (do arquivo 11)

`favicon.ico` (16/32/48) · `16×16` · `32×32` · `48×48` · `96×96` · `apple-touch-icon 180` · `android-chrome 192/512` · `app/icon.png` (512) — manifest PWA com `name: Conexão na Cidade`, `short_name: Conexão`, `theme_color: #FFC20A`, `background_color: #FFFFFF`.

## 4. Componentes alterados (31 arquivos)

- **Layout:** `top-bar` (amarelo + texto preto), `main-header` (logos oficiais 09/05 + Ao Vivo vermelho), `editorial-nav` (ativo preto + indicador amarelo, chips sem arco-íris), `footer` (preto + símbolo 07 + texto acessível), `theme-toggle`, `bottom-nav`
- **UI:** `button` (primário amarelo texto preto), `badge` (live amarelo/preto), `tabs` (ARIA válido), `search-box` (botão amarelo ícone preto), `news-image` (placeholder oficial 05), `section-heading`, `pagination`, `breadcrumb`, `tag`, `icon-button`, `ad-slot`, `dropdown`, `mega-menu`
- **News/article:** `news-card`, `city-card`, `video-card`, `live-card`, `weather-card`, `service-card`, `manchete-principal`, `article-header`, `article-share`, `timeline-section`, `article-map`, `resumo-box`, `service-box`
- **Home:** `servicos` (Todos os serviços amarelo sólido), `mais-lidas` (posição em vermelho oficial), `newsletter` (accent amarelo, contraste), `minha-cidade-bar`, `utilidade`, `ao-vivo`
- **Núcleo:** `globals.css` (tokens V3 + `--cnc-*`), `proxy.ts` (novos segmentos `brand`/`manifest`/`ads.txt` + 404 na identidade), `lib/config.ts` (URL principal + slogan V3), `lib/seo.ts` (logo `/icon.png`), `app/layout.tsx` (theme-color amarelo, OG default), `app/manifest.ts`, `app/(public)/page.tsx` (título explícito)

## 5. Rotas verificadas (HTTP 200)

`/` · `/sobre` · `/ultimas` · `/regiao` · `/busca` · `/acessibilidade` · `/manifest.webmanifest` · `/favicon.ico` · `/brand/*` · `/ads.txt` · 404 real para slugs inexistentes

## 6. APIs/banco

Nenhuma API, tabela ou integração alterada. Login, Redação (/redacao), anúncios, newsletter e busca permanecem como estavam.

## 7. Testes

- **Build:** ✅ `npm run build` (typecheck + SSG/ISR)
- **TypeScript:** ✅ `npx tsc --noEmit` limpo
- **Vitest:** 71/72 ✅ — 1 falha **pré-existente** (`ads.test.ts` "respeita janela de horário" usa o relógio real; falha fora do horário 09h–18h — rodou às 02:33)
- **Lighthouse final:** Desktop — Performance **76–91** (variação por carga do servidor; melhor rodada 91), Acessibilidade **100**, Best Practices **100**, SEO **100** · Mobile — Performance **67**, Acessibilidade **100**, Best Practices **100**, SEO **100**
- **Visual:** screenshots desktop/mobile/404/painel capturados com Chrome headless (1440×3200, 390×2600, 1200×800) — identidade confirmada: barra amarela com texto preto, logo oficial no header, Ao Vivo vermelho, nav preto com indicador amarelo, footer preto com símbolo oficial
- **Responsividade:** 390 px sem overflow horizontal (logo ícone + texto); 1440 px desktop completo

## 8. Erros encontrados e corrigidos

1. `proxy.ts` (middleware Next 16) desconhecia `brand`, `manifest.webmanifest` e `ads.txt` → 404 em assets públicos — segmentos adicionados (corrige também um bug pré-existente do ads.txt)
2. Home sem `<title>` — metadata da página sobrescrevia o default do layout no Next 16 → título explícito
3. JSON-LD apontava para `/icon.svg` (substituído pelo ícone oficial PNG) → `/icon.png`
4. Tabs com `role=tab` sem painéis (ARIA inválido) → segment control com `aria-pressed`
5. Contraste do rodapé da newsletter (4.4:1) → corrigido
6. Yellow-on-white em links/eyebrows (contraste) → preto/vermelho oficial
7. `ImageOff` import não usado após placeholder oficial → removido

## 9. Pendências reais

- **Performance < 90:** TBT (340–730 ms), JS não usado e "Forced reflow" são de nível de framework (hidratação React/Next com árvore grande) — pré-existentes ao redesign; o redesign **reduziu** o peso (1,7 MB de imagens eliminado). Melhoria sugerida: code-splitting por seção da home e auditoria de reflows (fora do escopo visual).
- Teste `ads.test.ts` dependente de relógio real (pré-existente).
- Screenshots não anexados ao repositório (ficam em `/tmp/cnc-final-*.png` da estação local; o portal é servido pela VPS).
