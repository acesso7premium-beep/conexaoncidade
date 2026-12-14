import type { Metadata } from "next";
import { asc, desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adSlots } from "@/lib/db/schema/business";
import { adSlotPrices } from "@/lib/db/schema/comercial";
import { buildMetadata } from "@/lib/seo";
import { formatPrice, resolvePrice } from "@/lib/comercial/service";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Publicidade — espaços disponíveis",
  description:
    "Espaços publicitários numerados do Conexão na Cidade: formatos, superfícies e condições comerciais. Valores sob consulta quando não publicados.",
  path: "/publicidade",
});

/**
 * PRT 019 B01 — CATÁLOGO PÚBLICO DE PUBLICIDADE.
 * Deriva da fonte única (ad_slots + preços versionados). Apenas espaços
 * ATIVOS e dados públicos; preço ausente = "Sob consulta" (nunca R$ 0).
 * Nenhuma campanha privada, ocupante ou dado interno é exposto.
 */
export default async function PublicidadePublicaPage() {
  const db = getDb();
  if (!db) return null;

  const slots = await db.query.adSlots.findMany({
    where: (t, { eq }) => eq(t.active, true),
    orderBy: [asc(adSlots.number)],
  });
  const prices = await db.query.adSlotPrices.findMany({
    orderBy: [desc(adSlotPrices.validFrom)],
    limit: 300,
  });
  const now = new Date();

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <header>
        <h1 className="font-editorial text-3xl font-bold text-ink">Espaços publicitários</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Espaços numerados do Conexão na Cidade, com formato e superfície de cada
          posição. Valores publicados quando aprovados; caso contrário, sob consulta.
        </p>
      </header>

      <div className="grid gap-3">
        {slots.map((s) => {
          const price = resolvePrice(
            prices.map((p) => ({
              slotId: p.slotId,
              territorySlug: p.territorySlug,
              priceCents: p.priceCents,
              validFrom: p.validFrom,
              validTo: p.validTo,
            })),
            s.id,
            null,
            now
          );
          return (
            <section key={s.id} aria-label={`Espaço ${String(s.number).padStart(2, "0")}`} className="rounded-xl border border-line bg-background p-4 shadow-card">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-editorial text-lg font-bold text-ink">
                  {String(s.number).padStart(2, "0")} — {s.name}
                </h2>
                <span className="text-sm font-bold text-primary">{formatPrice(price)}</span>
              </div>
              <p className="mt-1 text-xs text-ink-faint">
                {s.pageType === "home" ? "Página inicial" : s.pageType === "article" ? "Matérias" : s.pageType === "city" ? "Páginas de município" : s.pageType === "category" ? "Editorias" : s.pageType === "tv" ? "Conexão TV" : s.pageType === "global" ? "Todas as páginas" : s.pageType}
                {" · "}
                {[
                  (s.desktopSizes ?? []).join(", "),
                  (s.tabletSizes ?? []).length ? `tablet ${(s.tabletSizes ?? []).join(", ")}` : null,
                  (s.mobileSizes ?? []).length ? `mobile ${(s.mobileSizes ?? []).join(", ")}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "formato responsivo"}
              </p>
              <p className="mt-1 text-[11px] text-ink-faint">
                Período padrão de referência: 30 dias · condições completas no orçamento.
              </p>
            </section>
          );
        })}
      </div>

      <section id="orcamento" className="rounded-xl border border-line bg-surface p-5">
        <h2 className="font-editorial text-xl font-bold text-ink">Solicitar orçamento</h2>
        <p className="mt-1 text-xs text-ink-faint">
          Informe os espaços desejados (números) e o período — respondemos com proposta
          versionada. Preços publicados são referência; itens sem valor aparecem como
          &ldquo;Sob consulta&rdquo;.
        </p>
        <form method="post" action="/api/v1/ads/orcamento" className="mt-3 space-y-3">
          <input type="hidden" name="origin" value="catalogo-publicidade" />
          {/* honeypot anti-spam */}
          <div className="hidden" aria-hidden="true">
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <label className="block text-xs font-bold uppercase tracking-wide text-ink-soft" htmlFor="pub-nome">
            Nome / organização
            <input id="pub-nome" name="name" required className="mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
          </label>
          <label className="block text-xs font-bold uppercase tracking-wide text-ink-soft" htmlFor="pub-contato">
            E-mail ou WhatsApp (contato comercial)
            <input id="pub-contato" name="contact" required className="mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
          </label>
          <label className="block text-xs font-bold uppercase tracking-wide text-ink-soft" htmlFor="pub-slots">
            Espaços desejados (números separados por vírgula)
            <input id="pub-slots" name="slots" placeholder="11, 13, 17" className="mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
          </label>
          <label className="block text-xs font-bold uppercase tracking-wide text-ink-soft" htmlFor="pub-msg">
            Período e observações
            <textarea id="pub-msg" name="message" rows={3} className="mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink" />
          </label>
          <label className="flex items-start gap-2 text-xs text-ink-soft">
            <input type="checkbox" name="consent" value="on" required className="mt-0.5 size-4 accent-[#f97316]" />
            Autorizo o contato para responder a este orçamento e o tratamento dos dados
            informados para essa finalidade (LGPD).
          </label>
          <button type="submit" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-dark">
            Enviar solicitação
          </button>
        </form>
      </section>
    </div>
  );
}
