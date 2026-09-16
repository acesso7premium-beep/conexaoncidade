# CMS — Redação Conexão

> Estado: layout e rota preparados (`/redacao`); implementação na Fase 8.

## Módulos (seção 33)

Dashboard · Notícias · Pautas · Fontes · Radar · Agenda · Serviços ·
Empregos · Vídeos · Web Stories · Autores · Cidades · Categorias · Tags ·
Mídia · Publicidade · Usuários · Analytics · Configurações.

## Dashboard editorial (seção 69)

- Notícias publicadas hoje, rascunhos, aguardando revisão, agendadas.
- Erros recentes; fontes com problema; fila do Radar.
- Mais lidas, buscas do portal, alertas ativos.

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
