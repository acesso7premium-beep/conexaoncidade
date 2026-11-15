import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { MobileAnchor } from "@/components/ads/mobile-anchor";
import { BottomNav } from "@/components/layout/bottom-nav";
import { SkipLink } from "@/components/layout/skip-link";
import { NavProvider } from "@/components/layout/nav-context";
import { OrganizationJsonLd } from "@/components/seo/json-ld";

/** Layout público — cabeçalho, conteúdo, rodapé e navegação mobile. */
export default function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <NavProvider>
      <SkipLink />
      <div id="site-header">
        <Header />
      </div>
      <main
        id="conteudo"
        className="mx-auto max-w-7xl px-4 pb-24 pt-6 md:pb-8 md:pt-8"
      >
        {children}
      </main>
      <div id="site-footer">
        <MobileAnchor />
        <Footer />
        <BottomNav />
      </div>
      <OrganizationJsonLd />
    </NavProvider>
  );
}
