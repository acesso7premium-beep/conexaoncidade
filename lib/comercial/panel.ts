/**
 * PRT 020 D02 — RBAC DO PAINEL DO ANUNCIANTE (server-side).
 * Papéis propostos: proprietário, gestor, editor, leitor (matriz de
 * permissões). Nenhuma elevação automática de usuários reais (G3);
 * o painel permanece DESATIVADO por padrão (feature flag) até a
 * aprovação da política P18-DP05.
 */

export type AdvertiserRole = "proprietario" | "gestor" | "editor" | "leitor";

export type PanelAction =
  | "ver_dashboard"
  | "ver_campanhas"
  | "criar_campanha"
  | "solicitar_revisao"
  | "upload_peca"
  | "solicitar_adaptacao"
  | "aprovar_preview"
  | "solicitar_orcamento"
  | "solicitar_reserva"
  | "solicitar_renovacao"
  | "ver_relatorios"
  | "exportar_relatorios"
  | "convidar_membro"
  | "revogar_membro";

export const PANEL_PERMISSIONS: Record<AdvertiserRole, PanelAction[]> = {
  proprietario: [
    "ver_dashboard", "ver_campanhas", "criar_campanha", "solicitar_revisao",
    "upload_peca", "solicitar_adaptacao", "aprovar_preview", "solicitar_orcamento",
    "solicitar_reserva", "solicitar_renovacao", "ver_relatorios", "exportar_relatorios",
    "convidar_membro", "revogar_membro",
  ],
  gestor: [
    "ver_dashboard", "ver_campanhas", "criar_campanha", "solicitar_revisao",
    "upload_peca", "solicitar_adaptacao", "aprovar_preview", "solicitar_orcamento",
    "solicitar_reserva", "solicitar_renovacao", "ver_relatorios", "exportar_relatorios",
  ],
  editor: [
    "ver_dashboard", "ver_campanhas", "criar_campanha", "solicitar_revisao",
    "upload_peca", "solicitar_adaptacao", "solicitar_orcamento", "ver_relatorios",
  ],
  leitor: ["ver_dashboard", "ver_campanhas", "ver_relatorios"],
};

export function canPanel(role: AdvertiserRole, action: PanelAction): boolean {
  return PANEL_PERMISSIONS[role].includes(action);
}

/** Feature flag do painel: desativado até G3 (política P18-DP05). */
export function panelEnabled(flag: string | undefined): boolean {
  return flag === "approved";
}

/**
 * Isolamento por organização: um acesso só enxerga o próprio tenant.
 * Consultas devem SEMPRE filtrar por organizationId no servidor;
 * esta função valida a pertinência (IDOR cross-tenant bloqueado).
 */
export function belongsToOrganization(
  resourceOrgId: string | null,
  actorOrgId: string
): boolean {
  return resourceOrgId === actorOrgId;
}
