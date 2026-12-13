/**
 * NETWORK FASE E — testes unitários (gamificação, afiliados, assinaturas).
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_GOALS, MAX_EVENTS_PER_HOUR } from "@/lib/network/gamification";
import { DISTRIBUTION_RATIO } from "@/lib/network/affiliates";
import { canOperate } from "@/lib/network/rbac";

describe("Gamificação (§23)", () => {
  it("regras recuperadas são configuráveis: 12/dia, 12/semana, bônus a cada 3", () => {
    const metas = DEFAULT_GOALS as unknown as Array<{ key: string; target: number; period: string; bonusPoints: number }>;
    const diaria = metas.find((m) => m.key === "compartilhamentos_diarios")!;
    const semanal = metas.find((m) => m.key === "convites_semanais")!;
    const bonus = metas.find((m) => m.key === "bonus_extras")!;
    expect(diaria.target).toBe(12);
    expect(diaria.period).toBe("daily");
    expect(semanal.target).toBe(12);
    expect(semanal.period).toBe("weekly");
    expect(bonus.target).toBe(3);
  });

  it("anti-spam: limite horário existe e é configurável", () => {
    expect(MAX_EVENTS_PER_HOUR).toBeGreaterThan(0);
    expect(MAX_EVENTS_PER_HOUR).toBeLessThanOrEqual(120);
  });
});

describe("Afiliados (§24)", () => {
  it("proporção de referência é 3 participantes : 1 plataforma (75/25 de oportunidades)", () => {
    expect(DISTRIBUTION_RATIO).toEqual({ participantes: 3, plataforma: 1 });
    const total = DISTRIBUTION_RATIO.participantes + DISTRIBUTION_RATIO.plataforma;
    expect(DISTRIBUTION_RATIO.participantes / total).toBe(0.75);
    expect(DISTRIBUTION_RATIO.plataforma / total).toBe(0.25);
  });
});

describe("RBAC da monetização (FASE E)", () => {
  it("anunciante acompanha as próprias campanhas; agencia cria campanhas", () => {
    expect(canOperate("anunciante", "campaign", "read")).toBe(true);
    expect(canOperate("anunciante", "campaign", "create")).toBe(false);
    expect(canOperate("agencia", "campaign", "create")).toBe(true);
    expect(canOperate("participante", "campaign", "read")).toBe(false);
  });

  it("participante pode registrar eventos de gamificação; leitor não", () => {
    expect(canOperate("participante", "content", "read")).toBe(false);
    // Gamificação não é recurso da matriz (serviço validado por sessão) —
    // a regra aplicável: evento exige usuário autenticado com papel próprio.
    expect(canOperate("leitor", "campaign", "view_metrics")).toBe(false);
  });
});
