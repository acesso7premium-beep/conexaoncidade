/**
 * NETWORK — Papéis RBAC reconciliados (PRT 004 · ADENDO 001 §09).
 *
 * Reconciliacao entre os 13 papéis do franchise_lab (PRT 003 Franquias
 * Digitais) e os 16 perfis exigidos pelo Conexão Network:
 *
 *   lab: superadmin_ecossistema, admin_franqueadora, gestor_nacional,
 *        gestor_estadual, gestor_regional, franqueado, admin_municipal,
 *        editor, jornalista, colaborador, representante_comercial,
 *        anunciante, leitor (13)
 *   exigidos: superadministrador, administrador nacional, administrador
 *        de franquia, gestor territorial, representante institucional,
 *        secretário autorizado, assessor de imprensa, jornalista, editor,
 *        administrador de veículo, agência, anunciante, participante,
 *        afiliado, colaborador, leitor (16)
 *
 * Regras aplicadas: funções equivalentes consolidadas (gestor_nacional/
 * estadual/regional → gestor_territorial com escopo em tenant_users);
 * papéis do lab sem equivalente mantidos (admin_municipal,
 * representante_comercial); resultado = 18 papéis.
 */

export const NETWORK_ROLES = [
  { key: "superadmin", level: 1, name: "Superadministrador do Ecossistema", description: "Equivalente lab: superadmin_ecossistema. Acesso total, todos os tenants.", origin: "lab+exigido" },
  { key: "admin_nacional", level: 2, name: "Administrador Nacional (Franqueadora)", description: "Equivalente lab: admin_franqueadora. Gestão nacional da rede.", origin: "lab+exigido" },
  { key: "admin_franquia", level: 3, name: "Administrador de Franquia", description: "Equivalente lab: franqueado. Titular do tenant (franquia municipal).", origin: "lab+exigido" },
  { key: "admin_municipal", level: 4, name: "Administrador Municipal", description: "Mantido do lab (operador do tenant; distinto do titular).", origin: "lab" },
  { key: "gestor_territorial", level: 5, name: "Gestor Territorial", description: "Consolida gestor_nacional/estadual/regional do lab — escopo via scope_level/scope_territory_id.", origin: "consolidado" },
  { key: "representante_institucional", level: 6, name: "Representante Institucional", description: "Porta-voz de instituição/órgão (prefeitura, entidade).", origin: "exigido" },
  { key: "secretario_autorizado", level: 7, name: "Secretário Autorizado", description: "Usuário autorizado de secretaria municipal.", origin: "exigido" },
  { key: "assessor_imprensa", level: 8, name: "Assessor de Imprensa", description: "Assessoria de imprensa de instituição/empresa.", origin: "exigido" },
  { key: "admin_veiculo", level: 9, name: "Administrador de Veículo", description: "Administra veículo jornalístico (equipe, publicações).", origin: "exigido" },
  { key: "editor", level: 10, name: "Editor", description: "Equivalente lab: editor. Aprova/publica conteúdo.", origin: "lab+exigido" },
  { key: "jornalista", level: 11, name: "Jornalista", description: "Equivalente lab: jornalista. Cria/edita; não publica sem aprovação.", origin: "lab+exigido" },
  { key: "agencia", level: 12, name: "Agência de Publicidade", description: "Gestão de campanhas/anunciantes de sua carteira.", origin: "exigido" },
  { key: "anunciante", level: 13, name: "Anunciante", description: "Equivalente lab: anunciante. Acompanha as próprias campanhas.", origin: "lab+exigido" },
  { key: "representante_comercial", level: 14, name: "Representante Comercial", description: "Mantido do lab (cadastro de anunciantes/campanhas no território).", origin: "lab" },
  { key: "participante", level: 15, name: "Participante", description: "Titular dos 4 ativos digitais (miniportal, achadinhos, vejaí, blog).", origin: "exigido" },
  { key: "afiliado", level: 16, name: "Afiliado", description: "Participante de programas de afiliados (sem integração financeira nesta fase).", origin: "exigido" },
  { key: "colaborador", level: 17, name: "Colaborador", description: "Equivalente lab: colaborador. Contribuições no tenant.", origin: "lab+exigido" },
  { key: "leitor", level: 18, name: "Leitor", description: "Equivalente lab: leitor. Público.", origin: "lab+exigido" },
] as const;

export type NetworkRoleKey = (typeof NETWORK_ROLES)[number]["key"];

export const NETWORK_ROLE_KEYS = NETWORK_ROLES.map((r) => r.key);

/** Papéis com acesso global (todos os tenants). */
export const GLOBAL_ROLES: readonly NetworkRoleKey[] = ["superadmin", "admin_nacional"];

/** Papéis de equipe de um tenant (escopo = próprio tenant). */
export const TENANT_SCOPED_ROLES: readonly NetworkRoleKey[] = [
  "admin_franquia",
  "admin_municipal",
  "editor",
  "jornalista",
  "colaborador",
  "participante",
  "representante_comercial",
  "secretario_autorizado",
  "assessor_imprensa",
  "representante_institucional",
  "admin_veiculo",
  "agencia",
  "anunciante",
  "afiliado",
];

export function isGlobalRole(role: string): boolean {
  return (GLOBAL_ROLES as readonly string[]).includes(role);
}

export function isKnownNetworkRole(role: string): role is NetworkRoleKey {
  return (NETWORK_ROLE_KEYS as readonly string[]).includes(role);
}
