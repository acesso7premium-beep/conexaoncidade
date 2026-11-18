import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  editorialHour,
  editorialHourIso,
  EDITORIAL_HOUR_OFFSET_MINUTES,
} from "@/lib/admin-bridge/editorial-hour";
import {
  ID_ROLE_TO_PORTAL,
  isIdAdminRole,
  mapIdRoleToPortal,
} from "@/lib/admin-bridge/roles";
import { fidelityGateForPublish, validateOriginalDate } from "@/lib/admin-bridge/fidelity";
import { verifyAdminActor } from "@/lib/admin-bridge/auth";

describe("lib/admin-bridge/editorial-hour — regra fonte + 12 minutos", () => {
  it("soma exatamente 12 minutos à data original", () => {
    const base = new Date("2026-11-18T10:00:00.000Z");
    const result = editorialHour(base);
    expect(result?.toISOString()).toBe("2026-11-18T10:12:00.000Z");
    expect(result!.getTime() - base.getTime()).toBe(EDITORIAL_HOUR_OFFSET_MINUTES * 60_000);
  });

  it("aceita string ISO e retorna Date", () => {
    const result = editorialHour("2026-11-18T09:30:00Z");
    expect(result?.toISOString()).toBe("2026-11-18T09:42:00.000Z");
  });

  it("nunca inventa horário: ausente/inválido → null", () => {
    expect(editorialHour(null)).toBeNull();
    expect(editorialHour(undefined)).toBeNull();
    expect(editorialHour("")).toBeNull();
    expect(editorialHour("não-é-data")).toBeNull();
    expect(editorialHourIso(null)).toBeNull();
  });

  it("é função pura: não altera a data original recebida", () => {
    const base = new Date("2026-11-18T10:00:00.000Z");
    const snapshot = base.getTime();
    editorialHour(base);
    expect(base.getTime()).toBe(snapshot);
  });
});

describe("lib/admin-bridge/roles — mapeamento ID → Portal (decisão 5)", () => {
  it("mapeia os 5 papéis administrativos do ID", () => {
    expect(mapIdRoleToPortal("admin")).toBe("administrador");
    expect(mapIdRoleToPortal("superadmin")).toBe("administrador");
    expect(mapIdRoleToPortal("editor")).toBe("editor");
    expect(mapIdRoleToPortal("redator")).toBe("reporter");
    expect(mapIdRoleToPortal("publicador")).toBe("editor_chefe");
    expect(Object.values(ID_ROLE_TO_PORTAL).sort()).toEqual([
      "administrador",
      "administrador",
      "editor",
      "editor_chefe",
      "reporter",
    ]);
  });

  it("rejeita papéis fora do conjunto administrativo", () => {
    expect(isIdAdminRole("user")).toBe(false);
    expect(isIdAdminRole("")).toBe(false);
    expect(isIdAdminRole(null)).toBe(false);
    expect(mapIdRoleToPortal("user")).toBeNull();
    expect(mapIdRoleToPortal(undefined)).toBeNull();
  });
});

describe("lib/admin-bridge/fidelity — portão §11 do manual oficial", () => {
  it("bloqueia quando a data original está ausente", () => {
    const result = fidelityGateForPublish(null, null);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("data original ausente");
  });

  it("aceita data confirmada pelo operador quando a atual está ausente", () => {
    const result = fidelityGateForPublish(null, "2026-11-17T14:00:00Z");
    expect(result.ok).toBe(true);
    expect(result.date?.toISOString()).toBe("2026-11-17T14:00:00.000Z");
  });

  it("usa a data persistida quando não há confirmação nova", () => {
    const result = fidelityGateForPublish(new Date("2026-11-17T14:00:00Z"), null);
    expect(result.ok).toBe(true);
  });

  it("a confirmação do operador prevalece sobre a persistida", () => {
    const result = fidelityGateForPublish(
      new Date("2026-11-10T14:00:00Z"),
      "2026-11-17T14:00:00Z"
    );
    expect(result.ok).toBe(true);
    expect(result.date?.toISOString()).toBe("2026-11-17T14:00:00.000Z");
  });

  it("bloqueia data incoerente (inválida ou no futuro)", () => {
    expect(fidelityGateForPublish("lixo", null).ok).toBe(false);
    expect(validateOriginalDate("lixo").incoherent).toBe(true);
    const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    expect(fidelityGateForPublish(future, null).ok).toBe(false);
    expect(fidelityGateForPublish(future, null).message).toContain("incoerente");
  });
});

describe("lib/admin-bridge/auth — ator assinado (HMAC)", () => {
  const SECRET = "fasec-local-test-key-024";
  const now = new Date("2026-11-18T12:00:00.000Z");
  const previousKey = process.env.CONEXAO_ID_SERVICE_KEY;

  beforeAll(() => {
    process.env.CONEXAO_ID_SERVICE_KEY = SECRET;
  });

  afterAll(() => {
    if (previousKey === undefined) delete process.env.CONEXAO_ID_SERVICE_KEY;
    else process.env.CONEXAO_ID_SERVICE_KEY = previousKey;
  });

  function signActor(
    actor: { u: string; e: string; r: string; t: string },
    secret: string = SECRET
  ) {
    const header = Buffer.from(JSON.stringify(actor), "utf8").toString("base64url");
    const signature = createHmac("sha256", secret).update(header).digest("hex");
    return { header, signature };
  }

  const validActor = {
    u: "id-user-1",
    e: "admin.fasec@teste.com",
    r: "admin",
    t: now.toISOString(),
  };

  it("aceita ator válido dentro da janela de 5 minutos", () => {
    const { header, signature } = signActor(validActor);
    const result = verifyAdminActor(SECRET, header, signature, now);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.actor.portalRole).toBe("administrador");
      expect(result.actor.email).toBe("admin.fasec@teste.com");
    }
  });

  it("recusa chave de serviço inválida (401)", () => {
    const { header, signature } = signActor(validActor);
    const result = verifyAdminActor("chave-errada", header, signature, now);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(401);
  });

  it("recusa assinatura forjada com chave errada (401)", () => {
    const { header } = signActor(validActor);
    const forged = createHmac("sha256", "outra-chave").update(header).digest("hex");
    const result = verifyAdminActor(SECRET, header, forged, now);
    expect(result.ok).toBe(false);
  });

  it("recusa ator adulterado após a assinatura (401)", () => {
    const { header, signature } = signActor(validActor);
    const tamperedPayload = Buffer.from(
      JSON.stringify({ ...validActor, r: "admin" }).replace("admin.fasec", "evil@x.com"),
      "utf8"
    ).toString("base64url");
    const result = verifyAdminActor(SECRET, tamperedPayload, signature, now);
    expect(result.ok).toBe(false);
  });

  it("recusa assinatura expirada fora da janela (401)", () => {
    const stale = { ...validActor, t: "2026-11-18T11:54:00.000Z" }; // 6 min antes
    const { header, signature } = signActor(stale);
    const result = verifyAdminActor(SECRET, header, signature, now);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("assinatura expirada");
  });

  it("assinatura válida com papel não administrativo → 403", () => {
    const { header, signature } = signActor({ ...validActor, r: "user" });
    const result = verifyAdminActor(SECRET, header, signature, now);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(403);
      expect(result.error).toBe("Permissão insuficiente.");
    }
  });

  it("falha fechada: sem segredo configurado → 503", () => {
    delete process.env.CONEXAO_ID_SERVICE_KEY;
    try {
      const { header, signature } = signActor(validActor);
      const result = verifyAdminActor(SECRET, header, signature, now);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.status).toBe(503);
    } finally {
      process.env.CONEXAO_ID_SERVICE_KEY = SECRET;
    }
  });

  it("recusa ator malformado (401)", () => {
    const result = verifyAdminActor(SECRET, "não-base64", "sig", now);
    expect(result.ok).toBe(false);
  });
});
