# Cadastro de Notícias — Manual e Automático

## Cadastro manual (`/redacao/noticias/nova`)

Formulário editorial completo: título (slug automático), chapéu,
subtítulo, conteúdo HTML editorial (allowlist `p/h2/blockquote/strong/
ul/li`, lide com `<p><strong>`), EM RESUMO (3–5 pontos), SERVIÇO
estruturado, galeria, localização, multimídia (hero/og/card/alt/crédito),
SEO, destaque, Web Story, fonte e URL original, data original da fonte.

Workflow (9 estados) com botões conforme o perfil: SALVAR RASCUNHO ·
enviar revisão · aprovar · AGENDAR · PUBLICAR · atualizar (com nota
obrigatória) · arquivar. `VISUALIZAR` = link de preview; `AUDITAR` e
`VALIDAR` = auditoria da fila/notícias AI; `AUTOAPROVAR` = política da
fonte (ver AUTOAPROVACAO.md).

## Slug após publicação

Alterar o slug de matéria publicada exige criar redirect 301 (tabela
`redirects`) — recurso do editor em evolução; hoje o slug é editável
apenas antes da publicação.

## Fluxo automático

Ver NOTICIAS-AI.md — texto/URL/lote/JSON convergem no pipeline único.
