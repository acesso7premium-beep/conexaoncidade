import { VideoCard } from "@/components/news/video-card";
import { SectionHeading } from "@/components/ui/section-heading";
import { EmptyState } from "@/components/ui/empty-state";
import { MonitorPlay } from "lucide-react";
import { getFeaturedVideos } from "@/lib/data/home";

/** CONEXÃO TV — vídeo principal + secundários (seção 12). */
export async function TvSection() {
  const { items, status } = await getFeaturedVideos();
  const [featured, ...rest] = items;

  return (
    <section aria-labelledby="tv-titulo">
      <SectionHeading
        id="tv-titulo"
        eyebrow="Conexão TV"
        title="Vídeos"
        description="Ao vivo, reportagens, entrevistas e o Conexão Explica em vídeo."
        link={{ href: "/tv", label: "Ver todos os vídeos" }}
      />
      {status === "ok" && featured ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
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
          icon={MonitorPlay}
          title="Vídeos em preparação"
          description="Ao vivo, reportagens, entrevistas, coberturas e programas da região — em breve por aqui."
        />
      )}
    </section>
  );
}
