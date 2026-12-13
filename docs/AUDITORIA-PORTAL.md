# AUDITORIA DO PORTAL — 2026-09-17

Auditoria automática do repositório antes do ciclo de refinamento
(prompt mestre de execução autônoma). Classificação:
FUNCIONANDO · PARCIAL · PLACEHOLDER · MOCK · SEM DADOS · ERRO · NÃO IMPLEMENTADO

## 1. Visão geral

| Item | Estado | Observação |
|---|---|---|
| Framework | FUNCIONANDO | Next.js 16.3.5 + TypeScript + Tailwind v4 |
| Dependências | FUNCIONANDO | drizzle, postgres.js, sanitize-html, fast-xml-parser, simple-icons, next-themes |
| Arquitetura | FUNCIONANDO | App Router, grupos (public)/(redacao)/(conta), camada lib/data, providers abstraídos |
| Banco | FUNCIONANDO | PostgreSQL 16, 43 tabelas + radar_items, migrações drizzle (0000, 0001) |
| API pública | FUNCIONANDO | /api/v1: articles, live-updates, cities, categories, services, events, jobs, authors, videos, search, most-read*, weather*, health |
| CMS (Redação) | FUNCIONANDO | login, RBAC 8 perfis, workflow 9 estados, versões, auditoria, radar, mídia |
| Autenticação | FUNCIONANDO | sessões HMAC httpOnly, CSRF derivado, scrypt — apenas Redação (leitor = Fase 10) |
| Deploy | FUNCIONANDO | produção em https://portal.conexaonacidade.com.br (pm2 + nginx + SSL + cron) |

## 2. Páginas públicas (app/(public))

| Rota | Estado | Ação neste ciclo |
|---|---|---|
| / (home) | FUNCIONANDO | consome banco real; melhorias: clima real, AO VIVO com polling, mensagens sem "Fase X" |
| /ultimas | FUNCIONANDO | feed real + paginação |
| /noticia/[slug] | FUNCIONANDO | template completo; pendente: galeria, data original da fonte |
| /autor/[slug] | FUNCIONANDO | perfil + matérias |
| /[cidade], /[cidade]/[categoria] | FUNCIONANDO | cobertura hiperlocal |
| /categoria/[slug] | FUNCIONANDO | filtros por cidade |
| /tema/[slug] | FUNCIONANDO | linha do tempo |
| /regiao, /cidades | FUNCIONANDO | agregados |
| /busca | FUNCIONANDO | ILIKE (FTS dedicada = futura) |
| /agora | PLACEHOLDER | **implementar página real do Conexão Agora** |
| /tv | PLACEHOLDER | **implementar página real da Conexão TV** |
| /explica | PLACEHOLDER | **implementar página real do Conexão Explica** |
| /servicos + /servicos/[servico] | PLACEHOLDER | **implementar com serviços reais do banco** |
| /agenda | PLACEHOLDER | **implementar com eventos reais + filtros** |
| /empregos | PLACEHOLDER | **implementar com vagas reais** |
| /tempo/[cidade] | PLACEHOLDER | **implementar com WeatherProvider real (Open-Meteo, sem credencial)** |
| /sobre, /expediente, /contato, /acessibilidade, /politica-de-privacidade, /termos-de-uso, /anuncie, /conexoes | PLACEHOLDER | institucionais — manter layout, remover selo "Fase X" |

## 3. Home — seções

| Seção | Estado |
|---|---|
| Manchete (destaque=manchete) | FUNCIONANDO — carrossel com setas/indicadores/pausa |
| Secundárias (destaque=secundaria) | FUNCIONANDO |
| AO VIVO | FUNCIONANDO — sem polling; **adicionar atualização incremental** |
| Cidades (carrossel) | FUNCIONANDO — imagens das cidades ainda não cadastradas (SEM DADOS) |
| Minha Cidade | FUNCIONANDO — **centralizar lista de cidades; adicionar atalhos rápidos** |
| Serviços para você | FUNCIONANDO — cards apontam para /servicos/* (páginas em PLACEHOLDER) |
| Últimas notícias | FUNCIONANDO |
| Mais lidas | PARCIAL — API responde "unconfigured"; **implementar analytics real** |
| Conexão TV | PARCIAL — consome banco; mensagem "Fase 12" no vazio; **/tv real** |
| Conexão Explica | PARCIAL — consome banco; **/explica real** |
| Utilidade pública | FUNCIONANDO (lista global; por cidade = Fase 11+) |
| Newsletter CTA | PARCIAL — formulário aponta para /minha-conexao; **fluxo real de inscrição** |

## 4. Problemas encontrados (corrigir neste ciclo)

| # | Prioridade | Problema |
|---|---|---|
| 1 | P0 | Imagens externas (URLs de feeds/importação) passam por next/image sem remotePatterns — Next **bloqueia** hosts externos: imagens editoriais reais quebram. |
| 2 | P1 | Mensagens de desenvolvimento públicas ("Fase X", "em preparação") em seções/páginas públicas. |
| 3 | P2 | Mais Lidas sem dados reais (analytics não coleta nem agrega). |
| 4 | P2 | Clima sem provider — widget some em vez de degradar com mensagem honesta. |
| 5 | P2 | /agora, /tv, /explica, /servicos, /agenda, /empregos, /tempo ainda placeholders. |
| 6 | P3 | Data original da fonte não preservada separadamente (risco de substituir pela data técnica). |
| 7 | P3 | Galeria de imagens da matéria não persistida nem exibida (formato JSON da seção 32 prevê imagem.galeria). |
| 8 | P4 | Newsletter sem fluxo real (inscrição/consentimento/duplicidade/unsubscribe). |
| 9 | P7 | Minha Cidade sem atalhos rápidos; lista de cidades duplicada (config vs banco) no componente cliente. |
| 10 | P8 | Sem error boundary (error.tsx) nem loading skeleton em navegação. |
| 11 | P8 | Índice ausente em articles.author_id (consulta da página do autor). |
| 12 | P9 | Menu "Mais" simples — **mega menu** com editorias/cidades/serviços/TV/Explica/Agenda/Empregos. |
| 13 | P9 | Chips sem campo "ativo" e ícone (configuráveis parciais). |

## 5. Não implementado (fases futuras — fora deste ciclo)

Conexão ID (leitor), alertas (push/e-mail/WhatsApp/Telegram), distribuição
automática, Conexão Ads, busca vetorial/IA, Web Stories, áudio, comparação
de versões, utilidade pública por cidade, PWA push, FTS dedicada.

## 6. Itens bloqueados por credenciais externas

- Nenhum novo: WeatherProvider usará Open-Meteo (sem chave). Provedores de
  e-mail/push/WhatsApp continuam com interfaces prontas e registrados como
  BLOQUEADO POR CREDENCIAL (docs/ARCHITECTURE.md §7).

## 7. Segurança (projeto)

FUNCIONANDO: sanitização na entrada, CSRF, sessões, rate limit, CSP, RBAC,
audit logs. Ação recomendada fora do escopo do projeto: **a VPS hospeda um
script de persistência suspeito** (/usr/local/bin/.systemd-helper no cron
do root) — documentado no relatório do deploy anterior; remediação requer
decisão do proprietário (não é destrutível automaticamente).
