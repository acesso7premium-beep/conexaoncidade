import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { Radio } from "lucide-react";
import { getDb } from "@/lib/db";
import { liveUpdates } from "@/lib/db/schema/editorial";
import { LiveCard } from "@/components/news/live-card";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import type { LiveUpdate } from "@/lib/types/content";
import { LiveUpdatesFeed } from "@/components/live/live-updates-feed";

export const revalidate = 60;

export const metadata: Metadata = buildMetadata({
  title: "Conexão Agora",
  description:
    "Atualizações ao vivo, minuto a minuto, de Cotia e região metropolitana.",
  path: "/agora",
});

/** CONEXÃO AGORA (seções 6/14) — página completa com atualização incremental. */
export default async function AgoraPage() {
  const db = getDb();
  const rows = db
    ? await db.query.liveUpdates.findMany({
        where: (t, { eq }) => eq(t.isActive, true),
        with: { city: true, category: true },
        orderBy: [desc(liveUpdates.time)],
        limit: 50,
      })
    : [];

  const initialItems: LiveUpdate[] = rows.map((row) => ({
    id: row.id,
    time: row.time.toISOString(),
    title: row.title,
    description: row.description,
    city: row.city
      ? { slug: row.city.slug, name: row.city.name, state: row.city.state ?? undefined }
      : null,
    local: row.local,
    category: row.category ? { slug: row.category.slug, name: row.category.name } : null,
    url: row.url,
    priority: row.priority,
  }));

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Conexão Agora", path: "/agora" },
        ])}
      />
      <div className="mx-auto max-w-3xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Agora" }]} />

        <header className="mt-4 rounded-xl border border-primary/40 bg-background p-5 shadow-card">
          <h1 className="flex items-center gap-2 font-editorial text-2xl font-bold text-ink md:text-3xl">
            <span className="relative flex size-3" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex size-3 rounded-full bg-primary" />
            </span>
            Conexão Agora
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            Atualizações da redação, minuto a minuto — trânsito, clima,
            ocorrências e avisos de Cotia e região.
          </p>
        </header>

        <section aria-label="Atualizações ao vivo" className="mt-6 rounded-xl border border-line bg-background p-5 shadow-card">
          {initialItems.length > 0 ? (
            <LiveUpdatesFeed initialItems={initialItems} />
          ) : (
            <EmptyState
              icon={Radio}
              title="Sem atualizações no momento"
              description="A redação publica aqui as últimas do Conexão Agora assim que acontecem."
            />
          )}
        </section>
      </div>
    </>
  );
}
