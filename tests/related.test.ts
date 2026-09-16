import { describe, expect, it } from "vitest";
import { scoreRelated } from "@/lib/data/article";
import type { RelatedCandidate, RelatedSource } from "@/lib/data/article";

function source(partial: Partial<RelatedSource> = {}): RelatedSource {
  return {
    citySlug: "cotia",
    categorySlug: "mobilidade",
    topicSlug: "chuvas-em-cotia",
    tagNames: ["chuva", "raposo-tavares"],
    ...partial,
  };
}

function candidate(partial: Partial<RelatedCandidate> = {}): RelatedCandidate {
  return {
    citySlug: null,
    categorySlug: null,
    topicSlug: null,
    tagNames: [],
    ...partial,
  };
}

describe("lib/data/article — scoreRelated (seção 21)", () => {
  it("mesma cidade + mesma categoria pontuam mais que só categoria", () => {
    const sameCityAndCategory = scoreRelated(
      source(),
      candidate({ citySlug: "cotia", categorySlug: "mobilidade" })
    );
    const sameCategoryOnly = scoreRelated(
      source(),
      candidate({ categorySlug: "mobilidade" })
    );
    expect(sameCityAndCategory).toBe(7); // 4 cidade + 3 categoria
    expect(sameCategoryOnly).toBe(3);
    expect(sameCityAndCategory).toBeGreaterThan(sameCategoryOnly);
  });

  it("candidato sem relação pontua zero", () => {
    expect(scoreRelated(source(), candidate({ citySlug: "osasco" }))).toBe(0);
  });

  it("tags em comum somam até 3 pontos", () => {
    const twoTags = scoreRelated(
      source(),
      candidate({ tagNames: ["chuva", "raposo-tavares", "extra"] })
    );
    const manyTags = scoreRelated(
      source({ tagNames: ["a", "b", "c", "d", "e"] }),
      candidate({ tagNames: ["a", "b", "c", "d", "e"] })
    );
    expect(twoTags).toBe(2);
    expect(manyTags).toBe(3); // teto em 3
  });

  it("mesmo tema pontua 2 (linha do tempo do assunto)", () => {
    expect(
      scoreRelated(source(), candidate({ topicSlug: "chuvas-em-cotia" }))
    ).toBe(2);
  });

  it("cidade nula na origem não pontua cidade", () => {
    const result = scoreRelated(
      source({ citySlug: null }),
      candidate({ citySlug: "cotia" })
    );
    expect(result).toBe(0);
  });
});
