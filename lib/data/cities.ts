import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { cities } from "@/lib/db/schema/taxonomy";
import { events } from "@/lib/db/schema/editorial";
import { cities as configCities, getCityBySlug as getCityFromConfig } from "@/lib/config";
import { licensedCityPhotoOf } from "@/lib/editorial/licensed-photos";
import type { CitySummary, EventSummary } from "@/lib/types/content";

/**
 * Dados de cidades (Fase 6) — fonte: banco; fallback para a lista de
 * configuração quando o banco não está disponível OU a conexão falha
 * (pré-visualização local nunca vira 404 para cidade legítima —
 * resiliência, seções 63/64).
 *
 * FOTO DA CIDADE (PRT 019 · MÓDULO A/B): foto licenciada do catálogo
 * Wikimedia Commons (lib/editorial/licensed-photos.ts) — licença e
 * autoria registradas lá. Sem foto no catálogo, o placeholder honesto
 * do NewsImage é exibido (fallback neutro).
 */

function withLicensedPhoto(city: CitySummary): CitySummary {
  if (city.imageUrl) return city;
  const licensed = licensedCityPhotoOf(city.slug);
  return {
    ...city,
    imageUrl: licensed?.localPath ?? null,
    imageAlt: licensed?.alt ?? null,
  };
}

export async function getActiveCities(): Promise<CitySummary[]> {
  const db = getDb();
  if (!db) return configCities.map(withLicensedPhoto);
  try {
    const rows = await db.query.cities.findMany({
      where: eq(cities.isActive, true),
      orderBy: [asc(cities.name)],
    });
    if (rows.length === 0) return configCities.map(withLicensedPhoto);
    return rows.map((row) =>
      withLicensedPhoto({ slug: row.slug, name: row.name, state: row.state ?? "SP" }),
    );
  } catch (error) {
    console.error("[cidades] banco indisponível, usando configuração:", (error as Error).message);
    return configCities.map(withLicensedPhoto);
  }
}

export async function getCityBySlugData(slug: string): Promise<CitySummary | null> {
  const db = getDb();
  if (db) {
    try {
      const row = await db.query.cities.findFirst({
        where: eq(cities.slug, slug),
      });
      if (row) {
        return withLicensedPhoto({ slug: row.slug, name: row.name, state: row.state ?? "SP" });
      }
    } catch (error) {
      console.error("[cidades] banco indisponível, usando configuração:", (error as Error).message);
    }
  }
  // Fallback: lista de configuração (cidades iniciais de cobertura)
  const fallback = getCityFromConfig(slug);
  return fallback ? withLicensedPhoto(fallback) : null;
}

/** Agenda da cidade — próximos eventos (seção 28). */
export async function getCityEvents(citySlug: string, limit = 4): Promise<EventSummary[]> {
  const db = getDb();
  if (!db) return [];

  try {
    const city = await db.query.cities.findFirst({ where: eq(cities.slug, citySlug) });
    if (!city) return [];

    const rows = await db.query.events.findMany({
      where: eq(events.cityId, city.id),
      with: { category: true },
      orderBy: [asc(events.date), asc(events.timeStart)],
      limit,
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      date: row.date,
      timeStart: row.timeStart,
      timeEnd: row.timeEnd,
      city: { slug: city.slug, name: city.name },
      local: row.local,
      address: row.address,
      category: row.category ? { slug: row.category.slug, name: row.category.name } : null,
      imageUrl: row.imageUrl,
      price: row.price,
      url: row.url,
      organizer: row.organizer,
    }));
  } catch {
    // Agenda falha isoladamente — a página da cidade continua (seção 64).
    return [];
  }
}
