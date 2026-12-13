/**
 * AUDITORIA EDITORIAL AUTOMÁTICA (seções 36-40 do Notícias AI).
 * Funções puras e testáveis. Cada regra: APROVADO | ALERTA | ERRO CRÍTICO.
 * A auditoria NUNCA inventa informação para passar — ausência de dado
 * essencial vira erro crítico (seção 38).
 */

export type AuditVerdict = "aprovado" | "alerta" | "erro_critico";

export interface AuditItem {
  rule: string;
  verdict: AuditVerdict;
  message: string;
}

export interface AuditResult {
  items: AuditItem[];
  criticalCount: number;
  alertCount: number;
  approved: boolean; // nenhum erro crítico
  perfect: boolean; // nenhum erro crítico E nenhum alerta
}

export interface AuditInput {
  /** Fonte oficial confirmada? (radar/URL com fonte identificada) */
  hasSource: boolean;
  originalPublishedAt: string | null;
  title: string | null;
  content: string | null;
  /** Tamanho original da fonte (para a regra 95%–105% — seção 39). */
  originalLength?: number | null;
  /** Imagem pertence à notícia original (mesma origem/capturada do snapshot). */
  imageBelongsToArticle: boolean;
  hasImage: boolean;
  categoryValid: boolean;
  /** Tags 3–12 com a primeira sendo a cidade (seção 42). */
  tags: string[];
  seoMetaDescription: string | null;
  seoMetaTitle: string | null;
  htmlHasScript: boolean;
  duplicate: boolean;
  /** Nomes de listas/quadros preservados (seção 40). */
  listsPreserved?: boolean | null;
  excerpt: string | null;
}

export function auditEditorial(input: AuditInput): AuditResult {
  const items: AuditItem[] = [];

  // FONTE
  if (!input.hasSource) {
    items.push({
      rule: "Fonte",
      verdict: "erro_critico",
      message: "Fonte oficial não confirmada.",
    });
  } else {
    items.push({ rule: "Fonte", verdict: "aprovado", message: "Fonte oficial confirmada." });
  }

  // DATA ORIGINAL (crítica — seções 20/32)
  if (!input.originalPublishedAt) {
    items.push({
      rule: "Data original",
      verdict: "erro_critico",
      message: "Data original da fonte não localizada — nunca usar a data de importação.",
    });
  } else {
    items.push({ rule: "Data original", verdict: "aprovado", message: "Data original confirmada." });
  }

  // TÍTULO
  if (!input.title || input.title.trim().length < 10) {
    items.push({ rule: "Título", verdict: "erro_critico", message: "Título ausente ou curto demais." });
  } else {
    items.push({ rule: "Título", verdict: "aprovado", message: "Título presente." });
  }

  // LIDE
  const hasLead = input.content?.includes("<p><strong>") ?? false;
  if (!input.content) {
    items.push({ rule: "Conteúdo", verdict: "erro_critico", message: "Conteúdo ausente." });
  } else if (!hasLead) {
    items.push({ rule: "Lide", verdict: "alerta", message: "Lide sem <p><strong> — revisar destaque do primeiro parágrafo." });
  }

  // TAMANHO EDITORIAL 95%–105% (seção 39) — nunca resumir para caber
  if (input.originalLength && input.content) {
    const ratio = input.content.length / input.originalLength;
    if (ratio < 0.95 || ratio > 1.05) {
      items.push({
        rule: "Tamanho editorial",
        verdict: "alerta",
        message: `Tamanho da versão final difere da fonte (${Math.round(ratio * 100)}%). O layout se adapta ao conteúdo — não resuma a matéria.`,
      });
    } else {
      items.push({ rule: "Tamanho editorial", verdict: "aprovado", message: "Tamanho preservado (95–105%)." });
    }
  }

  // LISTAS PRESERVADAS (seção 40)
  if (input.listsPreserved === false) {
    items.push({
      rule: "Listas",
      verdict: "erro_critico",
      message: "Listas/quadros da fonte não foram preservados integralmente.",
    });
  }

  // IMAGEM (seção 11 do Notícias AI)
  if (input.hasImage && !input.imageBelongsToArticle) {
    items.push({
      rule: "Imagem",
      verdict: "erro_critico",
      message: "Imagem não pertence à notícia original — nunca usar imagem genérica.",
    });
  } else if (input.hasImage) {
    items.push({ rule: "Imagem", verdict: "aprovado", message: "Imagem pertence à notícia." });
  } else {
    items.push({ rule: "Imagem", verdict: "alerta", message: "Imagem não informada pela fonte." });
  }

  // CATEGORIA
  if (!input.categoryValid) {
    items.push({
      rule: "Categoria",
      verdict: "erro_critico",
      message: "Categoria inválida ou não cadastrada — a IA não cria categorias.",
    });
  } else {
    items.push({ rule: "Categoria", verdict: "aprovado", message: "Categoria válida." });
  }

  // TAGS (3–12, primeira = cidade — seção 42)
  const cleanedTags = [...new Set(input.tags.map((t) => t.trim()).filter(Boolean))];
  if (cleanedTags.length < 3) {
    items.push({ rule: "Tags", verdict: "alerta", message: "Poucas tags (mínimo 3)." });
  } else if (cleanedTags.length > 12) {
    items.push({ rule: "Tags", verdict: "alerta", message: "Muitas tags (máximo 12)." });
  } else {
    items.push({ rule: "Tags", verdict: "aprovado", message: `${cleanedTags.length} tags.` });
  }

  // SEO
  if (input.seoMetaDescription && input.seoMetaDescription.length > 200) {
    items.push({ rule: "SEO", verdict: "alerta", message: "Meta descrição acima de 200 caracteres." });
  } else if (!input.seoMetaDescription && input.excerpt && input.excerpt.length > 200) {
    items.push({ rule: "SEO", verdict: "alerta", message: "Descrição derivada do resumo passa de 200 caracteres." });
  } else {
    items.push({ rule: "SEO", verdict: "aprovado", message: "SEO dentro dos limites." });
  }

  // HTML (seção 63)
  if (input.htmlHasScript) {
    items.push({ rule: "HTML", verdict: "erro_critico", message: "HTML contém script — bloqueado." });
  } else {
    items.push({ rule: "HTML", verdict: "aprovado", message: "HTML editorial seguro." });
  }

  // DUPLICIDADE (seção 54)
  if (input.duplicate) {
    items.push({
      rule: "Duplicidade",
      verdict: "erro_critico",
      message: "Possível duplicidade — não publicar automaticamente até resolver.",
    });
  } else {
    items.push({ rule: "Duplicidade", verdict: "aprovado", message: "Sem indícios de duplicidade." });
  }

  const criticalCount = items.filter((i) => i.verdict === "erro_critico").length;
  const alertCount = items.filter((i) => i.verdict === "alerta").length;
  return {
    items,
    criticalCount,
    alertCount,
    approved: criticalCount === 0,
    perfect: criticalCount === 0 && alertCount === 0,
  };
}

/**
 * POLÍTICA DE PUBLICAÇÃO (seções 43-48) — decisão pura e testável.
 * AUTOAPROVADA: publica somente com auditoria perfeita (zero críticos E
 * zero alertas). SUPERVISIONADA: idem à autoaprovada conforme configuração.
 * MANUAL: nunca publica automaticamente. Nunca aprovação cega (seção 47).
 */
export function shouldAutoApprove(
  mode: "manual" | "supervisionada" | "autoaprovada",
  audit: AuditResult
): boolean {
  if (mode === "manual") return false;
  if (mode === "autoaprovada") return audit.perfect;
  // Supervisionada: publica automaticamente apenas com auditoria perfeita
  // (qualquer alerta relevante vai para a Fila Editorial).
  return audit.perfect;
}
