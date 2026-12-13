import type {
  CitySummary,
  ServiceItem,
} from "@/lib/types/content";

/**
 * Configuração central do portal.
 *
 * IMPORTANTE: estes valores são DEFAULTS editoriais iniciais.
 * Menu, atalhos, cidades e serviços serão administráveis pelo CMS
 * (Redação Conexão — Fase 8) e passarão a vir da API/configuração
 * do banco, sem alterar estes componentes.
 */

export const siteConfig = {
  name: "Conexão na Cidade",
  shortName: "Conexão",
  /** Produção: portal.conexaonacidade.com.br (o domínio raiz segue com o site atual até o cutover). */
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://conexaonacidade.com.br",
  slogan: "Tudo o que acontece na sua cidade, pertinho de você.",
  description:
    "Seu portal de notícias da região metropolitana. Informação de qualidade, 24 horas por dia.",
  defaultCity: { name: "Cotia", state: "SP" },
  /** Imagem institucional padrão de compartilhamento (OG/Twitter) —
   *  usada quando a página não possui imagem própria (S-021.8). */
  ogImageDefault: "/brand/social/og-default-1200x630.jpg",
  searchPlaceholder: "Buscar notícias, serviços, eventos...",
  /** Placeholder da busca dentro do menu mobile (Fase 1 do redesign). */
  menuSearchPlaceholder: "O que você procura em Cotia?",
} as const;

export interface MenuItem {
  label: string;
  href: string;
}

/** CAMADA 3 — Menu editorial. Administrável pelo CMS (Fase 8). */
export const menuItems: MenuItem[] = [
  { label: "Início", href: "/" },
  { label: "Últimas", href: "/ultimas" },
  { label: "Cotia", href: "/cotia" },
  { label: "Região", href: "/regiao" },
  { label: "Política", href: "/categoria/politica" },
  { label: "Segurança", href: "/categoria/seguranca" },
  { label: "Saúde", href: "/categoria/saude" },
  { label: "Educação", href: "/categoria/educacao" },
  { label: "Mobilidade", href: "/categoria/mobilidade" },
  { label: "Esportes", href: "/categoria/esportes" },
  { label: "Cultura", href: "/categoria/cultura" },
  { label: "Serviços", href: "/servicos" },
];

/** Itens que vão para o submenu "Mais" (visibilidade ajustada por largura de tela). */
export const NAV_VISIBLE_ITEMS = 9;

export type ShortcutColor =
  | "orange"
  | "navy"
  | "green"
  | "blue"
  | "red"
  | "purple"
  | "teal"
  | "amber"
  | "rose";

export interface ShortcutItem {
  label: string;
  href: string;
  color: ShortcutColor;
  /** Ícone opcional (nome lucide — mapeado no render). */
  icon?: string;
  /** Chips inativos somem sem quebrar o layout (seção 26). */
  active?: boolean;
}

/**
 * CAMADA 4 — Atalhos de produtos/verticais.
 * Destinos provisórios apontando para a busca; o CMS definirá as
 * URLs definitivas de cada vertical (Fase 8).
 */
export const shortcutItems: ShortcutItem[] = [
  { label: "Você no Google", href: "/busca?q=Você no Google", color: "blue", active: false },
  { label: "Brasileirão", href: "/busca?q=Brasileirão", color: "green", active: false },
  { label: "Censo SP", href: "/busca?q=Censo SP", color: "purple", active: false },
  { label: "Conexões", href: "/conexoes", color: "orange", active: true },
  { label: "ENEM", href: "/busca?q=ENEM", color: "teal", active: false },
  { label: "Fake News", href: "/busca?q=Fake News", color: "red", active: false },
  { label: "Escolar", href: "/busca?q=Escolar", color: "amber", active: false },
  { label: "Imóveis", href: "/busca?q=Imóveis", color: "navy", active: false },
  { label: "Guia Comercial", href: "/busca?q=Guia Comercial", color: "rose", active: false },
];

/** Somente chips ativos (seção 26 — dados configuráveis). */
export function getActiveShortcuts(): ShortcutItem[] {
  return shortcutItems.filter((item) => item.active !== false);
}

/** Atalhos principais do menu mobile (grid 2x2 — seção 6 do prompt). */
export interface MenuShortcut {
  label: string;
  description: string;
  href: string;
  icon: string;
}

export const menuShortcuts: MenuShortcut[] = [
  { label: "Notícias", description: "Fique bem informado", href: "/ultimas", icon: "Newspaper" },
  // Geoposicionamento só após consentimento — ver /perto (Fase 5).
  { label: "Perto de mim", description: "Serviços e empresas próximas", href: "/perto", icon: "MapPin" },
  { label: "Empresas", description: "Compre em Cotia", href: "/busca?q=Compre em Cotia", icon: "Store" },
  { label: "Eventos", description: "O que está acontecendo", href: "/agenda", icon: "CalendarDays" },
];

/**
 * REDE CONEXÃO (seção 8 do prompt) — cards do menu mobile.
 * Estrutura dinâmica: novos produtos entram por aqui (nome, ícone,
 * descrição, URL, cor, ordem, status e público) sem redesenhar o menu.
 * URLs honestas: sem página dedicada, o card aponta para a busca real.
 */
export interface NetworkService {
  slug: string;
  name: string;
  description: string;
  href: string;
  icon: string;
  color: ShortcutColor;
  /** Público-alvo futuro: "todos" | "membro" | "empresa" (permissão/perfil). */
  audience?: "todos" | "membro" | "empresa";
  /** Inativos somem sem quebrar o layout (mesmo padrão dos chips). */
  active?: boolean;
}

export const networkServices: NetworkService[] = [
  { slug: "conexao-premiada", name: "Conexão Premiada", description: "Participe e ganhe", href: "/busca?q=Conexão Premiada", icon: "Trophy", color: "orange", audience: "todos", active: true },
  { slug: "compre-em-cotia", name: "Compre em Cotia", description: "Valorize o comércio local", href: "/busca?q=Compre em Cotia", icon: "ShoppingBag", color: "green", audience: "todos", active: true },
  { slug: "voce-no-google", name: "Você no Google", description: "Sua empresa em destaque", href: "/anuncie", icon: "Search", color: "blue", audience: "empresa", active: true },
  { slug: "conexao-id", name: "Conexão ID", description: "Sua conta no Conexão", href: "/minha-conexao", icon: "UserRound", color: "navy", audience: "todos", active: true },
  { slug: "conexoes", name: "Conexões", description: "Pessoas e oportunidades", href: "/conexoes", icon: "Users", color: "purple", audience: "todos", active: true },
  { slug: "escolar", name: "Escolar / Educa", description: "Educação em Cotia", href: "/servicos/educacao", icon: "GraduationCap", color: "amber", audience: "todos", active: true },
  { slug: "imoveis", name: "Imóveis", description: "Comprar, alugar, investir", href: "/busca?q=Imóveis", icon: "Building2", color: "teal", audience: "todos", active: true },
  { slug: "enem", name: "ENEM", description: "Estudo e oportunidades", href: "/busca?q=ENEM", icon: "BookOpen", color: "rose", audience: "todos", active: true },
  { slug: "guia-comercial", name: "Guia Comercial", description: "Empresas e serviços", href: "/busca?q=Guia Comercial", icon: "Store", color: "red", audience: "todos", active: true },
];

export function getActiveNetworkServices(): NetworkService[] {
  return networkServices.filter((item) => item.active !== false);
}

/** Cidades iniciais de cobertura (Fase 6 — vêm do banco). */
export const cities: CitySummary[] = [
  { slug: "cotia", name: "Cotia", state: "SP" },
  { slug: "itapevi", name: "Itapevi", state: "SP" },
  {
    slug: "vargem-grande-paulista",
    name: "Vargem Grande Paulista",
    state: "SP",
  },
  { slug: "sao-roque", name: "São Roque", state: "SP" },
  { slug: "ibiuna", name: "Ibiúna", state: "SP" },
  // PRT 024 FASE G · G3 — cobertura regional (§12 da missão)
  { slug: "embu-guacu", name: "Embu-Guaçu", state: "SP" },
  { slug: "embu-das-artes", name: "Embu das Artes", state: "SP" },
  {
    slug: "itapecerica-da-serra",
    name: "Itapecerica da Serra",
    state: "SP",
  },
  {
    slug: "sao-lourenco-da-serra",
    name: "São Lourenço da Serra",
    state: "SP",
  },
  { slug: "sao-paulo", name: "São Paulo", state: "SP" },
  { slug: "osasco", name: "Osasco", state: "SP" },
  { slug: "jandira", name: "Jandira", state: "SP" },
  { slug: "barueri", name: "Barueri", state: "SP" },
  { slug: "carapicuiba", name: "Carapicuíba", state: "SP" },
];

export function getCityBySlug(slug: string): CitySummary | undefined {
  return cities.find((c) => c.slug === slug);
}

/** Serviços (seção "Serviços para você"). Cadastráveis pelo CMS. */
export const serviceItems: ServiceItem[] = [
  { slug: "empregos", name: "Empregos", icon: "Briefcase", href: "/servicos/empregos" },
  { slug: "concursos", name: "Concursos", icon: "ScrollText", href: "/servicos/concursos" },
  { slug: "saude", name: "Saúde", icon: "HeartPulse", href: "/servicos/saude" },
  { slug: "transito", name: "Trânsito", icon: "TrafficCone", href: "/servicos/transito" },
  { slug: "educacao", name: "Educação", icon: "GraduationCap", href: "/servicos/educacao" },
  { slug: "eventos", name: "Eventos", icon: "CalendarDays", href: "/servicos/eventos" },
  { slug: "documentos", name: "Documentos", icon: "FileText", href: "/servicos/documentos" },
  { slug: "beneficios", name: "Benefícios", icon: "HandCoins", href: "/servicos/beneficios" },
  { slug: "cursos", name: "Cursos", icon: "BookOpen", href: "/servicos/cursos" },
];

/** Telefones úteis (módulo Utilidade Pública — administrável por cidade). */
export interface UtilityPhone {
  name: string;
  phone: string;
  icon: string;
}

export const utilityPhones: UtilityPhone[] = [
  { name: "SAMU", phone: "192", icon: "Ambulance" },
  { name: "Polícia Militar", phone: "190", icon: "Shield" },
  { name: "Bombeiros", phone: "193", icon: "Flame" },
  { name: "Defesa Civil", phone: "199", icon: "TriangleAlert" },
];

/**
 * Redes sociais — URLs definitivas serão definidas junto ao proprietário.
 * Até lá, apontam para a página de Conexões do portal (nada de URL inventada).
 */
export interface SocialLink {
  name: string;
  href: string;
  icon: string;
}

export const socialLinks: SocialLink[] = [
  { name: "Instagram", href: "/conexoes", icon: "Instagram" },
  { name: "Facebook", href: "/conexoes", icon: "Facebook" },
  { name: "YouTube", href: "/conexoes", icon: "Youtube" },
  { name: "X", href: "/conexoes", icon: "Twitter" },
  { name: "TikTok", href: "/conexoes", icon: "TikTok" },
  { name: "RSS", href: "/rss.xml", icon: "Rss" },
];

/** Links institucionais do rodapé. */
export const footerLinks: MenuItem[] = [
  { label: "Sobre", href: "/sobre" },
  { label: "Expediente", href: "/expediente" },
  { label: "Contato", href: "/contato" },
  { label: "Campanhas", href: "/campanhas" },
  { label: "Política de Privacidade", href: "/politica-de-privacidade" },
  { label: "Termos de Uso", href: "/termos-de-uso" },
  { label: "Anuncie", href: "/anuncie" },
  { label: "Acessibilidade", href: "/acessibilidade" },
];

/** Editorias do rodapé (mesmas categorias do menu). */
export const footerCategories: MenuItem[] = menuItems.filter(
  (m) => m.href.startsWith("/categoria/")
);
