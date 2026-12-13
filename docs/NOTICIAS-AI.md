# Notícias AI — Pipeline Único de Entrada

> Implementado. Todas as entradas convergem para UM pipeline:
> ENTRADA → DETECÇÃO → EXTRAÇÃO → SNAPSHOT → NORMALIZAÇÃO → VALIDAÇÃO
> → AUDITORIA → DEDUPLICAÇÃO → FILA EDITORIAL → PUBLICAÇÃO.

## Área no CMS

`/redacao/noticias-ai` — cole texto, release, comunicado, URL, várias
URLs ou JSON. A detecção é automática (nunca obriga o editor a escolher).

| Entrada | Detecção | Comportamento |
|---|---|---|
| 1 URL | `url` | Extrai título, data original, conteúdo, imagem, OG; cria snapshot; audita; vai para a fila |
| 2+ URLs | `lote` | Job com itens isolados — falha em uma URL não cancela as demais; retry individual (máx. 3) |
| JSON | `json` | Valida o schema da seção 32 com erros por notícia |
| Texto | `texto` | Entra na fila para a redação estruturar — a IA **não inventa fatos** |

## Regras inegociáveis

- **Nunca publica sozinho** — exceto fonte AUTOAPROVADA com auditoria
  perfeita (ver AUTOAPROVACAO.md).
- **Data original** (`original_published_at`) nunca substituída pela data
  técnica — ver regra na seção 32 do prompt mestre.
- **Imagem**: somente imagens da notícia original; nunca genérica,
  nunca URL completada/inferida.
- **Listas/quadros/cronogramas** nunca removidos ou condensados (seção 40).
- **Tamanho 95–105%** do original — o layout se adapta ao conteúdo, não
  o contrário (seção 39).

## Segurança

- SSRF: DNS resolvido e validado antes do fetch; IPs privados, loopback,
  link-local e metadata de nuvem bloqueados (`lib/noticias-ai/ssrf.ts`).
- Timeout de 20s, limite de 2 MB, apenas http/https e conteúdo HTML.
- Snapshot armazenado para auditoria — nunca publicado como notícia.

## Testes

`tests/noticias-ai.test.ts` — detecção, extração (com fixture HTML),
SSRF, auditoria e autoaprovação (17 cenários).
