import type { Metadata } from "next";
import { HeroSection } from "@/components/home/hero-section";
import { CidadesSection } from "@/components/home/cidades-section";
import { MinhaCidadeBar } from "@/components/home/minha-cidade-bar";
import { ServicosSection } from "@/components/home/servicos-section";
import { UltimasSection } from "@/components/home/ultimas-section";
import { TvSection } from "@/components/home/tv-section";
import { ExplicaSection } from "@/components/home/explica-section";
import { UtilidadeSection } from "@/components/home/utilidade-section";
import { NewsletterCta } from "@/components/home/newsletter-cta";
import { buildMetadata } from "@/lib/seo";

/**
 * Homepage — hierarquia jornalística (seções 5–13 do prompt mestre).
 * ISR: revalida a cada 5 minutos sem recompilar o sistema (seção 55).
 */
export const revalidate = 300;

export const metadata: Metadata = buildMetadata({ path: "/" });

export default function HomePage() {
  return (
    <div className="space-y-10 md:space-y-14">
      <HeroSection />
      <CidadesSection />
      <MinhaCidadeBar />
      <ServicosSection />
      <UltimasSection />
      <TvSection />
      <ExplicaSection />
      <UtilidadeSection />
      <NewsletterCta />
    </div>
  );
}
