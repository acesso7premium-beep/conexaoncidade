"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { cities } from "@/lib/config";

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

/**
 * MINHA CIDADE (seção 8) — preferência salva localmente para o visitante;
 * para usuário autenticado será sincronizada no perfil (Fase 10).
 * A personalização prioriza o conteúdo da cidade escolhida, mas nunca
 * esconde notícias relevantes das outras regiões.
 */
export function MinhaCidadeBar() {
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

  return (
    <section
      id="minha-cidade"
      aria-labelledby="minha-cidade-titulo"
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white"
        >
          <MapPin className="size-5" />
        </span>
        <div>
          <h2 id="minha-cidade-titulo" className="text-sm font-bold text-ink">
            Minha cidade
          </h2>
          <p className="text-xs text-ink-soft">
            Priorizamos o conteúdo de {current.name} na sua página inicial.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="seletor-cidade" className="sr-only">
          Escolher minha cidade
        </label>
        <select
          id="seletor-cidade"
          value={current.slug}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 rounded-lg border border-line bg-background px-3 text-sm font-semibold text-ink focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
        >
          {cities.map((city) => (
            <option key={city.slug} value={city.slug}>
              {city.name}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-ink-faint">
          Preferência salva neste dispositivo.{" "}
          <Link href="/minha-conexao" className="font-semibold text-primary-dark hover:underline">
            Crie sua Conexão ID
          </Link>{" "}
          para sincronizar e escolher bairros.
        </p>
      </div>
    </section>
  );
}
