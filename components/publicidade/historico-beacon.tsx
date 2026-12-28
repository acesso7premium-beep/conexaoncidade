"use client";

import { useEffect } from "react";

interface Props {
  campaignId: string;
  slotNumber: number | null;
  ano: number;
  mes: number;
  active: boolean;
}

/**
 * PRT 020 ADENDO 001 — beacon de visualização HISTÓRICA (métrica
 * separada das impressões comerciais). Visitante anônimo por sessão
 * (sessionStorage), dedup por campanha/espaço/dia no servidor.
 */
export default function HistoricoBeacon({ campaignId, slotNumber, ano, mes, active }: Props) {
  useEffect(() => {
    if (!active || slotNumber === null) return;
    try {
      let visitor = sessionStorage.getItem("hv-visitor");
      if (!visitor) {
        const raw = new Uint8Array(16);
        crypto.getRandomValues(raw);
        visitor = Array.from(raw, (b) => b.toString(16).padStart(2, "0")).join("");
        sessionStorage.setItem("hv-visitor", visitor);
      }
      void fetch("/api/v1/ads/historico/visualizacoes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ campaignId, slotNumber, ano, mes, visitor }),
        keepalive: true,
      });
    } catch {
      // falha de beacon nunca derruba a página
    }
  }, [campaignId, slotNumber, ano, mes, active]);

  return null;
}
