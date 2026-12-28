/**
 * PRT 020 ADENDO 007 — D01: ONBOARDING CONEXÃO ID (puro, testável).
 * Convite opaco de uso único com expiração; aprovação humana para
 * ativar; revogação a qualquer momento; SEM autoelevação (papel vem
 * do convite aprovado, nunca do cliente). Replay e dedup bloqueados.
 */

import { randomBytes } from "node:crypto";
import { PANEL_PERMISSIONS, type AdvertiserRole } from "@/lib/comercial/panel";

export type MembershipStatus = "pendente" | "ativa" | "rejeitada" | "revogada" | "expirada";

export const MEMBERSHIP_TRANSITIONS: Record<MembershipStatus, MembershipStatus[]> = {
  pendente: ["ativa", "rejeitada", "expirada"],
  ativa: ["revogada"],
  rejeitada: [],
  revogada: [],
  expirada: [],
};

export function canTransitionMembership(from: MembershipStatus, to: MembershipStatus): boolean {
  return MEMBERSHIP_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Token opaco de convite: 32 bytes hex (uso único, expiração separada). */
export function generateInviteToken(): string {
  return randomBytes(32).toString("hex");
}

export interface InviteRow {
  inviteToken: string | null;
  inviteExpiresAt: Date | null;
  status: string;
}

/** Convite válido: token presente, pendente e dentro da validade. */
export function inviteValid(row: InviteRow, token: string, now: Date): boolean {
  if (row.status !== "pendente") return false;
  if (row.inviteToken !== token) return false;
  if (row.inviteExpiresAt && row.inviteExpiresAt.getTime() <= now.getTime()) return false;
  return true;
}

/** Papel só existe na matriz canônica (sem papéis inventados). */
export function validRole(role: string): role is AdvertiserRole {
  return role in PANEL_PERMISSIONS;
}

/** Dedup: um vínculo por par anunciante×usuário (constraint + checagem). */
export function membershipDedupKey(advertiserId: string, userId: string): string {
  return `memb:${advertiserId}:${userId}`;
}
