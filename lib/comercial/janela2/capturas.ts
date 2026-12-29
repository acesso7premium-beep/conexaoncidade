/**
 * PRT 020 ADENDO 012 — FASE E: CAPTURAS REAIS — partes PURAS.
 * A execução com Chromium fica no script (scripts/fase-e-evidencias.ts)
 * que resolve playwright-core em runtime (cache local, R$ 0) — esta
 * lib não adiciona dependência ao app. Captura de teste NUNCA vale
 * como impressão contratual; produção/DEV sempre rotulados.
 */

export interface CaptureTarget {
  label: string; // ex.: "producao-home-desktop"
  url: string;
  viewport: { width: number; height: number };
  device: "desktop" | "tablet" | "mobile";
  /** Identifica o ambiente de forma INEQUÍVOCA no manifesto. */
  ambiente: "producao" | "dev";
  waitMs?: number;
}

export interface CaptureResult {
  target: CaptureTarget;
  sha256: string;
  bytes: number;
  fileName: string;
  status: number | null;
  capturedAt: string;
  nota: string;
}

export const CAPTURE_NOTA =
  "Captura real de página pública (GET). Rotação de anúncios pode variar entre capturas — a presença/ausência de UMA peça não prova período inteiro; captura não vale como impressão contratual.";

/** Manifesto de um conjunto de capturas (uma linha por arquivo). */
export function manifestoCapturas(results: CaptureResult[]): string {
  const header = [
    "# MANIFESTO DE CAPTURAS — PRT 020 ADENDO 012 (Fase E)",
    `# gerado: ${new Date().toISOString()} (UTC)`,
    "# cada captura: sha256, arquivo, viewport, ambiente, status HTTP, URL",
    "",
  ].join("\n");
  const body = results
    .map(
      (r) =>
        `${r.sha256}  ${r.fileName}  ${r.target.ambiente}  ${r.target.device}  ${r.target.viewport.width}x${r.target.viewport.height}  HTTP ${r.status ?? "?"}  ${r.target.url}`
    )
    .join("\n");
  return `${header}${body}\n`;
}
