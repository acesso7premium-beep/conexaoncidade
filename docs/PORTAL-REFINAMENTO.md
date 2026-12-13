# Portal Refinamento — Auditoria e Correções

Resultado da auditoria autônoma (docs/AUDITORIA-PORTAL.md) e do ciclo de
refinamento: mensagens de desenvolvimento removidas, home conectada a
dados reais, páginas reais, mega menu, chips configuráveis, analytics
real, clima real, newsletter completa, limites de erro, acessibilidade,
performance e segurança.

## Auditoria (27 itens classificados)

P0–P9 corrigidos por prioridade. Itens externos ficaram honestamente
marcados como BLOQUEADO POR CREDENCIAL (sem falsas integrações).

## Correções aplicadas

- **Home real**: hero, AO VIVO, feeds, Mais Lidas e destaques lidos do
  PostgreSQL — nenhum conteúdo de demonstração.
- **Mensagens "Fase X" removidas** de todas as páginas públicas; estados
  vazios honestos (ok/empty/unconfigured/error) no lugar.
- **Mega menu** com editorias, cidades e serviços a partir de
  `lib/config.ts` (única fonte de verdade; chips e atalhos
  configuráveis com `active`/`icon` — o que não é configurado não
  aparece).
- **Analytics real**: dedup de visualização (1 por sessão/artigo a cada
  30 min) e agregação Mais Lidas agora/24h/7d/30d; o ranking da home
  consome a API pública (sem vazar driver no bundle).
- **Clima real** (Open-Meteo, sem credenciais) com coordenadas por
  cidade; falha do provedor mostra estado "indisponível", nunca dado
  inventado.
- **Newsletter**: consentimento LGPD, anti-duplicidade, confirmação,
  descadastro por token — fluxo completo.
- **Limites de erro**: cada seção da página falha isoladamente (a home
  nunca cai por causa de um widget).
- **A11y/mobile/performance/segurança**: contraste do laranja sobre
  navy ajustado, alvos de toque, foco visível, imagens com `alt`
  obrigatório no CMS, `next/image` para uploads locais, CSP/rate limit/
  CSRF/RBAC nas APIs, redirecionamentos com origem validada
  (proxy-safe).

## O que NÃO foi feito (honestidade)

- Integrações externas sem credenciais: programática, push, WhatsApp,
  e-mail transacional, pagamentos (BLOQUEADO POR CREDENCIAL).
- Conteúdo jornalístico inventado: nenhum artigo fictício publicado;
  seeds de teste são usados apenas em desenvolvimento/testes e
  removidos.
- Acervo do site atual: preservado e intocado (migração prevista na
  Fase 17 com redirects 301).

## Testes

72 testes (vitest): pipeline editorial (cenários A–E), ads (motor,
tokens HMAC, anti-fraude), auth/CSRF, radar, serviços, SEO. Build
verde com 58 páginas; lint limpo.
