import Link from "next/link";
import { inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { publishers } from "@/lib/db/schema/network";
import { listActivePromotions } from "@/lib/network/recommendation";

/**
 * C6 §21 — Widget "Portais Parceiros" (server component reutilizável).
 * Responsivo, leve e sem scripts de terceiros. O clique leva ao site
 * ORIGINAL do parceiro (regra §22).
 */
export async function PartnersCarousel({ limit = 4 }: { limit?: number }) {
  const db = getDb();
  if (!db) return null;
  const veiculos = await db
    .select()
    .from(publishers)
    .where(inArray(publishers.status, ["ativo", "habilitado"]))
    .limit(limit);

  if (veiculos.length === 0) return null;

  return (
    <section
      aria-label="Portais parceiros"
      className="rounded-xl border border-line bg-background p-4"
    >
      <h2 className="text-sm font-bold text-ink">Conheça nossos parceiros</h2>
      <ul className="mt-3 flex flex-wrap gap-3">
        {veiculos.map((v) => (
          <li key={v.id}>
            {v.externalDomain ? (
              <Link
                href={`https://${v.externalDomain}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-primary/30 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10"
              >
                {v.name} ↗
              </Link>
            ) : (
              <span className="inline-flex items-center rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink-soft">
                {v.name}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** C6 §21 — Widget "Notícias da Rede" (promoções ativas). */
export async function NewsBoostList({ limit = 5 }: { limit?: number }) {
  const db = getDb();
  if (!db) return null;
  const promos = await listActivePromotions();
  const items = promos.slice(0, limit);
  if (items.length === 0) return null;

  return (
    <section aria-label="Notícias da rede" className="rounded-xl border border-line bg-background p-4">
      <h2 className="text-sm font-bold text-ink">Notícias da Rede</h2>
      <ul className="mt-3 space-y-2">
        {items.map((p) => {
          const item = p as { id: string; kind: string; articleId: string | null; publisherId: string | null };
          if (!item.publisherId && !item.articleId) return null;
          return (
            <li key={item.id} className="text-xs text-ink-soft">
              <span className="font-semibold text-ink">
                {item.kind === "portal" ? "Portal em destaque" : "Notícia da rede"}
              </span>
              {item.kind === "patrocinada" && (
                <span className="ml-2 rounded bg-warning/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-warning">
                  Patrocinado
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
