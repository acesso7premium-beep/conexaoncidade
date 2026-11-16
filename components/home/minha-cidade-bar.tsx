"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Briefcase, CalendarDays, MapPin, Newspaper, Shapes, TrafficCone } from "lucide-react";
import type { CitySummary } from "@/lib/types/content";

const STORAGE_KEY = "conexao:minha-cidade";
const DEFAULT_CITY = "cotia";
const CHANGE_EVENT = "conexao:minha-cidade-changed";

function readCity(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? DEFAULT_CITY;
  } catch {
    return DEFAULT_CITY;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export interface MinhaCidadeBarProps {
  /** Lista ÚNICA de cidades vinda do servidor (nunca duplicada no cliente). */
  cities: CitySummary[];
}

/**
 * MINHA CIDADE (seções 8/15/17) — preferência salva localmente para o
 * visitante; para usuário autenticado será sincronizada no perfil.
 * A personalização prioriza a cidade escolhida sem esconder conteúdo
 * regional importante. Inclui atalhos rápidos da cidade.
 */
export function MinhaCidadeBar({ cities }: MinhaCidadeBarProps) {
  const slug = useSyncExternalStore(subscribe, readCity, () => DEFAULT_CITY);
  const current = cities.find((c) => c.slug === slug) ?? cities[0];

  const onChange = (next: string) => {
    try {
      localStorage.setItem(STORAGE_KEY, next);
      window.dispatchEvent(new Event(CHANGE_EVENT));
    } catch {
      // Sem persistência disponível (modo privado).
    }
  };

  const quickLinks = current
    ? [
        { label: "Últimas", href: `/${current.slug}`, icon: Newspaper },
        { label: "Saúde", href: `/categoria/saude?cidade=${current.slug}`, icon: Shapes },
        { label: "Mobilidade", href: `/categoria/mobilidade?cidade=${current.slug}`, icon: TrafficCone },
        { label: "Empregos", href: `/empregos?cidade=${current.slug}`, icon: Briefcase },
        { label: "Eventos", href: `/agenda?cidade=${current.slug}`, icon: CalendarDays },
        { label: "Serviços", href: "/servicos", icon: Shapes },
      ]
    : [];

  return (
    <section
      id="minha-cidade"
      aria-labelledby="minha-cidade-titulo"
      className="rounded-xl border border-line bg-surface p-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-black"
          >
            <MapPin className="size-5" />
          </span>
          <div>
            <h2 id="minha-cidade-titulo" className="text-sm font-bold text-ink">
              Minha cidade
              {current && <span className="text-ink">: {current.name}</span>}
            </h2>
            <p className="text-xs text-ink-soft">
              Priorizamos o conteúdo da sua cidade na página inicial.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="seletor-cidade" className="sr-only">
            Escolher minha cidade
          </label>
          <select
            id="seletor-cidade"
            value={current?.slug ?? ""}
            onChange={(e) => onChange(e.target.value)}
            className="h-10 rounded-lg border border-line bg-background px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
          >
            {cities.map((city) => (
              <option key={city.slug} value={city.slug}>
                {city.name} · {city.state}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-ink-faint">
            Preferência salva neste dispositivo.{" "}
            <Link href="/minha-conexao" className="font-semibold text-ink hover:underline">
              Crie sua Conexão ID
            </Link>{" "}
            para sincronizar e escolher bairros.
          </p>
        </div>
      </div>

      {quickLinks.length > 0 && (
        <nav aria-label={`Acesso rápido a ${current?.name}`} className="mt-3 flex gap-2 overflow-x-auto border-t border-line pt-3">
          {quickLinks.map((link) => (
            <Link
              key={link.href + link.label}
              href={link.href}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-background px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors hover:border-primary hover:text-ink"
            >
              <link.icon className="size-3.5" aria-hidden />
              {link.label}
            </Link>
          ))}
        </nav>
      )}
    </section>
  );
}
