# Autoaprovação

`lib/editorial/autoapprove.ts` + política por fonte (`publication_mode`).

## Três políticas (seções 43-48)

| Política | Comportamento |
|---|---|
| `manual` | Nunca publica sozinha — a redação decide. |
| `supervisionada` | Publica sozinha apenas com auditoria **perfeita** (zero críticos E zero alertas). |
| `autoaprovada` | Idem — fontes oficiais explicitamente configuradas. |

## Nunca aprovação cega (seção 47)

Erro crítico em fonte, data, conteúdo, imagem, duplicidade, integridade,
HTML, schema ou segurança ⇒ **NÃO publica** — vai para
`aguardando_revisao` ou `bloqueada`.

## Rastreabilidade

O ator de sistema (`sistema@conexaonacidade.com.br`, provider "sistema")
registra versões e `audit_logs` de toda publicação automática — nenhuma
ação sem trilha.
