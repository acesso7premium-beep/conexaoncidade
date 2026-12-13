import { NextResponse } from "next/server";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { apiError } from "@/lib/api/response";
import { getAdMetrics } from "@/lib/ads/metrics";

/**
 * PRT 012 ADENDO 002 — AD209 — exportação CSV dos relatórios publicitários.
 * Proteção contra injeção de fórmulas: valores iniciados por = + - @ são
 * prefixados com apóstrofo. BOM UTF-8 para Excel. Acesso administrativo.
 */
function csvSafe(value: unknown): string {
  const s = String(value ?? "");
  if (/^[=+\-@]/.test(s)) return `'${s}`;
  return s;
}

function esc(v: unknown): string {
  const s = csvSafe(v);
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(req: Request) {
  const { session, response } = await guardAdminApi();
  if (!session) return response;
  if (!canManageTaxonomy(session.role)) {
    return apiError("forbidden", "Sem permissão para relatórios publicitários.", 403);
  }
  const url = new URL(req.url);
  const days = Number.parseInt(url.searchParams.get("dias") ?? "30", 10) || 30;
  const since = new Date(Date.now() - days * 24 * 3600 * 1000);
  const m = await getAdMetrics({ since }, { comercial: true });

  const rows: string[] = [];
  rows.push("indicador;valor");
  rows.push(`periodo_dias;${days}`);
  rows.push(`impressoes_elegiveis;${m.impressions}`);
  rows.push(`cliques_validos;${m.clicks}`);
  rows.push(`ctr_percent;${m.ctr === "N/A" ? "N/A" : m.ctr}`);
  rows.push(`eventos_excluidos_sinteticos;${m.excludedEvents}`);
  rows.push(`eventos_nao_classificados;${m.unclassifiedEvents}`);
  rows.push(`gerado_em;${new Date().toISOString()}`);
  rows.push("");
  rows.push("dispositivo;impressoes;cliques;ctr");
  for (const [device, c] of Object.entries(m.byDevice).sort()) {
    rows.push([esc(device), c.impressions, c.clicks, c.ctr === "N/A" ? "N/A" : c.ctr].join(";"));
  }
  rows.push("");
  rows.push("slot;impressoes;cliques;ctr");
  for (const [slot, c] of Object.entries(m.bySlot).sort()) {
    rows.push([esc(slot), c.impressions, c.clicks, c.ctr === "N/A" ? "N/A" : c.ctr].join(";"));
  }

  const csv = "\uFEFF" + rows.join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="relatorio-publicitario-${days}d.csv"`,
    },
  });
}
