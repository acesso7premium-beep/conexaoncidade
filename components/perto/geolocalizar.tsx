"use client";

import { useState } from "react";
import { LocateFixed, MapPin } from "lucide-react";
import { trackEvent } from "@/lib/analytics/track";
import { cn } from "@/lib/utils";

/** Centro de Cotia (referência pública de geolocalização). */
const COTIA_CENTER = { lat: -23.6039, lng: -46.9186 };

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371; // raio médio da Terra em km
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * GEOLOCALIZAÇÃO CONSENTIDA (Fase 5) — a localização só é solicitada
 * quando o usuário toca no botão (nunca automaticamente). As coordenadas
 * ficam no navegador (distância calculada no cliente) — nada é enviado
 * ao servidor. Sem permissão, a página continua mostrando Cotia.
 */
export function Geolocalizar() {
  const [state, setState] = useState<"idle" | "loading" | "ok" | "denied" | "error">("idle");
  const [distanceKm, setDistanceKm] = useState<number | null>(null);

  const request = () => {
    trackEvent("near_me_click");
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setState("error");
      return;
    }
    setState("loading");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const km = haversineKm(
          position.coords.latitude,
          position.coords.longitude,
          COTIA_CENTER.lat,
          COTIA_CENTER.lng
        );
        setDistanceKm(Math.round(km * 10) / 10);
        setState("ok");
      },
      (error) => {
        setState(error.code === error.PERMISSION_DENIED ? "denied" : "error");
      },
      { timeout: 10_000, maximumAge: 300_000 }
    );
  };

  const statusText =
    state === "ok" && distanceKm !== null
      ? `Você está a ${distanceKm} km do centro de Cotia.`
      : state === "denied"
        ? "Localização não fornecida — mostrando resultados de Cotia."
        : state === "error"
          ? "Não foi possível obter sua localização — mostrando resultados de Cotia."
          : "Use sua localização para ver o que está perto — só com a sua permissão.";

  return (
    <div className="rounded-xl border border-line bg-background p-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-ink"
        >
          <MapPin className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">Perto de você</p>
          <p className="text-xs leading-snug text-ink-soft" aria-live="polite">
            {statusText}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={request}
        disabled={state === "loading"}
        className={cn(
          "mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-black",
          "transition-colors hover:bg-primary-dark disabled:opacity-60",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cnc-red"
        )}
      >
        <LocateFixed className="size-4" aria-hidden />
        {state === "loading"
          ? "Localizando..."
          : state === "ok"
            ? "Atualizar localização"
            : "Usar minha localização"}
      </button>
    </div>
  );
}
