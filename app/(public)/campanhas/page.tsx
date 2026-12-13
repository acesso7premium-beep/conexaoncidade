import type { Metadata } from "next";
import { and, desc, eq, inArray } from "drizzle-orm";
import { History } from "lucide-react";
import { getDb } from "@/lib/db";
import { adCampaigns, adCreatives } from "@/lib/db/schema/business";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Histórico de campanhas",
  description:
    "Galeria histórica de campanhas publicitárias já encerradas no Conexão na Cidade.",
  path: "/campanhas",
});

/**
 * HISTÓRICO PÚBLICO DE CAMPANHAS (PRT 024 FASE H.2 — seção 6.2)
 * =====================================================================
 * Galeria apenas-leitura das peças de campanhas ENCERRADAS (status
 * "encerrada" — o motor de veiculação nunca as exibe). Regras:
 * - NUNCA dados administrativos (nomes, agências, e-mails, arquivos,
 *   valores, pedidos) — só as artes originais e o período.
 * - NENHUM link externo (sem destino confirmado = imagem sem redirect).
 * - NUNCA simula campanha vigente: rótulo explícito de encerrada.
 */
export default async function CampanhasHistoricasPage() {
  const db = getDb();

  const campaigns = db
    ? await db.query.adCampaigns.findMany({
        where: eq(adCampaigns.status, "encerrada"),
        orderBy: [desc(adCampaigns.endsAt)],
      })
    : [];

  const ids = campaigns.map((c) => c.id);
  const creatives = db && ids.length > 0
    ? await db.query.adCreatives.findMany({
        where: and(inArray(adCreatives.campaignId, ids), eq(adCreatives.active, true)),
        orderBy: [desc(adCreatives.createdAt)],
      })
    : [];

  const byCampaign = new Map<string, typeof creatives>();
  for (const cr of creatives) {
    const list = byCampaign.get(cr.campaignId) ?? [];
    list.push(cr);
    byCampaign.set(cr.campaignId, list);
  }

  return (
    <div className="space-y-8">
      <Breadcrumb
        items={[
          { label: "Início", href: "/" },
          { label: "Histórico de campanhas", href: "/campanhas" },
        ]}
      />
      <header>
        <h1 className="font-editorial text-3xl font-bold text-ink md:text-4xl">
          Histórico de campanhas
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-faint md:text-base">
          Galeria pública das peças publicitárias de campanhas já encerradas,
          preservadas para consulta histórica. Nenhuma peça desta página está em
          veiculação.
        </p>
      </header>

      {campaigns.length === 0 ? (
        <EmptyState
          icon={History}
          title="Nenhuma campanha encerrada"
          description="Quando uma campanha terminar, suas peças ficarão disponíveis aqui."
        />
      ) : (
        campaigns.map((campaign) => {
          const pieces = (byCampaign.get(campaign.id) ?? []).filter(
            (c) => c.fileUrl
          );
          if (pieces.length === 0) return null;
          const periodo = formatPeriod(campaign.startsAt, campaign.endsAt);
          return (
            <section key={campaign.id} aria-label={`Campanha encerrada ${periodo}`}>
              <h2 className="font-editorial text-xl font-bold text-ink">
                Campanha encerrada
                {periodo ? ` — ${periodo}` : ""}
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {pieces.map((cr) => (
                  <figure
                    key={cr.id}
                    className="flex flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface p-4"
                  >
                    {/* Arte original — sem link externo (sem destino confirmado).
                        GIFs animam nativamente (arquivo preservado). */}
                    {/* eslint-disable-next-line @next/next/no-img-element -- arte de campanha */}
                    <img
                      src={cr.fileUrl ?? ""}
                      alt=""
                      loading="lazy"
                      className="h-auto max-h-72 w-auto max-w-full object-contain"
                    />
                  </figure>
                ))}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}

/** Período no formato "setembro de 2026" — dado público, sem detalhes administrativos. */
function formatPeriod(startsAt: Date | null, endsAt: Date | null): string {
  const reference = endsAt ?? startsAt;
  if (!reference) return "";
  const label = reference.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  });
  return label;
}
