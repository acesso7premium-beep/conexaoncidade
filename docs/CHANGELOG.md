# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) +
[Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [0.10.1] — 2026-09-30

### Fechamento operacional, segurança e validação E2E

- **Fila**: 401/403 de Telegram/WhatsApp/Conexão ID viram não-tentáveis
  (`status: nao_configurado` na primeira resposta, sem backoff inútil);
  `GET /api/v1/health` agora expõe contadores da fila (`queue.jobs_*`).
- **SEO**: hreflang simétrico nas páginas traduzidas — EN e ES listam
  pt-BR + en + es quando a tradução irmã existe.
- **Fuso horário**: processo PM2 fixado em `America/Sao_Paulo` (a VPS
  estava em Europe/Berlin); timestamps internos seguem UTC.
- **Segurança**: rotação da `CONEXAO_ID_SERVICE_KEY` (openssl rand -hex 32;
  valor antigo descartado e nunca logado); `.env` restrito a 0600.
- **Testes**: suíte 81/81 — corrigido teste instável do relógio em
  ads.test.ts (datas em componentes locais, independentes de TZ).
- **E2E controlado**: artigo de teste criado → publicado → traduções EN/ES
  reais → Web Story → URLs verificadas → artigo e derivados removidos;
  canal Conexão ID honestamente `nao_configurado` (chave rotacionada
  aguardando sincronização no serviço — ação externa).

## [0.10.0] — 2026-09-30

### Adicionado — Web Stories reais, distribuição social e traduções EN/ES
- **Traduções**: tabela `article_translations` (migration 0006), serviço DeepSeek
  com preservação rigorosa de fatos/HTML, rotas reais `/en/news/[slug]` e
  `/es/noticia/[slug]` (canonical por idioma, hreflang, JSON-LD), seletor
  POR/ENG/ESP com links reais, geração assíncrona na publicação e
  regeneração no painel.
- **Web Stories**: gerador (`lib/services/webstory-generator.ts`) com 5-10
  telas derivadas só de dados/imagens reais + CTA final; página pública
  `/webstories/[slug]` com player (toque/teclado/progresso); sitemap
  dedicado `/sitemap-webstories.xml`.
- **Distribuição**: fila `distribution_jobs` (UNIQUE article+canal =
  idempotência) com backoff 1/5/30/60/120 min e dead-letter; hook na
  publicação (nunca bloqueia); publishers reais de Telegram e WhatsApp
  (Evolution, alvo configurado); Conexão ID como canal (POST
  /api/content/news via X-Service-Key); Meta/LinkedIn/X em
  AGUARDANDO_CREDENCIAL (compartilhamento manual por URL oficial ativo).
- **Painel**: `/redacao/distribuicao` (modos por canal + status por notícia
  + Reenviar/Regenerar) e `/redacao/webstories` reais, com auditoria.
- **Conexão ID**: corrigido bug de ORDER BY no feed (500) e adicionada
  autenticação por service key no middleware de auth.
- Provas E2E: EN/ES publicadas de verdade (HTTP 200, conteúdo traduzido,
  hreflang/canonical), Web Story com 8 telas ao vivo, sitemap 200.
## [0.9.2] — 2026-09-30

### Alterado — Redesign da página de notícia (padrão Agência Brasil)
- **Fonte real identificada tecnicamente**: `Tipo Brasil Rounded` (tipografia
  oficial EBC/Gov.br, pesos 400/600/700/850, OTF self-hosted em
  `public/fonts/`) — usada em TODO o texto editorial; Inter mantida na
  interface (mesma cadeia de fallback da Agência Brasil).
- Hierarquia tipográfica editorial: título `clamp(2rem,4vw,3.3rem)`, linha
  fina `clamp(1.15rem,2vw,1.5rem)`, corpo ~18px com line-height 1.7,
  H2 ~26px, metadados 14px, legenda 13px; largura de leitura 760px.
- Estrutura nova da matéria: chapéu → título → subtítulo → autoria/data/
  cidade → **tempo de leitura** (200 palavras/min, runtime) → barra de
  acessibilidade → áudio → compartilhamento → imagem hero (legenda/crédito)
  → corpo → galeria → fonte → tags → compartilhamento final → Leia também →
  Mais notícias.
- **Acessibilidade**: A−/A+ (escala tipográfica 90–130% sem zoom, persistida
  em localStorage), alto contraste (tokens próprios), modo leitura (esconde
  header/footer/publicidade), restaurar padrão, foco visível, teclado,
  skip-link preservado, VLibras oficial (posicionado acima da âncora mobile).
- **Áudio**: player com Web Speech API pt-BR (título+subtítulo+corpo),
  play/pause/retomar, progresso, velocidade 1x–2x e posição lembrada por
  notícia; TTS de servidor plugável no futuro sem mudar a UI.
- **Compartilhamento**: WhatsApp, Facebook, X, LinkedIn (SVG próprio — a
  marca saiu das bibliotecas de ícones), Telegram, copiar link com
  feedback "Link copiado" e Web Share API no mobile.
- **Idiomas**: seletor POR|ENG|ESP estruturado (PT ativo; traduções futuras
  como versões derivadas, nunca sobrescrevendo a original).
- **Galeria** leve (teclado/touch/setas, sem repetir a hero), cards de
  "Leia também" (relacionadas) e "Mais notícias" (recentes, mesma cidade).
- **Performance/SEO**: hero via otimizador do Next para fontes oficiais
  (remotePatterns cotia.sp.gov.br), meta description/canonical/NewsArticle
  preservados, analytics de eventos do artigo (rota POST sem PII com
  allowlist e rate limit), CSS de impressão, dados da publicação original
  sempre preservados ("Atualizada em" adicional).
- Testes: 80/81 (falha única pré-existente do relógio em ads.test.ts) ·
  typecheck/build limpos · Lighthouse do artigo: Acessibilidade 100,
  SEO 92–100, Best Practices 92–96, Performance 59–70 (TBT/hidratação de
  framework — pré-existente; relatório completo em
  `RELATORIO-REDESIGN-NOTICIA.md`).

## [0.9.1] — 2026-09-21

### Adicionado — Conexão Ads: expansão de veiculação e patrocínio
- Inserção segura de publicidade na matéria (`lib/ads/article-insertion.ts`):
  fatia o HTML editorial somente após `</p>` de nível superior — nunca no
  lide, entre heading e parágrafo, dentro de lista/tabela/blockquote;
  quantidade por tamanho do conteúdo (curta ≤1, média ≤2, longa ≤3,
  muito longa ≤4) com distância mínima (seções 21-24).
- Âncora mobile `AD-MOBILE-ANCHOR` (ativa): barra fixa inferior fechável,
  veiculada só em mobile, com frequency cap do motor (seção 31).
- Banner do player `AD-TV-01` (ativa) no Conexão TV; pré-roll/mid-roll e
  interstitial como INFRASTRUTURA inativa (migration 0005) — ativam só com
  integração de player/allowlist (seções 28-32).
- Patrocínio visual (seções 13/14/62): selo discreto "Oferecimento" nas
  páginas de categoria e cidade via `selectSponsorshipForSlot` (produtos
  patrocinio-editoria/patrocinio-cidade); nunca altera a identidade editorial.
- Abstração `lib/ads/providers.ts`: DirectAdsProvider (padrão) +
  GoogleAdManagerProvider preparado — só ativa com credenciais reais
  (seções 65/66).
- Testes: `tests/article-ads.test.ts` (8 testes — quantidade por tamanho,
  remontagem exata do HTML, nunca no lide, nunca após heading, nunca
  dentro de lista/blockquote, provider default).

## [0.9.0] — 2026-09-21

### Alterado — Identidade Visual CNC V3 (redesign completo do portal)
- Nova identidade oficial: AMARELO #FFC20A + PRETO + BRANCO + VERMELHO #EB0201
  (vermelho extraído dos logos oficiais). Tokens antigos remapeados em
  `app/globals.css` + tokens novos `--cnc-*` (fonte única de cor).
- Logos oficiais (11 arquivos PNG) importados para `public/brand/`
  (logo/icon/favicon/social) — originais preservados em
  `~/Imagens/LOGO-CNCV3`.
- Header: barra superior amarela com texto preto (cidade + data +
  acessibilidade + Conexões + Entrar); logo horizontal oficial (09) no
  desktop e ícone oficial (05) no mobile, sem overflow; busca com botão
  amarelo de ícone preto; "Ao vivo agora" em vermelho oficial.
- Navegação: item ativo preto com indicador amarelo; chips de atalhos
  fora da paleta arco-íris (amarelo/preto/vermelho/neutro).
- Footer preto com símbolo oficial (07) + texto HTML acessível; botões
  primários amarelos com texto preto; badges AO VIVO com pulso preto.
- Seções da home ajustadas para contraste AA: ranking em vermelho,
  card "Todos os serviços" amarelo sólido, hover preto sobre amarelo,
  newsletter com checkbox amarelo, placeholder de imagem com ícone
  oficial (05) — nunca imagem quebrada.
- Favicon oficial gerado do arquivo mestre 11 (16–512 + .ico +
  apple-touch + android-chrome); manifest PWA com theme_color #FFC20A;
  OG default 1200x630 com identidade oficial.
- SEO: título explícito da home (Next 16 não herdava o default do
  layout), JSON-LD com logo /icon.png, canonical no domínio principal
  conexaonacidade.com.br, meta theme-color amarelo.
- Acessibilidade: tabs convertidas para ARIA válido (aria-pressed),
  contraste do rodapé da newsletter corrigido, placeholder com alt
  obrigatório preservado.
- Correção pré-existente: `proxy.ts` não conhecia `brand`, `manifest`
  e `ads.txt` (404 em assets públicos do public/); segmentos
  adicionados + 404 page na identidade V3.

### Testes
- Build + typecheck + 71/72 testes passam (1 falha pré-existente:
  `ads.test.ts` "respeita janela de horário" — usa relógio real e
  falha fora do horário 09h–18h).
- Lighthouse desktop: Performance 91 · A11y 90→(re-run) · Best
  Practices 100 · SEO 92→(re-run).
## [0.8.0] — 2026-09-17

### Adicionado — Conexão Ads (plataforma de publicidade)
- Motor de veiculação com segmentação por cidade/editoria/dispositivo/
  faixa de horário, exclusividade por período, rotação ponderada e
  frequency cap (`lib/ads/engine.ts`).
- Mapa estável de 17 posições seedado (AD-HOME-01..05, AD-ARTICLE-01..04,
  AD-CATEGORY-01..03, AD-CITY-01..03, AD-NEWSLETTER-01..02) com tamanhos
  responsivos por viewport; slots colapsam sem anúncio (zero CLS).
- 10 produtos comerciais (Impacto Premium, Destaque, Display, Impacto
  Lateral, Conexão Destaque, Patrocínio de Editoria/Cidade, Conexão TV,
  Conexão Serviço, Conexão 360) com preços no admin — nunca no frontend.
- Tokens de clique HMAC opacos, QR codes por campanha, anti-fraude de
  impressões (bots/referrer/dedup 10 min), relatórios por campanha/
  criativo/posição/dia, rótulo PUBLICIDADE/PATROCINADO sempre presente.
- CMS completo em `/redacao/ads/*` (dashboard, anunciantes, campanhas,
  criativos, posições, produtos, relatórios, pedidos, cupons) + API
  `/api/v1/admin/ads/*` com CSRF/RBAC.
- Migração 0004 (tabelas + seeds) + testes do motor, tokens e anti-fraude.

## [0.7.0] — 2026-09-17

### Adicionado — Notícias AI + pipeline editorial unificado
- Pipeline único para TODAS as entradas (manual, texto, URL, lote, JSON,
  Radar): detecção → extração (SSRF-safe) → snapshot → normalização →
  validação → auditoria → deduplicação → fila editorial → publicação.
- Auditoria editorial automática com APROVADO/ALERTA/ERRO CRÍTICO
  (fonte, data original, título, lide, tamanho 95–105%, listas, imagem,
  categoria, tags, SEO, HTML, duplicidade) — nunca inventa dados ausentes.
- Fila editorial com 12 estados e revisão por painéis (ORIGINAL/VERSÃO
  CONEXÃO/AUDITORIA/IMAGENS/SEO/HISTÓRICO) em `/redacao/fila`.
- Três políticas de publicação por fonte (MANUAL/SUPERVISIONADA/
  AUTOAPROVADA) — publicação automática só com auditoria perfeita e
  ator de sistema rastreável (`lib/editorial/autoapprove.ts`).
- Lotes com falhas isoladas e retry individual (máx. 3); `original_
  published_at` preserva a data da fonte (nunca a data técnica).
- Migrações 0002/0003 (snapshots, fila, jobs/items, campos editoriais)
  + testes dos cenários críticos A–E da seção 71.

### Alterado
- Domínio de produção definido como **portal.conexaonacidade.com.br**
  (o domínio raiz segue com o site atual até o cutover). Canonicals e
  sitemaps seguem `NEXT_PUBLIC_SITE_URL` por ambiente.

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
