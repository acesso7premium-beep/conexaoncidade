/**
 * DISTRIBUIÇÃO SOCIAL (seções 25-38/43) — publishers reais por canal.
 * Tokens ficam APENAS no servidor (env) — nunca no frontend (§72).
 * Canais sem credencial retornam nao_configurado (nunca falha fingida).
 */
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { distributionJobs } from "@/lib/db/schema/distribution";

export type ChannelResult =
  | { ok: true; externalId?: string; externalUrl?: string }
  | { ok: false; status: "nao_configurado" | "erro"; error?: string; retryable?: boolean };

const portalUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://conexaonacidade.com.br";

export interface ArticleForDistribution {
  id: string;
  title: string;
  subtitle: string | null;
  summary: string | null;
  slug: string;
  imageCard: string | null;
  imageOg: string | null;
  imageHero: string | null;
  cityName?: string | null;
  categoryName?: string | null;
}

export function socialImage(article: ArticleForDistribution): string | null {
  // Prioridade real: imagem.card → imagem.og → imagem.hero (§34)
  return article.imageCard ?? article.imageOg ?? article.imageHero ?? null;
}

export function socialCaption(article: ArticleForDistribution): string {
  const summary = article.summary ?? article.subtitle ?? "";
  const text = `${article.title}${summary ? `\n\n${summary}` : ""}`;
  return text.length > 900 ? text.slice(0, 897) + "…" : text;
}

async function telegramSend(article: ArticleForDistribution): Promise<ChannelResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHANNEL_ID;
  if (!token || !chatId) return { ok: false, status: "nao_configurado", error: "Token/chat do Telegram não configurados." };

  const url = `${portalUrl}/noticia/${article.slug}`;
  const caption = `${article.title}\n\n${socialCaption(article).slice(article.title.length + 2).slice(0, 600)}\n\nLeia: ${url}`;
  const image = socialImage(article);

  const endpoint = image
    ? `https://api.telegram.org/bot${token}/sendPhoto`
    : `https://api.telegram.org/bot${token}/sendMessage`;

  const body: Record<string, string> = image
    ? { chat_id: chatId, photo: image, caption: caption.slice(0, 1024) }
    : { chat_id: chatId, text: caption.slice(0, 4096) };

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      return { ok: false, status: "nao_configurado", error: `Telegram ${response.status} — token inválido/revogado.`, retryable: false };
    }
    throw new Error(`Telegram respondeu ${response.status}.`);
  }
  const data = (await response.json()) as { result?: { message_id?: number } };
  return { ok: true, externalId: String(data.result?.message_id ?? "") };
}

async function whatsappSend(article: ArticleForDistribution): Promise<ChannelResult> {
  // Evolution API — envio apenas para número explicitamente configurado
  // (anti-spam/consentimento §37). Sem alvo configurado: canal desligado.
  const apiUrl = process.env.EVOLUTION_API_URL ?? "http://127.0.0.1:8080";
  const apiKey = process.env.EVOLUTION_API_KEY;
  const instance = process.env.EVOLUTION_INSTANCE ?? "athus-whatsapp";
  const target = process.env.WHATSAPP_DISTRIBUTION_NUMBER;
  if (!apiKey || !target) {
    return { ok: false, status: "nao_configurado", error: "Evolution token ou número-alvo não configurados." };
  }

  const url = `${portalUrl}/noticia/${article.slug}`;
  const text = `${article.title}\n\nLeia: ${url}`;
  const response = await fetch(`${apiUrl}/message/sendText/${instance}`, {
    method: "POST",
    headers: { apikey: apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ number: target, text }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      return { ok: false, status: "nao_configurado", error: `Evolution ${response.status} — token inválido/revogado.`, retryable: false };
    }
    throw new Error(`Evolution respondeu ${response.status}.`);
  }
  const data = (await response.json()) as { key?: { id?: string } };
  return { ok: true, externalId: data.key?.id };
}

/** Conexão ID — área de Notícias (seções 39-44). */
async function conexaoIdPublish(article: ArticleForDistribution): Promise<ChannelResult> {
  const apiUrl = process.env.CONEXAO_ID_URL ?? "http://127.0.0.1:8102";
  const serviceKey = process.env.CONEXAO_ID_SERVICE_KEY;
  if (!serviceKey) {
    return { ok: false, status: "nao_configurado", error: "CONEXAO_ID_SERVICE_KEY não configurada." };
  }
  const response = await fetch(`${apiUrl}/api/content/news`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Service-Key": serviceKey,
    },
    body: JSON.stringify({
      title: article.title,
      subtitle: article.subtitle ?? undefined,
      summary: article.summary ?? undefined,
      body: article.summary ?? article.title,
      cover_url: socialImage(article) ?? undefined,
      tags: article.cityName ? [article.cityName] : [],
      status: "published",
      author_name: "Portal Conexão na Cidade",
      portal_url: `${portalUrl}/noticia/${article.slug}`,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      return { ok: false, status: "nao_configurado", error: `Conexão ID ${response.status} — service key inválida (verificar .env do serviço).`, retryable: false };
    }
    throw new Error(`Conexão ID respondeu ${response.status}.`);
  }
  const data = (await response.json()) as { id?: string; slug?: string };
  return {
    ok: true,
    externalId: data.id,
    externalUrl: data.slug ? `https://id.conexaonacidade.com.br/noticias/${data.slug}` : undefined,
  };
}

/**
 * CONEXÃO POST (contrato B5 da CP 019) — FASE D: APENAS mock local.
 *
 * Direção do contrato: a CP envia SUGESTÕES ao Portal (PUSH) e o Portal
 * CONFirma a publicação (POST /api/cpost/portal/confirm, X-Service-Key).
 * Em produção o distribution_id virá de portal_suggestions.external_id
 * (CP 019 FASE D — PRT própria, ainda não executada). NESTA FASE a
 * localização usa o filtro `article_ref` do mock local (documentado em
 * 05-FASE-D-05-CONTRATO-PORTAL-CONEXAO-POST.md). Nenhuma chamada externa
 * real; credenciais de produção não são tocadas.
 *
 * §5 (missão): idempotência, retentativas limitadas, auditoria e falha
 * isolada por destino ficam no lado CP (mock) — o Portal apenas confirma
 * e registra o resultado. Sem distribuição vinculada: terminal honesto.
 */
async function conexaoPostConfirm(article: ArticleForDistribution): Promise<ChannelResult> {
  const apiUrl = process.env.CPOST_API_URL ?? "http://127.0.0.1:8139";
  const serviceKey = process.env.CPOST_SERVICE_KEY;
  if (!serviceKey) {
    return {
      ok: false,
      status: "nao_configurado",
      error: "CPOST_SERVICE_KEY não configurada (Conexão Post indisponível).",
    };
  }

  const idempotencyKey = createHash("sha256").update(`portal-confirm:${article.id}`).digest("hex");

  // 1) Localiza a distribuição vinculada à notícia (mock: article_ref = slug).
  const findRes = await fetch(
    `${apiUrl}/api/cpost/portal/suggestions?status=ENVIADA&article_ref=${encodeURIComponent(article.slug)}`,
    { headers: { "X-Service-Key": serviceKey }, signal: AbortSignal.timeout(10_000) }
  );
  if (!findRes.ok) throw new Error(`Conexão Post respondeu ${findRes.status} ao localizar a distribuição.`);
  const found = (await findRes.json()) as { items?: { id: string }[] };
  const distributionId = found.items?.[0]?.id;
  if (!distributionId) {
    return {
      ok: false,
      status: "nao_configurado",
      retryable: false,
      error: "Nenhuma distribuição do Conexão Post vinculada a esta notícia.",
    };
  }

  // 2) Confirma a publicação (idempotente: X-Idempotency-Key; reenvio = no-op).
  const confirmRes = await fetch(`${apiUrl}/api/cpost/portal/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Service-Key": serviceKey,
      "X-Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({
      distribution_id: distributionId,
      status: "PUBLICADA",
      portal_url: `${portalUrl}/noticia/${article.slug}`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!confirmRes.ok) {
    if (confirmRes.status === 401 || confirmRes.status === 403) {
      return {
        ok: false,
        status: "nao_configurado",
        retryable: false,
        error: `Conexão Post ${confirmRes.status} — service key inválida/revogada.`,
      };
    }
    if (confirmRes.status === 404 || confirmRes.status === 409) {
      // Distribuição inexistente ou transição inválida (ex.: já REJEITADA):
      // reenviar não muda o estado — falha terminal honesta, sem retry.
      return {
        ok: false,
        status: "nao_configurado",
        retryable: false,
        error: `Conexão Post ${confirmRes.status} — confirmação não aceita pela distribuição.`,
      };
    }
    throw new Error(`Conexão Post respondeu ${confirmRes.status} na confirmação.`);
  }
  const data = (await confirmRes.json()) as { distribution_id?: string };
  return { ok: true, externalId: data.distribution_id ?? distributionId };
}

export async function publishToChannel(
  channel: string,
  article: ArticleForDistribution
): Promise<ChannelResult> {
  switch (channel) {
    case "telegram":
      return telegramSend(article);
    case "whatsapp":
      return whatsappSend(article);
    case "conexao_id":
      return conexaoIdPublish(article);
    case "conexao_post":
      return conexaoPostConfirm(article);
    case "facebook":
    case "instagram":
    case "linkedin":
    case "x":
      // Sem tokens oficiais ainda — estado honesto (§32); o botão manual
      // já publica via share-URL oficial no frontend.
      return {
        ok: false,
        status: "nao_configurado",
        error: `Credenciais de ${channel} ainda não configuradas (Meta/LinkedIn/X).`,
      };
    default:
      return { ok: false, status: "erro", error: `Canal desconhecido: ${channel}` };
  }
}

/** Marca job como publicado (idempotente por UNIQUE(article, channel)). */
export async function markJobPublished(
  articleId: string,
  channel: string,
  result: ChannelResult
): Promise<void> {
  const db = getDb();
  if (!db) return;
  await db
    .update(distributionJobs)
    .set({
      status: result.ok ? "publicado" : "erro",
      externalId: result.ok ? result.externalId ?? null : null,
      externalUrl: result.ok ? result.externalUrl ?? null : null,
      error: result.ok ? null : result.error ?? "Falha desconhecida.",
      attempts: 0,
      nextRetryAt: null,
      updatedAt: new Date(),
    })
    .where(eq(distributionJobs.articleId, articleId))
    .execute();
}
