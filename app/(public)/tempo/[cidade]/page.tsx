import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Cloud, CloudLightning, CloudRain, Sun } from "lucide-react";
import { getCityBySlugData } from "@/lib/data/cities";
import { getWeather } from "@/lib/data/home";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { formatDateTimePtBR } from "@/lib/format";
import type { WeatherData } from "@/lib/types/content";

export const revalidate = 600;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ cidade: string }>;
}): Promise<Metadata> {
  const { cidade } = await params;
  const city = await getCityBySlugData(cidade);
  return buildMetadata({
    title: city ? `Tempo em ${city.name}` : "Tempo",
    description: city
      ? `Temperatura, condição, mínima e máxima em ${city.name} (${city.state}).`
      : undefined,
    path: `/tempo/${cidade}`,
  });
}

/** Ícone com JSX explícito — sem criar componentes dinamicamente. */
function ConditionIcon({ condition }: { condition: string }) {
  const lower = condition.toLowerCase();
  if (lower.includes("chuva") || lower.includes("garoa")) {
    return <CloudRain className="size-12" aria-hidden />;
  }
  if (lower.includes("tempestade") || lower.includes("trovoadas")) {
    return <CloudLightning className="size-12" aria-hidden />;
  }
  if (lower.includes("nublado")) return <Cloud className="size-12" aria-hidden />;
  if (lower.includes("limpo") || lower.includes("sol")) {
    return <Sun className="size-12" aria-hidden />;
  }
  return <Cloud className="size-12" aria-hidden />;
}

/** TEMPO POR CIDADE (seções 23/26) — WeatherProvider real (Open-Meteo). */
export default async function TempoCidadePage({
  params,
}: {
  params: Promise<{ cidade: string }>;
}) {
  const { cidade } = await params;
  const city = await getCityBySlugData(cidade);
  if (!city) notFound();

  let weather: WeatherData | null = null;
  let failed = false;
  try {
    weather = await getWeather(city.slug);
  } catch {
    failed = true;
  }

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Tempo", path: "/tempo" },
          { name: city.name, path: `/tempo/${city.slug}` },
        ])}
      />
      <div className="mx-auto max-w-2xl">
        <Breadcrumb
          items={[{ label: "Início", href: "/" }, { label: `Tempo em ${city.name}` }]}
        />

        <header className="mt-4">
          <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
            Tempo em {city.name}
          </h1>
        </header>

        {weather ? (
          <div className="mt-6 rounded-xl border border-line bg-background p-6 shadow-card md:p-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-editorial text-6xl font-bold text-ink md:text-7xl">
                  {Math.round(weather.temperatureC)}°
                </p>
                <p className="mt-1 text-lg font-semibold text-ink-soft">
                  {weather.condition}
                </p>
              </div>
              <span
                aria-hidden
                className="flex size-20 items-center justify-center rounded-2xl bg-primary-soft text-primary-dark"
              >
                <ConditionIcon condition={weather.condition} />
              </span>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm">
              <div>
                <dt className="text-xs font-bold uppercase tracking-wide text-ink-faint">
                  Mínima
                </dt>
                <dd className="mt-0.5 text-xl font-bold tabular-nums text-ink">
                  {Math.round(weather.minC)}°
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wide text-ink-faint">
                  Máxima
                </dt>
                <dd className="mt-0.5 text-xl font-bold tabular-nums text-ink">
                  {Math.round(weather.maxC)}°
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-[11px] text-ink-faint">
              Última atualização: {formatDateTimePtBR(weather.observedAt)} · dados de modelos
              meteorológicos (Open-Meteo).
            </p>
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-dashed border-line bg-surface/60 p-8 text-center">
            <Cloud className="mx-auto size-8 text-ink-faint" aria-hidden />
            <p className="mt-3 text-sm font-semibold text-ink">
              Previsão temporariamente indisponível.
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              {failed
                ? "Não foi possível consultar o serviço meteorológico — tente novamente em instantes."
                : "Ainda não há dados meteorológicos para esta cidade."}
            </p>
          </div>
        )}
      </div>
    </>
  );
}
