/**
 * Seed — dados editoriais de configuração (nunca notícias fictícias).
 * Uso: npm run db:seed (após `docker compose up -d` e `npm run db:migrate`).
 */

import { config as loadEnv } from "dotenv";
import { getDb } from "@/lib/db";
import { categories, cities, regions } from "@/lib/db/schema/taxonomy";
import { services } from "@/lib/db/schema/editorial";
import { newsletters } from "@/lib/db/schema/community";

// Tenta .env.local; em produção (sem ele) usa .env.production
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

async function main() {
  const db = getDb();
  if (!db) {
    console.error("DATABASE_URL não configurada. Copie .env.example para .env.local.");
    process.exit(1);
  }

  // Região
  await db
    .insert(regions)
    .values([
      {
        name: "Região Metropolitana de São Paulo",
        slug: "regiao-metropolitana-sp",
        state: "SP",
      },
    ])
    .onConflictDoNothing({ target: regions.slug });

  // Cidades iniciais de cobertura (seção 7) + regionais (PRT 024 G3)
  const cityNames = [
    ["Cotia", "cotia"],
    ["Itapevi", "itapevi"],
    ["Vargem Grande Paulista", "vargem-grande-paulista"],
    ["São Roque", "sao-roque"],
    ["Ibiúna", "ibiuna"],
    ["Embu-Guaçu", "embu-guacu"],
    ["Embu das Artes", "embu-das-artes"],
    ["Itapecerica da Serra", "itapecerica-da-serra"],
    ["São Lourenço da Serra", "sao-lourenco-da-serra"],
    ["São Paulo", "sao-paulo"],
    ["Osasco", "osasco"],
    ["Jandira", "jandira"],
    ["Barueri", "barueri"],
    ["Carapicuíba", "carapicuiba"],
  ] as const;

  await db
    .insert(cities)
    .values(cityNames.map(([name, slug]) => ({ name, slug, state: "SP" })))
    .onConflictDoNothing({ target: cities.slug });

  // Editorias do menu (seção 4) + vertical Conexão Explica (seção 13)
  const categoryNames = [
    ["Política", "politica"],
    ["Segurança", "seguranca"],
    ["Saúde", "saude"],
    ["Educação", "educacao"],
    ["Mobilidade", "mobilidade"],
    ["Esportes", "esportes"],
    ["Cultura", "cultura"],
    ["Conexão Explica", "explica"],
  ] as const;

  await db
    .insert(categories)
    .values(
      categoryNames.map(([name, slug], index) => ({
        name,
        slug,
        position: index,
      }))
    )
    .onConflictDoNothing({ target: categories.slug });

  // Serviços (seção 9)
  const serviceNames = [
    ["Empregos", "empregos", "Briefcase", "/servicos/empregos"],
    ["Concursos", "concursos", "ScrollText", "/servicos/concursos"],
    ["Saúde", "saude", "HeartPulse", "/servicos/saude"],
    ["Trânsito", "transito", "TrafficCone", "/servicos/transito"],
    ["Educação", "educacao", "GraduationCap", "/servicos/educacao"],
    ["Eventos", "eventos", "CalendarDays", "/servicos/eventos"],
    ["Documentos", "documentos", "FileText", "/servicos/documentos"],
    ["Benefícios", "beneficios", "HandCoins", "/servicos/beneficios"],
    ["Cursos", "cursos", "BookOpen", "/servicos/cursos"],
  ] as const;

  await db
    .insert(services)
    .values(
      serviceNames.map(([name, slug, icon, url], index) => ({
        name,
        slug,
        icon,
        url,
        position: index,
      }))
    )
    .onConflictDoNothing({ target: services.slug });

  // Newsletters (seção 45)
  const newsletterNames = [
    ["Geral", "geral", "diaria", "As principais notícias do portal."],
    ["Minha Cidade", "minha-cidade", "diaria", "O resumo da sua cidade preferida."],
    ["Resumo Diário", "resumo-diario", "diaria", "Tudo o que aconteceu hoje."],
    ["Resumo Semanal", "resumo-semanal", "semanal", "Os destaques da semana."],
  ] as const;

  await db
    .insert(newsletters)
    .values(
      newsletterNames.map(([name, slug, frequency, description]) => ({
        name,
        slug,
        frequency,
        description,
      }))
    )
    .onConflictDoNothing({ target: newsletters.slug });

  console.log("Seed concluído: região, cidades, categorias, serviços e newsletters.");
  console.log("Nenhuma notícia fictícia foi criada — o conteúdo vem da redação.");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
