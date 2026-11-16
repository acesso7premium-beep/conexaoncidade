/**
 * CURADORIA DE FOTOS LICENCIADAS — PRT 019 · MÓDULO A/B
 * =====================================================================
 * Busca candidatas no Wikimedia Commons para os 9 serviços e as 10
 * cidades do Portal Conexão na Cidade, valida licenciamento, baixa,
 * converte para WebP (ImageMagick), calcula SHA-256 e gera o catálogo
 * lib/editorial/licensed-photos.ts (fonte única da verdade).
 *
 * FASE 1 — relatório (não baixa nada):
 *   npx tsx curate-photos-prt019.ts --report
 *   → lista os 5 melhores candidatos por alvo com licença/autor/título.
 *
 * FASE 2 — aplicar (baixa o escolhido de cada alvo):
 *   npx tsx curate-photos-prt019.ts --apply [--pick slug=File:Title ...]
 *   → sem --pick usa o melhor candidato automático (licença + tamanho +
 *     proporção paisagem); com --pick força a escolha revisada.
 *
 * REGRAS DE LICENCIAMENTO (nunca relaxar):
 *   · Aceitas: CC0 / Public domain / PDM / CC BY* / CC BY-SA*.
 *   · Recusadas: CC BY-NC*, CC BY-ND*, "All rights reserved", sem licença.
 *   · Atribuição obrigatória preservada no catálogo (autor + página do
 *     arquivo + licença) e exibida junto à foto onde ela aparece.
 *   · Alt em pt-BR derivado do título/descrição do arquivo.
 *
 * Seguro re-executar: baixa de novo e regenera o catálogo deterministicamente
 * (salvo alterações na API do Commons).
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const API = "https://commons.wikimedia.org/w/api.php";
const USER_AGENT = "PortalConexaoNaCidade/1.0 (PRT019 curadoria de fotos licenciadas)";
const THUMB_WIDTH = 1280;

/** Licenças aceitas — exatamente como vêm em LicenseShortName. */
const ACCEPTED_LICENSES = new Set([
  "CC0",
  "Public domain",
  "PDM",
  "CC BY 1.0", "CC BY 2.0", "CC BY 2.5", "CC BY 3.0", "CC BY 4.0", "CC BY",
  "CC BY-SA 1.0", "CC BY-SA 2.0", "CC BY-SA 2.5", "CC BY-SA 3.0", "CC BY-SA 4.0", "CC BY-SA",
]);
/** Títulos excluídos (brasões, bandeiras, mapas, logotipos…). */
const EXCLUDED_TITLE = /(bras[aã]o|coat of arms|bandeira|flag|logo|logotipo|mapa|map of|selo|escudo|emblema|hino|anthem|shield|placa)/i;

interface Target {
  slug: string;
  kind: "city" | "service";
  label: string;
  query: string;
}

const TARGETS: Target[] = [
  // 9 serviços (ordem da home)
  { slug: "empregos", kind: "service", label: "Empregos", query: "filetype:bitmap Poupatempo" },
  { slug: "concursos", kind: "service", label: "Concursos", query: "Enem prova" },
  { slug: "saude", kind: "service", label: "Saúde", query: "unidade básica de saúde SUS Brasil" },
  { slug: "transito", kind: "service", label: "Trânsito", query: "trânsito avenida Brasil" },
  { slug: "educacao", kind: "service", label: "Educação", query: "escola pública Brasil alunos" },
  { slug: "eventos", kind: "service", label: "Eventos", query: "festa junina" },
  { slug: "documentos", kind: "service", label: "Documentos", query: "carteira de identidade documento Brasil" },
  { slug: "beneficios", kind: "service", label: "Benefícios", query: "assistência social Brasil" },
  { slug: "cursos", kind: "service", label: "Cursos", query: "sala de aula alunos" },
  // 10 cidades (ordem alfabética)
  { slug: "barueri", kind: "city", label: "Barueri", query: "Barueri São Paulo" },
  { slug: "carapicuiba", kind: "city", label: "Carapicuíba", query: "Carapicuíba" },
  { slug: "cotia", kind: "city", label: "Cotia", query: "Cotia São Paulo" },
  { slug: "embu-das-artes", kind: "city", label: "Embu das Artes", query: "Embu das Artes" },
  { slug: "ibiuna", kind: "city", label: "Ibiúna", query: "Ibiúna São Paulo" },
  { slug: "itapecerica-da-serra", kind: "city", label: "Itapecerica da Serra", query: "Itapecerica da Serra" },
  { slug: "itapevi", kind: "city", label: "Itapevi", query: "Itapevi São Paulo" },
  { slug: "osasco", kind: "city", label: "Osasco", query: "Osasco São Paulo" },
  { slug: "sao-roque", kind: "city", label: "São Roque", query: "São Roque São Paulo" },
  { slug: "vargem-grande-paulista", kind: "city", label: "Vargem Grande Paulista", query: "Vargem Grande Paulista" },
];

interface Candidate {
  title: string;
  width: number;
  height: number;
  bytes: number;
  thumbUrl: string;
  thumbWidth: number;
  thumbHeight: number;
  originalUrl: string;
  license: string;
  licenseUrl: string;
  author: string;
  description: string;
  filePage: string;
  score: number;
  reject?: string;
}

interface CommonsImageInfo {
  title: string;
  imageinfo?: {
    url?: string;
    thumburl?: string;
    thumbwidth?: number;
    thumbheight?: number;
    width?: number;
    height?: number;
    size?: number;
    extmetadata?: Record<string, { value?: string }>;
    descriptionurl?: string;
  }[];
}

function stripHtml(text: string | undefined): string {
  return (text ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function searchCandidates(query: string): Promise<Candidate[]> {
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: query,
    gsrnamespace: "6",
    gsrlimit: "8",
    prop: "imageinfo",
    iiprop: "url|extmetadata|size",
    iiurlwidth: String(THUMB_WIDTH),
    format: "json",
  });
  // Commons limita requisições: 2,5s entre buscas + retry em 429.
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const res = await fetch(`${API}?${params}`, {
        signal: controller.signal,
        headers: { "User-Agent": USER_AGENT },
      });
      if (res.status === 429) {
        lastError = new Error("HTTP 429");
      } else if (res.ok) {
        const data = (await res.json()) as { query?: { pages?: Record<string, CommonsImageInfo> } };
        const pages = Object.values(data.query?.pages ?? {});
        const out: Candidate[] = [];
        for (const page of pages) {
          const info = page.imageinfo?.[0];
          if (!info?.url || !info.thumburl) continue;
          const meta = info.extmetadata ?? {};
          const license = stripHtml(meta.LicenseShortName?.value) || stripHtml(meta.License?.value);
          const ext = (info.url.split("?")[0].match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
          const title = page.title.replace(/^File:/, "");
          let reject: string | undefined;
          if (!ACCEPTED_LICENSES.has(license)) reject = `licença "${license || "desconhecida"}" recusada`;
          if (!["jpg", "jpeg", "png", "webp"].includes(ext)) reject = `formato .${ext} sem raster garantido`;
          if (EXCLUDED_TITLE.test(title)) reject = "título excluído (brasão/bandeira/mapa/logo)";
          if ((info.width ?? 0) < 800) reject = `largura original ${info.width}px < 800px`;
          const aspect = (info.width ?? 1) / (info.height ?? 1);
          const landscapeBonus = aspect >= 1.2 && aspect <= 1.9 ? 1 : aspect > 1.9 ? 0.4 : 0;
          const licenseTier =
            license === "CC0" || license === "Public domain" || license === "PDM" ? 3
            : license.startsWith("CC BY-SA") ? 2.4 : 2.8;
          const sizeScore = Math.min((info.width ?? 0), THUMB_WIDTH) / THUMB_WIDTH * 2;
          const jpgBonus = ext === "jpg" || ext === "jpeg" ? 0.5 : 0;
          out.push({
            title,
            width: info.width ?? 0,
            height: info.height ?? 0,
            bytes: info.size ?? 0,
            thumbUrl: info.thumburl,
            thumbWidth: info.thumbwidth ?? 0,
            thumbHeight: info.thumbheight ?? 0,
            originalUrl: info.url,
            license,
            licenseUrl: stripHtml(meta.LicenseUrl?.value) || info.descriptionurl || "",
            author: stripHtml(meta.Artist?.value) || "desconhecido",
            description: stripHtml(meta.ImageDescription?.value),
            filePage: info.descriptionurl ?? "",
            score: licenseTier + sizeScore + landscapeBonus + jpgBonus,
            reject,
          });
        }
        return out.sort((a, b) => b.score - a.score);
      } else {
        lastError = new Error(`HTTP ${res.status}`);
      }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("erro");
    } finally {
      clearTimeout(timer);
    }
    await sleep(5000 * (attempt + 1));
  }
  throw lastError ?? new Error("falha na busca");
}

function parsePicks(argv: string[]): Map<string, string> {
  const picks = new Map<string, string>();
  const idx = argv.indexOf("--pick");
  if (idx >= 0) {
    for (let i = idx + 1; i < argv.length; i++) {
      const arg = argv[i];
      if (arg.startsWith("--")) break;
      const eq = arg.indexOf("=");
      if (eq > 0) picks.set(arg.slice(0, eq), arg.slice(eq + 1));
    }
  }
  return picks;
}

/** Alts e autores curados (pt-BR) — determinísticos em qualquer regeneração. */
const ALT_OVERRIDES: Record<string, string> = {
  empregos: "Unidade do Poupatempo em São Paulo",
  concursos: "Estudantes no segundo dia de provas do Enem 2017, no Rio de Janeiro",
  saude: "Centro Municipal de Saúde de São João do Oeste, Santa Catarina",
  transito: "Trânsito na Avenida Senador Ruy Carneiro, João Pessoa (PB)",
  educacao: "Banda de alunos de escola pública de Brasília em comemoração de aniversário",
  eventos: "Festa junina na Paróquia de São Francisco Xavier do Engenho Velho, Rio de Janeiro",
  documentos: "Novo modelo da carteira de identidade brasileira (versão em cartão de plástico)",
  beneficios: "Ação de assistência social em abrigo, Porto Alegre (RS)",
  cursos: "Alunos em sala de aula",
  barueri: "Vista de Barueri, São Paulo",
  carapicuiba: "Vista aérea do centro de Carapicuíba com o terminal rodoferroviário",
  cotia: "Vista do centro de Cotia, São Paulo",
  "embu-das-artes": "Coreto da Praça das Artes, Embu das Artes, São Paulo",
  ibiuna: "Paisagem de Ibiúna, interior de São Paulo",
  "itapecerica-da-serra": "Entardecer em Itapecerica da Serra com o Santuário Nossa Senhora dos Prazeres",
  itapevi: "Vista do pontilhão de Ambuitá, Itapevi",
  osasco: "Vista de Osasco, São Paulo",
  "sao-roque": "Vista aérea de São Roque (SP)",
  "vargem-grande-paulista": "Área verde protegida do Parque Santo Afonso I, Vargem Grande Paulista",
};

const AUTHOR_OVERRIDES: Record<string, string> = {
  osasco: "Carlos Ebert",
};

function altFor(target: Target): string {
  return ALT_OVERRIDES[target.slug] ?? target.label;
}

function authorFor(target: Target, candidate: Candidate): string {
  return AUTHOR_OVERRIDES[target.slug] ?? candidate.author;
}

async function download(url: string, dest: string): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(dest, buf);
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const mode = process.argv.includes("--report") ? "report" : process.argv.includes("--apply") ? "apply" : "report";
  const picks = parsePicks(process.argv);
  const onlyIdx = process.argv.indexOf("--only");
  const only = onlyIdx >= 0 ? new Set((process.argv[onlyIdx + 1] ?? "").split(",").filter(Boolean)) : null;
  const targets = only ? TARGETS.filter((t) => only.has(t.slug)) : TARGETS;

  if (mode === "report") {
    console.log("RELATÓRIO DE CANDIDATOS — Wikimedia Commons (PRT 019 · MÓDULO A/B)\n");
    for (const target of targets) {
      console.log(`\n═══ ${target.kind.toUpperCase()} ${target.slug} — "${target.query}"`);
      try {
        await sleep(2500);
        const candidates = await searchCandidates(target.query);
        for (const c of candidates.slice(0, 5)) {
          const flag = c.reject ? "✗" : "✓";
          console.log(`${flag} [${c.license}] ${c.width}×${c.height} ${(c.bytes / 1024).toFixed(0)}KB ${c.title}`);
          if (c.reject) console.log(`    motivo: ${c.reject}`);
          else console.log(`    autor: ${c.author.slice(0, 90)}`);
        }
        if (candidates.length === 0) console.log("  (nenhum candidato)");
      } catch (error) {
        console.log(`  ERRO: ${error instanceof Error ? error.message : "?"}`);
      }
    }
    process.exit(0);
  }

  // ── apply ──
  const results: {
    slug: string;
    kind: string;
    label: string;
    ok: boolean;
    picked?: Candidate;
    file?: string;
    sha256?: string;
    alt?: string;
    error?: string;
  }[] = [];

  for (const target of targets) {
    const outDir = join("public", "photos", target.kind === "city" ? "cities" : "services");
    mkdirSync(outDir, { recursive: true });
    const outFile = join(outDir, `${target.slug}.webp`);
    const tmpFile = join("/tmp", `prt019-${target.slug}.img`);
    try {
      await sleep(2500);
      const candidates = await searchCandidates(target.query);
      const pickTitle = picks.get(target.slug);
      const chosen = pickTitle
        ? candidates.find((c) => c.title === pickTitle)
        : candidates.find((c) => !c.reject);
      if (!chosen) {
        results.push({ slug: target.slug, kind: target.kind, label: target.label, ok: false, error: pickTitle ? `arquivo escolhido não encontrado entre candidatos: ${pickTitle}` : "nenhum candidato com licença aceita" });
        console.log(`✗ ${target.slug}: sem candidato válido`);
        continue;
      }
      if (chosen.reject) {
        results.push({ slug: target.slug, kind: target.kind, label: target.label, ok: false, error: `escolhido recusado: ${chosen.reject}` });
        console.log(`✗ ${target.slug}: recusado (${chosen.reject})`);
        continue;
      }
      await download(chosen.thumbUrl, tmpFile);
      execFileSync("convert", [tmpFile, "-resize", `${THUMB_WIDTH}x>`, "-quality", "82", "-strip", outFile]);
      const sha256 = createHash("sha256").update(readFileSync(outFile)).digest("hex");
      const alt = altFor(target);
      results.push({ slug: target.slug, kind: target.kind, label: target.label, ok: true, picked: chosen, file: `/${outDir}/${target.slug}.webp`.replace(/^\/public/, ""), sha256, alt });
      console.log(`✓ ${target.slug}: ${chosen.title} (${chosen.license}) → ${outFile}`);
    } catch (error) {
      results.push({ slug: target.slug, kind: target.kind, label: target.label, ok: false, error: error instanceof Error ? error.message.slice(0, 120) : "erro" });
      console.log(`✗ ${target.slug}: ${error instanceof Error ? error.message.slice(0, 120) : "erro"}`);
    }
  }

  const okResults = results.filter((r) => r.ok);
  const lines = [
    `/**`,
    ` * CATÁLOGO DE FOTOS LICENCIADAS (PRT 019 · MÓDULO A/B) — GERADO`,
    ` * =====================================================================`,
    ` * Fonte: Wikimedia Commons. Atribuição obrigatória em toda exibição.`,
    ` * Regenerar: npx tsx curate-photos-prt019.ts --apply [--pick slug=File:Title ...]`,
    ` * NÃO EDITAR MANUALMENTE — o script é a fonte da verdade.`,
    ` */`,
    `export interface LicensedPhoto {`,
    `  slug: string;`,
    `  kind: "city" | "service";`,
    `  label: string;`,
    `  alt: string;`,
    `  localPath: string;`,
    `  sha256: string;`,
    `  author: string;`,
    `  license: string;`,
    `  licenseUrl: string;`,
    `  sourceUrl: string;`,
    `  attribution: string;`,
    `}`,
    ``,
    `export const LICENSED_PHOTOS: LicensedPhoto[] = [`,
    ...okResults.map((r) => {
      const c = r.picked!;
      const author = authorFor(TARGETS.find((t) => t.slug === r.slug)!, c);
      const attribution = `Foto: ${author} · Wikimedia Commons · ${c.license}${c.filePage ? " · " + c.filePage : ""}`;
      const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      return [
        `  {`,
        `    slug: "${r.slug}",`,
        `    kind: "${r.kind}",`,
        `    label: "${esc(r.label)}",`,
        `    alt: "${esc(r.alt!)}",`,
        `    localPath: "${r.file}",`,
        `    sha256: "${r.sha256}",`,
        `    author: "${esc(author)}",`,
        `    license: "${esc(c.license)}",`,
        `    licenseUrl: "${esc(c.licenseUrl)}",`,
        `    sourceUrl: "${esc(c.filePage)}",`,
        `    attribution: "${esc(attribution)}",`,
        `  },`,
      ].join("\n");
    }),
    `];`,
    ``,
    `export function licensedPhotoOf(kind: "city" | "service", slug: string): LicensedPhoto | null {`,
    `  return LICENSED_PHOTOS.find((p) => p.kind === kind && p.slug === slug) ?? null;`,
    `}`,
    ``,
    `/** Foto da cidade (fallback neutro quando ausente — NewsImage renderiza o placeholder honesto). */`,
    `export function licensedCityPhotoOf(slug: string): LicensedPhoto | null {`,
    `  return licensedPhotoOf("city", slug);`,
    `}`,
    ``,
    `/** Foto do serviço (fallback neutro quando ausente). */`,
    `export function licensedServicePhotoOf(slug: string): LicensedPhoto | null {`,
    `  return licensedPhotoOf("service", slug);`,
    `}`,
    ``,
  ].join("\n");
  writeFileSync(join("lib", "editorial", "licensed-photos.ts"), lines);

  // Evidência JSONL (fora do git? não — rastro do processo, útil p/ homologação)
  const evidenceDir = join("drizzle", "photos-evidence");
  mkdirSync(evidenceDir, { recursive: true });
  writeFileSync(join(evidenceDir, `curation-${new Date().toISOString().replace(/[:.]/g, "-")}.json`), JSON.stringify(results, null, 2));

  console.log(`\nRESUMO: ${okResults.length}/${TARGETS.length} fotos licenciadas aplicadas; catálogo em lib/editorial/licensed-photos.ts`);
  process.exit(okResults.length === TARGETS.length ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
