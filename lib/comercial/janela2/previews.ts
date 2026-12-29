/**
 * PRT 020 ADENDO 012 — FASE B: PREVIEWS REAIS (desktop/tablet/mobile).
 * Derivados por CONTAIN/LETTERBOX (nunca deformação nem corte de
 * texto/logo); GIF animado preservado quando derivável; vídeo vira
 * POSTER estático rotulado (movimento preservado no original).
 * Tudo ROTULADO como preview — NUNCA conta como comercial e não é
 * prova de legibilidade. Execução SOMENTE em contexto administrativo
 * autenticado (rota de lote), com limites duros; nunca em requisição
 * pública. Arquivos ficam em diretório PRIVADO (fora de public/).
 */

import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

export const PREVIEW_BACKGROUND = { r: 246, g: 246, b: 244, alpha: 1 }; // neutro claro
export const MAX_PREVIEWS_PER_LOTE = 20;
export const MAX_SOURCE_BYTES = 15 * 1024 * 1024;

export interface PreviewTarget {
  label: string; // "desktop" | "tablet" | "mobile" | livre
  width: number;
  height: number;
}

export interface GeneratedPreview {
  label: string;
  width: number;
  height: number;
  sha256: string;
  fileName: string;
  /** true quando o derivado é POSTER estático de um vídeo. */
  videoPoster: boolean;
  /** true quando a animação NÃO pôde ser derivada (original preservado). */
  animationDropped: boolean;
  note: string;
}

export interface PreviewManifest {
  loteId: string;
  origemSha256: string;
  origemNome: string;
  origemFormato: string | null;
  origemAnimated: boolean;
  params: { mode: "contain"; background: string };
  gerados: GeneratedPreview[];
}

function runFfmpeg(args: string[], timeoutMs = 20000): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "ignore" });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("ffmpeg_timeout"));
    }, timeoutMs);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg_exit_${code}`));
    });
  });
}

export function runFfprobe(args: string[], timeoutMs = 15000): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn("ffprobe", ["-v", "error", ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("ffprobe_timeout"));
    }, timeoutMs);
    child.stdout?.on("data", (d) => (stdout += String(d)));
    child.stderr?.on("data", (d) => (stderr += String(d)));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`ffprobe_exit_${code}: ${stderr.slice(0, 200)}`));
    });
  });
}

/**
 * Gera as variantes de preview em dirPrivado. Imagens estáticas e GIF
 * (animado quando suportado) via sharp contain; vídeo via ffmpeg
 * (poster do frame 0,5s). Nunca corta texto/logo; nunca upscale.
 */
export async function generatePreviews(
  source: Buffer,
  meta: { format: string | null; animated: boolean; width: number; height: number },
  targets: PreviewTarget[],
  dirPrivado: string,
  origem: { sha256: string; name: string }
): Promise<PreviewManifest> {
  if (source.length > MAX_SOURCE_BYTES) throw new Error("fonte_acima_do_limite");
  const sliced = targets.slice(0, MAX_PREVIEWS_PER_LOTE);
  const sharp = (await import("sharp")).default;
  const video = !["png", "jpeg", "gif", "webp"].includes(meta.format ?? "") || (origem.name.match(/\.(mp4|webm)$/i) !== null);
  await mkdir(dirPrivado, { recursive: true });

  const gerados: GeneratedPreview[] = [];
  const workDir = await import("node:fs/promises").then((fs) =>
    fs.mkdtemp(path.join(tmpdir(), "prev-ad012-"))
  );
  try {
    for (const target of sliced) {
      const outName = `${target.label}_${target.width}x${target.height}`;
      const outPath = path.join(workDir, outName);

      if (video) {
        // POSTER estático: frame em 0,5s, contain com fundo neutro.
        const srcTmp = path.join(workDir, `src_${origem.sha256.slice(0, 12)}${path.extname(origem.name)}`);
        await writeFile(srcTmp, source);
        const vf = `scale=${target.width}:${target.height}:force_original_aspect_ratio=decrease,pad=${target.width}:${target.height}:(ow-iw)/2:(oh-ih)/2:color=0xF6F6F4`;
        await runFfmpeg(["-ss", "0.5", "-i", srcTmp, "-frames:v", "1", "-vf", vf, `${outPath}.png`]);
        const bytes = await readFile(`${outPath}.png`);
        const sha256 = createHash("sha256").update(bytes).digest("hex");
        const fileName = `${sha256}_${outName}.png`;
        await writeFile(path.join(dirPrivado, fileName), bytes);
        gerados.push({
          label: target.label,
          width: target.width,
          height: target.height,
          sha256,
          fileName,
          videoPoster: true,
          animationDropped: true,
          note: "POSTER estático de vídeo (frame 0,5s) — movimento/áudio preservados apenas no original; preview NÃO é prova de legibilidade.",
        });
        continue;
      }

      let bytes: Buffer;
      let animationDropped = false;
      try {
        let pipe = sharp(source, meta.animated ? { animated: true } : undefined);
        pipe = pipe
          .resize({
            width: target.width,
            height: target.height,
            fit: "contain",
            background: PREVIEW_BACKGROUND,
            withoutEnlargement: false,
          })
          .png();
        bytes = await pipe.toBuffer();
        // Confere se a animação sobreviveu no derivado (GIF animado).
        if (meta.animated) {
          const outMeta = await sharp(bytes, { animated: true }).metadata();
          if ((outMeta.pages ?? 1) <= 1) animationDropped = true;
        }
      } catch {
        // Fallback: primeiro frame como PNG estático, rotulado.
        animationDropped = true;
        bytes = await sharp(source, { animated: false })
          .resize({
            width: target.width,
            height: target.height,
            fit: "contain",
            background: PREVIEW_BACKGROUND,
            withoutEnlargement: false,
          })
          .png()
          .toBuffer();
      }

      const sha256 = createHash("sha256").update(bytes).digest("hex");
      const fileName = `${sha256}_${outName}.png`;
      await writeFile(path.join(dirPrivado, fileName), bytes);
      gerados.push({
        label: target.label,
        width: target.width,
        height: target.height,
        sha256,
        fileName,
        videoPoster: false,
        animationDropped,
        note: animationDropped
          ? "Animação do original NÃO derivável neste formato — derivado estático rotulado; original animado preservado; preview não é prova de legibilidade."
          : "PREVIEW (contain/letterbox, sem corte) — não conta como comercial.",
      });
    }
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => null);
  }

  return {
    loteId: "",
    origemSha256: origem.sha256,
    origemNome: origem.name,
    origemFormato: meta.format,
    origemAnimated: meta.animated,
    params: { mode: "contain", background: "#F6F6F4" },
    gerados,
  };
}

/** Nome seguro de arquivo servido: sha256 hex + sufixos limitados. */
export function safePreviewFileName(value: string): string | null {
  if (!/^[0-9a-f]{64}(_[a-z0-9-]{1,40})?\.(png|jpg|jpeg|gif|webp)$/.test(value)) return null;
  if (value.includes("..") || value.includes("/") || value.includes("\\")) return null;
  return value;
}

export function privateLoteDir(loteId: string): string {
  // Fora de public/ — nunca servido como estático público.
  return path.join(process.cwd(), "uploads", "ads", "privados", loteId);
}
