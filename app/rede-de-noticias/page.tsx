import type { Metadata } from "next";
import Link from "next/link";
import { inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { publishers } from "@/lib/db/schema/network";
import { thematicNetworks } from "@/lib/db/schema/journalistic";

export const metadata: Metadata = {
  title: "Rede de Notícias — Portais parceiros | Conexão na Cidade",
  description: "Diretório público de veículos parceiros e redes temáticas do Ecossistema Conexão.",
};

export const dynamic = "force-dynamic";

/**
 * C6 §23 — Diretório público de veículos habilitados (/rede-de-noticias).
 * Cada veículo preserva sua marca; o leitor acessa o site ORIGINAL.
 */
export default async function RedeDeNoticiasPage() {
  const db = getDb();
  const veiculos = db
    ? await db
        .select()
        .from(publishers)
        .where(inArray(publishers.status, ["ativo", "habilitado"]))
    : [];
  const redes = db ? await db.select().from(thematicNetworks) : [];

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <header className="mb-8">
        <h1 className="font-editorial text-3xl font-bold text-ink">Rede de Notícias</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-soft">
          Conheça os veículos parceiros do Ecossistema Conexão. Cada veículo preserva sua
          independência editorial, marca e endereço próprio — os links levam ao site original.
        </p>
      </header>

      <section aria-labelledby="veiculos-titulo">
        <h2 id="veiculos-titulo" className="mb-4 text-lg font-bold text-ink">
          Portais parceiros
        </h2>
        {veiculos.length === 0 ? (
          <p className="rounded-xl border border-line bg-background p-6 text-sm text-ink-soft">
            Nenhum veículo habilitado no ambiente (estado vazio honesto).
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {veiculos.map((v) => (
              <article
                key={v.id}
                className="rounded-xl border border-line bg-background p-4 shadow-card"
              >
                <h3 className="font-editorial text-lg font-bold text-ink">{v.name}</h3>
                <p className="mt-1 text-xs uppercase tracking-wide text-ink-soft">{v.kind}</p>
                {(v.editorias ?? []).length > 0 && (
                  <p className="mt-2 text-xs text-ink-soft">{(v.editorias ?? []).join(" · ")}</p>
                )}
                {v.externalDomain && (
                  <Link
                    href={`https://${v.externalDomain}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-block rounded-lg border border-primary/40 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/10"
                  >
                    Visitar site original ↗
                  </Link>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="redes-titulo" className="mt-10">
        <h2 id="redes-titulo" className="mb-4 text-lg font-bold text-ink">
          Redes temáticas
        </h2>
        {redes.length === 0 ? (
          <p className="rounded-xl border border-line bg-background p-6 text-sm text-ink-soft">
            Redes temáticas não configuradas neste ambiente.
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {redes.map((r) => (
              <li
                key={r.key}
                className="rounded-lg border border-line bg-background px-4 py-3 text-sm text-ink"
              >
                <span className="font-bold">{r.name}</span>
                <span className="ml-2 text-xs text-ink-soft">
                  {(r.categories ?? []).join(" · ") || r.description}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
