# Produtos Comerciais

Seed na migração 0004 (`ad_products`); edição no CMS (`/redacao/ads/produtos`).
**Preços vivem no admin (`ad_product_prices`) — nunca hardcoded, nunca no
frontend.**

| Produto | O que inclui |
|---|---|
| Impacto Premium | Topo da Home com exclusividade por período (AD-HOME-01) |
| Destaque | AD-HOME-02 + topo de editoria + topo de cidade |
| Display | Sidebar e in-article (AD-HOME-03, AD-ARTICLE-01, AD-CATEGORY-03, AD-CITY-03) |
| Impacto Lateral | Sidebar de alto impacto (desktop) |
| Conexão Destaque | Card nativo no feed, identificado (AD-HOME-04, AD-CATEGORY-02, AD-CITY-02) |
| Patrocínio de Editoria | Oferecimento em editoria específica |
| Patrocínio de Cidade | Oferecimento em cidade específica |
| Conexão TV | Patrocínio de programa, pré-roll, banner do player |
| Conexão Serviço | Publicidade contextual em serviços |
| Conexão 360 | Pacote completo: Home + Cidade + Categoria + Native + Newsletter + TV |

`included_slots` define os slots que o produto pode ocupar; campanhas
desse produto herdam o alcance. Exclusividade de período é garantida
pela prioridade de veiculação do motor.
