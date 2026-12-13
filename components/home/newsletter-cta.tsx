import Link from "next/link";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/lib/config";

/**
 * Newsletter (seções 40/45) — inscrição real com consentimento LGPD,
 * anti-duplicidade e unsubscribe por token. A seção nunca derruba a Home.
 */
export async function NewsletterCta() {
  return (
    <section
      aria-labelledby="newsletter-titulo"
      className="flex flex-col items-start gap-4 rounded-xl border border-primary/30 bg-primary-soft p-6 md:flex-row md:items-center md:justify-between md:p-8"
    >
      <div>
        <h2 id="newsletter-titulo" className="font-editorial text-xl font-bold text-ink md:text-2xl">
          {await t("newsletter.titulo")}
        </h2>
        <p className="mt-1 max-w-xl text-sm text-ink-soft">
          {await t("newsletter.descricao")}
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
            {await t("newsletter.email")}
          </label>
          <input
            id="newsletter-email"
            type="email"
            name="email"
            required
            placeholder={await t("newsletter.email")}
            className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-background px-4 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
          />
          <Button type="submit" size="lg" className="h-11 shrink-0">
            {await t("newsletter.assinar")}
          </Button>
        </div>
        <label className="flex items-start gap-2 text-[11px] leading-snug text-ink-soft">
          <input
            type="checkbox"
            name="consent"
            required
            className="mt-0.5 size-3.5 accent-[#FFC20A]"
          />
          <span>
            {await t("newsletter.consent")}{" "}
            <Link href="/politica-de-privacidade" className="font-semibold text-ink underline hover:text-cnc-red">
              {await t("label.politica_de_privacidade")}
            </Link>{" "}
            {await t("newsletter.lgpd")}
          </span>
        </label>
      </form>
      <p className="text-[11px] leading-relaxed text-ink-soft md:hidden">
        Ao assinar você concorda com a política de privacidade do {siteConfig.name}.
      </p>
    </section>
  );
}
