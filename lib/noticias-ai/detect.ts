/**
 * DETECÇÃO AUTOMÁTICA DE ENTRADA (seção 17 do Notícias AI).
 * Funções puras e testáveis: o editor cola texto, URLs ou JSON e o
 * sistema detecta o tipo — sem obrigar escolha de formato.
 */

export type DetectedType = "url" | "lote" | "json" | "texto" | "vazio";

export interface DetectionResult {
  type: DetectedType;
  urls?: string[];
  json?: unknown;
  lines?: string[];
  message: string;
}

const URL_PATTERN = /^https?:\/\/\S+$/i;

function extractUrls(lines: string[]): string[] {
  return lines
    .map((line) => line.trim())
    .filter((line) => URL_PATTERN.test(line));
}

export function detectInput(input: string): DetectionResult {
  const text = (input ?? "").trim();
  if (!text) {
    return { type: "vazio", message: "Cole uma notícia, release, URL, várias URLs ou JSON." };
  }

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  // JSON: tenta parsear — considera JSON editorial quando tem "noticias"
  const trimmed = text.replace(/^﻿/, "");
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      return {
        type: "json",
        json: parsed,
        message: "JSON detectado — será validado pelo schema editorial.",
      };
    } catch {
      // Não é JSON válido — segue como texto (o validador JSON informará o erro).
      return { type: "texto", message: "Texto detectado (o conteúdo parece JSON, mas é inválido).", lines };
    }
  }

  const urls = extractUrls(lines);
  if (urls.length === 1 && lines.length === 1) {
    return { type: "url", urls, message: "URL única detectada." };
  }
  if (urls.length >= 2 && urls.length === lines.length) {
    return { type: "lote", urls, message: `Lote de ${urls.length} URLs detectado.` };
  }
  if (urls.length >= 1 && urls.length < lines.length) {
    return {
      type: "texto",
      lines,
      message: "Texto com URLs detectado — as URLs serão extraídas como referências.",
    };
  }
  return { type: "texto", lines, message: "Texto detectado (release, comunicado ou nota)." };
}

/** Extrai URLs de um texto livre (usado pelo modo texto com referências). */
export function extractUrlsFromText(input: string): string[] {
  return extractUrls((input ?? "").split(/\r?\n/));
}
