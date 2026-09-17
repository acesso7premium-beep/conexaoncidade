# Fila Editorial

`/redacao/fila` — TUDO que entra no pipeline converge aqui.

## Estados

`nova · capturando · processando · auditando · aguardando_revisao ·
bloqueada · aprovada · autoaprovada · agendada · publicada · erro ·
ignorada` (tabela `editorial_queue`).

## Revisão do item (`/redacao/fila/[id]`)

Painéis: ORIGINAL (snapshot da fonte) · VERSÃO CONEXÃO (normalizada) ·
AUDITORIA (regra a regra) · IMAGENS · SEO/DISTRIBUIÇÃO · HISTÓRICO.

Ações: **Criar rascunho e revisar** (fluxo manual) · **Aprovar e
publicar** (política da fonte permite + auditoria aprovada) · **Ignorar**.

## Erros e retry

- Lote: itens processados isoladamente (`import_items`), retry individual
  com máximo de 3 tentativas (`/redacao/noticias-ai`).
- Radar: detecções vão para o inbox; importar converge para a fila.
