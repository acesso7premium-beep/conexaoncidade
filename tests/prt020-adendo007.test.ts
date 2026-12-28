import { describe, expect, it } from "vitest";
import {
  canTransitionMembership,
  generateInviteToken,
  inviteValid,
  membershipDedupKey,
  validRole,
} from "@/lib/comercial/janela2/onboarding";

const now = new Date("2026-12-28T16:00:00-03:00");

describe("ADENDO 007 — D01 onboarding", () => {
  it("token opaco de 64 hex (uso único por design)", () => {
    const t = generateInviteToken();
    expect(t).toMatch(/^[0-9a-f]{64}$/);
    expect(generateInviteToken()).not.toBe(t);
  });
  it("convite válido: pendente + token + validade; replay/expirado bloqueados", () => {
    const row = { inviteToken: "abc", inviteExpiresAt: new Date("2026-12-29T00:00:00-03:00"), status: "pendente" };
    expect(inviteValid(row, "abc", now)).toBe(true);
    expect(inviteValid({ ...row, status: "ativa" }, "abc", now)).toBe(false);
    expect(inviteValid(row, "outro", now)).toBe(false);
    expect(inviteValid({ ...row, inviteExpiresAt: new Date("2026-12-28T15:00:00-03:00") }, "abc", now)).toBe(false);
  });
  it("transições: pendente→ativa/rejeitada/expirada; ativa→revogada; terminais", () => {
    expect(canTransitionMembership("pendente", "ativa")).toBe(true);
    expect(canTransitionMembership("pendente", "revogada")).toBe(false);
    expect(canTransitionMembership("ativa", "revogada")).toBe(true);
    expect(canTransitionMembership("revogada", "ativa")).toBe(false);
  });
  it("papel só da matriz canônica (sem autoelevação/invenção)", () => {
    expect(validRole("gestor")).toBe(true);
    expect(validRole("super_admin")).toBe(false);
    expect(validRole("lixo")).toBe(false);
  });
  it("dedup por par anunciante×usuário", () => {
    expect(membershipDedupKey("a1", "u1")).toBe("memb:a1:u1");
    expect(membershipDedupKey("a2", "u1")).not.toBe(membershipDedupKey("a1", "u1"));
  });
});
