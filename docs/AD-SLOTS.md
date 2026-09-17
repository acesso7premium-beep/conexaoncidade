# Mapa de Posições Publicitárias (AD Slots)

Mapa estável seedado na migração 0004 — novos slots criados no CMS
entram no mapa. 17 posições:

| Código | Nome | Página | Desktop | Tablet | Mobile |
|---|---|---|---|---|---|
| AD-HOME-01 | Impacto Premium | home | 970x250/970x90/728x90 | 728x90 | 320x100/320x50 |
| AD-HOME-02 | Destaque | home | 970x90/728x90 | 728x90 | 320x100/320x50 |
| AD-HOME-03 | Impacto Lateral | home (sidebar) | 300x600/300x250 | 300x250 | 300x250 |
| AD-HOME-04 | Conexão Destaque | home (nativo) | — | — | — |
| AD-HOME-05 | TV / Destaque | home | 970x90/728x90 | 728x90 | 320x100 |
| AD-ARTICLE-01 | In-article 1 | article | 336x280/300x250 | 300x250 | 300x250 |
| AD-ARTICLE-02 | In-article 2 | article | 336x280/300x250 | 300x250 | 300x250 |
| AD-ARTICLE-03 | In-article 3 | article | 336x280/300x250 | 300x250 | 300x250 |
| AD-ARTICLE-04 | In-article 4 | article | 336x280/300x250 | 300x250 | 300x250 |
| AD-CATEGORY-01 | Topo de editoria | category | 970x90/728x90 | 728x90 | 320x100 |
| AD-CATEGORY-02 | Feed de editoria | category | 336x280/300x250 | 300x250 | 300x250 |
| AD-CATEGORY-03 | Sidebar de editoria | category | 300x600/300x250 | 300x250 | 300x250 |
| AD-CITY-01 | Topo da cidade | city | 970x90/728x90 | 728x90 | 320x100 |
| AD-CITY-02 | Feed da cidade | city | 336x280/300x250 | 300x250 | 300x250 |
| AD-CITY-03 | Sidebar da cidade | city | 300x600/300x250 | 300x250 | 300x250 |
| AD-NEWSLETTER-01 | Newsletter topo | newsletter | 728x90 | — | — |
| AD-NEWSLETTER-02 | Newsletter rodapé | newsletter | 728x90 | — | — |

## Regras

- Todo slot renderiza pelo `<AdSlot code="...">` (server component).
- `collapse_when_empty` = true em todos: sem anúncio, sem espaço.
- Slots de matéria respeitam o fluxo do texto (nunca cortam o lide).
- Rótulo PUBLICIDADE sempre; formato nativo usa PATROCINADO.
