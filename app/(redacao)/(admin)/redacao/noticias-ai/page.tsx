import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { Sparkles, Link2, FileJson, Type, Layers } from "lucide-react";
import { CsrfInput } from "@/components/admin/csrf-input";
import { getDb } from "@/lib/db";
import { importJobs, importItems, sources } from "@/lib/db/schema/editorial";
import { formatDateTimePtBR } from "@/lib/format";
import { detectInput } from "@/lib/noticias-ai/detect";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Notícias AI — Redação Conexão" };

export const dynamic = "force-dynamic";

/**
 * NOTÍCIAS AI (seções 5/16/17) — o editor cola texto, release, URL,
 * várias URLs ou JSON; o sistema detecta automaticamente e processa
 * tudo pelo PIPELINE ÚNICO.
 */
export default async function NoticiasAiPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; ok?: string; entrada?: string; tipo?: string }>;
}) {
  const { erro, ok, entrada, tipo } = await searchParams;
  const session = await getSession();
  const db = getDb();

  const canManageSources = session ? canManageTaxonomy(session.role) : false;
  const sourceRows = canManageSources && db
    ? await db.query.sources.findMany({ orderBy: [sources.name] })
    : [];

  const lastJobs = db
    ? await db.query.importJobs.findMany({ orderBy: [desc(importJobs.createdAt)], limit: 3 })
    : [];
  const lastJob = lastJobs[0];
  const lastJobItems =
    lastJob && db
      ? await db.query.importItems.findMany({ where: eq(importItems.jobId, lastJob.id), orderBy: [importItems.position] })
      : [];

  const detected = entrada ? detectInput(entrada) : null;

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="flex items-center gap-2 font-editorial text-2xl font-bold text-ink">
        <Sparkles className="size-6 text-primary" aria-hidden />
        Notícias AI
      </h1>
      <p className="mt-1 text-sm text-ink-soft">
        Cole uma notícia, release, comunicado, URL, várias URLs ou JSON — o
        sistema detecta automaticamente e encaminha tudo para o pipeline
        editorial (nunca publica sozinho).
      </p>

      {erro && (
        <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">
          {erro}
        </p>
      )}
      {ok && (
        <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
          {ok}
        </p>
      )}

      <form
        method="post"
        action="/api/v1/admin/noticias-ai"
        className="mt-5 space-y-4 rounded-xl border border-line bg-background p-5 shadow-card"
      >
        <CsrfInput />
        <label htmlFor="entrada" className="block text-xs font-bold uppercase tracking-wide text-ink-soft">
          Entrada (texto, URL, URLs ou JSON)
        </label>
        <textarea
          id="entrada"
          name="entrada"
          rows={8}
          required
          defaultValue={entrada ?? ""}
          placeholder={"https://site-oficial.gov.br/noticia\n\nou\n\n{\n  \"noticias\": [...]\n}\n\nou cole o release completo…"}
          className="w-full rounded-lg border border-line bg-background px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-faint focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
        />

        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label htmlFor="source_id" className="block text-xs font-bold uppercase tracking-wide text-ink-soft">
              Fonte associada (opcional — habilita autoaprovação)
            </label>
            <select
              id="source_id"
              name="source_id"
              defaultValue=""
              className="mt-1 h-10 rounded-lg border border-line bg-background px-3 text-sm text-ink focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
            >
              <option value="">— Sem fonte —</option>
              {sourceRows.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.name} ({source.publicationMode})
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 pt-5 text-sm font-semibold text-ink">
            <input type="checkbox" name="autoapprove" className="size-4 accent-[#f97316]" />
            Permitir autoaprovação (somente fontes AUTOAPROVADAS com auditoria perfeita)
          </label>
        </div>

        <button
          type="submit"
          className="rounded-lg bg-primary px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
        >
          Processar entrada
        </button>
      </form>

      {/* Detecção ao vivo (sem envio) */}
      {detected && (
        <div className="mt-4 rounded-lg border border-info/40 bg-info/10 px-4 py-2.5 text-sm">
          <p className="font-bold text-info">TIPO DETECTADO: {detected.type.toUpperCase()}</p>
          <p className="text-ink-soft">{detected.message}</p>
        </div>
      )}

      {/* Resultados do último lote */}
      {lastJob && (
        <section aria-labelledby="lote-titulo" className="mt-8 rounded-xl border border-line bg-background p-5 shadow-card">
          <h2 id="lote-titulo" className="text-sm font-bold text-ink">
            Último lote — {formatDateTimePtBR(lastJob.createdAt)}
          </h2>
          <ul className="mt-3 divide-y divide-line">
            {lastJobItems.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm text-ink">
                  {item.position}/{lastJob.total}{" "}
                  <span className="font-mono text-xs text-ink-soft">{item.input}</span>
                </span>
                <span className="flex items-center gap-2">
                  <ItemStatusBadge status={item.status} />
                  {item.status === "erro" && item.retries < 3 && (
                    <form method="post" action={`/api/v1/admin/noticias-ai/retry/${item.id}`}>
                      <CsrfInput />
                      <button type="submit" className="text-xs font-bold text-primary-dark hover:underline">
                        Tentar novamente ({item.retries}/3)
                      </button>
                    </form>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <TypeBadge icon={Link2} label="URL única" text="Extrai título, data original, conteúdo, imagens e OG." />
        <TypeBadge icon={Layers} label="Lote de URLs" text="Processa cada URL isoladamente — uma falha não cancela as demais." />
        <TypeBadge icon={FileJson} label="JSON editorial" text="Valida o schema da seção 32 e lista os erros por notícia." />
        <TypeBadge icon={Type} label="Texto / Release" text="Entra na Fila Editorial para a redação estruturar — a IA não inventa fatos." />
      </div>
    </div>
  );
}

function ItemStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    aguardando: "bg-surface-strong text-ink-faint",
    processando: "bg-info/15 text-info",
    extraida: "bg-success/15 text-success",
    auditada: "bg-success/15 text-success",
    aprovada: "bg-success text-white",
    erro: "bg-danger/15 text-danger",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${styles[status] ?? "bg-surface-strong text-ink-faint"}`}>
      {status}
    </span>
  );
}

function TypeBadge({ icon: Icon, label, text }: { icon: typeof Link2; label: string; text: string }) {
  return (
    <div className="rounded-xl border border-line bg-background p-4 shadow-card">
      <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
        <Icon className="size-4 text-primary" aria-hidden />
        {label}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-ink-soft">{text}</p>
    </div>
  );
}
