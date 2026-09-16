# CMS — Redação Conexão

> Estado: **Fase 8 implementada** — login, RBAC, dashboard, CRUD de
> notícias com workflow, autores, categorias, cidades e mídia em `/redacao`.

## Módulos (seção 33)

✅ Dashboard · ✅ Notícias (CRUD + workflow) · ⬜ Pautas · ⬜ Fontes ·
⬜ Radar (Fase 9) · ⬜ Agenda (Fase 11) · ⬜ Serviços (Fase 11) ·
⬜ Empregos (Fase 11) · ⬜ Vídeos (Fase 12) · ⬜ Web Stories (Fase 12) ·
✅ Autores · ✅ Categorias · ✅ Cidades · ✅ Mídia (upload) ·
⬜ Publicidade (Fase 14) · ⬜ Usuários (Fase 10) · ⬜ Analytics (Fase 15) ·
⬜ Configurações (Fase 8+).

## Acesso

- Login: `/redacao/login` (e-mail + senha scrypt; sessão httpOnly HMAC).
- Perfis: administrador, editor_chefe, editor, reporter, colaborador,
  social_media, comercial, analista (matriz em lib/auth/permissions.ts).
- Bootstrap: `ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run db:create-admin`.

## Workflow editorial (implementado)

`rascunho → em_apuracao → em_redacao → em_revisao → aprovada → agendada →
publicada → atualizada → arquivada`

- Repórter/colaborador cria e envia para revisão; editor aprova;
  editor-chefe publica, agenda e arquiva; republicação exige nota de
  atualização.
- Toda escrita gera versão (`article_versions`) e trilha (`audit_logs`).
- Correções públicas: tabela `corrections` (exibição já na página da
  notícia; registro no painel em evolução posterior).

## Dashboard editorial (seção 69)

Publicadas hoje, rascunhos, em revisão, agendadas, publicadas e atividade
recente. Radar, mais lidas, buscas e alertas entram com suas fases.

## Configurável pelo CMS (não hardcoded)

- Menu editorial (Camada 3) e atalhos coloridos (Camada 4).
- Cidades, bairros, categorias, tags, temas.
- Serviços, utilidade pública por cidade, newsletters.
- Publicidade (Conexão Ads — seção 46): banners, cards patrocinados,
  native, sidebar, interstitial controlado e vídeo; segmentação por
  cidade, região, categoria, página, dispositivo e período; sempre
  rotulada como publicidade/patrocinado.

## Workflow e permissões

Ver docs/EDITORIAL.md (estados) e docs/SECURITY.md (matriz RBAC).

## Status do Portal (seção 65)

Painel com health checks: Site, API, Banco, Storage, Busca, Radar,
Notificações — com histórico de incidentes.

## Auditoria (seção 40)

Painel de conformidade pré-publicação com resultado APROVADO/ALERTA/ERRO.
