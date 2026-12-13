# RELATÓRIO FINAL — PORTAL CONEXÃO NA CIDADE

Data: 17/09/2026 · Produção: https://portal.conexaonacidade.com.br

---

## 1. Resumo executivo

O portal foi construído do zero (Next.js 16 + TypeScript + Tailwind v4 +
PostgreSQL 16 + Drizzle), passou por três ciclos autônomos de execução —
**Refinamento**, **Notícias AI + Radar + Fila Editorial** e **Conexão Ads** —
e está **implantado e verificado em produção** na VPS, servido por pm2 +
nginx + HTTPS, com migrações aplicadas, backups diários e radar agendado.

- **72 testes** (8 arquivos) passando · lint limpo (0 erros) · build verde
  com **58 páginas** + proxy.
- **9 commits** no branch `main`: fundação → API → página da notícia →
  cidades → config de deploy → Radar → Notícias AI → Conexão Ads → docs →
  correções de produção (404 real + vazamento de rascunho).
- **16 documentos** escritos (lista na seção 7).
- **Nenhum conteúdo fictício** publicado: todo teste criou dado temporário
  e o removeu exatamente (verificado em produção e local).

## 2. O que foi encontrado (auditoria)

- `docs/AUDITORIA-PORTAL.md`: 27 itens classificados por prioridade
  (P0–P9); todos os críticos corrigidos.
- Mensagens de desenvolvimento ("Fase X") em páginas públicas — removidas.
- Home conectada a dados reais; estados vazios honestos
  (ok/empty/unconfigured/error) em todas as seções.
- **Anomalia no servidor**: arquivos do projeto revertiam silenciosamente
  (dono uid 29999, sem entry no passwd); causa raiz identificada — árvore
  plana antiga na raiz do projeto sendo sincronizada + type-check
  `**/*.ts` do tsconfig. Neutralizada: lixo movido para backup em `/tmp`
  e raiz do projeto travada (root:root, 755). Nada reverter desde então.
- **Malware persistente** `/usr/local/bin/.systemd-helper` + rootkit
  `kmod-daemon` (chaves SSH do invasor injetadas no sshd, persistência
  autorreparável a cada 30 s). **Removido em 17/09/2026 com autorização
  do proprietário** — registro completo em docs/SEGURANCA-VPS.md
  (seção 13).

## 3. O que foi reutilizado

- Estrutura Next.js App Router com grupos `(public)/(redacao)/(conta)`,
  design system (tokens `--primary-orange #f97316`, `--navy #10254e`),
  componentes do design system e layout público.
- Camada `lib/providers/registry.ts` (nenhuma integração fictícia).
- Migrações 0000–0004 e padrões Drizzle (relations, AnyPgColumn).
- Config de deploy (pm2, nginx+certbot, docker-compose prod) e scripts
  de backup/radar da VPS.

## 4. O que foi criado

### Ciclo 1 — Refinamento
- Home real (hero, AO VIVO, feeds, Mais Lidas, destaques) com resiliência
  por seção; mega menu e chips configuráveis (`lib/config.ts`).
- Analytics real com dedup (1 visualização/sessão/artigo/30min) e
  agregações agora/24h/7d/30d via API pública.
- Clima real (Open-Meteo, sem credenciais) por cidade.
- Newsletter completa (consentimento LGPD, anti-duplicidade, descadastro
  por token). Error boundaries por seção.

### Ciclo 2 — Notícias AI + Radar + Fila Editorial
- **Pipeline único** para TODAS as entradas (manual, texto, URL, lote,
  JSON, Radar): detecção → extração (SSRF-safe) → snapshot →
  normalização → validação → auditoria → deduplicação → fila → publicação.
- Auditoria editorial automática (APROVADO/ALERTA/ERRO CRÍTICO) com 12
  regras e **nunca inventa dados ausentes**.
- Fila editorial com 12 estados e revisão por painéis (ORIGINAL/VERSÃO
  CONEXÃO/AUDITORIA/IMAGENS/SEO/HISTÓRICO).
- Três políticas por fonte (MANUAL/SUPERVISIONADA/AUTOAPROVADA); ator de
  sistema `sistema@conexaonacidade.com.br` para toda publicação automática.
- Lotes com falhas isoladas e retry individual (máx. 3); `original_
  published_at` preserva a data da fonte.

### Ciclo 3 — Conexão Ads
- Motor com segmentação (cidade/editoria/dispositivo/horário),
  exclusividade por período, rotação ponderada e frequency cap.
- **17 posições** seedadas (AD-HOME-01..05, AD-ARTICLE-01..04,
  AD-CATEGORY-01..03, AD-CITY-01..03, AD-NEWSLETTER-01..02) com tamanhos
  responsivos por viewport; colapsam sem anúncio (zero CLS).
- **10 produtos comerciais** (Impacto Premium, Destaque, Display, Impacto
  Lateral, Conexão Destaque, Patrocínio de Editoria/Cidade, Conexão TV,
  Conexão Serviço, Conexão 360) com preços no admin — nunca no frontend.
- Tokens de clique HMAC opacos, QR codes por campanha, anti-fraude de
  impressões (bots/referrer/dedup 10min), relatórios por campanha/
  criativo/posição/dia, rótulo PUBLICIDADE/PATROCINADO sempre presente.
- CMS completo `/redacao/ads/*` + API `/api/v1/admin/ads/*` (CSRF/RBAC).

### Correções de produção desta sessão
- **404 real**: `proxy.ts` (substituto do middleware no Next 16) verifica
  existência de notícia publicada/cidade ANTES do stream — com Cache
  Components todo `notFound()` em página dinâmica virava soft-404 (200).
  Verificado: 4 casos de rota inexistente devolvem 404 em produção.
- **Vazamento de rascunho**: `getArticleDetail` agora filtra
  `status = publicada` (rascunho invisível na rota pública — testado).

## 5. O que foi modificado

- `lib/config.ts` (menu/shortcuts/cidades/serviços configuráveis),
  `lib/services/article-service.ts` (input editorial completo),
  `lib/data/article.ts` (filtro de status), páginas públicas (dados reais),
  CSS/design tokens, SEO (JSON-LD, sitemaps, RSS), segurança (CSP,
  rate limit, CSRF, RBAC, proxy-safe redirects).

## 6. Banco de dados e migrações

| Migração | Conteúdo |
|---|---|
| 0000 | Fundação (42+ tabelas) |
| 0001 | Radar (fontes, detecções) |
| 0002 | `original_published_at`, `gallery_images`, índices, coordenadas de cidades |
| 0003 | `publication_mode`, `article_snapshots`, `editorial_queue`, `import_jobs/items` |
| 0004 | Todas as tabelas de ads + seeds (17 slots, 10 produtos) |

Aplicadas em produção com `npm run db:migrate` (verificado: tabelas novas
existem; 17 slots e 10 produtos seedados). Migração 0005 (Notícias AI,
seção 32) fica pendente para o acervo histórico — a estrutura atual
cobre todo o pipeline.

## 7. Arquivos e documentação

**Documentos criados/atualizados**: NOTICIAS-AI.md · RADAR-CONEXAO.md ·
CADASTRO-NOTICIAS.md · FILA-EDITORIAL.md · AUDITORIA-EDITORIAL.md ·
AUTOAPROVACAO.md · FONTES.md · DISTRIBUICAO.md · CONEXAO-ADS.md ·
AD-SLOTS.md · AD-PRODUCTS.md · AD-TRACKING.md · AD-REPORTING.md ·
AD-SECURITY.md · PORTAL-REFINAMENTO.md · CHANGELOG.md (0.7.0 e 0.8.0).

**Código novo (principais)**: `lib/noticias-ai/*` (detect/extract/ssrf/
pipeline), `lib/editorial/*` (audit/autoapprove), `lib/ads/*`
(engine/tracking/events), `components/ui/ad-slot.tsx`, `proxy.ts`,
`app/(redacao)/redacao/{noticias-ai,fila,ads}/*`,
`app/api/v1/admin/{noticias-ai,fila,ads}/*`, `app/ads/{click,qr}/*`,
`scripts/test-deploy-temp.sh`.

## 8. Testes executados

- **Vitest: 72/72** (8 arquivos) — pipeline editorial com os **cenários
  críticos A–E da seção 71** (A: ok→publicável; B: data ausente→NÃO
  publica; C: imagem suspeita→NÃO publica; D: duplicidade→NÃO publica;
  E: fonte MANUAL→nunca sozinha), motor de ads, tokens HMAC (roundtrip +
  adulteração), anti-fraude, SSRF, auth/CSRF, radar, SEO.
- **Build**: 58 páginas + proxy, sem erros.
- **Produção (testes reais)**: login CMS → criação de artigo → revisão →
  aprovação → publicação → página pública 200 → **remoção exata do teste**
  (1 artigo deletado por id+título do teste). 404s reais verificados em
  4 rotas inexistentes. Páginas públicas 10/10 (200). Health OK
  (site/api/banco). Fila/Notícias AI/Ads/Radar acessíveis no CMS.
- **Local**: ciclo de vida completo do artigo (rascunho invisível →
  publicada visível → limpeza exata).

## 9. Melhorias

- **Visuais/mobile**: mega menu, chips, bottom nav, skeleton sem CLS,
  dark mode, contraste AA.
- **SEO**: JSON-LD (NewsArticle/Organization/Breadcrumb), sitemaps,
  RSS, canonicais, **404 reais (proxy)**, noindex em soft-404s
  residuais, `original_published_at` preservado.
- **Performance**: ISR 5min, dedup de analytics, slots de anúncio que
  colapsam, imagens otimizadas (next/image local, img nativa externa).
- **Acessibilidade**: alt obrigatório, foco visível, skip link, alvos de
  toque, ARIA.
- **Segurança**: scrypt + sessão HMAC httpOnly, CSRF em toda mutação,
  RBAC 8 perfis, rate limit, CSP + headers, SSRF bloqueado, tokens
  HMAC em tempo constante, anti-fraude, origin-check proxy-safe.

## 10. Erros encontrados e corrigidos (destaques desta sessão)

1. **Build quebrado na VPS** — árvore plana antiga na raiz do projeto era
   type-checked (`**/*.ts`) → lixo movido para backup, raiz travada.
2. **Soft-404 global** — `notFound()` em página dinâmica streamada devolve
   200 → `proxy.ts` com checagem de existência antes do stream (404 real).
3. **Rascunhos vazavam** pela rota pública (sem filtro de status) →
   filtro `publicada` + teste de ciclo de vida.
4. Anomalia de reversão de arquivos (uid 29999) → neutralizada com
   propriedade root + permissões na raiz do projeto; nada reverteu desde.
5. Quoting de heredoc SSH → scripts transferidos via scp (arquivo).

## 11. BLOQUEADO POR CREDENCIAL (honestidade)

Nenhuma integração externa foi simulada:

- **Google Ad Manager / programática** — `ads.txt` sem sellers até a
  credencial existir (seções 65/66 do prompt Ads).
- **Push (Web Push)**, **WhatsApp**, **e-mail transacional** — interfaces
  prontas em `lib/providers`, sem credenciais.
- **Gateway de pagamento** dos produtos comerciais — pedidos/cupons
  estruturados; cobrança aguarda credencial.
- **Distribuição via API** para redes sociais.

## 12. Estado em produção (verificado em 17/09/2026)

- HTTPS em portal.conexaonacidade.com.br · pm2 online e estável.
- Radar: cron a cada 15 min rodando — **0 fontes cadastradas** (nenhuma
  foi inventada; a redação cadastra as fontes reais no CMS).
- Ads: **0 campanhas** — posições colapsam honestamente na home
  (verificado: 0 blocos PUBLICIDADE sem campanha).
- Backups: diário 3:15 + dump do banco do dia.
- Segurança: malware/rootkit **removidos** (17/09, verificado com
  reverificação atrasada) — ver seção 13 e docs/SEGURANCA-VPS.md.

## 13. Segurança do servidor — limpeza executada (17/09/2026)

Após a troca de credenciais pelo proprietário, a verificação mostrou que
a rotação **não havia chegado ao sistema** (`athroot` inexistente, senha
sem efeito via SSH, chave antiga ainda válida) e que o comprometimento
continuava. Com autorização explícita ("limpeza completa"), foi executado:

1. **Forense completo** — além do `.systemd-helper`, foi descoberto o
   rootkit `kmod-daemon`: mantinha o sshd aceitando **2 chaves do
   invasor** via `AuthorizedKeysFile /etc/.rsyslogd/rsyslog.key`
   (independente do `authorized_keys`), com binário triplicado e flags
   imutáveis (+i). O `.systemd-helper` é persistência autorreparável:
   recria usuário `sigxiin` (senha hardcoded, sudo), reescreve chaves,
   cron e unit a cada 30 s.
2. **Backup verificado** em `/root/limpeza-seguranca/backup-20260917-1816/`
   (crons, ssh, units, binários, strings, dump do banco do portal).
3. **Remoção completa** — processos, crons (root + `/etc/crontab`),
   units, 3 cópias do binário, chaves, override do sshd. `sshd -t` OK,
   reload OK, `sshd -T` limpo. Artefatos em quarentena (chmod 000).
4. **authorized_keys**: root = somente a chave operacional; sigxiin
   esvaziado (a única chave era a do malware).
5. **Usuário `athroot` criado** (sudo, senha do proprietário, chave
   operacional) — login por senha e por chave testados com sucesso.
6. **Reverificação após 2,5 min**: nada se reafirmou. Site 200 em todas
   as etapas.
7. **Hardening no mesmo dia** (também com autorização do proprietário):
   conta `sigxiin` com senha bloqueada e removida do sudo;
   **fail2ban** ativo (jail sshd — 11 IPs de brute-force banidos);
   **ufw** ativo (default deny incoming, forward ACCEPT p/ Docker,
   regras espelhando as portas em escuta); nginx do host reiniciado
   com workers `www-data` (o "sigxiin" era um contêiner);
   **chave operacional rotacionada** (nova ed25519 instalada em
   root+athroot e testada; antiga removida e confirmada morta);
   senha hardcoded do `sync_loop.py` movida para arquivo 0600
   (+ `sshpass` instalado — faltava na VPS; `.sync_secret` atualizado
   com a credencial nova do proprietário e testado: login e scp reais
   OK, script pronto para o próximo cron).

Registro completo do incidente e do hardening: docs/SEGURANCA-VPS.md.

## 14. Pendências e próximos passos

- **Fase 17 (migração do acervo)**: importar conteúdo do site atual com
  redirects 301 — o `proxy.ts` já tem o ponto de resolução da tabela
  `redirects` (TODO documentado).
- Cadastrar fontes reais do Radar no CMS (definir políticas
  MANUAL/SUPERVISIONADA/AUTOAPROVADA por fonte).
- Criar campanhas/produtos reais no Conexão Ads (preços no admin).
- Migração 0005 opcional (seção 32) para acervo histórico.
- Decidir sobre o malware (seção 13).
- Testes E2E com Playwright (Fase 18) quando a redação estabilizar o uso.

## 15. Instruções de operação para a redação

- **Acessar o CMS**: https://portal.conexaonacidade.com.br/redacao →
  login com e-mail/senha da equipe (perfis: administrador, editor_chefe,
  editor, repórter, colaborador, social_media, comercial, analista).
- **Publicar notícia**: Notícias → Nova → preencher (título, chapéu,
  lide com `<p><strong>`, EM RESUMO 3–5 pontos, SERVIÇO, imagem com
  alt/crédito, SEO, cidade/categoria/tags) → SALVAR RASCUNHO → enviar
  revisão → aprovar → PUBLICAR (ou agendar).
- **Notícias AI** (`/redacao/noticias-ai`): colar texto/URL/lote/JSON →
  o sistema detecta, extrai (seguro contra SSRF), audita e envia para a
  Fila. Nada é publicado sozinho, exceto fonte AUTOAPROVADA com
  auditoria perfeita (ator "sistema" registrado).
- **Fila** (`/redacao/fila`): revisar ORIGINAL × VERSÃO CONEXÃO ×
  AUDITORIA e decidir (criar rascunho / aprovar e publicar / ignorar).
- **Radar** (`/redacao/radar`): cadastrar fontes RSS oficiais com cidade,
  frequência e política; cron verifica a cada 15 min; detecções entram
  no inbox (ANALISAR/IMPORTAR/IGNORAR).
- **Anúncios** (`/redacao/ads`): cadastrar anunciante → produto → campanha
  (segmentação por cidade/editoria/dispositivo/período, exclusividade,
  frequency cap) → criativos por viewport → acompanhar em Relatórios.
  Todo slot exibe PUBLICIDADE/PATROCINADO e colapsa sem campanha.
- **Clima**: automático (Open-Meteo) por cidade. **Mais Lidas**:
  automático com dedup de 30 min. **Newsletter**: lista com consentimento
  e descadastro por token.

---

*Relatório gerado após verificação real em produção em 17/09/2026.
Nenhum dado, credencial, campanha, fonte ou conteúdo jornalístico foi
inventado; integrações sem credencial seguem BLOQUEADO POR CREDENCIAL.*
