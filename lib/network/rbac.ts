/**
 * NETWORK — Matriz de permissões (PRT 004 · §09).
 *
 * Menor privilégio e BLOQUEIO POR PADRÃO: tudo o que não estiver
 * explicitamente listado para o papel é negado. Escopo é sempre
 * resolvido no backend (nunca confiar em dados enviados pelo cliente).
 */

import type { NetworkRoleKey } from "@/lib/network/roles";

/** Recursos protegidos da rede. */
export type Resource =
  | "tenant"
  | "site"
  | "brand"
  | "domain"
  | "territory"
  | "institution"
  | "department"
  | "publisher"
  | "journalist"
  | "participant"
  | "affiliate"
  | "content"
  | "campaign"
  | "audit";

/** Operações protegidas. */
export type Operation =
  | "create"
  | "read"
  | "update"
  | "delete"
  | "publish"
  | "manage_members"
  | "manage_roles"
  | "transfer_ownership"
  | "verify"
  | "view_metrics"
  | "view_audit";

/** Como o papel enxerga o escopo territorial/tenant. */
export type ScopeMode = "global" | "own_tenant" | "territory_scope" | "own" | "public";

interface RoleGrant {
  /** Recursos e operações permitidos. */
  resources: Partial<Record<Resource, readonly Operation[]>>;
  /** Modo de escopo do papel. */
  scope: ScopeMode;
}

/**
 * Matriz RBAC — única fonte de verdade de permissões da rede.
 * Papéis não listados ou operações não listadas = NEGADO.
 */
export const RBAC_MATRIX: Record<NetworkRoleKey, RoleGrant> = {
  superadmin: {
    scope: "global",
    resources: {
      tenant: ["create", "read", "update", "delete", "manage_members", "manage_roles"],
      site: ["create", "read", "update", "delete", "publish", "transfer_ownership"],
      brand: ["create", "read", "update", "delete"],
      domain: ["create", "read", "update", "delete", "verify"],
      territory: ["create", "read", "update", "delete"],
      institution: ["create", "read", "update", "delete", "verify"],
      department: ["create", "read", "update", "delete"],
      publisher: ["create", "read", "update", "delete"],
      journalist: ["create", "read", "update", "delete", "verify"],
      participant: ["read", "update", "delete"],
      affiliate: ["read", "update", "delete"],
      content: ["create", "read", "update", "delete", "publish"],
      campaign: ["create", "read", "update", "delete"],
      audit: ["read", "view_audit"],
    },
  },
  admin_nacional: {
    scope: "global",
    resources: {
      tenant: ["create", "read", "update", "manage_members", "manage_roles"],
      site: ["create", "read", "update", "publish"],
      brand: ["read", "update"],
      domain: ["create", "read", "update", "verify"],
      territory: ["create", "read", "update"],
      institution: ["create", "read", "update", "verify"],
      department: ["read", "update"],
      publisher: ["create", "read", "update"],
      journalist: ["read", "verify"],
      content: ["read", "publish"],
      campaign: ["read", "update"],
      audit: ["read", "view_audit"],
    },
  },
  admin_franquia: {
    scope: "own_tenant",
    resources: {
      tenant: ["read", "update", "manage_members"],
      site: ["create", "read", "update", "delete", "publish", "transfer_ownership"],
      brand: ["create", "read", "update", "delete"],
      domain: ["create", "read", "update", "verify"],
      institution: ["read", "update"],
      department: ["read"],
      publisher: ["create", "read", "update"],
      journalist: ["read", "create", "update"],
      participant: ["read", "update"],
      affiliate: ["read"],
      content: ["create", "read", "update", "publish"],
      campaign: ["create", "read", "update"],
      audit: ["view_audit"],
    },
  },
  admin_municipal: {
    scope: "own_tenant",
    resources: {
      tenant: ["read", "update"],
      site: ["create", "read", "update", "publish"],
      brand: ["read", "update"],
      domain: ["create", "read", "update", "verify"],
      institution: ["read"],
      department: ["read"],
      publisher: ["read"],
      journalist: ["read"],
      content: ["create", "read", "update", "publish"],
      campaign: ["create", "read", "update"],
      audit: ["view_audit"],
    },
  },
  gestor_territorial: {
    scope: "territory_scope",
    resources: {
      tenant: ["read"],
      site: ["read"],
      brand: ["read"],
      domain: ["read"],
      territory: ["read"],
      institution: ["read"],
      publisher: ["read"],
      journalist: ["read"],
      content: ["read"],
      campaign: ["read", "view_metrics"],
      audit: ["view_audit"],
    },
  },
  representante_institucional: {
    scope: "own",
    resources: {
      institution: ["read", "update", "manage_members"],
      department: ["read", "update"],
      content: ["create", "read"], // releases institucionais (fase futura)
    },
  },
  secretario_autorizado: {
    scope: "own",
    resources: {
      institution: ["read"],
      department: ["read", "update"],
      content: ["create", "read"], // releases da secretaria (fase futura)
    },
  },
  assessor_imprensa: {
    scope: "own",
    resources: {
      institution: ["read"],
      department: ["read"],
      content: ["create", "read"], // envio de materiais (fase futura)
    },
  },
  admin_veiculo: {
    scope: "own",
    resources: {
      publisher: ["read", "update", "manage_members"],
      journalist: ["read", "create", "update", "verify"],
      content: ["create", "read", "update", "publish"],
    },
  },
  editor: {
    scope: "own_tenant",
    resources: {
      publisher: ["read"],
      content: ["create", "read", "update", "publish"],
    },
  },
  jornalista: {
    scope: "own_tenant",
    resources: {
      publisher: ["read"],
      content: ["create", "read", "update"], // publicar exige editor
    },
  },
  agencia: {
    scope: "own",
    resources: {
      campaign: ["create", "read", "update", "view_metrics"],
      content: ["read"],
    },
  },
  anunciante: {
    scope: "own",
    resources: {
      campaign: ["read", "view_metrics"],
    },
  },
  representante_comercial: {
    scope: "territory_scope",
    resources: {
      campaign: ["create", "read", "update", "view_metrics"],
    },
  },
  participante: {
    scope: "own",
    resources: {
      site: ["create", "read", "update"], // seus 4 ativos (titularidade nunca transferível pelo próprio)
      brand: ["create", "read", "update"],
      participant: ["read", "update"],
      affiliate: ["create", "read"],
    },
  },
  afiliado: {
    scope: "own",
    resources: {
      affiliate: ["read", "update"],
    },
  },
  colaborador: {
    scope: "own_tenant",
    resources: {
      content: ["create", "read", "update"],
    },
  },
  leitor: {
    scope: "public",
    resources: {
      content: ["read"],
      site: ["read"],
      brand: ["read"],
    },
  },
};

/**
 * Pode o papel executar a operação sobre o recurso? (BLOQUEIO POR PADRÃO.)
 */
export function canOperate(
  role: NetworkRoleKey | string,
  resource: Resource,
  operation: Operation
): boolean {
  const grant = RBAC_MATRIX[role as NetworkRoleKey];
  if (!grant) return false; // papel desconhecido = negado
  const ops = grant.resources[resource];
  return ops !== undefined && (ops as readonly Operation[]).includes(operation);
}

/** Modo de escopo do papel (global | own_tenant | territory_scope | own | public). */
export function scopeModeOf(role: NetworkRoleKey | string): ScopeMode {
  return RBAC_MATRIX[role as NetworkRoleKey]?.scope ?? "public";
}

/**
 * Papel é "staff" da rede (acessa administração de algum nível)?
 * Leitor/participante/afiliado/anunciante são perfis de auto-atendimento.
 */
export function isNetworkStaff(role: string): boolean {
  return !["leitor", "participante", "afiliado", "anunciante"].includes(role);
}
