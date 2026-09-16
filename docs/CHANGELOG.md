# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) +
[Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Alterado
- Domínio de produção definido como **portal.conexaonacidade.com.br**
  (o domínio raiz segue com o site atual até o cutover). Canonicals e
  sitemaps seguem `NEXT_PUBLIC_SITE_URL` por ambiente.

### Próximas fases
- **Fase 3 — API e dados reais**: `/api/v1/*`, camada de dados conectada ao
  PostgreSQL, sitemaps de notícias, RSS, WeatherProvider, CSP e rate limit.
- **Fase 4 — Homepage com conteúdo**: hero, AO VIVO, feeds e ranking reais.
- **Fase 5 — Página da notícia**: template editorial completo, EM RESUMO,
  SERVIÇO, mapa, correções, relacionadas, JSON-LD NewsArticle.
- **Fase 6 — Cidade/categoria/tema**: cobertura hiperlocal e linha do tempo.
- **Fase 7 — Busca**: PostgreSQL Full Text Search.
- **Fase 8 — Redação Conexão (CMS)** + Fase 9 Radar + Fase 10 Conexão ID +
  Fases 11–16 (Serviços/TV/Alertas/Ads/Analytics/IA) + Fase 17 Migração +
  Fase 18 Testes E2E + Fase 19 Produção.

## [0.1.0] — 2026-09-16

### Adicionado — Fundação (Fases 0, 1 e 2)
- **Fase 0**: auditoria — diretório vazio, projeto greenfield.
- Scaffold Next.js 16 + TypeScript + Tailwind CSS v4.
- **Design System** (`components/ui`, `components/news`): Button, IconButton,
  Badge, Tag, Card, Skeleton, EmptyState, SectionHeading, Breadcrumb, Tabs,
  Dropdown, Drawer, Pagination, SearchBox, AdSlot, Share/Bookmark/Follow,
  NewsCard (3 variantes), ManchetePrincipal (carrossel acessível),
  VideoCard, LiveCard, WeatherCard, ServiceCard, CityCard, AlertCard.
- Tokens de identidade em CSS (laranja/navy) + modo escuro via classe.
- Tipografia Inter + Lora (editorial) com `next/font`.
- **Cabeçalho em 4 camadas** (barra laranja, logo/slogan/busca, menu
  editorial com "Mais", atalhos coloridos) + gaveta mobile.
- Rodapé institucional completo (redes, links, editorias, serviços,
  copyright dinâmico).
- Menu inferior mobile (Início, Agora, Minha Cidade, Serviços, Menu).
- **Homepage com hierarquia jornalística**: manchete + secundárias,
  AO VIVO, cidades, Minha Cidade (localStorage), serviços, últimas,
  mais lidas (abas), TV, Explica, utilidade pública e newsletter CTA —
  todas com estados vazios honestos (sem conteúdo fictício).
- **Banco**: schema Drizzle com 42 tabelas (seções 51/36/42) + seed
  editorial (região, 10 cidades, categorias, serviços, newsletters).
- **Providers**: interfaces Storage/Email/Push/WhatsApp/Weather/Search/
  AI/Video + registro desacoplado.
- Rotas estáveis para todas as fases (com 404 real para slugs inválidos).
- SEO base: metadata centralizado, sitemap, robots, manifest PWA,
  Organization JSON-LD.
- Documentação viva em `/docs` (13 documentos).
- Testes Vitest (formatadores pt-BR) e ESLint limpo.
