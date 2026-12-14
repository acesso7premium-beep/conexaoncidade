import { describe, expect, it } from "vitest";
import {
  DEFAULT_HOLD_TTL_MINUTES,
  expiredHoldIds,
  holdExpired,
  holdOccupiesCapacity,
  resolveHoldTtlMinutes,
} from "@/lib/comercial/expiry";
import { buildCalendar, computeAvailability } from "@/lib/comercial/capacity";
import {
  packageInValidity,
  packageIsAvailable,
  resolvePackagePrice,
  type PackageRow,
} from "@/lib/comercial/packages";
import {
  canTransitionProposal,
  proposalExpired,
  PROPOSAL_ACTION_MAP,
} from "@/lib/comercial/proposals";
import { validateUpload, opaqueFilename, MAX_UPLOAD_BYTES } from "@/lib/comercial/upload-validation";
import { canPanel, belongsToOrganization, panelEnabled } from "@/lib/comercial/panel";
import {
  aggregateBySlot,
  ctr,
  dedupEvents,
  escapeCsvCell,
  filterByTerritory,
  filterByWindow,
  isValidClick,
  isValidImpression,
  toCsv,
  type AdEventRow,
} from "@/lib/metrics/service";
import {
  createTestOrder,
  financeEnabled,
  processTestWebhook,
  type FinanceConfig,
} from "@/lib/comercial/finance-adapter";

const now = new Date("2026-12-14T15:00:00-03:00");
const OFF: FinanceConfig = { mode: "off" };
const SBX: FinanceConfig = { mode: "sandbox" };

describe("C03 — expiração de HOLD", () => {
  it("identifica HOLD vencido e ignora outros estados", () => {
    const rows = [
      { id: "a", status: "HOLD", holdExpiresAt: new Date("2026-12-14T14:59:00-03:00") },
      { id: "b", status: "HOLD", holdExpiresAt: new Date("2026-12-14T15:01:00-03:00") },
      { id: "c", status: "CONFIRMADA", holdExpiresAt: new Date("2026-12-14T14:00:00-03:00") },
      { id: "d", status: "HOLD", holdExpiresAt: null },
    ];
    expect(expiredHoldIds(rows, now)).toEqual(["a"]);
    expect(holdOccupiesCapacity(rows[0], now)).toBe(false);
    expect(holdOccupiesCapacity(rows[1], now)).toBe(true);
  });
  it("TTL: configuração inválida cai no padrão do sistema", () => {
    expect(resolveHoldTtlMinutes(45)).toBe(45);
    expect(resolveHoldTtlMinutes(null)).toBe(DEFAULT_HOLD_TTL_MINUTES);
    expect(resolveHoldTtlMinutes(0)).toBe(DEFAULT_HOLD_TTL_MINUTES);
  });
});

describe("C02 — calendário e capacidade", () => {
  const slot = { id: "s1", number: 1, status: "ativa" };
  const config = { slotId: "s1", capacity: 2, exclusivity: false };
  const mk = (start: string, end: string, status: string, hold: string | null = null) => ({
    slotId: "s1",
    status,
    periodStart: new Date(start),
    periodEnd: new Date(end),
    holdExpiresAt: hold ? new Date(hold) : null,
  });

  it("capacidade: CONFIRMADA ocupa; HOLD vigente ocupa; expirado não", () => {
    const r = computeAvailability({
      slot, config,
      reservations: [
        mk("2026-12-14T10:00-03:00", "2026-12-14T12:00-03:00", "CONFIRMADA"),
        mk("2026-12-14T10:00-03:00", "2026-12-14T12:00-03:00", "HOLD", "2026-12-14T16:00-03:00"),
        mk("2026-12-14T10:00-03:00", "2026-12-14T12:00-03:00", "HOLD", "2026-12-14T14:00-03:00"),
        mk("2026-12-14T10:00-03:00", "2026-12-14T12:00-03:00", "SOLICITADA"),
      ],
      start: new Date("2026-12-14T11:00-03:00"),
      end: new Date("2026-12-14T13:00-03:00"),
      now,
    });
    expect(r.booked).toBe(2); // CONFIRMADA + HOLD vigente
    expect(r.available).toBe(0);
  });

  it("capacidade NULL = indisponível (nunca 0 inventado); slot inativo não comercializa", () => {
    const semConfig = computeAvailability({
      slot, config: null,
      reservations: [],
      start: new Date("2026-12-14T11:00-03:00"), end: new Date("2026-12-14T13:00-03:00"), now,
    });
    expect(semConfig.available).toBeNull();
    const inativo = computeAvailability({
      slot: { ...slot, status: "inativa" }, config,
      reservations: [],
      start: new Date("2026-12-14T11:00-03:00"), end: new Date("2026-12-14T13:00-03:00"), now,
    });
    expect(inativo.inactive).toBe(true);
    expect(inativo.available).toBeNull();
  });

  it("períodos adjacentes não contam (janela semi-aberta)", () => {
    const r = computeAvailability({
      slot, config,
      reservations: [mk("2026-12-14T13:00-03:00", "2026-12-14T15:00-03:00", "CONFIRMADA")],
      start: new Date("2026-12-14T11:00-03:00"),
      end: new Date("2026-12-14T13:00-03:00"),
      now,
    });
    expect(r.booked).toBe(0);
  });

  it("buildCalendar agrega por faixa", () => {
    const cal = buildCalendar(slot, config, [], [
      { start: new Date("2026-12-15T00:00-03:00"), end: new Date("2026-12-16T00:00-03:00") },
      { start: new Date("2026-12-16T00:00-03:00"), end: new Date("2026-12-17T00:00-03:00") },
    ], now);
    expect(cal.map((c) => c.available)).toEqual([2, 2]);
  });
});

describe("C04 — pacotes", () => {
  const pkg: PackageRow = {
    code: "PKG-1", name: "Teste", active: true,
    items: [
      { slotCode: "AD-HOME-01", slotNumber: 11, periodDays: 30 },
      { slotCode: "AD-MATERIA-01", slotNumber: 1, periodDays: 30 },
    ],
    discountCents: 1000, validFrom: null, validTo: null,
  };

  it("componente indisponível impede o pacote", () => {
    expect(packageIsAvailable(pkg, [
      { slotCode: "AD-HOME-01", available: true },
      { slotCode: "AD-MATERIA-01", available: false },
    ], now)).toBe(false);
    expect(packageIsAvailable(pkg, [
      { slotCode: "AD-HOME-01", available: true },
      { slotCode: "AD-MATERIA-01", available: true },
    ], now)).toBe(true);
  });

  it("inativo ou fora de vigência nunca disponível", () => {
    expect(packageIsAvailable({ ...pkg, active: false }, [
      { slotCode: "AD-HOME-01", available: true },
      { slotCode: "AD-MATERIA-01", available: true },
    ], now)).toBe(false);
    expect(packageInValidity({ ...pkg, validFrom: new Date("2026-12-15T00:00-03:00") }, now)).toBe(false);
    expect(packageInValidity({ ...pkg, validTo: new Date("2026-12-14T14:00-03:00") }, now)).toBe(false);
  });

  it("preço: item sem preço → null (sob consulta); desconto aplicado quando configurado", () => {
    const prices = new Map([
      ["AD-HOME-01", [{ slotId: "x", territorySlug: null, priceCents: 50000, validFrom: new Date("2026-01-01T00:00:00-03:00"), validTo: null }]],
      ["AD-MATERIA-01", [{ slotId: "y", territorySlug: null, priceCents: 20000, validFrom: new Date("2026-01-01T00:00:00-03:00"), validTo: null }]],
    ]);
    expect(resolvePackagePrice(pkg, prices, null, now)).toBe(69000);
    expect(resolvePackagePrice(pkg, new Map(), null, now)).toBeNull();
    expect(resolvePackagePrice({ ...pkg, discountCents: null }, prices, null, now)).toBe(70000);
  });
});

describe("C05 — propostas", () => {
  it("máquina de estados: aceite só após enviado; terminais não transitam", () => {
    expect(canTransitionProposal("solicitado", "em_analise")).toBe(true);
    expect(canTransitionProposal("solicitado", "aceito")).toBe(false);
    expect(canTransitionProposal("enviado", "aceito")).toBe(true);
    expect(canTransitionProposal("aceito", "recusado")).toBe(false);
    expect(PROPOSAL_ACTION_MAP["aceitar"]).toBe("aceito");
  });
  it("expiração por validade", () => {
    expect(proposalExpired({ status: "enviado", validUntil: new Date("2026-12-14T14:59:00-03:00") }, now)).toBe(true);
    expect(proposalExpired({ status: "enviado", validUntil: null }, now)).toBe(false);
  });
});

describe("D04 — upload", () => {
  it("extensão/MIME/tamanho/dimensões", () => {
    expect(validateUpload({ filename: "peca.png", mime: "image/png", sizeBytes: 1000 })).toMatchObject({ ok: true });
    expect(validateUpload({ filename: "peca.exe", mime: "image/png", sizeBytes: 1000 }).ok).toBe(false);
    expect(validateUpload({ filename: "peca.html", mime: "text/html", sizeBytes: 1000 }).ok).toBe(false);
    expect(validateUpload({ filename: "peca.png", mime: "image/png", sizeBytes: MAX_UPLOAD_BYTES + 1 }).ok).toBe(false);
    expect(validateUpload({
      filename: "peca.png", mime: "image/png", sizeBytes: 1000,
      width: 100, height: 50, allowedDimensions: [{ width: 320, height: 50 }],
    }).ok).toBe(false);
    expect(validateUpload({
      filename: "peca.png", mime: "image/png", sizeBytes: 1000,
      width: 320, height: 50, allowedDimensions: [{ width: 320, height: 50 }],
    }).ok).toBe(true);
  });
  it("nome opaco por hash", () => {
    expect(opaqueFilename("logo do cliente.PNG", "abc123")).toBe("abc123.png");
  });
});

describe("D02 — RBAC do painel", () => {
  it("matriz de papéis", () => {
    expect(canPanel("leitor", "ver_campanhas")).toBe(true);
    expect(canPanel("leitor", "criar_campanha")).toBe(false);
    expect(canPanel("proprietario", "revogar_membro")).toBe(true);
    expect(canPanel("gestor", "revogar_membro")).toBe(false);
    expect(canPanel("editor", "aprovar_preview")).toBe(false);
  });
  it("flag desativada por padrão até G3", () => {
    expect(panelEnabled(undefined)).toBe(false);
    expect(panelEnabled("off")).toBe(false);
    expect(panelEnabled("approved")).toBe(true);
  });
  it("isolamento por organização (IDOR)", () => {
    expect(belongsToOrganization("org-a", "org-a")).toBe(true);
    expect(belongsToOrganization("org-b", "org-a")).toBe(false);
    expect(belongsToOrganization(null, "org-a")).toBe(false);
  });
});

describe("E04/E05 — métricas", () => {
  const base: AdEventRow = {
    id: "e", kind: "impressao", slotCode: "AD-HOME-01", campaignId: "c1",
    territorySlug: "cotia", trafficClass: "humano", idempotencyKey: "k",
    occurredAt: now, isPreview: false,
  };
  it("preview/bot/teste nunca contam", () => {
    expect(isValidImpression(base)).toBe(true);
    expect(isValidImpression({ ...base, isPreview: true })).toBe(false);
    expect(isValidImpression({ ...base, trafficClass: "bot" })).toBe(false);
    expect(isValidClick({ ...base, kind: "clique", trafficClass: "teste" })).toBe(false);
  });
  it("dedup por chave na janela", () => {
    const events = [base, { ...base, id: "e2" }, { ...base, id: "e3", occurredAt: new Date(now.getTime() + 60_000) }];
    const ded = dedupEvents(events, 30_000, now);
    expect(ded.length).toBe(1);
  });
  it("CTR: denominador zero = null (nunca 0 falso)", () => {
    expect(ctr(0, 0)).toBeNull();
    expect(ctr(2, 100)).toBe(2);
  });
  it("agregação por slot + filtros", () => {
    const events = [
      base,
      { ...base, id: "c", kind: "clique" as const },
      { ...base, id: "x", slotCode: "AD-MATERIA-01", kind: "clique" as const },
      { ...base, id: "y", slotCode: "AD-HOME-02", territorySlug: "osasco" },
    ];
    const agg = aggregateBySlot(events);
    expect(agg.find((a) => a.slotCode === "AD-HOME-01")).toMatchObject({ impressions: 1, clicks: 1, ctr: 100 });
    expect(agg.find((a) => a.slotCode === "AD-MATERIA-01")).toMatchObject({ impressions: 0, clicks: 1, ctr: null });
    expect(filterByTerritory(events, "cotia").length).toBe(3);
    expect(filterByWindow(events, { start: new Date(now.getTime() - 1000), end: new Date(now.getTime() + 1000) }).length).toBe(4);
  });
  it("CSV: injeção de fórmula neutralizada", () => {
    expect(escapeCsvCell("=HYPERLINK(\"http://evil\")")).toBe("'=HYPERLINK(\"http://evil\")");
    expect(escapeCsvCell("+soma")).toBe("'+soma");
    expect(escapeCsvCell("normal")).toBe("normal");
    const csv = toCsv([{ nome: "=cmd", total: 100 }]);
    expect(csv).toBe("nome,total\n'=cmd,100\n");
  });
});

describe("F01–F03 — Finance sandbox", () => {
  it("desativado por padrão: nenhuma operação", () => {
    expect(financeEnabled(OFF)).toBe(false);
    expect(() => createTestOrder({ proposalId: "p1", label: "SANDBOX-teste", totalCents: 100 }, OFF))
      .toThrow("FINANCE_DESATIVADO");
  });
  it("sandbox: pedido de teste rotulado; rótulo obrigatório", () => {
    const order = createTestOrder({ proposalId: "p1", label: "SANDBOX-teste", totalCents: 100 }, SBX);
    expect(order.id.startsWith("SANDBOX-")).toBe(true);
    expect(order.status).toBe("PEDIDO_TESTE");
    expect(() => createTestOrder({ proposalId: "p2", label: "sem rotulo", totalCents: null }, SBX))
      .toThrow("FINANCE_ROTULO");
  });
  it("conciliação: replay duplicado e fora de ordem recusados", () => {
    const state = { lastSequence: new Map<string, number>(), seenKeys: new Set<string>() };
    expect(processTestWebhook({ idempotencyKey: "k1", orderId: "o1", type: "aprovado", sequence: 1 }, state, SBX)).toMatchObject({ accepted: true });
    expect(processTestWebhook({ idempotencyKey: "k1", orderId: "o1", type: "aprovado", sequence: 1 }, state, SBX)).toMatchObject({ accepted: false, reason: "duplicado" });
    expect(processTestWebhook({ idempotencyKey: "k2", orderId: "o1", type: "parcial", sequence: 5 }, state, SBX)).toMatchObject({ accepted: false, reason: "fora_de_ordem" });
    expect(processTestWebhook({ idempotencyKey: "k3", orderId: "o1", type: "parcial", sequence: 2 }, state, SBX)).toMatchObject({ accepted: true });
  });
});
