# Radar Conexão

Monitoramento automático de fontes oficiais (seções 26-32 do prompt
Notícias AI). Detalhes de operação em FONTES.md e do fluxo no
NOTICIAS-AI.md.

## Fluxo

FONTES → VERIFICAÇÃO (cron 15min) → NOVAS URLs → DEDUPLICAÇÃO (hash,
URL, título) → EXTRAÇÃO → SNAPSHOT → NOTÍCIAS AI (normalização) →
AUDITORIA → FILA EDITORIAL / AUTOAPROVAÇÃO conforme política da fonte.

## Garantias

- Nunca processa tudo novamente (hash título+URL por fonte).
- Alteração na fonte → nova detecção (comparação via snapshot).
- Falha técnica da fonte registrada; ETFO (Exceção Técnica de Fonte
  Oficial) suportada como registro interno em `sources.config` — nunca
  comportamento padrão (seção 57).
- Rate limit por fonte e concorrência controlada no runner.
