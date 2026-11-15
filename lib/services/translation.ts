/**
 * SERVIÇO DE TRADUÇÃO (seções 45-64) — DeepSeek (JSON mode).
 * A notícia em PT é SEMPRE a fonte; EN/ES são versões derivadas.
 * Preserva rigorosamente fatos (nomes, datas, valores, siglas) e a
 * estrutura HTML editorial permitida. NUNCA grava sobre a original.
 */

export interface TranslatedArticle {
  title: string;
  subtitle: string | null;
  summary: string | null;
  content: string; // HTML com as mesmas tags permitidas
  seo_title: string | null;
  seo_description: string | null;
  slug: string;
}

const ALLOWED_TAGS = ["p", "h2", "blockquote", "strong", "ul", "li"];

const SYSTEM_PROMPT = `Você é tradutor jornalístico profissional do Portal Conexão na Cidade.
Traduza notícias do português brasileiro para o idioma solicitado com rigor editorial:
- NUNCA altere fatos: nomes próprios, números, datas, valores, endereços, cargos,
  órgãos públicos, siglas (mantenha a sigla original com a tradução entre parênteses
  quando útil), declarações e cronogramas permanecem exatamente os mesmos.
- NÃO resuma nem omita informação. Traduza o conteúdo COMPLETO.
- Preserve EXATAMENTE a estrutura HTML: use apenas as tags <p>, <h2>, <blockquote>,
  <strong>, <ul>, <li>. Mantenha <strong> nos mesmos trechos (lide) e <h2> nos mesmos
  intertítulos.
- O slug deve ser curto, em kebab-case, refletindo o título traduzido.
- Responda SOMENTE com JSON válido no formato:
{"title":"...","subtitle":"...|null","summary":"...|null","content":"<p>...</p>","seo_title":"...|null","seo_description":"...|null","slug":"..."}`;

const USER_PROMPT = (lang: string, article: {
  title: string;
  subtitle: string | null;
  summary: string | null;
  content: string;
}): string => `Idioma: ${lang}

TÍTULO:
${article.title}

SUBTÍTULO:
${article.subtitle ?? "(sem subtítulo)"}

RESUMO:
${article.summary ?? "(sem resumo)"}

CONTEÚDO (HTML):
${article.content}`;

function extractJson(raw: string): Record<string, unknown> {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Resposta do tradutor sem JSON.");
  }
  return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
}

function sanitizeTranslatedHtml(html: unknown): string {
  // Aceita somente as tags do padrão editorial; escapa o resto (segurança §55).
  const raw = String(html ?? "");
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<(\/?)(?!p\b|h2\b|blockquote\b|strong\b|ul\b|li\b|br\b)[a-z0-9]+[^>]*>/gi, "")
    .replace(/ on\w+="[^"]*"/gi, "")
    .replace(/ href="javascript:[^"]*"/gi, ' href="#"');
}

export async function translateArticle(
  language: "en" | "es",
  article: { title: string; subtitle: string | null; summary: string | null; content: string },
  slugBase: string
): Promise<TranslatedArticle> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY não configurada no servidor.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);

  try {
    const response = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: USER_PROMPT(language === "en" ? "inglês" : "espanhol", article) },
        ],
        temperature: 0.2,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`API de tradução respondeu ${response.status}.`);
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw = data.choices?.[0]?.message?.content ?? "";
    const parsed = extractJson(raw);

    const title = String(parsed.title ?? "").trim();
    if (!title) throw new Error("Tradução sem título.");

    return {
      title,
      subtitle: parsed.subtitle ? String(parsed.subtitle) : null,
      summary: parsed.summary ? String(parsed.summary) : null,
      content: sanitizeTranslatedHtml(parsed.content),
      seo_title: parsed.seo_title ? String(parsed.seo_title).slice(0, 60) : null,
      seo_description: parsed.seo_description ? String(parsed.seo_description).slice(0, 160) : null,
      slug: `${language === "en" ? "en-" : "es-"}${slugBase}`.slice(0, 120),
    };
  } finally {
    clearTimeout(timeout);
  }
}
