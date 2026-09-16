import Link from "next/link";
import { Cloud, CloudLightning, CloudRain, CloudSun, Sun } from "lucide-react";
import type { WeatherData } from "@/lib/types/content";

const CONDITION_ICONS: Record<string, typeof Sun> = {
  sol: Sun,
  "poucas nuvens": CloudSun,
  nublado: Cloud,
  chuva: CloudRain,
  tempestade: CloudLightning,
};

export interface WeatherCardProps {
  data: WeatherData;
}

/**
 * Widget meteorológico — dados sempre vindos do WeatherProvider
 * (lib/providers), nunca acoplado ao fornecedor.
 */
export function WeatherCard({ data }: WeatherCardProps) {
  const Icon = CONDITION_ICONS[data.condition.toLowerCase()] ?? Cloud;

  return (
    <section
      aria-label={`Tempo em ${data.city.name}`}
      className="rounded-xl border border-line bg-background p-4 shadow-card"
    >
      <Link
        href={`/tempo/${data.city.slug}`}
        className="group flex items-center justify-between gap-3"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">
            Tempo em {data.city.name}
          </p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="font-editorial text-3xl font-bold text-ink">
              {Math.round(data.temperatureC)}°
            </span>
            <span className="text-sm text-ink-soft">{data.condition}</span>
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-ink-faint">
            mín. {Math.round(data.minC)}° · máx. {Math.round(data.maxC)}°
          </p>
        </div>
        <span
          aria-hidden
          className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-dark transition-transform group-hover:scale-105"
        >
          <Icon className="size-7" />
        </span>
      </Link>
    </section>
  );
}
