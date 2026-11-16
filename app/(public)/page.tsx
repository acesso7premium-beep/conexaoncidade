import type { Metadata } from "next";
import { HeroSection } from "@/components/home/hero-section";
import { CidadesSection } from "@/components/home/cidades-section";
import { MinhaCidadeSection } from "@/components/home/minha-cidade-section";
import { AdSlot } from "@/components/ui/ad-slot";
import { AdsBannerSlide } from "@/components/ads/banner-slide";
import { ServicosSection } from "@/components/home/servicos-section";
import { UltimasSection } from "@/components/home/ultimas-section";
import { TvSection } from "@/components/home/tv-section";
import { ExplicaSection } from "@/components/home/explica-section";
import { UtilidadeSection } from "@/components/home/utilidade-section";
import { NewsletterCta } from "@/components/home/newsletter-cta";
import { HomeTabs } from "@/components/home/home-tabs";
import { EventosCarrossel } from "@/components/home/eventos-carrossel";
import { buildMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/config";

/**
 * Homepage — hierarquia jornalística (seções 5–13 do prompt mestre).
 * ISR: revalida a cada 5 minutos sem recompilar o sistema (seção 55).
 */
export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: `Notícias de ${siteConfig.defaultCity.name} e região — serviços, eventos e utilidade pública`,
  path: "/",
});

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ newsletter?: string; msg?: string }>;
}) {
  const { newsletter, msg } = await searchParams;
  return (
    <div className="space-y-10 md:space-y-14">
      {newsletter && msg && (
        <p
          role={newsletter === "ok" ? "status" : "alert"}
          className={
            "rounded-lg border px-4 py-2.5 text-sm font-semibold " +
            (newsletter === "ok"
              ? "border-success/40 bg-success/10 text-success"
              : "border-danger/40 bg-danger/10 text-danger")
          }
        >
          {msg}
        </p>
      )}
      <HomeTabs />
      {/* PRT 020 A2 — Banner Slide rotativo (AD-HOME-01, 970×250).
          Posição definitiva: abaixo da barra econômica/clima (Fase A3) e
          antes das manchetes. Sem campanha: colapsa — zero impacto visual. */}
      <AdsBannerSlide code="AD-HOME-01" page="home" className="mx-auto max-w-7xl" />
      <HeroSection />
      <AdSlot code="AD-HOME-02" page="home" className="mx-auto max-w-7xl" />
      <CidadesSection />
      <MinhaCidadeSection />
      <ServicosSection />
      <AdSlot code="AD-HOME-04" page="home" className="mx-auto max-w-7xl" />
      <UltimasSection />
      <EventosCarrossel />
      <TvSection />
      <AdSlot code="AD-HOME-05" page="home" className="mx-auto max-w-7xl" />
      <ExplicaSection />
      <UtilidadeSection />
      <NewsletterCta />
    </div>
  );
}
