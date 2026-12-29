/**
 * PRT 020 ADENDO 012 — FASE E: QR CODE do verificador de autenticidade.
 * Gerado LOCALMENTE com segno (Python puro, gratuito) — nenhuma lib
 * paga. O QR contém SOMENTE a URL do verificador minimizado com
 * identificador opaco — nunca o PDF privado, PI, NF, valores ou
 * contatos. Leitura óptica real (câmera) permanece pendente de leitor
 * local (limitação honesta documentada); a URL e o hash são validados.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

export const VERIFICADOR_BASE = "https://portal.conexaonacidade.com.br/api/v1/ads/verificacao";

/** URL do verificador para um identificador opaco de relatório congelado. */
export function urlVerificacao(reportId: string): string {
  return `${VERIFICADOR_BASE}/${reportId}`;
}

export function isOpaqueId(value: string): boolean {
  return /^[0-9a-f-]{8,64}$/i.test(value);
}

/** Gera o PNG do QR (segno) com borda e módulos fixos — determinístico. */
export async function gerarQrPng(text: string): Promise<{ png: Buffer; sha256: string }> {
  const py = [
    "import segno, sys",
    "q = segno.make(sys.argv[1], error='m')",
    "q.save(sys.argv[2], scale=8, border=4)",
  ].join(";");
  const outPath = `/tmp/qr-ad012-${Date.now()}-${Math.floor(Math.random() * 1e6)}.png`;
  await new Promise<void>((resolve, reject) => {
    const child = spawn("python3", ["-c", py, text, outPath], { stdio: "ignore" });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("qr_timeout"));
    }, 20000);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`segno_exit_${code}`));
    });
  });
  const fs = await import("node:fs/promises");
  const png = await fs.readFile(outPath);
  await fs.rm(outPath, { force: true }).catch(() => null);
  const sha256 = createHash("sha256").update(png).digest("hex");
  return { png, sha256 };
}
