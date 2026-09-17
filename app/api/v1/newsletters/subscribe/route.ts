import { subscribeToNewsletter } from "@/lib/newsletter/newsletter";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { apiError, ok } from "@/lib/api/response";
import { adminRedirect } from "@/lib/api/admin-redirect";

/**
 * POST /api/v1/newsletters/subscribe — inscrição pública com consentimento
 * (LGPD). Redireciona de volta para a Home com mensagem honesta:
 * sucesso real só quando a gravação aconteceu (seção 40).
 */
export async function POST(request: Request) {
  const rate = checkRateLimit(request, "newsletter-subscribe", { limit: 10, windowMs: 60_000 });
  if (!rate.allowed) {
    return apiError("rate_limited", "Muitas tentativas. Tente novamente em instantes.", 429);
  }

  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const newsletter = String(form.get("newsletter") ?? "geral");
  const consent = form.get("consent") === "on";

  if (!consent) {
    return adminRedirect(
      "/?newsletter=erro&msg=" +
        encodeURIComponent("É necessário aceitar a Política de Privacidade (LGPD).")
    );
  }

  const result = await subscribeToNewsletter({ email, newsletterSlug: newsletter });
  if (!result.ok) {
    return adminRedirect(`/?newsletter=erro&msg=${encodeURIComponent(result.error)}`);
  }
  return adminRedirect(
    result.status === "ja_inscrito"
      ? `/?newsletter=ok&msg=${encodeURIComponent("Este e-mail já está inscrito — obrigado!")}`
      : `/?newsletter=ok&msg=${encodeURIComponent("Inscrição confirmada! Enviamos o próximo resumo para você.")}`
  );
}
