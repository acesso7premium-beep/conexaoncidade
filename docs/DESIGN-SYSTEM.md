# Design System — Portal Conexão na Cidade

Fonte da identidade: mockup aprovado pelo proprietário. Tonalidade
definitiva definida em `app/globals.css` — alterações de cor exigem
validação visual do proprietário.

## Tokens

### Cor (modo claro)

| Token | Valor | Uso |
|---|---|---|
| `--primary-orange` | `#f97316` | Barra superior, ativo, botões, ícones, badges, CTAs |
| `--primary-orange-dark` | `#c2410c` | Hover de links/botões, horários do feed |
| `--primary-orange-darker` | `#9a3412` | Textos sobre fundos laranja-claros |
| `--primary-orange-light` | `#fdba74` | Destaques sobre azul-marinho |
| `--primary-orange-soft` | `#fff3e6` | Fundos suaves de ícones/CTAs |
| `--navy` | `#10254e` | Rodapé, badges de editoria, seção Explica |
| `--text-primary` | `#14213d` | Texto principal (grafite/azul-marinho) |
| `--text-secondary` | `#4d5b73` | Texto de apoio |
| `--text-tertiary` | `#8491a6` | Metadados, placeholders |
| `--background` | `#ffffff` | Fundo predominante |
| `--surface` | `#f5f6f8` | Fundo cinza muito claro |
| `--border` | `#dfe3ea` | Bordas |
| `--success` / `--warning` / `--danger` / `--info` | verde/âmbar/vermelho/azul | Estados e alertas |

Modo escuro em `.dark` (controle do usuário, contraste AA validado).

### Tipografia

- **Inter** (variável) — interface e corpo.
- **Lora** (serifada) — títulos editoriais (`font-editorial`).
- Escala responsiva: manchete 2xl→4xl; título de seção xl→2xl;
  título de card base→lg; corpo xs→sm→base.

### Espaçamento e superfícies

- Base 4px; seções da home separadas por `space-y-10 md:space-y-14`.
- Cards: `rounded-xl`, borda `border-line`, sombra `shadow-card`
  (eleva para `shadow-card-hover` no hover de cards clicáveis).

## Componentes (`components/ui` e `components/news`)

| Componente | Variantes | Estados |
|---|---|---|
| `Button` | primary, secondary, outline, ghost, danger | default, hover, focus (anel laranja), active, disabled, **loading** (aria-busy) |
| `IconButton` | ghost, solid, outline | idem + `aria-label` obrigatório |
| `Badge` | category, overlay, neutral, success, warning, danger, info, live (+pulse) | — |
| `Tag` | selecionável | selected (aria-pressed) |
| `Card` | padding none/md/lg | hoverable |
| `NewsCard` | default, overlay, compact | hover de título; horário em tabular-nums |
| `VideoCard` | featured | badge AO VIVO pulsante, duração, tipo |
| `ServiceCard` | ícone + nome | hover laranja |
| `CityCard` | imagem (ou gradiente honesto) + nome | — |
| `WeatherCard` | — | dados só do WeatherProvider |
| `LiveCard` | prioridade info/aviso/critico (borda colorida) | horário + cidade · local · categoria |
| `AlertCard` | info, aviso, critico | faixa colorida |
| `Skeleton` / `NewsCardSkeleton` | — | carregamento |
| `EmptyState` | normal/compact | estados vazio/erro/unconfigured |
| `SectionHeading` | eyebrow + título + link "Ver todas" | — |
| `Breadcrumb` | — | aria-current na última |
| `Tabs` | controlado ou não | setas/Home/End, roving tabindex |
| `Dropdown` | menu de itens | Escape/fora fecha, role=menu |
| `Drawer` | lado esquerdo/direito | Esc, overlay, trava scroll |
| `Pagination` | janela com reticências | aria-labels, aria-current |
| `SearchBox` | — | role=search, submit para /busca |
| `AdSlot` | slot rotulado "Publicidade" | nunca conteúdo fictício |
| `ShareButton` | Web Share API → fallback copiar link | feedback "Link copiado" |
| `BookmarkButton` | visitante: localStorage via useSyncExternalStore | aria-pressed (Conexão ID na Fase 10) |
| `FollowButton` | CTA para /minha-conexao | Fase 10 |
| `ManchetePrincipal` | carrossel quando >1 | pausa em hover/foco, respeita prefers-reduced-motion |

Próximos componentes (fases futuras): Modal, Tooltip, Toast, AuthorCard,
TopicCard, barra de progresso de leitura, player de áudio/vídeo.

## Regras

1. Classes via tokens (`text-primary-dark`, `bg-navy`) — nunca valores fixos
   de cor espalhados.
2. Foco visível em todo elemento interativo (anel laranja 2px).
3. `prefers-reduced-motion` desliga animações globalmente.
4. Imagens: `alt` obrigatório em conteúdo editorial; sem imagem → placeholder
   honesto (gradiente + ícone), nunca URL inventada.
5. Mobile-first: menu inferior fixo, touch targets ≥44px, carrosséis com
   scroll horizontal acessível.
