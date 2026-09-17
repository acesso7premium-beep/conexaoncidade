# Arquitetura — Portal Conexão na Cidade

> Status: Fase 0/1/2 concluídas (fundação, design system e schema do banco).
> Atualizar este documento a cada fase implementada.

## 1. Visão geral

Plataforma jornalística regional, hiperlocal e inteligente. A arquitetura
responde a cinco perguntas por matéria: **o quê, onde, quando, como afeta o
cidadão e o que ele pode fazer**.

Camadas:

```
┌──────────────────────────────────────────────────────────┐
│ CANAIS DE DISTRIBUIÇÃO                                   │
│ Site (Next.js) · App/PWA · WhatsApp · Telegram · TV      │
│ Newsletter · Totem · Web Stories · Áudio                 │
└──────────────────────────┬───────────────────────────────┘
                           │ API-first (mesma infra p/ todos)
┌──────────────────────────▼───────────────────────────────┐
│ CAMADA DE APLICAÇÃO (Next.js + TypeScript)               │
│ app/ (rotas) · components/ (design system + seções)      │
│ lib/data (camada de dados) · lib/providers (abstrações)  │
└──────┬──────────────────┬──────────────────┬─────────────┘
       │                  │                  │
┌──────▼─────┐   ┌────────▼────────┐   ┌─────▼──────────────┐
│ PostgreSQL │   │ Redis (cache)   │   │ Storage S3-comp.   │
│ Drizzle ORM│   │ Fase 3+         │   │ Fase 3+            │
└────────────┘   └─────────────────┘   └────────────────────┘
```

## 2. Stack

| Camada | Tecnologia | Justificativa |
|---|---|---|
| Frontend | Next.js 16 (App Router) + TypeScript | SSR/SSG/ISR por tipo de página, RSC |
| UI | Tailwind CSS v4 (tokens em CSS) | Design system via `@theme` |
| Banco | PostgreSQL 16 | UUID, JSONB, Full Text Search, robustez |
| ORM | Drizzle ORM | Schema tipado em TS, migrations via drizzle-kit |
| Cache | Redis | Fase 3 (home, mais lidas, sessões) |
| Storage | Compatível com S3 (MinIO/S3) | Abstraído em `StorageProvider` |
| Busca | PostgreSQL FTS → motor dedicado/vetorial | Evolução sem reescrever (Fases 7→16) |
| Testes | Vitest (unit) · Playwright (E2E, Fase 18) | Fluxos críticos da seção 68 |

## 3. Estrutura de diretórios

```
app/
  layout.tsx            # <html>, fontes (Inter/Lora), ThemeProvider
  (public)/             # site público (header, footer, bottom nav)
    page.tsx            # homepage (ISR 5 min)
    [cidade]/           # /cotia, /osasco... (+ notFound p/ slug inválido)
    [cidade]/[categoria]/
    noticia/[slug]/     # Fase 5
    categoria/ · tema/ · autor/ · servicos/ · tempo/ · busca/
    ultimas · agora · tv · explica · agenda · empregos · ...
  (redacao)/            # CMS — Fase 8 (layout próprio, sem header público)
  (conta)/              # Conexão ID — Fase 10
  robots.ts · sitemap.ts · manifest.ts · icon.svg · not-found.tsx
components/
  ui/                   # design system (Button, Badge, Card, Tabs, Drawer...)
  news/                 # NewsCard, ManchetePrincipal, VideoCard, LiveCard...
  home/                 # seções da homepage (falham isoladamente)
  layout/               # Header 4 camadas, Footer, BottomNav, ThemeProvider
  pages/                # PagePlaceholder (rotas de fases futuras)
  seo/                  # JsonLd, OrganizationJsonLd
lib/
  config.ts             # defaults editoriais (menu, cidades, serviços, atalhos)
  types/content.ts      # DTOs — contrato público API ↔ componentes
  data/home.ts          # camada de dados da home (Fase 3 conecta ao banco)
  providers/            # interfaces + registro de fornecedores (nunca acoplar)
  db/                   # schema Drizzle (42 tabelas), cliente e seed
  format.ts · seo.ts · utils.ts
docs/                   # documentação viva (sincronizada com o código)
```

## 4. Regras de ouro

1. **Nenhum componente importa o banco.** Componentes consomem DTOs de
   `lib/types/content.ts`; a camada `lib/data`/API faz a tradução.
2. **Nenhum componente importa fornecedor externo.** Tudo passa por
   `lib/providers/registry.ts` (`getProvider("weather")` etc.).
3. **Resiliência por seção.** Cada seção da home captura o próprio erro e
   renderiza estado vazio honesto — nunca uma área em branco (seções 63/64).
4. **Nada de conteúdo fictício.** Sem lorem ipsum, sem notícias inventadas,
   sem URLs de imagem inventadas, sem analytics fingidos (seção 71).
5. **Mobile-first.** Desenvolvido primeiro para celular; desktop é
   aprimoramento, não redução.
6. **Acessibilidade desde o início.** WCAG 2.2 AA — ver
   docs/ACCESSIBILITY.md.

## 5. Estratégia de renderização (seção 55)

| Tipo de página | Estratégia | Revalidação |
|---|---|---|
| Home | ISR (`revalidate = 300`) | 5 min — atualiza sem recompilar |
| Notícia publicada | ISR + `stale-while-revalidate` | imediata ao republicar (Fase 3) |
| Categoria/cidade | ISR | 60–300 s |
| Busca | SSR dinâmico | — |
| CMS/Redação | Dinâmico (nunca cache) | — |
| PWA | SW com cache básico + indicação de conteúdo não-atual | Fase 13 |

## 6. API-first (seção 54)

A infraestrutura de API (`/api/v1/*`, Fase 3) alimentará Site, App, WhatsApp,
Telegram, TV, Newsletter e Totem. Convenções em docs/API.md.

## 7. Providers (seção 53)

Interfaces definidas em `lib/providers/interfaces.ts`:
`StorageProvider`, `EmailProvider`, `PushProvider`, `WhatsAppProvider`,
`WeatherProvider`, `SearchProvider`, `AIProvider`, `VideoProvider`.

Trocar fornecedor = trocar a implementação registrada. Nunca tocar frontend.

## 8. Ambientes (seção 67)

`development` (local, docker-compose) → `staging` (validação obrigatória) →
`production`. Nenhuma alteração relevante pula o staging.

## 9. Monitoramento (seção 65)

Painel "Status do Portal" (Fase 8): Site, API, Banco, Storage, Busca, Radar,
Notificações — health checks + error logging + performance monitoring.
Backup e restauração testável em docs/BACKUP.md.

## 10. Status das fases

| Fase | Descrição | Status |
|---|---|---|
| 0 | Auditoria | ✅ Concluída (greenfield) |
| 1 | Design System | ✅ Núcleo entregue |
| 2 | Banco e modelos | ✅ Schema 42 tabelas + seed |
| 3 | API + dados reais | ✅ API v1, RSS, news sitemap, sanitização, rate limit, CSP |
| 4 | Home com conteúdo real | ✅ Home consome o banco |
| 5 | Página da notícia + autor | ✅ Template editorial completo |
| 6 | Cidade/categoria/tema | ✅ Cobertura hiperlocal, editorias, linha do tempo, /ultimas |
| 7 | Busca (Full Text Search) | ⬜ ILIKE atual funciona; FTS dedicada pendente |
| 8 | Redação Conexão (CMS) | ✅ Login, RBAC, workflow, CRUD, versões, auditoria, mídia |
| 9 | Radar | ✅ Fontes, inbox, detecção de duplicidade e importação como rascunho |
| 10–19 | Conexão ID, Serviços, TV, Alertas, Ads, Analytics, IA, Migração | ⬜ Planejadas |
