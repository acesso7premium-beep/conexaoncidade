import Link from "next/link";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/lib/config";

/**
 * Newsletter (seções 40/45) — inscrição real com consentimento LGPD,
 * anti-duplicidade e unsubscribe por token. A seção nunca derruba a Home.
 */
export function NewsletterCta() {
  return (
    <section
      aria-labelledby="newsletter-titulo"
      className="flex flex-col items-start gap-4 rounded-xl border border-primary/30 bg-primary-soft p-6 md:flex-row md:items-center md:justify-between md:p-8"
    >
      <div>
        <h2 id="newsletter-titulo" className="font-editorial text-xl font-bold text-ink md:text-2xl">
          Receba o resumo da sua cidade
        </h2>
        <p className="mt-1 max-w-xl text-sm text-ink-soft">
          As principais notícias de Cotia e região, direto no seu e-mail — ou
          crie sua Conexão ID para alertas personalizados.
        </p>
      </div>
      <form
        method="post"
        action="/api/v1/newsletters/subscribe"
        className="w-full max-w-sm space-y-2"
      >
        <input type="hidden" name="newsletter" value="geral" />
        <div className="flex gap-2">
          <label htmlFor="newsletter-email" className="sr-only">
            Seu e-mail
          </label>
          <input
            id="newsletter-email"
            type="email"
            name="email"
            required
            placeholder="Seu e-mail"
            className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-background px-4 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
          />
          <Button type="submit" size="lg" className="h-11 shrink-0">
            Assinar
          </Button>
        </div>
        <label className="flex items-start gap-2 text-[11px] leading-snug text-ink-soft">
          <input
            type="checkbox"
            name="consent"
            required
            className="mt-0.5 size-3.5 accent-[#f97316]"
          />
          <span>
            Aceito receber e-mails e concordo com a{" "}
            <Link href="/politica-de-privacidade" className="font-semibold text-primary-dark hover:underline">
              Política de Privacidade
            </Link>{" "}
            (LGPD).
          </span>
        </label>
      </form>
      <p className="text-[11px] leading-relaxed text-ink-faint md:hidden">
        Ao assinar você concorda com a política de privacidade do {siteConfig.name}.
      </p>
    </section>
  );
}
