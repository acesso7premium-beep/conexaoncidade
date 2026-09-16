import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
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
      <Header />
      <main
        id="conteudo"
        className="mx-auto max-w-7xl px-4 pb-24 pt-6 md:pb-8 md:pt-8"
      >
        {children}
      </main>
      <Footer />
      <BottomNav />
      <OrganizationJsonLd />
    </NavProvider>
  );
}
