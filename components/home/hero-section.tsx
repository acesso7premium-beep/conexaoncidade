import { ManchetePrincipal } from "@/components/news/manchete-principal";
import { NewsCard } from "@/components/news/news-card";
import { AoVivoSection } from "@/components/home/ao-vivo-section";
import { WeatherCard } from "@/components/news/weather-card";
import { AdSlot } from "@/components/ui/ad-slot";
import { t } from "@/lib/i18n";
import {
  getHeroArticles,
  getLiveUpdates,
  getSecondaryArticles,
  getWeather,
} from "@/lib/data/home";

/**
 * Área de destaque — hierarquia jornalística (seções 5 e 6):
 * manchete grande à esquerda, notícias secundárias abaixo dela e
 * coluna AO VIVO à direita. Cada bloco falha isoladamente.
 */
export async function HeroSection() {
  const [hero, secondary, live, weather] = await Promise.all([
    getHeroArticles(),
    getSecondaryArticles(),
    getLiveUpdates(),
    getWeather("cotia"),
  ]);

  return (
    <section aria-label={await t("home.destaques")} className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <ManchetePrincipal
          items={hero.items}
          status={hero.status}
          message={hero.message}
        />
        {secondary.status === "ok" && secondary.items.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2" aria-label={await t("home.secundarias")}>
            {secondary.items.map((article) => (
              <NewsCard key={article.id} article={article} variant="overlay" />
            ))}
          </div>
        )}
      </div>

      <aside className="space-y-5 lg:col-span-1">
        <AoVivoSection items={live.items} status={live.status} message={live.message} />
        {/* Clima degrada sozinho — nunca derruba a Home (seções 23/64). */}
        <WeatherCard data={weather} />
        <AdSlot code="AD-HOME-03" page="home" className="min-h-[250px]" />
      </aside>
    </section>
  );
}
