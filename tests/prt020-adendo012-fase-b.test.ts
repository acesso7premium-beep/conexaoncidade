import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  magicMime,
  mimeMismatch,
  zipBombRisk,
  zipTotalOverCap,
  ZIP_TOTAL_UNCOMPRESSED_CAP,
  dedupBySha256,
  classifyForFormat,
  buildAllocationProposal,
  rationalRatio,
  type PieceFile,
  type SlotFormatView,
} from "@/lib/comercial/janela2/ingestao";
import { generatePreviews } from "@/lib/comercial/janela2/previews";

/**
 * PRT 020 ADENDO 012 — FASE B (regras puras + previews com fixtures
 * SINTÉTICAS geradas localmente por sharp/ffmpeg; nada de produção).
 */

const ffmpegOk = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

const fmt = (slotNumber: number, device: string, width: number, height: number): SlotFormatView => ({
  slotNumber,
  slotCode: `slot-${slotNumber}`,
  slotName: `Espaço ${slotNumber}`,
  device: device as "desktop" | "tablet" | "mobile",
  width,
  height,
});

const piece = (p: Partial<PieceFile> & { name: string; width: number; height: number }): PieceFile => ({
  sha256: "a".repeat(64),
  frames: 1,
  animated: false,
  mime: "image/png",
  bytes: 1000,
  ...p,
});

describe("magicMime — MIME real por magic bytes", () => {
  it("detecta PNG/JPEG/GIF/WebP/MP4/WebM", () => {
    expect(magicMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(magicMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(magicMime(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe("image/gif");
    expect(magicMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe("image/webp");
    expect(magicMime(new Uint8Array([0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]))).toBe("video/mp4");
    expect(magicMime(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe("video/webm");
  });
  it("rejeita conteúdo desconhecido", () => {
    expect(magicMime(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toBeNull();
  });
});

describe("mimeMismatch — extensão ≠ conteúdo é FLAG, não bloqueio cego", () => {
  it("flag quando .png contém JPEG", () => {
    const r = mimeMismatch(".png", "image/jpeg");
    expect(r.mismatch).toBe(true);
    expect(r.detail).toContain("image/jpeg");
  });
  it("flag quando mime não reconhecido", () => {
    expect(mimeMismatch(".png", null).mismatch).toBe(true);
  });
  it("ok quando coincide", () => {
    expect(mimeMismatch(".png", "image/png").mismatch).toBe(false);
  });
});

describe("zip bomb — razão de compressão + totais", () => {
  it("razão > 200x com volume ≥ 1MB → bomb", () => {
    const r = zipBombRisk(5 * 1024, 2000 * 1024);
    expect(r.bomb).toBe(true);
  });
  it("razão normal → ok", () => {
    expect(zipBombRisk(1024 * 1024, 2 * 1024 * 1024).bomb).toBe(false);
  });
  it("teto total descompactado por lote", () => {
    const over = zipTotalOverCap(ZIP_TOTAL_UNCOMPRESSED_CAP - 1024, 2048);
    expect(over.over).toBe(true);
    expect(zipTotalOverCap(0, 1024).over).toBe(false);
  });
});

describe("dedupBySha256 — duplicatas listadas, mantidas uma vez", () => {
  it("agrupa por hash", () => {
    const { unique, duplicates } = dedupBySha256([
      { name: "a.png", sha256: "h1" },
      { name: "b.png", sha256: "h1" },
      { name: "c.png", sha256: "h2" },
    ]);
    expect(unique.length).toBe(2);
    expect(duplicates).toEqual([{ sha256: "h1", names: ["a.png", "b.png"] }]);
  });
});

describe("classifyForFormat — matriz de classificação com confiança/justificativa", () => {
  it("exato: 970×250 no nominal 970×250 (confiança 1.0)", () => {
    const c = classifyForFormat(piece({ name: "p.png", width: 970, height: 250 }), fmt(11, "desktop", 970, 250));
    expect(c.kind).toBe("exato");
    expect(c.confidence).toBe(1);
  });
  it("proporcional: 1940×500 = mesma razão 97:25 do 970×250 (0.95)", () => {
    const c = classifyForFormat(piece({ name: "p.png", width: 1940, height: 500 }), fmt(11, "desktop", 970, 250));
    expect(c.kind).toBe("proporcional");
    expect(c.confidence).toBe(0.95);
  });
  it("letterbox ≤10%: 2172×724 (3:1) no 320×100 (3.2:1) — 6,25%, cobre (0.65)", () => {
    const c = classifyForFormat(piece({ name: "dp04.png", width: 2172, height: 724 }), fmt(14, "mobile", 320, 100));
    expect(c.kind).toBe("letterbox");
    expect(c.confidence).toBe(0.65);
    expect(c.justification).toContain("6.25%");
  });
  it("A12-T14: 490×150 NÃO é 480×150 → incompativel_agencia (bloqueio nº 24)", () => {
    const c1 = classifyForFormat(piece({ name: "peca-490.png", width: 490, height: 150 }), fmt(24, "desktop", 480, 150));
    expect(c1.kind).toBe("incompativel_agencia");
    expect(c1.confidence).toBe(1);
    const c2 = classifyForFormat(piece({ name: "peca-480.png", width: 480, height: 150 }), fmt(24, "desktop", 490, 150));
    expect(c2.kind).toBe("incompativel_agencia");
  });
  it("crop_sob_revisao: peça MENOR com razão entre 2% e 10% (0.45)", () => {
    const c = classifyForFormat(piece({ name: "pequena.png", width: 470, height: 150 }), fmt(24, "desktop", 480, 150));
    expect(c.kind).toBe("crop_sob_revisao");
    expect(c.confidence).toBe(0.45);
  });
  it("incompativel: razão > 10%", () => {
    const c = classifyForFormat(piece({ name: "errada.png", width: 300, height: 250 }), fmt(14, "desktop", 970, 90));
    expect(c.kind).toBe("incompativel");
  });
  it("tolerância 2%: 980×250 no 970×250 → letterbox (0.8) pois cobre", () => {
    const c = classifyForFormat(piece({ name: "quase.png", width: 980, height: 250 }), fmt(11, "desktop", 970, 250));
    expect(c.kind).toBe("letterbox");
    expect(c.confidence).toBe(0.8);
  });
  it("animação anotada na justificativa", () => {
    const c = classifyForFormat(piece({ name: "anim.gif", width: 970, height: 250, frames: 4, animated: true }), fmt(11, "desktop", 970, 250));
    expect(c.kind).toBe("exato");
    expect(c.justification).toContain("Animação preservada");
  });
});

describe("buildAllocationProposal — sugestão SEM vínculo", () => {
  const formats = [fmt(11, "desktop", 970, 250), fmt(23, "desktop", 580, 400), fmt(24, "desktop", 480, 150)];
  it("melhor slot com capacidade NULL → sob consulta", () => {
    const [p] = buildAllocationProposal([piece({ name: "a.png", width: 970, height: 250 })], formats, new Map());
    expect(p.best?.slotNumber).toBe(11);
    expect(p.requiresHuman).toBe(false);
    expect(p.capacityNote).toContain("sob consulta");
  });
  it("490×150 exige humano (agência) mesmo sendo o melhor", () => {
    const [p] = buildAllocationProposal([piece({ name: "b.png", width: 490, height: 150 })], formats, new Map());
    expect(p.requiresHuman).toBe(true);
    expect(p.humanReason).toContain("G-CAMP-01");
  });
  it("peça sem formato compatível → requiresHuman com motivo", () => {
    const [p] = buildAllocationProposal([piece({ name: "c.png", width: 100, height: 900 })], formats, new Map());
    expect(p.best).toBeNull();
    expect(p.requiresHuman).toBe(true);
  });
  it("capacidade configurada aparece na nota", () => {
    const [p] = buildAllocationProposal([piece({ name: "a.png", width: 970, height: 250 })], formats, new Map([[11, 2]]));
    expect(p.capacityNote).toContain("capacidade 2");
  });
});

describe("rationalRatio — inteiros por MDC", () => {
  it("970×250 = 97:25; 2172×724 = 3:1; 320×100 = 16:5", () => {
    expect(rationalRatio(970, 250)).toEqual({ num: 97, den: 25 });
    expect(rationalRatio(2172, 724)).toEqual({ num: 3, den: 1 });
    expect(rationalRatio(320, 100)).toEqual({ num: 16, den: 5 });
  });
});

describe("generatePreviews — derivados reais contain (fixtures sintéticas locais)", () => {
  let workDir: string;
  beforeAll(() => {
    workDir = mkdtempSync(path.join(tmpdir(), "prev-fase-b-"));
  });
  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  it("PNG estático: variantes D/T/M no tamanho nominal com contain e manifesto", async () => {
    const sharp = (await import("sharp")).default;
    const src = await sharp({ create: { width: 970, height: 250, channels: 4, background: { r: 200, g: 40, b: 40, alpha: 1 } } })
      .png()
      .toBuffer();
    const outDir = path.join(workDir, "png-out");
    mkdirSync(outDir, { recursive: true });
    const manifest = await generatePreviews(
      src,
      { format: "png", animated: false, width: 970, height: 250 },
      [
        { label: "desktop", width: 970, height: 250 },
        { label: "tablet", width: 728, height: 90 },
        { label: "mobile", width: 320, height: 100 },
      ],
      outDir,
      { sha256: "b".repeat(64), name: "fixture-970x250.png" }
    );
    expect(manifest.gerados.length).toBe(3);
    for (const g of manifest.gerados) {
      expect(existsSync(path.join(outDir, g.fileName))).toBe(true);
      const meta = await sharp(path.join(outDir, g.fileName)).metadata();
      expect(meta.width).toBe(g.width);
      expect(meta.height).toBe(g.height);
      expect(g.videoPoster).toBe(false);
      expect(g.note).toContain("não conta como comercial");
    }
  });

  it("GIF animado: animação preservada OU queda rotulada (nunca silenciosa)", async () => {
    if (!ffmpegOk) return;
    const gifPath = path.join(workDir, "anim.gif");
    spawnSync(
      "ffmpeg",
      ["-y", "-f", "lavfi", "-i", "color=c=red:size=200x100:rate=10", "-f", "lavfi", "-i", "color=c=blue:size=200x100:rate=10", "-filter_complex", "[0:v][1:v]concat=n=2:v=1[out]", "-map", "[out]", "-t", "0.4", gifPath],
      { stdio: "ignore" }
    );
    const src = await import("node:fs/promises").then((fs) => fs.readFile(gifPath));
    const sharp = (await import("sharp")).default;
    const meta = await sharp(src, { animated: true }).metadata();
    const frames = meta.pages ?? 1;
    expect(frames).toBeGreaterThanOrEqual(2); // fixture realmente animada

    const outDir = path.join(workDir, "gif-out");
    mkdirSync(outDir, { recursive: true });
    const manifest = await generatePreviews(
      src,
      { format: "gif", animated: true, width: 200, height: 100 },
      [{ label: "desktop", width: 200, height: 100 }],
      outDir,
      { sha256: "c".repeat(64), name: "fixture-anim.gif" }
    );
    const g = manifest.gerados[0];
    expect(g).toBeTruthy();
    if (g.animationDropped) {
      expect(g.note).toContain("original animado preservado");
    } else {
      const outMeta = await sharp(path.join(outDir, g.fileName), { animated: true }).metadata();
      expect(outMeta.pages ?? 1).toBeGreaterThanOrEqual(2);
    }
  });

  it("Vídeo MP4: poster estático rotulado (movimento preservado no original)", async () => {
    if (!ffmpegOk) return;
    const mp4Path = path.join(workDir, "video.mp4");
    spawnSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=10:duration=1", "-c:v", "mpeg4", mp4Path], { stdio: "ignore" });
    const src = await import("node:fs/promises").then((fs) => fs.readFile(mp4Path));
    const outDir = path.join(workDir, "video-out");
    mkdirSync(outDir, { recursive: true });
    const manifest = await generatePreviews(
      src,
      { format: "mp4", animated: true, width: 320, height: 240 },
      [{ label: "desktop", width: 320, height: 240 }],
      outDir,
      { sha256: "d".repeat(64), name: "fixture-video.mp4" }
    );
    const g = manifest.gerados[0];
    expect(g.videoPoster).toBe(true);
    expect(g.note).toContain("movimento");
  });
});
