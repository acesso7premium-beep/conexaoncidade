import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adSlots } from "@/lib/db/schema/business";
import MapaInterativo, { type MapSlot } from "@/components/publicidade/mapa-interativo";

export const metadata: Metadata = {
  title: "Mapa de Espaços Publicitários — Conexão na Cidade",
  description:
    "Mapa público dos espaços publicitários do portal: posição, dimensões por dispositivo e situação de cada espaço numerado.",
};
export const dynamic = "force-dynamic";

const PAGE_TYPE_LABELS: Record<string, string> = {
  home: "Home",
  materia: "Matéria",
  ancora: "Âncora móvel",
};

/**
 * PRT 020 C01 — MAPA PÚBLICO dos 22 espaços numerados (fonte única:
 * ad_slots). Comercialização somente dos elegíveis (ativos); inativos
 * permanecem visíveis por transparência, SEM reativação automática.
 */
export default async function MapaPublicidadePage() {
  const db = getDb();
  if (!db) return <p className="p-6 text-sm text-ink-soft">Banco indisponível.</p>;

  const slots = await db.query.adSlots.findMany({
    orderBy: [asc(adSlots.number), asc(adSlots.code)],
  });

  const fmtSize = (v: string | string[] | null): string =>
    Array.isArray(v) ? v.join(", ") : (v ?? "—");

  const mapSlots: MapSlot[] = slots
    .filter((s) => s.number !== null)
    .map((s) => ({
      number: s.number as number,
      code: s.code,
      name: s.name,
      pageType: s.pageType ?? "outros",
      sizes:
        s.desktopSizes || s.tabletSizes || s.mobileSizes
          ? {
              desktop: fmtSize(s.desktopSizes),
              tablet: fmtSize(s.tabletSizes),
              mobile: fmtSize(s.mobileSizes),
            }
          : null,
      status: s.active ? "ativa" : "inativa",
      active: s.active,
    }));

  const pageTypes = [...new Set(mapSlots.map((s) => s.pageType))];
  const groups = pageTypes.map((pt, i) => ({
    pageType: pt,
    label: PAGE_TYPE_LABELS[pt] ?? pt,
    order: i,
  }));

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="font-editorial text-2xl font-bold text-ink">
        Mapa de Espaços Publicitários
      </h1>
      <p className="mt-1 text-sm text-ink-soft">
        {mapSlots.length} espaços numerados — posição, dimensões por dispositivo e situação.
        Números são rótulos permanentes; espaços inativos não são comercializados.
      </p>
      <div className="mt-4">
        <MapaInterativo slots={mapSlots} groups={groups} />
      </div>
    </main>
  );
}
