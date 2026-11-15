# REDESIGN MOBILE-FIRST — RELATÓRIO FASE 8 (PWA)

**Data:** 2026-10-02/03 · **Portal:** conexaonacidade.com.br (portal-novo, PM2 3250)

## Avaliação técnica (o "se tecnicamente vantajoso" do prompt)

**O que já existia (base das fases anteriores):** `app/manifest.ts` completo
(nome, short_name, standalone, cores #ffffff/#FFC20A, ícones 192/512/180),
`app/icon.png`, viewport com themeColor e todos os PNGs em `public/brand/favicon/`.

**Implementado nesta fase (baixo risco, benefício real):**
| Item | Mudança |
|---|---|
| `app/layout.tsx` | bloco `metadata.icons` — favicon 32/96/512 + **apple-touch-icon 180** (iOS não lê manifest; sem esse link o "Adicionar à tela de início" do iPhone não usa o ícone) |
| `app/manifest.ts` | ícone com `purpose: "maskable"` (recorte circular do Android) |

**Decisão documentada — SEM service worker por ora.** Um SW precache num
portal de notícias com ISR (revalidate 300s) arrisca servir notícia antiga
como atual — viola a regra de ouro de frescor do projeto; SWR com indicação
explícita de conteúdo antigo adiciona complexidade sem ganho proporcional
para um site não-SPA, e exigiria excluir `/redacao` e `/api` do escopo.
A instalação (add to home screen) já funciona **sem SW** — manifest +
ícones bastam. O comentário do próprio `app/manifest.ts` já adiava cache
para a "Fase 13" com design anti-stale; mantida a decisão.

## Testes executados
- `npm test`: **81/81 PASS** · `npm run build`: **EXIT=0**.
- `<head>` real: `<link rel="manifest">`, favicon.ico + 32/96/512 PNGs + `apple-touch-icon` ✓.
- Manifest externo 200 com ícone maskable ✓; home 200.
- Backup final das fases 1–8: `/root/portal-novo-bak-mobilef1a8-20261003-022154.tgz`.

## Pendências
1. Validação visual completa (regra de ouro): menu, bottom nav, busca, home, /perto em 320–430px + "Adicionar à tela de início" no Android/iOS.
2. Fase 6 (personalização) segue bloqueada pelo SSO Conexão ID (chave + drift).
3. SW com cache anti-stale: reavaliar quando houver demanda de leitura offline.

## Encerramento do redesign
Fases 1, 2, 3, 4, 5, 7 e 8 concluídas e em produção; Fase 6 bloqueada por
dependência externa documentada. Todos os relatórios em
`docs/REDESIGN-MOBILE-*.md` no projeto e `RELATORIO-REDESIGN-MOBILE-*.md`
no workspace.
