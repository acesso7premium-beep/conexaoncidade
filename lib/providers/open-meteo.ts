import { getDb } from "@/lib/db";
import { cities } from "@/lib/db/schema/taxonomy";
import { eq } from "drizzle-orm";
import type { WeatherProvider } from "@/lib/providers/interfaces";
import type { WeatherData } from "@/lib/types/content";

/**
 * WEATHER PROVIDER — Open-Meteo (open-meteo.com).
 * API gratuita e SEM credencial: cobertura mundial com dados de
 * modelos meteorológicos. Nenhuma chave inventada — o fornecedor
 * realmente não exige autenticação.
 */

const CONDITIONS_PT: Record<number, string> = {
  0: "Céu limpo",
  1: "Predominantemente limpo",
  2: "Parcialmente nublado",
  3: "Nublado",
  45: "Nevoeiro",
  48: "Nevoeiro com geada",
  51: "Garoa leve",
  53: "Garoa",
  55: "Garoa densa",
  61: "Chuva fraca",
  63: "Chuva",
  65: "Chuva forte",
  71: "Neve fraca",
  80: "Pancadas de chuva",
  81: "Pancadas de chuva fortes",
  82: "Tempestade",
  95: "Trovoadas",
  96: "Trovoadas com granizo",
  99: "Trovoadas severas",
};

export const openMeteoWeatherProvider: WeatherProvider = {
  async current(citySlug: string): Promise<WeatherData | null> {
    const db = getDb();
    if (!db) return null;
    const city = await db.query.cities.findFirst({ where: eq(cities.slug, citySlug) });
    if (!city || !city.latitude || !city.longitude) return null;

    const url =
      "https://api.open-meteo.com/v1/forecast" +
      `?latitude=${city.latitude}&longitude=${city.longitude}` +
      "&current=temperature_2m,weather_code" +
      "&daily=temperature_2m_max,temperature_2m_min" +
      "&timezone=America%2FSao_Paulo&forecast_days=1";

    const response = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      headers: { "User-Agent": "ConexaoPortal/1.0 (+https://portal.conexaonacidade.com.br)" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = (await response.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; time?: string };
      daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[] };
    };
    if (!data.current || typeof data.current.temperature_2m !== "number") return null;

    return {
      city: { slug: city.slug, name: city.name, state: city.state ?? "SP" },
      temperatureC: data.current.temperature_2m,
      condition: CONDITIONS_PT[data.current.weather_code ?? -1] ?? "Tempo instável",
      minC: data.daily?.temperature_2m_min?.[0] ?? data.current.temperature_2m,
      maxC: data.daily?.temperature_2m_max?.[0] ?? data.current.temperature_2m,
      observedAt: data.current.time ?? new Date().toISOString(),
    };
  },

  async forecast() {
    // Previsão estendida — evolução futura (docs/ARCHITECTURE.md).
    return [];
  },
};
