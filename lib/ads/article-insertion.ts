/**
 * INSERÇÃO DE ANÚNCIOS NA MATÉRIA (seções 21-24) — algoritmo seguro.
 *
 * NUNCA quebra HTML: trabalha sobre os limites reais dos blocos de nível
 * superior e só insere DEPOIS de parágrafos fechados (</p>), nunca:
 *   - entre título e subtítulo (o conteúdo integral já exclui o header);
 *   - dentro do lide (primeiro parágrafo);
 *   - no meio de lista/tabela/blockquote (só top-level <p>);
 *   - entre heading e o primeiro parágrafo relacionado;
 *   - em posição que altere o sentido editorial.
 *
 * Quantidade por tamanho de conteúdo (seção 22):
 *   curta (<1500)  → 1 · média (<3000) → 2 · longa (<6000) → 3 · muito longa → 4
 * Sempre com distância mínima entre inserções.
 */
import { parse } from "node-html-parser";

export interface ArticleAdPlan {
  /** Fatias de HTML original, na ordem. */
  chunks: string[];
  /** Códigos AD-ARTICLE-0N na ordem de exibição (adCodes[i] vem após chunks[i]). */
  adCodes: string[];
}

const HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

export function maxArticleAds(textLength: number): number {
  if (textLength < 1500) return 1;
  if (textLength < 3000) return 2;
  if (textLength < 6000) return 3;
  return 4;
}

export function planArticleAds(html: string): ArticleAdPlan {
  if (!html || !html.trim()) return { chunks: [], adCodes: [] };

  const root = parse(html, { comment: false });
  const top = root.childNodes;

  // Blocos de nível superior (elementos + texto significativo)
  const blocks = top.filter((node) => {
    if (node.nodeType !== 1) return false;
    const tag = (node as { rawTagName?: string }).rawTagName?.toLowerCase() ?? "";
    return tag !== "script" && tag !== "style";
  });

  if (blocks.length === 0) return { chunks: [html], adCodes: [] };

  // Comprimento textual para decidir a quantidade (seção 22)
  const textLength = root.structuredText.length;

  let count = maxArticleAds(textLength);
  if (blocks.length < count * 2 + 2) {
    count = Math.min(count, Math.max(1, Math.floor((blocks.length - 2) / 2)));
  }

  // Candidatos: top-level <p>, sem ser o primeiro, e com antecessor que
  // não seja heading (nunca entre heading e o parágrafo relacionado).
  const candidates: number[] = [];
  for (let i = 1; i < blocks.length; i++) {
    const node = blocks[i] as { rawTagName?: string; previousElementSibling?: unknown };
    const tag = node.rawTagName?.toLowerCase() ?? "";
    if (tag !== "p") continue;
    const prev = blocks[i - 1] as { rawTagName?: string };
    const prevTag = prev?.rawTagName?.toLowerCase() ?? "";
    if (HEADING_TAGS.has(prevTag)) continue;
    candidates.push(i);
  }

  if (candidates.length === 0) return { chunks: [html], adCodes: [] };

  // Escolhe pontos distribuídos com distância mínima entre eles
  const chosen: number[] = [];
  const minGap = Math.max(1, Math.floor(candidates.length / (count + 1)));
  let last = -minGap;
  for (const index of candidates) {
    if (chosen.length >= count) break;
    if (index - last < minGap) continue;
    chosen.push(index);
    last = index;
  }
  if (chosen.length === 0) return { chunks: [html], adCodes: [] };

  // Fatia o HTML original nos offsets de fim dos blocos escolhidos
  const chunks: string[] = [];
  const adCodes: string[] = [];
  let cursor = 0;
  chosen.forEach((blockIndex, adIndex) => {
    const node = blocks[blockIndex] as { range: readonly [number, number] };
    const end = node.range[1];
    chunks.push(html.slice(cursor, end));
    adCodes.push(`AD-ARTICLE-0${Math.min(4, adIndex + 1)}`);
    cursor = end;
  });
  chunks.push(html.slice(cursor));

  return { chunks, adCodes };
}
