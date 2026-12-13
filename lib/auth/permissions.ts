/**
 * RBAC — matriz de permissões da Redação Conexão (seções 61/62).
 * Configurável; granularidade por tabela de permissões fica para
 * evolução posterior (documentado em docs/CMS.md).
 *
 * Regra do prompt mestre: repórter cria, editor revisa,
 * editor-chefe publica.
 */

export const ROLES = [
  "administrador",
  "editor_chefe",
  "editor",
  "reporter",
  "colaborador",
  "social_media",
  "comercial",
  "analista",
] as const;

export type Role = (typeof ROLES)[number];

/** Perfis que acessam a Redação (os demais são perfis do portal público). */
export const STAFF_ROLES: readonly string[] = ROLES;

export type ArticleAction =
  | "criar"
  | "editar"
  | "editar_qualquer"
  | "enviar_revisao"
  | "aprovar"
  | "agendar"
  | "publicar"
  | "atualizar"
  | "arquivar"
  | "desarquivar";

const RANK: Record<string, number> = {
  administrador: 6,
  editor_chefe: 5,
  editor: 4,
  reporter: 3,
  colaborador: 2,
  social_media: 1,
  comercial: 1,
  analista: 1,
};

function hasRank(role: string, minimum: number): boolean {
  return (RANK[role] ?? 0) >= minimum;
}

/** Ações de artigo permitidas por perfil. */
export function can(role: string, action: ArticleAction): boolean {
  switch (action) {
    case "criar":
      return hasRank(role, 2); // colaborador+
    case "editar":
      return hasRank(role, 2); // edita as próprias
    case "editar_qualquer":
      return hasRank(role, 4); // editor+
    case "enviar_revisao":
      return hasRank(role, 2);
    case "aprovar":
      return hasRank(role, 4); // editor+
    case "agendar":
    case "publicar":
    case "arquivar":
      return hasRank(role, 5); // editor-chefe+
    case "atualizar":
      return hasRank(role, 4); // editor+ republica atualização
    case "desarquivar":
      return hasRank(role, 4);
    default:
      return false;
  }
}

/** Administração de taxonomia (autores, categorias, cidades). */
export function canManageTaxonomy(role: string): boolean {
  return hasRank(role, 4); // editor+
}

/** Administração de monetização (PI, afiliados, planos) — editor+ ou comercial.
 * PRT 009 ação 05: fecha o escalonamento do POST /api/v1/network/monetizacao
 * (antes exigia apenas sessão; agora módulos administrativos exigem papel). */
export function canManageMonetization(role: string): boolean {
  return hasRank(role, 4) || role === "comercial";
}

/** PRT 010 FASE D — módulos de LEITURA administrativa da monetização
 * (dados comerciais/PII): exigem sessão + canManageMonetization no GET.
 * gamificacao (ranking público) e assinaturas (vitrine de planos) são públicos. */
export function isMonetizationAdminReadModule(modulo: string | null | undefined): boolean {
  return modulo === "pi" || modulo === "afiliados";
}

/** Administração de usuários e configurações. */
export function canManageUsers(role: string): boolean {
  return role === "administrador";
}

/** Transições de status válidas (workflow editorial — seção 34). */
export type ArticleStatus =
  | "rascunho"
  | "em_apuracao"
  | "em_redacao"
  | "em_revisao"
  | "aprovada"
  | "agendada"
  | "publicada"
  | "atualizada"
  | "arquivada"
  | "republicada"
  | "restaurada"
  | "pausada"
  | "encerrada";

export type TransitionAction =
  | "enviar_revisao"
  | "aprovar"
  | "agendar"
  | "publicar"
  | "atualizar"
  | "arquivar"
  | "desarquivar";

const TRANSITIONS: Record<TransitionAction, ArticleStatus[]> = {
  enviar_revisao: ["rascunho", "em_apuracao", "em_redacao", "em_revisao", "arquivada"],
  aprovar: ["rascunho", "em_revisao", "em_redacao", "em_apuracao"],
  agendar: ["aprovada", "rascunho", "em_revisao"],
  publicar: ["rascunho", "aprovada", "agendada"],
  atualizar: ["publicada", "atualizada"],
  arquivar: [
    "rascunho",
    "em_apuracao",
    "em_redacao",
    "em_revisao",
    "aprovada",
    "agendada",
    "publicada",
    "atualizada",
  ],
  desarquivar: ["arquivada"],
};

/**
 * Verifica transição de status para o perfil.
 * Retorna { allowed, nextStatus } ou { allowed: false, reason }.
 */
export function canTransition(
  role: string,
  current: ArticleStatus,
  action: TransitionAction
): { allowed: true; nextStatus: ArticleStatus } | { allowed: false; reason: string } {
  if (!can(role, action as ArticleAction)) {
    return { allowed: false, reason: `O perfil ${role} não pode executar "${action}".` };
  }
  const allowedFrom = TRANSITIONS[action];
  if (!allowedFrom.includes(current)) {
    return {
      allowed: false,
      reason: `Ação "${action}" não é válida a partir do status "${current}".`,
    };
  }
  return { allowed: true, nextStatus: statusFor(action) };
}

function statusFor(action: TransitionAction): ArticleStatus {
  switch (action) {
    case "enviar_revisao":
      return "em_revisao";
    case "aprovar":
      return "aprovada";
    case "agendar":
      return "agendada";
    case "publicar":
      return "publicada";
    case "atualizar":
      return "atualizada";
    case "arquivar":
      return "arquivada";
    case "desarquivar":
      return "rascunho";
  }
}
