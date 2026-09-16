import { Button } from "@/components/ui/button";
import { siteConfig } from "@/lib/config";

/**
 * Chamada para Conexão ID / Newsletter (Fases 10 e 13).
 * O formulário real será conectado ao sistema de consentimento LGPD.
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
      <form action="/minha-conexao" className="flex w-full max-w-sm gap-2">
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
      </form>
      <p className="text-[11px] leading-relaxed text-ink-faint md:hidden">
        Ao assinar você concorda com a política de privacidade do {siteConfig.name}.
      </p>
    </section>
  );
}
