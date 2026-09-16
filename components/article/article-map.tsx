import { MapPin } from "lucide-react";

export interface ArticleMapProps {
  latitude: string;
  longitude: string;
  cityName?: string | null;
}

/**
 * LOCALIZAÇÃO da notícia (seção 18) — mapa embutido (OpenStreetMap,
 * sem chave de API) quando há coordenadas. O "MAPA DA NOTÍCIA" completo
 * chega em fase posterior.
 */
export function ArticleMap({ latitude, longitude, cityName }: ArticleMapProps) {
  const lat = Number.parseFloat(latitude);
  const lng = Number.parseFloat(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const delta = 0.01;
  const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;

  return (
    <section aria-labelledby="mapa-titulo">
      <h2
        id="mapa-titulo"
        className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary-dark"
      >
        <MapPin className="size-4" aria-hidden />
        Onde aconteceu{cityName ? ` — ${cityName}` : ""}
      </h2>
      <iframe
        title={`Mapa da notícia${cityName ? ` em ${cityName}` : ""}`}
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`}
        loading="lazy"
        className="mt-2 h-64 w-full rounded-xl border border-line"
      />
      <p className="mt-1.5 text-xs text-ink-faint">
        <a
          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-primary-dark hover:underline"
        >
          Abrir no OpenStreetMap
        </a>
      </p>
    </section>
  );
}
