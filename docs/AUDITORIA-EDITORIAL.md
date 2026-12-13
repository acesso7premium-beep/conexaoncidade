# Auditoria Editorial Automática

`lib/editorial/audit.ts` — funções puras e testadas. Cada regra:
**APROVADO · ALERTA · ERRO CRÍTICO**.

## Regras

Fonte · Data original (crítica) · Título · Lide (`<p><strong>`) ·
Tamanho 95–105% · Listas preservadas · Imagem pertence à notícia ·
Categoria válida (a IA não cria categorias) · Tags (3–12, cidade
primeiro) · SEO · HTML seguro · Duplicidade.

## Nunca inventar para passar (seção 38)

Data ausente = ERRO CRÍTICO (nunca usar data de importação).
Imagem ausente = ALERTA (nunca imagem genérica). Crédito ausente =
registrado como ausente. Nome incompleto = não completar por suposição.

## Cenários testados (seção 71)

A: tudo certo → publicável · B: data ausente → NÃO publicar ·
C: imagem suspeita → NÃO publicar · D: duplicidade → NÃO publicar ·
E: fonte MANUAL → nunca publica sozinha.
