import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { MonitorPlay } from "lucide-react";
import { getDb } from "@/lib/db";
import { videos } from "@/lib/db/schema/media";
import { VideoCard } from "@/components/news/video-card";
import { AdSlot } from "@/components/ui/ad-slot";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/config";
import type { VideoItem } from "@/lib/types/content";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Conexão TV",
  description:
    "Ao vivo, reportagens, entrevistas, coberturas e programas do Conexão na Cidade.",
  path: "/tv",
});

const TYPE_GROUPS: { label: string; value: string }[] = [
  { label: "Todos", value: "" },
  { label: "Ao vivo", value: "ao_vivo" },
  { label: "Reportagens", value: "reportagem" },
  { label: "Entrevistas", value: "entrevista" },
  { label: "Conexão Explica", value: "explica" },
  { label: "Coberturas", value: "cobertura" },
  { label: "Programas", value: "programa" },
  { label: "Vídeos curtos", value: "curto" },
];

/** CONEXÃO TV (seções 12/21) — vídeo principal + secundários, conteúdo real. */
export default async function TvPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string }>;
}) {
  const { tipo } = await searchParams;
  const db = getDb();

  const rows = db
    ? await db.query.videos.findMany({
        orderBy: [desc(videos.publishedAt), desc(videos.createdAt)],
        limit: 60,
      })
    : [];

  const items: VideoItem[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    videoUrl: row.videoUrl,
    embedUrl: row.embedUrl,
    thumbnailUrl: row.thumbnailUrl,
    durationSec: row.durationSec,
    type: row.type,
    isLive: row.isLive,
    publishedAt: row.publishedAt?.toISOString(),
  }));

  const filtered = tipo ? items.filter((item) => item.type === tipo) : items;
  const [featured, ...rest] = filtered;

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Conexão TV", path: "/tv" },
        ])}
      />
      {/* VideoObject apenas para vídeos reais (schema verdadeiro — seção 34) */}
      {filtered.slice(0, 10).map((video) => (
        <JsonLd
          key={video.id}
          data={{
            "@context": "https://schema.org",
            "@type": "VideoObject",
            name: video.title,
            ...(video.description ? { description: video.description } : {}),
            ...(video.thumbnailUrl ? { thumbnailUrl: video.thumbnailUrl } : {}),
            ...(video.embedUrl ? { embedUrl: video.embedUrl } : {}),
            url: video.videoUrl,
            ...(video.publishedAt ? { uploadDate: video.publishedAt } : {}),
            ...(video.durationSec
              ? { duration: `PT${Math.floor(video.durationSec / 60)}M${video.durationSec % 60}S` }
              : {}),
            publisher: { "@type": "Organization", name: siteConfig.name },
          }}
        />
      ))}

      <div className="mx-auto max-w-7xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Conexão TV" }]} />

        <header className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-12 items-center justify-center rounded-xl bg-primary text-black"
            >
              <MonitorPlay className="size-6" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
                Vídeo
              </p>
              <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
                Conexão TV
              </h1>
            </div>
          </div>
        </header>

        <nav aria-label="Categorias de vídeo" className="mt-5 flex flex-wrap gap-2">
          {TYPE_GROUPS.map((group) => (
            <a
              key={group.value}
              href={`/tv${group.value ? `?tipo=${group.value}` : ""}`}
              aria-current={tipo === group.value || (!tipo && !group.value) ? "page" : undefined}
              className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                tipo === group.value || (!tipo && !group.value)
                  ? "bg-primary text-black"
                  : "bg-surface text-ink-soft hover:bg-surface-strong"
              }`}
            >
              {group.label}
            </a>
          ))}
        </nav>

        {featured ? (
          <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <div className="md:col-span-2">
              <VideoCard video={featured} featured />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-1">
              {rest.slice(0, 2).map((video) => (
                <VideoCard key={video.id} video={video} />
              ))}
            </div>
          </div>
        ) : (
          <EmptyState
            className="mt-6"
            icon={MonitorPlay}
            title="Nenhum vídeo publicado ainda"
            description="Assim que a redação publicar vídeos, eles aparecem aqui — ao vivo, reportagens, entrevistas e coberturas."
          />
        )}

        {/* PRT 009 B.2 — publicidade independente de vídeo: com vídeo, o banner
            fica integrado ao player; sem vídeo, ocupa o próprio espaço.
            AdSlot colapsa sozinho (sem campanha autorizada → nada renderiza). */}
        <AdSlot code="AD-TV-01" page="tv" className="mt-6" />

        {rest.length > 2 && (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {rest.slice(2).map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
