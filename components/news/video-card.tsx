import Link from "next/link";
import { Play } from "lucide-react";
import { NewsImage } from "@/components/news/news-image";
import { Badge } from "@/components/ui/badge";
import type { VideoItem } from "@/lib/types/content";
import { cn } from "@/lib/utils";

const TYPE_LABELS: Record<VideoItem["type"], string> = {
  ao_vivo: "Ao vivo",
  reportagem: "Reportagem",
  entrevista: "Entrevista",
  explica: "Conexão Explica",
  cobertura: "Cobertura",
  programa: "Programa",
  curto: "Vídeo curto",
};

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export interface VideoCardProps {
  video: VideoItem;
  featured?: boolean;
  className?: string;
}

/** Card de vídeo — thumbnail, play, duração, título e descrição. */
export function VideoCard({ video, featured = false, className }: VideoCardProps) {
  return (
    <article className={cn("group", className)}>
      <Link
        href={video.embedUrl ?? video.videoUrl}
        className="relative block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <NewsImage
          src={video.thumbnailUrl}
          alt={`Vídeo: ${video.title}`}
          className={cn(featured ? "aspect-video" : "aspect-video")}
          imgClassName="transition-transform duration-300 group-hover:scale-105"
        />
        <span
          aria-hidden
          className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/40"
        >
          <span className="flex size-11 items-center justify-center rounded-full bg-primary text-white shadow-card md:size-14">
            <Play className="ml-0.5 size-5 fill-current md:size-6" aria-hidden />
          </span>
        </span>
        {video.isLive && (
          <Badge variant="live" size="sm" pulse className="absolute left-2.5 top-2.5">
            Ao vivo
          </Badge>
        )}
        {!video.isLive && video.durationSec && (
          <span className="absolute bottom-2.5 right-2.5 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white">
            {formatDuration(video.durationSec)}
          </span>
        )}
        <Badge variant="overlay" size="sm" className="absolute bottom-2.5 left-2.5">
          {TYPE_LABELS[video.type]}
        </Badge>
      </Link>
      <h3
        className={cn(
          "mt-2 line-clamp-2 font-editorial font-bold leading-snug text-ink group-hover:text-primary-dark",
          featured ? "text-lg md:text-xl" : "text-sm md:text-base"
        )}
      >
        <Link
          href={video.embedUrl ?? video.videoUrl}
          className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {video.title}
        </Link>
      </h3>
      {featured && video.description && (
        <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{video.description}</p>
      )}
    </article>
  );
}
