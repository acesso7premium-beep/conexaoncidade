/**
 * CORES DE EDITORIA (CATEGORIA) — PRT 024 FASE F · F1
 * =====================================================================
 * Paleta definida na missão (homologada pelo operador):
 *
 *   Segurança Pública #7F1D1D · Saúde #0E7490 · Projetos Sociais #166534
 *   Educação/ENEM #1D4ED8 · Internacional #1E3A8A · Tecnologia #6D28D9
 *   Esportes #15803D · Geral #334155
 *
 * Contraste: todas usam texto BRANCO e todas têm contraste ≥ 4.5:1
 * (AA para texto normal) — verificado por cálculo na homologação.
 *
 * NÃO é só cor: o marcador de editoria SEMPRE exibe o nome da categoria
 * por extenso; a cor é acento visual, nunca o único diferenciador
 * (acessibilidade — quem não distingue cores lê o nome).
 *
 * Categorias fora da paleta caem no estilo atual (neutro/navy) —
 * NENHUMA cor é inventada para categorias não homologadas.
 */

export interface CategoryColor {
  /** Cor de fundo do marcador da editoria. */
  background: string;
  /** Cor do texto sobre o fundo (sempre branco — contraste AA). */
  foreground: string;
  /** Onde a cor foi homologada — obrigatório. */
  source: string;
}

const SOURCE = "PRT 024 §13 (paleta da missão, homologada pelo operador)";

const CATEGORY_COLORS: Record<string, CategoryColor> = {
  // Segurança Pública
  "segurança pública": { background: "#7F1D1D", foreground: "#FFFFFF", source: SOURCE },
  "seguranca publica": { background: "#7F1D1D", foreground: "#FFFFFF", source: SOURCE },
  // Saúde
  "saúde": { background: "#0E7490", foreground: "#FFFFFF", source: SOURCE },
  "saude": { background: "#0E7490", foreground: "#FFFFFF", source: SOURCE },
  // Projetos Sociais
  "projetos sociais": { background: "#166534", foreground: "#FFFFFF", source: SOURCE },
  // Educação/ENEM
  "educação": { background: "#1D4ED8", foreground: "#FFFFFF", source: SOURCE },
  "educacao": { background: "#1D4ED8", foreground: "#FFFFFF", source: SOURCE },
  "enem": { background: "#1D4ED8", foreground: "#FFFFFF", source: SOURCE },
  // Internacional
  "internacional": { background: "#1E3A8A", foreground: "#FFFFFF", source: SOURCE },
  // Tecnologia
  "tecnologia": { background: "#6D28D9", foreground: "#FFFFFF", source: SOURCE },
  // Esportes
  "esportes": { background: "#15803D", foreground: "#FFFFFF", source: SOURCE },
  // Geral
  "geral": { background: "#334155", foreground: "#FFFFFF", source: SOURCE },
};

/** Cor homologada da editoria, ou null quando fora da paleta. */
export function categoryColorOf(name: string | null | undefined): CategoryColor | null {
  if (!name) return null;
  return CATEGORY_COLORS[name.trim().toLowerCase()] ?? null;
}
