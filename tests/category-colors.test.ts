import { describe, expect, it } from "vitest";
import { categoryColorOf } from "@/lib/editorial/category-colors";

const PALETTE: Record<string, string> = {
  "Segurança Pública": "#7F1D1D",
  "Saúde": "#0E7490",
  "Projetos Sociais": "#166534",
  "Educação": "#1D4ED8",
  "ENEM": "#1D4ED8",
  "Internacional": "#1E3A8A",
  "Tecnologia": "#6D28D9",
  "Esportes": "#15803D",
  "Geral": "#334155",
};

describe("lib/editorial/category-colors (PRT 024 F1)", () => {
  it("aplica a paleta homologada a cada editoria", () => {
    for (const [name, hex] of Object.entries(PALETTE)) {
      expect(categoryColorOf(name)?.background).toBe(hex);
    }
  });

  it("todas as cores usam texto branco (contraste AA)", () => {
    for (const name of Object.keys(PALETTE)) {
      expect(categoryColorOf(name)?.foreground).toBe("#FFFFFF");
    }
  });

  it("não diferencia maiúsculas/minúsculas nem espaços nas bordas", () => {
    expect(categoryColorOf("  saúde ")?.background).toBe("#0E7490");
    expect(categoryColorOf("TECNOLOGIA")?.background).toBe("#6D28D9");
    expect(categoryColorOf("seguranca publica")?.background).toBe("#7F1D1D");
  });

  it("categoria fora da paleta retorna null (nenhuma cor inventada)", () => {
    expect(categoryColorOf("Economia")).toBeNull();
    expect(categoryColorOf("Agenda Cultural")).toBeNull();
    expect(categoryColorOf(null)).toBeNull();
    expect(categoryColorOf(undefined)).toBeNull();
    expect(categoryColorOf("")).toBeNull();
  });

  it("registra a fonte da homologação em cada cor", () => {
    for (const name of Object.keys(PALETTE)) {
      expect(categoryColorOf(name)?.source).toContain("PRT 024");
    }
  });
});
