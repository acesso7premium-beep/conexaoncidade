import { describe, expect, it, vi } from "vitest";
import {
  INDEXNOW_BATCH_LIMIT,
  INDEXNOW_ENDPOINT,
  indexnowPayload,
  urlRevision,
} from "@/lib/indexnow/client";

describe("PRT 012 — IndexNow (funções puras)", () => {
  it("payload segue o protocolo (host, chave, keyLocation, lista)", () => {
    const p = indexnowPayload("portal.conexaonacidade.com.br", "chave32", "https://portal.conexaonacidade.com.br/chave32.txt", ["https://x/a", "https://x/b"]);
    expect(p).toEqual({
      host: "portal.conexaonacidade.com.br",
      key: "chave32",
      keyLocation: "https://portal.conexaonacidade.com.br/chave32.txt",
      urlList: ["https://x/a", "https://x/b"],
    });
  });

  it("lote máximo respeita limite conservador de quota", () => {
    expect(INDEXNOW_BATCH_LIMIT).toBeLessThanOrEqual(10000);
  });

  it("endpoint oficial", () => {
    expect(INDEXNOW_ENDPOINT).toBe("https://api.indexnow.org/indexnow");
  });

  it("revisão idempotente muda com a atualização e é estável sem ela", () => {
    const base = new Date("2026-12-01T00:00:00Z");
    expect(urlRevision("slug-a", base)).toBe(`slug-a:${base.getTime()}`);
    expect(urlRevision("slug-a", null)).toBe("slug-a:0");
    expect(urlRevision("slug-a", base)).toBe(urlRevision("slug-a", new Date(base.getTime())));
  });
});
