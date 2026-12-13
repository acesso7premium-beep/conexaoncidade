import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, TextInput } from "@/components/admin/field";
import { getDb } from "@/lib/db";
import { media } from "@/lib/db/schema/media";
import { formatDateTimePtBR } from "@/lib/format";

export const metadata: Metadata = { title: "Mídia — Redação Conexão" };

export const dynamic = "force-dynamic";

/** Biblioteca de mídia (seção 41) — originais preservados; versões AVIF/WebP em fase posterior. */
export default async function MidiaPage({
  searchParams,
}: {
  searchParams: Promise<{ enviada?: string; duplicada?: string; url?: string }>;
}) {
  const { enviada, duplicada, url } = await searchParams;
  const db = getDb();
  const rows = db ? await db.query.media.findMany({ orderBy: [desc(media.createdAt)], limit: 50 }) : [];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-editorial text-2xl font-bold text-ink">Biblioteca de mídia</h1>

      {enviada && (
        <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
          Arquivo enviado com sucesso.
          {url && (
            <code className="ml-2 rounded bg-background px-2 py-0.5 text-xs">{url}</code>
          )}
        </p>
      )}
      {duplicada && (
        <p role="status" className="mt-4 rounded-lg border border-warning/40 bg-warning/10 px-4 py-2.5 text-sm font-semibold text-warning">
          Este arquivo já existe na biblioteca (mesmo hash) — nada foi duplicado.
        </p>
      )}

      <form
        method="post"
        action="/api/v1/admin/media"
        encType="multipart/form-data"
        className="mt-5 space-y-4 rounded-xl border border-line bg-background p-5 shadow-card"
      >
        <CsrfInput />
        <p className="text-sm font-bold text-ink">Enviar imagem</p>
        <Field label="Arquivo" htmlFor="media-file" hint="JPEG, PNG, WebP, AVIF, GIF ou SVG — até 5 MB. O original é sempre preservado.">
          <input
            id="media-file"
            name="file"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml"
            required
            className="mt-1 block w-full text-sm text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-bold file:text-white hover:file:bg-primary-dark"
          />
        </Field>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Texto alternativo (alt)" htmlFor="media-alt">
            <TextInput id="media-alt" name="alt" placeholder="Descrição da imagem" />
          </Field>
          <Field label="Legenda" htmlFor="media-caption">
            <TextInput id="media-caption" name="caption" />
          </Field>
          <Field label="Crédito" htmlFor="media-credit">
            <TextInput id="media-credit" name="credit" />
          </Field>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
        >
          Enviar arquivo
        </button>
      </form>

      <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th scope="col" className="px-4 py-3 font-bold">Arquivo</th>
              <th scope="col" className="px-4 py-3 font-bold">Alt</th>
              <th scope="col" className="px-4 py-3 font-bold">Crédito</th>
              <th scope="col" className="px-4 py-3 font-bold">Tipo</th>
              <th scope="col" className="px-4 py-3 font-bold">Enviado em</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-surface/60">
                <td className="max-w-48 truncate px-4 py-3 font-mono text-xs text-ink">{row.storageKey}</td>
                <td className="px-4 py-3 text-ink-soft">{row.alt ?? "—"}</td>
                <td className="px-4 py-3 text-ink-soft">{row.credit ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-ink-faint">{row.mimeType ?? "—"}</td>
                <td className="px-4 py-3 text-xs tabular-nums text-ink-faint">
                  {formatDateTimePtBR(row.createdAt)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-ink-faint">
                  Nenhum arquivo na biblioteca ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
