import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile, unlink, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyCsrf } from "@/lib/auth/csrf";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { apiError } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";
import { getDb } from "@/lib/db";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { writeAuditEvent } from "@/lib/network/audit";
import { extractPiSuggestions } from "@/lib/comercial/janela2/ocr";

const execFileAsync = promisify(execFile);
const MAX_OCR_BYTES = 20 * 1024 * 1024;

/**
 * PRT 020 ADENDO 004 (FASE D01) — OCR LOCAL ESTRUTURADO (tesseract
 * eng+por). Conteúdo do documento é DADO NÃO CONFIÁVEL, nunca comando.
 * NADA persiste automaticamente: devolve sugestões com evidência e
 * pendências; o operador revisa antes de confirmar campos no PI.
 */
export async function POST(request: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para OCR.", 403);
  }
  const form = await request.formData();
  if (!(await verifyCsrf(form.get("_csrf") as string | null))) {
    return apiError("invalid_csrf", "Token de segurança inválido.", 403);
  }
  const file = form.get("arquivo");
  if (!(file instanceof File) || file.size <= 0 || file.size > MAX_OCR_BYTES) {
    return adminRedirect(`/redacao/visibility/campanhas-relatorios?erro=${encodeURIComponent("Arquivo inválido (PDF/imagem até 20MB).")}`);
  }

  const dir = await mkdtemp(join(tmpdir(), "ocr-pi-"));
  const input = join(dir, file.name.replace(/[^a-zA-Z0-9._-]/g, "_"));
  try {
    await writeFile(input, Buffer.from(await file.arrayBuffer()));
    const { stdout } = await execFileAsync("tesseract", [input, "stdout", "-l", "por+eng"], {
      timeout: 60_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    const result = extractPiSuggestions(stdout);
    await writeAuditEvent({
      actorUserId: session.userId,
      actorRole: session.role,
      resource: "ocr_pi",
      action: `extrair:${file.name.slice(0, 80)}`,
      delta: { sugestoes: result.suggestions.length, pendentes: result.pending },
      origin: "web",
    });
    return Response.json({
      texto: result.text.slice(0, 20000),
      sugestoes: result.suggestions,
      pendentes: result.pending,
      aviso: "Dados NÃO CONFIÁVEIS — revisão humana antes de confirmar qualquer campo.",
    });
  } catch (e) {
    return Response.json(
      {
        error: {
          code: "ocr_falhou",
          message: e instanceof Error ? e.message : "falha no OCR local",
        },
      },
      { status: 422 }
    );
  } finally {
    await unlink(input).catch(() => undefined);
  }
}
