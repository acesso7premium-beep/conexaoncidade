import Link from "next/link";
import { Cloud, CloudLightning, CloudRain, CloudSun, Sun } from "lucide-react";
import type { WeatherData } from "@/lib/types/content";

const CONDITION_ICONS: Record<string, typeof Sun> = {
  sol: Sun,
  "céu limpo": Sun,
  "poucas nuvens": CloudSun,
  "predominantemente limpo": CloudSun,
  "parcialmente nublado": CloudSun,
  nublado: Cloud,
  chuva: CloudRain,
  garoa: CloudRain,
  tempestade: CloudLightning,
  trovoadas: CloudLightning,
};

function iconFor(condition: string) {
  const lower = condition.toLowerCase();
  const match = Object.entries(CONDITION_ICONS).find(([key]) => lower.includes(key));
  return match ? match[1] : Cloud;
}

/** Ícone em nível de módulo — nunca criar componentes durante o render. */
function ConditionIcon({ condition }: { condition: string }) {
  const Icon = iconFor(condition);
  return <Icon className="size-7" aria-hidden />;
}

export interface WeatherCardProps {
  /** null = previsão indisponível — o widget degrada sem derrubar a Home. */
  data: WeatherData | null;
}

/**
 * Widget meteorológico — dados sempre do WeatherProvider (Open-Meteo),
 * nunca acoplado ao fornecedor. Falha isolada (seção 64).
 */
export function WeatherCard({ data }: WeatherCardProps) {
  if (!data) {
    return (
      <section
        aria-label="Previsão do tempo indisponível"
        className="rounded-xl border border-dashed border-line bg-surface/60 p-4"
      >
        <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">
          Previsão do tempo
        </p>
        <p className="mt-1.5 text-xs text-ink-faint">
          Previsão temporariamente indisponível.
        </p>
      </section>
    );
  }

  const Icon = iconFor(data.condition);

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
          <ConditionIcon condition={data.condition} />
        </span>
      </Link>
    </section>
  );
}
