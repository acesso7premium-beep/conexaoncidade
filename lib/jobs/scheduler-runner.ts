/**
 * RUNNER DE AGENDAMENTOS (PRT 024 FASE E) — executor editorial local.
 * Uso: npx tsx lib/jobs/scheduler-runner.ts
 *
 * Publica agendamentos vencidos (scheduled_at <= agora) com claim
 * atômico, retentativas limitadas e recuperação pós-reboot.
 * Em produção será acionado por cron AUTORIZADO no deploy — fora do
 * escopo local desta fase (nenhum cron de produção é alterado).
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
if (!process.env.DATABASE_URL) {
  loadEnv({ path: ".env.production" });
}

import { runDuePublications } from "@/lib/services/scheduling";

async function main() {
  const start = Date.now();
  const result = await runDuePublications(new Date(), 20);
  console.log(
    `Agendamentos: ${result.processed} vencidos → ${result.published} publicados, ` +
      `${result.failed} falharam, ${result.cancelled} encerrados sem publicar ` +
      `em ${((Date.now() - start) / 1000).toFixed(1)}s.`
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
