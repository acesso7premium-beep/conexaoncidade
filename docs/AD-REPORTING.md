# Relatórios de Desempenho

`/redacao/ads/relatorios` + `/api/v1/admin/ads/relatorios`.

## O que responde

- Impressões, cliques, CTR e QR scans por **campanha**, **criativo**,
  **posição (slot)** e **dia**.
- Filtros: período, cidade, editoria, dispositivo, anunciante.
- Visão consolidada do dashboard (`/redacao/ads`): campanhas ativas,
  impressões 24h/7d/30d, cliques e taxa de conversão.

## Métricas honestas (seções 47/72)

Sem bots, sem previews, sem refresh (dedup 10 min por sessão), sem
inflação por recarga. O que o relatório mostra é o que foi servido
para pessoas.

## Preços e faturamento

Pedidos (`ad_orders`) e cupons (`ad_coupons`) estruturados no banco e
no CMS; preços dos produtos em `ad_product_prices` (admin). Integração
com gateway de pagamento: BLOQUEADO POR CREDENCIAL — quando as
credenciais chegarem, a interface de pagamento é plugada sem mudar o
motor.
