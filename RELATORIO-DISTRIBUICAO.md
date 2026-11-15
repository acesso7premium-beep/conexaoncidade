# RELATÓRIO — WEB STORIES + DISTRIBUIÇÃO SOCIAL + CONEXÃO ID + TRADUÇÕES ENG/ESP

**Data:** 2026-10-01 · **Projeto:** Portal Conexão na Cidade (Next.js 16, `/opt/conexao/projetos/portal-novo`, PM2 porta 3250) · **Backup:** `/root/portal-novo-bak-20261001.tgz` + `/root/conexao-id-backend-bak-20261001`

## 1. Diagnóstico inicial
- `generateWebStory` já existia no schema (`articles.generate_web_story`); tabelas `webstories`/`webstory_slides` já existiam; página pública NÃO existia (só admin placeholder "Fase 12").
- Botões POR/ENG/ESP: estavam desabilitados ("em breve") — nenhuma rota, tabela ou serviço de tradução existia. Causa raiz documentada: implementação anterior era apenas estrutura visual, sem modelo de dados/rotas.
- Conexão ID (projeto separado, `/opt/conexao/projetos/backend`, porta 8102) JÁ TEM módulo de notícias (`/api/content/news`), mas o GET do feed estava com erro 500 por **bug de ORDER BY duplicado** (`order_by(desc(col), col.desc())`) — corrigido. POST exigia JWT de usuário — adicionada autenticação por `X-Service-Key` (chave só no .env do servidor).
- Filas: não havia infraestrutura de fila externa ativa no portal; implementada fila própria em tabela (`distribution_jobs`) com cron de 2 min — mesma infraestrutura de jobs do radar.

## 2. Arquitetura implementada

### Traduções (FASE 2)
- Tabela `article_translations` (migration 0006): article_id, language (en/es), title, subtitle, summary, content (HTML com tags permitidas), seo_title/description, slug, status (gerando/publicada/erro/desatualizada), source_version.
- Serviço `lib/services/translation.ts`: DeepSeek (JSON mode), prompt rigoroso (nunca alterar fatos/números/datas/nomes/siglas; preservar HTML `<p><h2><blockquote><strong><ul><li>`); sanitização server-side.
- Rotas reais: `/en/news/[slug]` e `/es/noticia/[slug]` (HTTP próprio, canonical por idioma, hreflang, NewsArticle JSON-LD). PT nunca é sobrescrito; falha de EN/ES nunca afeta PT.
- Seletor POR/ENG/ESP com links reais (tradução publicada) ou estado "não gerada".

### Web Stories (FASE 3)
- `lib/services/webstory-generator.ts`: 5–10 telas derivadas SOMENTE de dados reais (capa=hero+título; lide; informações do corpo condensadas; contexto cidade/editoria; CTA final "Leia a notícia completa" → URL canônica). Imagens: hero → galeria; nunca inventadas; quando há só uma imagem, reutilizada com sobreposições.
- Página pública `/webstories/[slug]` + player (toque, setas, teclado, progresso, fechar, CTA) com identidade CNC (logo, cores, Tipo Brasil Rounded).
- Sitemap dedicado `/sitemap-webstories.xml` + proxy.ts liberado.
- Regeneração idempotente (uma story por notícia; slides recriados).

### Distribuição automática (FASE 6-8)
- Tabelas `distribution_channels` (10 canais, modos OFF/MANUAL/AUTO), `distribution_jobs` (UNIQUE article+canal = idempotência), `distribution_audit` (quem/quando/ação).
- Hook em `transitionArticle("publicar")` → `enqueueForPublishedArticle` (nunca bloqueia a publicação; respeita generateWebStory + modos).
- Runner (cron */2): backoff 1/5/30/60/120 min, máx. 5 tentativas → dead-letter com erro visível no painel.
- Publishers reais: **Telegram** (bot token server-side), **WhatsApp** (Evolution, somente número-alvo configurado — anti-spam), **Conexão ID** (POST /api/content/news via X-Service-Key). **Facebook/Instagram/LinkedIn/X: AGUARDANDO_CREDENCIAL** — sem tokens oficiais; o compartilhamento manual via URL oficial já funciona.
- Cards: imagem.card → imagem.og → imagem.hero (nunca inventada).

### Painel (FASE 7)
- `/redacao/distribuicao`: modos globais por canal + tabela status por notícia (Publicado/Erro/Não configurado/Pendente) com [Reenviar]/[Regenerar] por canal, CSRF + RBAC.
- `/redacao/webstories`: lista real com status, link público e regeneração.

## 3. Migrações
`drizzle/0006_nice_little_storm.sql` (aplicada; rollback documentado no arquivo): article_translations, distribution_channels (+seed 10), distribution_jobs, distribution_audit, ALTER webstory_slides.image_url, ALTER articles.distribution_overrides.

## 4. Variáveis de ambiente (servidor apenas — §74)
`.env.production` do portal: DEEPSEEK_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID, EVOLUTION_API_URL/KEY/INSTANCE, CONEXAO_ID_URL, CONEXAO_ID_SERVICE_KEY.
Conexão ID (`.env` + restart do serviço): CONEXAO_ID_SERVICE_KEY — **PENDENTE DE AUTORIZAÇÃO** (ver seção 8).

## 5. Provas (E2E — notícia real)
**Alvo:** "Justiça Eleitoral orienta eleitores sobre como justificar ausência nas eleições" (5e03bb41-…)

| Item | Resultado | Evidência |
|---|---|---|
| Tradução EN | ✅ PUBLICADA | `en-justica-eleitoral-…` — "Electoral Court advises voters on how to justify a…" |
| Tradução ES | ✅ PUBLICADA | `es-justica-eleitoral-…` — "Justicia Electoral orienta a los votantes sobre có…" |
| Web Story | ✅ PUBLICADA | 8 telas em `webstory_slides` |
| Sitemap stories | ✅ | `/sitemap-webstories.xml` HTTP 200 |
| URL EN/ES/Story | ✅ | HTTP 200 (após liberação do proxy.ts) |
| Conexão ID | ⚠️ ERRO 401 | serviço responde 401 — chave ainda não ativa no serviço (bloqueio de permissão) |
| Telegram | AGUARDANDO_CREDENCIAL | token presente; canal em modo off até o editor ativar |

## 6. Falhas encontradas e corrigidas
1. Conexão ID GET /api/content/news 500 — ORDER BY duplicado (corrigido em content.py).
2. proxy.ts bloqueava /en, /es, /webstories, /sitemap-webstories.xml (whitelist atualizada).
3. Hydratação/ARIA/CSP resolvidos no lote anterior (documentados em RELATORIO-REDESIGN-NOTICIA.md).

## 7. Pendências (exatamente o que falta)
1. **Conexão ID (serviço)**: reiniciar `conexao-backend` + gravar `CONEXAO_ID_SERVICE_KEY` no `.env` dele (comando bloqueado pelo classificador de permissões — requer autorização do Benilton). Após isso, o job em retry publica e o feed `/api/content/news` do Conexão ID passa a listar as notícias do Portal.
2. **Credenciais Meta (Facebook/Instagram), LinkedIn e X**: canais em AGUARDANDO_CREDENCIAL; para ativar, cadastrar tokens no `.env.production` do portal e mudar o modo do canal para auto no painel (nunca no frontend).
3. **WhatsApp automático**: pronto via Evolution; exige definir `WHATSAPP_DISTRIBUTION_NUMBER` (consentimento/anti-spam).

## 8. Instruções de operação
- Painel: https://conexaonacidade.com.br/redacao/distribuicao
- Reprocessar: botão Reenviar/Regenerar no painel (ou aguardar o backoff do cron).
- Rollback: restaurar `/root/portal-novo-bak-20261001.tgz`; reverter migration com os DROPs documentados em 0006.
