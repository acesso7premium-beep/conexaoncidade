/**
 * CORES MUNICIPAIS HOMOLOGADAS (PRT 019 · MÓDULO E)
 * =====================================================================
 * NENHUMA cor aqui foi inventada. O mapa está VAZIO porque as cores
 * municipais homologadas não foram localizadas até 16/11/2026 (nem no
 * repositório, nem nos workspaces, nem nas pastas PRT 015/017 do Drive
 * — verificado por grep e listagem).
 *
 * Os componentes de marcador (components/news/article-marker.tsx) JÁ
 * consomem este mapa: quando a cidade não está cadastrada aqui, cai no
 * estilo neutro atual — nada muda visualmente até as cores serem
 * recuperadas. Ao recuperá-las (Drive/PRT 017/documentação), basta
 * preencher por slug com a fonte da homologação registrada em `source`.
 */
export interface MunicipalColor {
  /** Cor de fundo do marcador do município. */
  background: string;
  /** Cor do texto sobre o fundo. */
  foreground: string;
  /** Onde a cor foi homologada (documento PRT/Drive) — obrigatório. */
  source: string;
}

export const MUNICIPAL_COLORS: Record<string, MunicipalColor> = {
  // BLOQUEADO — aguardando recuperação das cores homologadas.
  // Exemplo de preenchimento (NÃO usar sem homologação):
  // cotia: { background: "#XXXXXX", foreground: "#YYYYYY", source: "PRT 017 — ..." },
};

/** Cor homologada do município, ou null quando ainda não recuperada. */
export function municipalColorOf(citySlug: string | null | undefined): MunicipalColor | null {
  if (!citySlug) return null;
  return MUNICIPAL_COLORS[citySlug] ?? null;
}
