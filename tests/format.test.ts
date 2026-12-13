import { describe, expect, it } from "vitest";
import {
  formatDatePtBR,
  formatDateTimePtBR,
  formatLongDatePtBR,
  formatNumberPtBR,
  formatTimePtBR,
} from "@/lib/format";

describe("lib/format (pt-BR, fuso America/Sao_Paulo)", () => {
  it("formata data completa com mês por extenso", () => {
    expect(formatDatePtBR("2026-09-16T12:00:00-03:00")).toBe(
      "16 de setembro de 2026"
    );
  });

  it("formata data longa com dia da semana", () => {
    // 16/09/2026 é uma quarta-feira
    expect(formatLongDatePtBR("2026-09-16T12:00:00-03:00")).toBe(
      "Quarta-feira, 16 de setembro de 2026"
    );
  });

  it("formata horário no fuso de São Paulo", () => {
    // 12:00 UTC = 09:00 em São Paulo
    expect(formatTimePtBR("2026-09-16T12:00:00Z")).toBe("09:00");
  });

  it("formata data e hora juntas", () => {
    expect(formatDateTimePtBR("2026-09-16T14:32:00-03:00")).toBe(
      "16/09/2026 às 14:32"
    );
  });

  it("formata números com separador de milhar", () => {
    expect(formatNumberPtBR(1234567)).toBe("1.234.567");
  });
});
