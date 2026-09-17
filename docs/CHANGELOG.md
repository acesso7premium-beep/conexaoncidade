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

## [0.6.0] — 2026-09-16

### Adicionado — Fase 9 (Radar Conexão)
- Monitoramento de fontes RSS/Atom (parser puro testado) com validação do
  feed no cadastro, ativação/desativação/remoção e frequência por fonte.
- Inbox editorial com detecções NOVAS (fonte, título, data, URL, imagem e
  resumo técnico) e ações ANALISAR · IMPORTAR · IGNORAR — **nunca publica
  automaticamente**.
- Importação cria rascunho com fonte e URL original rastreados.
- Detecção de duplicidade contra o acervo (URL, slug e similaridade de
  título) com aviso de "possível duplicidade".
- CLI `npm run radar:run` para agendamento no cron da VPS + botão
  "Verificar fontes agora" no CMS.
- Tabela `radar_items` (migração 0001) + 45 testes.

## [0.5.0] — 2026-09-16

### Adicionado — Fase 8 (Redação Conexão — CMS)
- **Login** em `/redacao/login` com e-mail + senha (scrypt), cookie httpOnly
  assinado (HMAC/AUTH_SECRET), rate limit e resposta anti-enumeração.
- **RBAC** com 8 perfis (administrador, editor-chefe, editor, repórter,
  colaborador, social media, comercial, analista) — matriz testada:
  repórter cria, editor revisa/aprova, editor-chefe publica/agenda/arquiva.
- **Workflow editorial completo** (9 estados) com painel de transições no
  editor, agendamento com data/hora e nota de atualização obrigatória ao
  republicar.
- **CRUD de notícias**: formulário editorial completo (chapéu, subtítulo,
  editoria, cidade, autor, tema, tags, conteúdo HTML sanitizado na entrada,
  EM RESUMO 3–5 pontos, SERVIÇO estruturado, coordenadas, multimídia, SEO,
  destaque, generateWebStory) com sugestão automática de slug.
- **Versionamento**: toda criação/edição/transição gera versão em
  `article_versions` (nada é destruído) + trilha em `audit_logs` com
  histórico visível no editor.
- **Dashboard editorial** (seção 69): publicadas hoje, rascunhos, em
  revisão, agendadas, publicadas e atividade recente.
- **Autores, Categorias e Cidades**: cadastro via painel (editor+).
- **Biblioteca de mídia**: upload com StorageProvider local, hash
  anti-duplicidade, alt/legenda/crédito; original sempre preservado.
- **CSRF derivado da sessão** (sem cookie extra) em todas as mutações;
  navegação do CMS com sidebar desktop e barra mobile; 11 módulos
  futuros listados com fases.
- Bootstrap do administrador: `npm run db:create-admin`.

### Validado (fluxo real via HTTP)
- Login (erro e sucesso), criação de notícia, publicação, edição com
  EM RESUMO, renderização pública, versionamento (3 versões) e auditoria;
  dados de teste removidos após a validação. 37 testes.

## [0.4.0] — 2026-09-16

### Adicionado — Fase 6 (Cidade, categoria e tema)
- **Página da cidade** (`/cotia`): cabeçalho com editorias locais, notícias
  com paginação, agenda da cidade, serviços, telefones úteis, previsão
  (quando o WeatherProvider existir) e espaço publicitário identificado.
- **Editoria na cidade** (`/cotia/saude`).
- **Página de categoria** (`/categoria/saude`) com filtro por cidade e
  paginação.
- **Página de tema** (`/tema/chuvas-em-cotia`) com linha do tempo completa
  em ordem cronológica + "Acompanhar assunto".
- **Região** (`/regiao`): agregado metropolitano com cidades e editorias.
- **Cidades** (`/cidades`): grade de cobertura.
- **Últimas** (`/ultimas`): feed cronológico real (horário + thumbnail +
  título + categoria + cidade) com paginação — nova variante `list` do
  NewsCard.
- Camada de dados com **fallback resiliente**: cidades/categorias caem
  para a configuração quando o banco está inacessível (páginas legítimas
  nunca viram 404 por queda do banco); agenda falha isoladamente.
- `queryArticles` com ordenação ascendente (linha do tempo do tema).

### Validado
- Cidade, cidade+editoria, categoria (com filtro positivo/negativo por
  cidade), tema (ordem cronológica), região, cidades e últimas com dados
  reais temporários; 404 para slugs inválidos; dados removidos após teste.

## [0.3.0] — 2026-09-16

### Adicionado — Fase 5 (Página da notícia)
- **Template editorial completo** em `/noticia/[slug]`: breadcrumb, chapéu,
  título, subtítulo, autor, data/hora, "Atualizada às", imagem com crédito e
  legenda, compartilhamento (WhatsApp, Facebook, X, copiar link, nativo,
  salvar), conteúdo integral (sanitizado na entrada), EM RESUMO, SERVIÇO
  (com tel:/wa.me/links), correções públicas, mapa da notícia (OSM), tags,
  fonte + link original, "Entenda o assunto" (linha do tempo) e matérias
  relacionadas com scoring editorial (cidade+categoria+tema+tags).
- **Página do autor** em `/autor/[slug]`: foto/iniciais, bio, redes e
  matérias publicadas.
- **JSON-LD**: NewsArticle, BreadcrumbList e Person nas páginas; canonical
  e OpenGraph por matéria.
- **Tipografia editorial** (`.article-content`) com a allowlist da seção 15.
- **Relacionamento com testes**: `scoreRelated` puro e testado (24 testes
  no total).
- API `/api/v1/articles/{slug}` refatorada para a fonte única
  `lib/data/article.ts`; filtro `?autor=` na listagem.
- CSP atualizada para o mapa embutido (OpenStreetMap).
- Rotas dinâmicas movidas para o grupo `(public)` — todas as páginas agora
  têm cabeçalho/rodapé consistentes.

### Validado
- Página da notícia com todos os blocos renderizados (dado de teste real
  inserido e removido após validação); autor; 404 para slug inexistente;
  JSON-LD e metadados verificados no HTML.

## [0.2.0] — 2026-09-16

### Adicionado — Fase 3 (API e dados reais)
- **API pública `/api/v1/*`**: health, articles (lista + detalhe com EM
  RESUMO/SERVIÇO/tags), live-updates, cities, categories, services, events,
  jobs, authors, videos, search (ILIKE), most-read e weather.
- **Camada de dados conectada ao PostgreSQL**: `lib/data/articles.ts`
  (fonte única de consulta) + `lib/data/home.ts` — a home renderiza
  conteúdo real do banco com estados honestos (ok/empty/unconfigured/error).
- **Drizzle relations** (`lib/db/schema/relations.ts`) — joins tipados
  via `db.query.*`.
- **RSS 2.0** (`/rss.xml`) e **News Sitemap** (`/news-sitemap.xml`).
- **Sanitização editorial** (allowlist `p/h2/blockquote/strong/ul/li`)
  e **validação do formato JSON** da seção 32, com testes (19 testes).
- **Rate limiting** em memória por IP/rota + **headers de segurança**
  (CSP, nosniff, frame, referrer, permissions) via next.config.
- Seed com a vertical "Conexão Explica" (`categoria: explica`).
- Validação de ponta a ponta com PostgreSQL real (Docker, porta 5434 —
  ver docs/DATABASE.md): health, CRUD de leitura, busca, RSS e sitemap
  testados com dado temporário e removido em seguida.

### Alterado
- `MaisLidasSection` consulta `/api/v1/most-read` (sem importar o banco
  no bundle do cliente).
- PostgreSQL do projeto exposto na porta **5434** do host (5432/5433 já
  ocupadas por outros PostgreSQL da máquina).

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
