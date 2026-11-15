import Link from "next/link";
import {
  siFacebook,
  siInstagram,
  siRss,
  siTiktok,
  siX,
  siYoutube,
} from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import {
  footerCategories,
  footerLinks,
  serviceItems,
  siteConfig,
  socialLinks,
} from "@/lib/config";
import { getLang, t } from "@/lib/i18n";
import { DICTIONARIES, DEFAULT_LANG } from "@/lib/i18n/dictionaries";

/** Traduz labels do config por chave derivada (fallback PT). */
function labelKey(label: string): string {
  return "label." + label.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_");
}
export function trLabel(lang: string, label: string): string {
  const key = labelKey(label);
  return DICTIONARIES[lang as keyof typeof DICTIONARIES]?.[key]
    ?? DICTIONARIES[DEFAULT_LANG][key] ?? label;
}


const SOCIAL_ICONS: Record<string, { path: string }> = {
  Instagram: siInstagram,
  Facebook: siFacebook,
  YouTube: siYoutube,
  X: siX,
  TikTok: siTiktok,
  RSS: siRss,
};

/** Rodapé institucional — seção 70 do prompt mestre. */
export async function Footer() {
  const lang = await getLang();
  const year = new Date().getFullYear();
  return (
    <footer className="mt-14 bg-navy text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 pb-36 pt-12 md:grid-cols-2 md:pb-12 lg:grid-cols-4">
        <div>
          <p className="flex items-center gap-2 font-editorial text-xl font-bold leading-tight">
            {/* Símbolo oficial (07 — ícone sobre preto) + texto HTML acessível */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/icon/icone-fundo-preto.webp"
              alt=""
              width={44}
              height={44}
              className="size-10 shrink-0"
            />
            <span>
              CONEXÃO <span className="text-primary-light">NA CIDADE</span>
            </span>
          </p>
          <p className="mt-3 text-sm leading-relaxed text-white/80">
            Seu portal de notícias da região metropolitana.
            <br />
            {(await t("footer.descricao")).split(". ")[1]}.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {socialLinks.map((link) => {
              const icon = SOCIAL_ICONS[link.name];
              if (!icon) return null;
              return (
                <a
                  key={link.name}
                  href={link.href}
                  aria-label={link.name}
                  title={link.name}
                  className="flex size-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <BrandIcon icon={icon} />
                </a>
              );
            })}
          </div>
        </div>

        <nav aria-label="Institucional">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary-light">
            {await t("footer.institucional")}
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {footerLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-white/80 hover:text-white hover:underline">
                  {trLabel(lang, link.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Editorias">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary-light">
            {await t("footer.editorias")}
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {footerCategories.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-white/80 hover:text-white hover:underline">
                  {trLabel(lang, link.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Serviços">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary-light">
            Serviços
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {serviceItems.slice(0, 6).map((service) => (
              <li key={service.slug}>
                <Link href={service.href} className="text-white/80 hover:text-white hover:underline">
                  {service.name}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/servicos" className="font-semibold text-primary-light hover:underline">
                Todos os serviços
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-center text-xs text-white/70 md:flex-row md:text-left">
          <p>
            © {year} Portal {siteConfig.name}. Todos os direitos reservados.
          </p>
          <p className="flex flex-wrap justify-center gap-x-4 gap-y-1">
            <Link href="/politica-de-privacidade" className="hover:underline">
              Política de Privacidade
            </Link>
            <Link href="/termos-de-uso" className="hover:underline">
              Termos de Uso
            </Link>
            <Link href="/acessibilidade" className="hover:underline">
              Acessibilidade
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
