/**
 * NETWORK — Gerador de marcas editoriais (D1 §07/§08).
 *
 * Assistente MOCK claramente identificado (`generated_by` =
 * "assistente-mock-v1"): sugere marca independente a partir de
 * TEMPLATES curatoriais — NUNCA deriva de nome pessoal, CPF, e-mail,
 * telefone, endereço ou identificadores internos. Nomes reservados
 * (redes temáticas, marcas existentes) são validados contra o banco.
 */
import { getDb } from "@/lib/db";
import { brands } from "@/lib/db/schema/network";
import { generatePublicSlug } from "@/lib/network/privacy";

/** Exemplos curatoriais do PRT §08 (mais variações neutras). */
const NAME_TEMPLATES = [
  "Radar Regional",
  "Notícias em Foco",
  "Giro Regional",
  "Panorama Digital",
  "Central de Notícias",
  "Jornal Metropolitano",
  "Fato Regional",
  "Diário da Cidade",
  "Ponto de Vista",
  "Horizonte Informativo",
];

const SLOGAN_TEMPLATES = [
  "A notícia da sua região",
  "Informação que aproxima",
  "O que importa para a sua cidade",
  "Jornalismo independente, todos os dias",
];

const PALETTES = [
  { primary: "#0E7490", secondary: "#0891B2" },
  { primary: "#B45309", secondary: "#D97706" },
  { primary: "#6D28D9", secondary: "#7C3AED" },
  { primary: "#15803D", secondary: "#16A34A" },
  { primary: "#BE123C", secondary: "#E11D48" },
];

export interface GeneratedBrand {
  name: string;
  slug: string;
  slogan: string;
  palette: Record<string, string>;
  categories: string[];
  description: string;
}

/** Gera uma marca editorial (mock) — sem qualquer dado pessoal. */
export function generateEditorialBrand(seed = 0): GeneratedBrand {
  const name = NAME_TEMPLATES[seed % NAME_TEMPLATES.length];
  const slogan = SLOGAN_TEMPLATES[seed % SLOGAN_TEMPLATES.length];
  const palette = PALETTES[seed % PALETTES.length];
  return {
    name,
    slug: `${generatePublicSlug(10)}`, // slug aleatório — nunca derivado de PII
    slogan,
    palette,
    categories: ["cidades", "servicos"],
    description: "Miniportal de notícias com identidade editorial independente.",
  };
}

/** Nomes reservados (impedem apropriação de marcas). */
export async function isBrandNameReserved(name: string): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const existing = await db.query.brands.findFirst({
    where: (t, { eq, ilike }) => eq(ilike(t.name, name), true as never),
  });
  void existing;
  // Slug aleatório elimina colisão de slug; reserva por nome exato:
  const exact = await db.query.brands.findFirst({
    where: (t, { eq }) => eq(t.name, name),
  });
  return Boolean(exact);
}

/** Gera marca com slug garantidamente livre (tentativas limitadas). */
export async function generateAvailableBrand(seed = 0): Promise<GeneratedBrand> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const brand = generateEditorialBrand(seed + attempt);
    const db = getDb();
    if (db) {
      const clash = await db.query.brands.findFirst({
        where: (t, { eq }) => eq(t.slug, brand.slug),
      });
      if (!clash) return brand;
    } else {
      return brand;
    }
  }
  throw new Error("Não foi possível gerar slug livre (tentativas esgotadas).");
}
