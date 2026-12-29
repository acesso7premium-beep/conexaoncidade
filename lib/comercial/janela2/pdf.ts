/**
 * PRT 020 ADENDO 003 (JANELA 2) — GERADOR DE PDF MÍNIMO PURO (sem
 * dependências externas). Páginas A4 (retrato/paisagem) e 16:9
 * horizontal; texto selecionável (Helvetica/WinAnsi com acentos);
 * imagens JPEG incorporadas sem recompressão; xref válido. Usado para
 * comprovantes, Analytics e dossiês — tudo rascunho até aprovação.
 */

export type PageSize =
  | { kind: "a4"; orientation: "portrait" | "landscape" }
  | { kind: "widescreen" };

export function pageSizePt(size: PageSize): { width: number; height: number } {
  if (size.kind === "a4") {
    return size.orientation === "portrait"
      ? { width: 595.28, height: 841.89 }
      : { width: 841.89, height: 595.28 };
  }
  // 16:9 — 13,333 × 7,5 polegadas
  return { width: 960, height: 540 };
}

function escapeWinAnsi(text: string): string {
  const map: Record<string, string> = {
    "á": "\\341", "à": "\\340", "â": "\\342", "ã": "\\343", "ä": "\\344", "ç": "\\347",
    "é": "\\351", "è": "\\350", "ê": "\\352", "ë": "\\353", "í": "\\355", "ì": "\\354",
    "î": "\\356", "ï": "\\357", "ó": "\\363", "ò": "\\362", "ô": "\\364", "õ": "\\365",
    "ö": "\\366", "ú": "\\372", "ù": "\\371", "û": "\\373", "ü": "\\374", "ñ": "\\361",
    "Á": "\\301", "À": "\\300", "Â": "\\302", "Ã": "\\303", "Ä": "\\304", "Ç": "\\307",
    "É": "\\311", "È": "\\310", "Ê": "\\312", "Ë": "\\313", "Í": "\\315", "Ì": "\\314",
    "Î": "\\316", "Ï": "\\317", "Ó": "\\323", "Ò": "\\322", "Ô": "\\324", "Õ": "\\325",
    "Ö": "\\326", "Ú": "\\332", "Ù": "\\331", "Û": "\\333", "Ü": "\\334", "Ñ": "\\321",
    "–": "\\226", "—": "\\227", "‘": "\\221", "’": "\\222", "“": "\\223", "”": "\\224",
    "·": "\\267", "×": "\\327", "º": "\\272", "ª": "\\252", "°": "\\260", "®": "\\256",
  };
  return text
    .split("")
    .map((ch) => {
      if (ch === "(") return "\\(";
      if (ch === ")") return "\\)";
      if (ch === "\\") return "\\\\";
      if (ch.charCodeAt(0) < 128) return ch;
      return map[ch] ?? "?";
    })
    .join("");
}

export interface PdfText {
  x: number;
  y: number;
  size: number;
  text: string;
  bold?: boolean;
}

export interface PdfImage {
  x: number;
  y: number;
  width: number;
  height: number;
  jpeg: Uint8Array;
}

export interface PdfPageContent {
  size: PageSize;
  texts: PdfText[];
  images: PdfImage[];
}

type Segment = { kind: "text"; data: string; objId: number } | { kind: "bin"; data: Uint8Array; objId: number };

/** Constrói o PDF completo com xref válido (fase 1: objetos; fase 2: offsets). */
export function buildPdf(pages: PdfPageContent[], meta?: { title?: string }): Uint8Array {
  const enc = new TextEncoder();
  const segments: Segment[] = [];
  const offsets: number[] = [0]; // obj 0 reservado
  let nextId = 1;

  const addTextObj = (body: string): number => {
    const id = nextId++;
    offsets.push(0); // preenchido na fase 2
    segments.push({ kind: "text", data: `${id} 0 obj\n${body}endobj\n`, objId: id });
    return id;
  };
  const addImageObj = (img: PdfImage): number => {
    const id = nextId++;
    offsets.push(0);
    segments.push({
      kind: "text",
      data: `${id} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpeg.length} >>\nstream\n`,
      objId: id,
    });
    segments.push({ kind: "bin", data: img.jpeg, objId: id });
    segments.push({ kind: "text", data: "endstream\nendobj\n", objId: id });
    return id;
  };

  // OBJETO 1 = árvore de páginas (criada ANTES de tudo; /Kids patcheado
  // ao final — página e catálogo referenciam este id, sempre consistente).
  const pagesTreeId = addTextObj(`<< /Type /Pages /Count ${pages.length} /Kids [__KIDS__] >>\n`);
  const treeIndex = segments.length - 1;

  const fontRegularId = addTextObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\n");
  const fontBoldId = addTextObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\n");

  const pageIds: number[] = [];
  for (const p of pages) {
    const dim = pageSizePt(p.size);
    // imagens
    const xobjIds: number[] = [];
    for (const img of p.images) {
      xobjIds.push(addImageObj(img));
    }
    // conteúdo
    let content = "";
    if (p.texts.length > 0) {
      content += "0 0 0 rg\nBT\n";
      for (const t of p.texts) {
        content += `/F${t.bold ? 2 : 1} ${t.size} Tf 1 0 0 1 ${t.x.toFixed(2)} ${t.y.toFixed(2)} Tm (${escapeWinAnsi(t.text)}) Tj\n`;
      }
      content += "ET\n";
    }
    for (let k = 0; k < p.images.length; k++) {
      const img = p.images[k];
      content += `q ${img.width} 0 0 ${img.height} ${img.x.toFixed(2)} ${img.y.toFixed(2)} cm /Im${k + 1} Do Q\n`;
    }
    const xobjPart = xobjIds.map((id, k) => `/Im${k + 1} ${id} 0 R`).join(" ");
    const resources = `<< /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> ${xobjPart ? `/XObject << ${xobjPart} >>` : ""} >>`;
    const contentId = addTextObj(`<< /Length ${content.length} >>\nstream\n${content}endstream\n`);
    pageIds.push(
      addTextObj(
        `<< /Type /Page /Parent ${pagesTreeId} 0 R /MediaBox [0 0 ${dim.width} ${dim.height}] /Resources ${resources} /Contents ${contentId} 0 R >>\n`
      )
    );
  }
  // Patch do /Kids com os ids reais das páginas (objeto criado antes).
  const treeSeg = segments[treeIndex];
  if (treeSeg.kind === "text") {
    treeSeg.data = treeSeg.data.replace("__KIDS__", pageIds.map((id) => `${id} 0 R`).join(" "));
  }
  const infoId = addTextObj(`<< /Title (${escapeWinAnsi(meta?.title ?? "Relatório")}) /Producer (conexao-portal-janela2) /Creator (ATHUSS) >>\n`);
  const catalogId = addTextObj(`<< /Type /Catalog /Pages ${pagesTreeId} 0 R >>\n`);

  // fase 2: offsets (registra o início do PRIMEIRO segmento de cada objeto)
  let running = 0;
  const outParts: Uint8Array[] = [];
  const header = enc.encode("%PDF-1.4\n%âãÏÓ\n");
  running += header.length;
  outParts.push(header);
  let lastObj = 0;
  for (const seg of segments) {
    if (seg.objId !== lastObj) {
      offsets[seg.objId] = running;
      lastObj = seg.objId;
    }
    const bytes = seg.kind === "text" ? enc.encode(seg.data) : seg.data;
    outParts.push(bytes);
    running += bytes.length;
  }

  const xrefOffset = running;
  const xref =
    `xref\n0 ${offsets.length}\n0000000000 65535 f \n` +
    offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  const trailer = `trailer\n<< /Size ${offsets.length} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  outParts.push(enc.encode(xref + trailer));

  const total = new Uint8Array(outParts.reduce((s, b) => s + b.length, 0));
  let pos = 0;
  for (const b of outParts) {
    total.set(b, pos);
    pos += b.length;
  }
  return total;
}

/** Quebra texto em linhas por largura aproximada (Helvetica ~0.5em/char). */
export function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length > maxChars) {
      if (current) lines.push(current.trim());
      current = w;
    } else {
      current = (current + " " + w).trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}
