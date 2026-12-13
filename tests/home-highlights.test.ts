import { describe, expect, it } from "vitest";
import { highlightsFromLatest } from "@/lib/data/home";

/**
 * CORREÇÃO DESTAQUES — cenário controlado §10 do prompt:
 * 8 notícias publicadas A..H + publicação de X + duplicação/lista vazia.
 * (A ordenação cronológica canônica já é garantida por queryArticles —
 * COALESCE(original_published_at, published_at) DESC + created_at DESC —
 * e pelos testes existentes; aqui se prova a MONTAGEM do bloco.)
 */

type Item = { id: string; title: string };

const mk = (id: string): Item => ({ id, title: id });
const A = mk("A"), B = mk("B"), C = mk("C"), D = mk("D"),
  E = mk("E"), F = mk("F"), G = mk("G"), H = mk("H");

describe("home: destaques automáticos (últimas publicadas)", () => {
  it("MAIN=A e SECONDARY_1..5=B..F com 8 publicadas", () => {
    const r = highlightsFromLatest([A, B, C, D, E, F, G, H]);
    expect(r.main).toBe(A);
    expect(r.secondary.map((x) => x.id)).toEqual(["B", "C", "D", "E", "F", "G"]);
  });

  it("nova publicação X entra no topo e desloca as demais", () => {
    const X = mk("X");
    const r = highlightsFromLatest([X, A, B, C, D, E, F, G]);
    expect(r.main).toBe(X);
    expect(r.secondary[0]).toBe(A);
    expect(r.secondary[4]).toBe(E);
    expect(r.secondary).toHaveLength(6);
  });

  it("nenhuma notícia ocupa dois cards (unicidade por id)", () => {
    const r = highlightsFromLatest([A, B, C, D, E, F, G, H]);
    const ids = [r.main!.id, ...r.secondary.map((x) => x.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("lista vazia não quebra o bloco", () => {
    expect(highlightsFromLatest([])).toEqual({ main: null, secondary: [] });
  });

  it("menos notícias que cards não gera itens fantasma", () => {
    const r = highlightsFromLatest([A, B, C]);
    expect(r.secondary.map((x) => x.id)).toEqual(["B", "C"]);
  });
});
