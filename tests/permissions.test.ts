import { describe, expect, it } from "vitest";
import { can, canTransition } from "@/lib/auth/permissions";

describe("lib/auth/permissions — RBAC da Redação (seção 62)", () => {
  it("repórter cria e edita, mas não publica", () => {
    expect(can("reporter", "criar")).toBe(true);
    expect(can("reporter", "editar")).toBe(true);
    expect(can("reporter", "publicar")).toBe(false);
    expect(can("reporter", "aprovar")).toBe(false);
  });

  it("editor aprova, mas não publica", () => {
    expect(can("editor", "aprovar")).toBe(true);
    expect(can("editor", "editar_qualquer")).toBe(true);
    expect(can("editor", "publicar")).toBe(false);
    expect(can("editor", "atualizar")).toBe(true);
  });

  it("editor-chefe publica, agenda e arquiva", () => {
    expect(can("editor_chefe", "publicar")).toBe(true);
    expect(can("editor_chefe", "agendar")).toBe(true);
    expect(can("editor_chefe", "arquivar")).toBe(true);
    expect(can("editor_chefe", "aprovar")).toBe(true);
  });

  it("administrador pode tudo; analista e comercial não editam", () => {
    expect(can("administrador", "publicar")).toBe(true);
    expect(can("analista", "criar")).toBe(false);
    expect(can("comercial", "editar")).toBe(false);
    expect(can("social_media", "criar")).toBe(false);
  });

  it("colaborador cria rascunhos mas não aprova", () => {
    expect(can("colaborador", "criar")).toBe(true);
    expect(can("colaborador", "enviar_revisao")).toBe(true);
    expect(can("colaborador", "aprovar")).toBe(false);
  });

  describe("canTransition — workflow editorial (seção 34)", () => {
    it("repórter envia rascunho para revisão", () => {
      const result = canTransition("reporter", "rascunho", "enviar_revisao");
      expect(result).toEqual({ allowed: true, nextStatus: "em_revisao" });
    });

    it("repórter não pode publicar", () => {
      const result = canTransition("reporter", "aprovada", "publicar");
      expect(result.allowed).toBe(false);
    });

    it("editor aprova matéria em revisão", () => {
      const result = canTransition("editor", "em_revisao", "aprovar");
      expect(result).toEqual({ allowed: true, nextStatus: "aprovada" });
    });

    it("editor-chefe publica matéria aprovada", () => {
      const result = canTransition("editor_chefe", "aprovada", "publicar");
      expect(result).toEqual({ allowed: true, nextStatus: "publicada" });
    });

    it("publicar não é válido a partir de em_revisao", () => {
      const result = canTransition("editor_chefe", "em_revisao", "publicar");
      expect(result.allowed).toBe(false);
    });

    it("atualizar só vale para publicada/atualizada", () => {
      expect(canTransition("editor", "publicada", "atualizar").allowed).toBe(true);
      expect(canTransition("editor", "rascunho", "atualizar").allowed).toBe(false);
    });

    it("arquivar é permitido para editor-chefe a partir de publicada", () => {
      const result = canTransition("editor_chefe", "publicada", "arquivar");
      expect(result).toEqual({ allowed: true, nextStatus: "arquivada" });
    });

    it("desarquivar volta para rascunho", () => {
      const result = canTransition("editor", "arquivada", "desarquivar");
      expect(result).toEqual({ allowed: true, nextStatus: "rascunho" });
    });
  });
});
