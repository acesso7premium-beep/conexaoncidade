import type { Metadata } from "next";
import { getDb } from "@/lib/db";
import { adProducts } from "@/lib/db/schema/business";

export const metadata: Metadata = { title: "Produtos — Conexão Ads" };
export const dynamic = "force-dynamic";

/** PRODUTOS COMERCIAIS (seções 6/7/60) — preços no admin, nunca no frontend. */
export default async function ProdutosPage() {
  const db = getDb();
  const products = db ? await db.query.adProducts.findMany({ orderBy: [adProducts.name] }) : [];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-editorial text-2xl font-bold text-ink">Produtos comerciais</h1>
      <p className="mt-1 text-sm text-ink-soft">
        O cliente compra IMPACTO PREMIUM — não um formato técnico. Preços
        cadastrados no painel (nunca hardcoded no frontend — seção 59).
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <article key={product.id} className="rounded-xl border border-line bg-background p-5 shadow-card">
            <h2 className="font-editorial text-lg font-bold text-ink">{product.name}</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">{product.description ?? "—"}</p>
            {product.includedSlots && product.includedSlots.length > 0 && (
              <p className="mt-2 text-[11px] font-mono text-primary-dark">
                {product.includedSlots.join(" · ")}
              </p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
