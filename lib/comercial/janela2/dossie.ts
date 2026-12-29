/**
 * PRT 020 ADENDO 012 — FASE E: MONTAGEM DO DOSSIÊ (builder puro).
 * Relatório rascunho → revisão → CONGELADO: PDF real pelo gerador
 * homologado (buildPdf), ZIP com manifesto SHA-256, QR para o
 * verificador minimizado. PI é TEXTUAL (1040.4 nunca vira número);
 * NF imutável — nada é gerado/emendado/assinado aqui; revisões
 * posteriores criam OUTRO snapshot (hash novo), nunca reescrevem.
 */

import { createHash } from "node:crypto";
import {
  buildPdf,
  wrapText,
  type PdfPageContent,
} from "@/lib/comercial/janela2/pdf";

export interface DossieCampanha {
  nome: string;
  status: string;
  faseAtual: string;
  inicioContrato: string | null;
  fimContrato: string | null;
  exibicaoInicio: string | null;
  exibicaoFim: string | null;
}

export interface DossiePi {
  piNumber: string; // TEXTUAL — nunca converter para número
  status: string;
  competencia: string | null;
  advertiserName: string | null;
  agencyName: string | null;
  vehicleName: string | null;
}

export interface DossieMetricas {
  porFase: Record<string, { clique: number; render_servido: number; impressao_visivel: number }>;
  ctrContratual: number | "N/D";
  totalValidos: number;
}

export interface DossieChecks {
  code: string;
  severity: string;
  status: string;
}

export interface DossieEntrada {
  campanha: DossieCampanha;
  pi: DossiePi | null;
  checks: DossieChecks[];
  metricas: DossieMetricas;
  capturas: { label: string; sha256: string; viewport: string }[];
  lacunas: string[];
  geradoEm: string;
  identificador: string; // id opaco do snapshot congelado
}

const PAGE_H = 842; // A4 em pontos (595×842)
const PAGE_W = 595;
const MARGIN = 48;

function texto(pages: PdfPageContent[], y: number, size: number, text: string, bold = false) {
  pages[pages.length - 1].texts.push({ x: MARGIN, y, size, text, bold });
}

function titulo(pages: PdfPageContent[], text: string) {
  pages.push({ size: { kind: "a4", orientation: "portrait" }, texts: [], images: [] });
  pages[pages.length - 1].texts.push({ x: MARGIN, y: 60, size: 18, text, bold: true });
}

function rodape(pages: PdfPageContent[], label: string, geradoEm: string) {
  const y = PAGE_H - 40;
  pages[pages.length - 1].texts.push({
    x: MARGIN,
    y,
    size: 8,
    text: `${label} — gerado ${geradoEm} (UTC). Snapshot CONGELADO; revisões criam outro hash.`,
  });
}

/**
 * Monta as páginas do dossiê (A4) — dados REAIS passados pelo chamador;
 * nenhuma invenção: ausência vira lacuna explícita.
 */
export function montarDossiePages(entrada: DossieEntrada): PdfPageContent[] {
  const pages: PdfPageContent[] = [];
  const c = entrada.campanha;

  titulo(pages, "Dossiê de Veiculação — Portal Conexão na Cidade");
  texto(pages, 90, 11, `Campanha: ${c.nome}`);
  texto(pages, 106, 11, `Status: ${c.status} · Fase atual: ${c.faseAtual}`);
  texto(pages, 122, 11, `Contrato: ${c.inicioContrato ?? "—"} → ${c.fimContrato ?? "—"} (America/Sao_Paulo)`);
  texto(pages, 138, 11, `Exibição: ${c.exibicaoInicio ?? "—"} → ${c.exibicaoFim ?? "—"}`);
  if (entrada.pi) {
    texto(pages, 162, 11, `PI (textual): ${entrada.pi.piNumber} · status ${entrada.pi.status}`);
    texto(pages, 178, 11, `Anunciante: ${entrada.pi.advertiserName ?? "—"} · Agência: ${entrada.pi.agencyName ?? "—"} · Veículo: ${entrada.pi.vehicleName ?? "—"}`);
    texto(pages, 194, 11, `Competência: ${entrada.pi.competencia ?? "—"}`);
  } else {
    texto(pages, 162, 11, "PI: não vinculada (lacuna documental — nunca inventar)");
  }
  texto(pages, 218, 11, "Cortesia e histórico NUNCA contam como entrega contratual.");
  texto(pages, 234, 11, "Identificador do snapshot (opaco):", true);
  texto(pages, 250, 9, entrada.identificador);
  rodape(pages, "Dossiê", entrada.geradoEm);

  titulo(pages, "Métricas por fase (fonte única do portal)");
  let y = 90;
  for (const [fase, m] of Object.entries(entrada.metricas.porFase)) {
    texto(pages, y, 10, `${fase}: cliques ${m.clique} · impressão visível ${m.impressao_visivel} · render servido ${m.render_servido}`);
    y += 16;
  }
  texto(pages, y + 4, 10, `CTR (contratual): ${entrada.metricas.ctrContratual === "N/D" ? "N/D" : entrada.metricas.ctrContratual + "%"} · total válido: ${entrada.metricas.totalValidos}`);
  y += 30;
  texto(pages, y, 9, "Definições: render servido ≠ visibilidade; clique ≠ visita confirmada;");
  texto(pages, y + 14, 9, "denominador ausente → N/D; dias sem eventos = LACUNAS (nunca zero).");
  rodape(pages, "Métricas", entrada.geradoEm);

  titulo(pages, "Conferências documentais (REF-01..05)");
  y = 90;
  if (entrada.checks.length === 0) {
    texto(pages, y, 10, "Nenhuma conferência registrada (lacuna documental explícita).");
    y += 16;
  }
  for (const ch of entrada.checks) {
    texto(pages, y, 10, `${ch.code} — severidade ${ch.severity} — status ${ch.status}`);
    y += 16;
  }
  y += 10;
  texto(pages, y, 9, "NF é IMUTÁVEL: este dossiê não gera, emenda ou assina NF/fiscal/");
  texto(pages, y + 14, 9, "proposta/carta — autorização e confirmação reais são pré-requisitos.");
  rodape(pages, "Conferências", entrada.geradoEm);

  titulo(pages, "Evidências de captura");
  y = 90;
  if (entrada.capturas.length === 0) {
    texto(pages, y, 10, "Sem capturas (limitação registrada — nunca simular).");
    y += 16;
  }
  for (const cap of entrada.capturas) {
    texto(pages, y, 9, `${cap.label} (${cap.viewport}): sha256 ${cap.sha256.slice(0, 24)}…`);
    y += 14;
  }
  y += 10;
  texto(pages, y, 9, "Captura de teste NÃO vale como impressão contratual nem prova de");
  texto(pages, y + 14, 9, "período inteiro — rotação e timing registrados como limitação.");
  if (entrada.lacunas.length > 0) {
    texto(pages, y + 34, 9, `Lacunas registradas: ${entrada.lacunas.join("; ")}`);
  }
  rodape(pages, "Evidências", entrada.geradoEm);

  return pages;
}

/** Constrói o PDF congelado (Uint8Array) e o hash SHA-256 do artefato. */
export function congelarDossiePdf(entrada: DossieEntrada): { pdf: Uint8Array; sha256: string } {
  const pdf = buildPdf(montarDossiePages(entrada), { title: `Dossiê ${entrada.campanha.nome}` });
  const sha256 = createHash("sha256").update(Buffer.from(pdf)).digest("hex");
  return { pdf, sha256 };
}

export interface ManifestoItem {
  caminho: string;
  sha256: string;
  bytes: number;
  descricao: string;
}

/** Manifesto SHA-256 do ZIP (texto canônico, uma linha por item). */
export function manifestoTexto(itens: ManifestoItem[], geradoEm: string): string {
  const header = [
    "# MANIFESTO SHA-256 — Dossiê Portal Conexão na Cidade",
    `# gerado: ${geradoEm} (UTC) — snapshot CONGELADO`,
    "# conferir: sha256sum -c <(grep -v '^#' manifesto.txt)  (ou equivalente)",
    "",
  ].join("\n");
  const body = itens.map((i) => `${i.sha256}  ${i.caminho}  ${i.bytes}  ${i.descricao}`).join("\n");
  return `${header}${body}\n`;
}

/** Quebras de linha seguras para o PDF (WinAnsi — nunca quebrar o builder). */
export function linhaSegura(textoBruto: string, maxChars = 90): string[] {
  return wrapText(textoBruto, maxChars);
}
