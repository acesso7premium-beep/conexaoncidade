import { CityCard } from "@/components/news/city-card";
import { SectionHeading } from "@/components/ui/section-heading";
import { getActiveCities } from "@/lib/data/cities";

/** ACONTECE NA SUA CIDADE — carrossel visual de cidades (seção 7). */
export async function CidadesSection() {
  const cities = await getActiveCities();

  return (
    <section aria-labelledby="cidades-titulo">
      <SectionHeading
        id="cidades-titulo"
        eyebrow="Território"
        title="Acontece na sua cidade"
        description="Cobertura hiperlocal da região metropolitana — escolha a sua cidade."
        link={{ href: "/cidades", label: "Ver todas as cidades" }}
      />
      <div className="scroll-x -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
        {cities.map((city) => (
          <CityCard key={city.slug} city={city} />
        ))}
      </div>
    </section>
  );
}
