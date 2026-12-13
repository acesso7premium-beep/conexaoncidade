import { getProvider } from "@/lib/providers/registry";
import { apiError, ok } from "@/lib/api/response";

/**
 * GET /api/v1/weather/{cidade} — previsão via WeatherProvider (seção 26).
 * Sem fornecedor configurado, responde 503 honesto — o widget da home
 * simplesmente não aparece (falha isolada, seção 64).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cidade: string }> }
) {
  const provider = getProvider("weather");
  if (!provider) {
    return apiError(
      "weather_unconfigured",
      "Fornecedor meteorológico ainda não configurado (WeatherProvider).",
      503
    );
  }

  const { cidade } = await params;
  try {
    const data = await provider.current(cidade);
    if (!data) {
      return apiError("not_found", "Cidade não encontrada no provedor meteorológico.", 404);
    }
    return ok(data);
  } catch {
    return apiError("weather_error", "Falha ao consultar a previsão.", 502);
  }
}
