import { and, asc, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { events, jobs, services } from "@/lib/db/schema/editorial";
import { cities } from "@/lib/db/schema/taxonomy";
import type { EventSummary } from "@/lib/types/content";

/**
 * Dados de Agenda, Empregos e Serviços (seções 9, 28, 29).
 * Fonte única para as páginas públicas e a API.
 */

export interface EventFilters {
  /** "hoje" | "amanha" | "fds" | "semana" | undefined */
  when?: string;
  citySlug?: string;
  categorySlug?: string;
}

/** Converte "hoje/amanha/fds/semana" em intervalo de datas (America/Sao_Paulo). */
export function whenToDateRange(when?: string): { start?: string; end?: string } {
  if (!when) return {};
  const now = new Date();
  const fmt = (d: Date) => {
    // Data local (America/Sao_Paulo) formatada como YYYY-MM-DD
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  };
  const addDays = (base: Date, days: number) => {
    const d = new Date(base);
    d.setDate(d.getDate() + days);
    return d;
  };

  switch (when) {
    case "hoje":
      return { start: fmt(now), end: fmt(now) };
    case "amanha": {
      const tomorrow = addDays(now, 1);
      return { start: fmt(tomorrow), end: fmt(tomorrow) };
    }
    case "fds": {
      // Próximo sábado e domingo
      const day = now.getDay(); // 0=domingo
      const saturday = addDays(now, day === 6 ? 0 : 6 - day);
      return { start: fmt(saturday), end: fmt(addDays(saturday, 1)) };
    }
    case "semana": {
      return { start: fmt(now), end: fmt(addDays(now, 7)) };
    }
    default:
      return {};
  }
}

export async function getEvents(filters: EventFilters = {}): Promise<EventSummary[]> {
  const db = getDb();
  if (!db) return [];

  const conditions = [eq(events.isActive, true)];
  const range = whenToDateRange(filters.when);
  if (range.start) conditions.push(gte(events.date, range.start));
  if (range.end) conditions.push(lte(events.date, range.end));

  if (filters.citySlug) {
    const city = await db.query.cities.findFirst({ where: eq(cities.slug, filters.citySlug) });
    if (!city) return [];
    conditions.push(eq(events.cityId, city.id));
  }

  const rows = await db.query.events.findMany({
    where: and(...conditions),
    with: { city: true, category: true },
    orderBy: [asc(events.date), asc(events.timeStart)],
    limit: 200,
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    date: row.date,
    timeStart: row.timeStart,
    timeEnd: row.timeEnd,
    city: row.city ? { slug: row.city.slug, name: row.city.name } : null,
    local: row.local,
    address: row.address,
    category: row.category ? { slug: row.category.slug, name: row.category.name } : null,
    imageUrl: row.imageUrl,
    price: row.price,
    url: row.url,
    organizer: row.organizer,
  }));
}

export interface JobSummary {
  id: string;
  empresa: string;
  cargo: string;
  city: { slug: string; name: string } | null;
  salary: string | null;
  type: string | null;
  modality: string | null;
  description: string | null;
  requirements: string | null;
  date: string | null;
  deadline: string | null;
  source: string | null;
  url: string | null;
}

export async function getJobs(citySlug?: string): Promise<JobSummary[]> {
  const db = getDb();
  if (!db) return [];

  const conditions = [eq(jobs.isActive, true)];
  if (citySlug) {
    const city = await db.query.cities.findFirst({ where: eq(cities.slug, citySlug) });
    if (!city) return [];
    conditions.push(eq(jobs.cityId, city.id));
  }

  const rows = await db.query.jobs.findMany({
    where: and(...conditions),
    with: { city: true },
    orderBy: [asc(jobs.deadline)],
    limit: 200,
  });

  return rows.map((row) => ({
    id: row.id,
    empresa: row.empresa,
    cargo: row.cargo,
    city: row.city ? { slug: row.city.slug, name: row.city.name } : null,
    salary: row.salary,
    type: row.type,
    modality: row.modality,
    description: row.description,
    requirements: row.requirements,
    date: row.date,
    deadline: row.deadline,
    source: row.source,
    url: row.url,
  }));
}

export interface ServiceData {
  slug: string;
  name: string;
  description: string | null;
  icon: string | null;
  url: string | null;
}

export async function getServicesData(): Promise<ServiceData[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.query.services.findMany({
    where: eq(services.isActive, true),
    orderBy: [asc(services.position), asc(services.name)],
  });
  return rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    description: row.description,
    icon: row.icon,
    url: row.url,
  }));
}
