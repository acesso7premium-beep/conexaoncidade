import { t } from "@/lib/i18n";
import { NewsCard } from "@/components/news/news-card";
import { UltimasHorizontal } from "@/components/home/ultimas-horizontal";
import { SectionHeading } from "@/components/ui/section-heading";
import { EmptyState } from "@/components/ui/empty-state";
import { MaisLidasSection } from "@/components/home/mais-lidas-section";
import { getLatestArticles } from "@/lib/data/home";

/** ÚLTIMAS NOTÍCIAS — feed cronológico com horário (seção 10). */
export async function UltimasSection() {
  const { items, status, message } = await getLatestArticles(8);

  return (
    <section aria-labelledby="ultimas-titulo" className="grid gap-8 lg:grid-cols-3">
      <div className="min-w-0 lg:col-span-2">
        <SectionHeading
          id="ultimas-titulo"
          eyebrow="Em tempo real"
          title={await t("home.ultimasTitulo")}
          link={{ href: "/ultimas", label: "Ver todas" }}
        />
        {status === "ok" && items.length > 0 ? (
          <>
            <UltimasHorizontal items={items} />
            <div className="hidden divide-y divide-line md:block">
              {items.map((article) => (
                <NewsCard key={article.id} article={article} variant="compact" />
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            title={message ?? (await t("home.semNoticias"))}
            description={
              status === "error"
                ? "Não foi possível atualizar esta seção. As demais seções continuam funcionando."
                : "O feed cronológico exibe horário, título, categoria e cidade de cada publicação."
            }
          />
        )}
      </div>
      <aside className="lg:col-span-1">
        <MaisLidasSection />
      </aside>
    </section>
  );
}
