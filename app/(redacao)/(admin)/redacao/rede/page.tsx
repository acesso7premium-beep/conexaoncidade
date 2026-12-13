import type { Metadata } from "next";
import Link from "next/link";
import { count } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { pressReleases, clippingRecords } from "@/lib/db/schema/journalistic";
import { publishers, journalists, institutions } from "@/lib/db/schema/network";

export const metadata: Metadata = { title: "Rede Jornalística — Redação Conexão" };

export const dynamic = "force-dynamic";

/** Painel Master — Rede Jornalística (§34). Indicadores REAIS do ambiente. */
export default async function RedeDashboardPage() {
  const db = getDb();
  const contagens = db
    ? {
        veiculos: Number((await db.select({ n: count() }).from(publishers))[0]?.n ?? 0),
        jornalistas: Number((await db.select({ n: count() }).from(journalists))[0]?.n ?? 0),
        instituicoes: Number((await db.select({ n: count() }).from(institutions))[0]?.n ?? 0),
        releases: Number((await db.select({ n: count() }).from(pressReleases))[0]?.n ?? 0),
        clipping: Number((await db.select({ n: count() }).from(clippingRecords))[0]?.n ?? 0),
      }
    : null;

  const itens = [
    { href: "/redacao/rede/veiculos", label: "Veículos", valor: contagens?.veiculos },
    { href: "/redacao/rede/releases", label: "Releases", valor: contagens?.releases },
    { href: "/redacao/rede/clipping", label: "Clipping", valor: contagens?.clipping },
    { href: "/redacao/rede", label: "Jornalistas", valor: contagens?.jornalistas },
    { href: "/redacao/rede", label: "Instituições", valor: contagens?.instituicoes },
  ];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-editorial text-2xl font-bold text-ink">Rede Jornalística</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Indicadores reais do ambiente de homologação (dados sintéticos identificados).
        </p>
      </header>

      {contagens ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {itens.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="rounded-xl border border-line bg-background p-4 shadow-card transition hover:border-primary/40"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{item.label}</p>
              <p className="mt-1 font-editorial text-2xl font-bold text-ink">{item.valor ?? 0}</p>
            </Link>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-line bg-background p-4 text-sm text-ink-soft">
          Banco de desenvolvimento indisponível — indicadores não carregados (estado vazio honesto).
        </p>
      )}

      <div className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="text-sm font-bold text-ink">Fluxos disponíveis</h2>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-ink-soft">
          <li>Instituições criam releases (uma única vez) e distribuem aos destinatários elegíveis.</li>
          <li>Jornalistas recebem na caixa de entrada e decidem a publicação (independência editorial).</li>
          <li>News Boost encaminha leitores ao endereço ORIGINAL dos parceiros.</li>
          <li>Clipping registra publicações confirmadas com evidências.</li>
        </ul>
      </div>
    </div>
  );
}
