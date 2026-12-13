/**
 * RUNNER DE DISTRIBUIÇÃO — executado pelo cron (a cada 2 min).
 * Uso: npx tsx lib/jobs/runner.ts
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { runPendingJobs } from "@/lib/jobs";

async function main() {
  const start = Date.now();
  const result = await runPendingJobs(20);
  console.log(
    `Distribuição: ${result.processed} jobs processados em ${((Date.now() - start) / 1000).toFixed(1)}s.`
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
