/**
 * MAPEAMENTO DE PAPÉIS — Conexão ID → Portal (PRT 024 FASE D).
 *
 * Decisão 5 do STOP POINT inicial da FASE D:
 *   admin/superadmin → administrador
 *   editor           → editor
 *   redator          → reporter
 *   publicador       → editor_chefe
 *
 * A matriz nativa `can()`/`canTransition()` do Portal (lib/auth/permissions.ts)
 * é a autoridade final: o papel mapeado é revalidado em CADA operação.
 * A assinatura do ator é o meio de transporte — não é autorização em si.
 */

export const ID_ROLE_TO_PORTAL: Readonly<Record<string, string>> = {
  admin: "administrador",
  superadmin: "administrador",
  editor: "editor",
  redator: "reporter",
  publicador: "editor_chefe",
};

/** Papéis do Conexão ID aceitos pela ponte administrativa. */
export const ID_ADMIN_ROLES = ["admin", "superadmin", "editor", "redator", "publicador"] as const;

export type IdAdminRole = (typeof ID_ADMIN_ROLES)[number];

export function isIdAdminRole(role: unknown): role is IdAdminRole {
  return typeof role === "string" && (ID_ADMIN_ROLES as readonly string[]).includes(role);
}

/** Mapeia papel do ID para o papel do Portal; null se não for papel administrativo. */
export function mapIdRoleToPortal(idRole: unknown): string | null {
  if (!isIdAdminRole(idRole)) return null;
  return ID_ROLE_TO_PORTAL[idRole] ?? null;
}
