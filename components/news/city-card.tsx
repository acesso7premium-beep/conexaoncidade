import Link from "next/link";
import { NewsImage } from "@/components/news/news-image";
import type { CitySummary } from "@/lib/types/content";

/** Card de cidade — imagem, nome e link para a página municipal. */
export function CityCard({ city }: { city: CitySummary }) {
  return (
    <Link
      href={`/${city.slug}`}
      className="group w-40 shrink-0 snap-start rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:w-48"
    >
      <NewsImage
        src={city.imageUrl}
        alt={city.imageAlt ?? `Página de ${city.name}`}
        className="aspect-[4/3] rounded-lg"
        sizes="(max-width: 768px) 40vw, 12vw"
        imgClassName="transition-transform duration-300 group-hover:scale-105"
      />
      <p className="mt-1.5 text-xs font-semibold text-ink group-hover:text-primary-dark md:text-sm">
        {city.name}
        <span className="text-ink-faint"> · {city.state}</span>
      </p>
    </Link>
  );
}
