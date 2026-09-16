<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Portal Conexão na Cidade — Guia para agentes

## Comandos

```bash
npm run dev            # desenvolvimento
npm run lint           # ESLint (deve ficar limpo)
npm test               # Vitest
npm run build          # build de produção (type check + SSG/ISR)
docker compose up -d   # PostgreSQL + Redis locais
npm run db:generate && npm run db:migrate && npm run db:seed
```

## Regras de ouro (leia antes de codar)

1. **Nada de conteúdo fictício** — sem lorem ipsum, notícias inventadas,
   URLs de imagem falsas, analytics fingidos. Sem dados → `EmptyState`
   honesto.
2. **Componentes não importam o banco** — consomem DTOs de
   `lib/types/content.ts`; dados passam pela camada `lib/data`/API.
3. **Fornecedores só via `lib/providers/registry.ts`** — nunca importar
   SDK de fornecedor em componente.
4. **Resiliência por seção** — cada seção da home captura o próprio erro;
   falha de uma nunca derruba as outras.
5. **UI em pt-BR**; código e docs técnicos com comentários em pt-BR.
6. Design tokens em `app/globals.css` — nunca valores de cor espalhados.
7. Acessibilidade WCAG 2.2 AA: `alt` obrigatório, foco visível, teclado,
   ARIA (ver docs/ACCESSIBILITY.md).
8. Ao final de cada fase: build + lint + testes + responsividade +
   acessibilidade + performance + atualizar `docs/CHANGELOG.md`.

## Estrutura

- `app/(public)` site · `app/(redacao)` CMS (Fase 8) · `app/(conta)` Conexão ID (Fase 10).
- `components/ui` design system · `components/news` cards · `components/home` seções.
- `lib/db/schema` Drizzle (42 tabelas) · `docs/` documentação viva.

## Status

Fases 0–2 concluídas (fundação + design system + schema). Próxima: Fase 3
(API + dados reais). Plano completo em docs/ARCHITECTURE.md e CHANGELOG.md.
