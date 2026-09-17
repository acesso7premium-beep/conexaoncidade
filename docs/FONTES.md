# Fontes — Radar Conexão

`/redacao/radar` — cadastro de fontes (RSS/Atom; HTML/API em evolução),
validação do feed ANTES de salvar, saúde por fonte (última consulta,
último sucesso, tempo de resposta, último erro) e política de publicação
por fonte (MANUAL/SUPERVISIONADA/AUTOAPROVADA).

## Campos (seção 27)

nome · cidade (associada) · URL do feed · tipo · ativa · frequência ·
política de publicação · domínio · URL principal · URL de notícias ·
última verificação/sucesso/erro.

## Execução

- Cron na VPS: `*/15 * * * * npm run radar:run` (verifica fontes ativas).
- Botão "Verificar fontes agora" no CMS.
- Hash (título+URL) evita reprocessar conteúdo já visto; alterações
  significativas na fonte geram nova detecção com comparação possível
  via snapshot.

## Nunca publicar automaticamente (seção 38)

Toda detecção entra no inbox (ANALISAR · IMPORTAR · IGNORAR). Importar
converge para o pipeline único com auditoria e deduplicação.
