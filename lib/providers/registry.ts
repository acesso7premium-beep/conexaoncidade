import type { ProviderKey, ProviderMap } from "@/lib/providers/interfaces";
import { localStorageDriver } from "@/lib/storage/local-driver";
import { openMeteoWeatherProvider } from "@/lib/providers/open-meteo";

/**
 * REGISTRO DE PROVIDERS.
 *
 * Cada integração concreta (S3/MinIO, fornecedor de clima, motor de
 * busca, IA...) implementa a interface correspondente e é registrada
 * aqui conforme a configuração de ambiente. O frontend chama apenas
 * `getProvider(...)` — trocar fornecedor nunca toca componentes.
 *
 * Retorna `null` quando o provider não está ativo (ex.: WeatherProvider
 * ainda não configurado), e as seções falham isoladamente (seção 64).
 */
export function getProvider<K extends ProviderKey>(
  key: K
): ProviderMap[K] | null {
  switch (key) {
    case "storage":
      // Driver local (dev) ou S3/MinIO (produção, Fase 3+ do storage).
      return (
        process.env.STORAGE_DRIVER === "s3" ? null : localStorageDriver
      ) as ProviderMap[K];
    case "email":
      // Fase 13: provedor transacional (Newsletter, alertas por e-mail).
      return null;
    case "push":
      // Fase 13: Web Push (PWA) e posteriormente app.
      return null;
    case "whatsapp":
      // Fase 13: distribuição de alertas por WhatsApp.
      return null;
    case "weather":
      // Open-Meteo: API gratuita e sem credencial (lib/providers/open-meteo.ts).
      // Trocar o fornecedor = trocar esta linha — o frontend nunca muda.
      return openMeteoWeatherProvider as ProviderMap[K];
    case "search":
      // Fase 7: PostgreSQL Full Text Search; Fase 16: busca vetorial.
      return null;
    case "ai":
      // Fase 16: IA/RAG com o acervo do portal ("Pergunte ao Conexão").
      return null;
    case "video":
      // Fase 12: resolução de metadados (YouTube, próprio, streaming).
      return null;
    default:
      return null;
  }
}
