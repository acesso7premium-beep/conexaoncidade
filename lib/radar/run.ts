/**
 * EXECUTOR DO RADAR — roda a verificação de todas as fontes ativas.
 * Uso: npm run radar:run (agendável no cron da VPS conforme a frequência
 * de cada fonte; docs/DEPLOYMENT.md).
 */

import { config as loadEnv } from "dotenv";
import { checkAllSources } from "@/lib/radar/check";

// Tenta .env.local; em produção (sem ele) usa .env.production
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

async function main() {
  const start = Date.now();
  const result = await checkAllSources();

  for (const r of result.results) {
    if (r.error) {
      console.error(`✗ ${r.sourceName}: ${r.error}`);
    } else {
      console.log(`✓ ${r.sourceName}: ${r.newItems} novas detecções (${r.fetched} itens)`);
    }
  }
  console.log(`Verificadas ${result.checked} fontes em ${((Date.now() - start) / 1000).toFixed(1)}s.`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
