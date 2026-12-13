/**
 * AD PROVIDERS (seções 65/66) — abstração de veiculação.
 *
 * Venda direta (DirectAdsProvider) é o padrão e tem prioridade.
 * Google Ad Manager é um adaptador PREPARADO: só é selecionado quando
 * credenciais reais forem configuradas (AD_PROVIDER=google-ad-manager
 * + GAM_NETWORK_CODE). NUNCA inventar network code / ad unit IDs.
 */
import {
  selectAdForSlot,
  type AdContext,
  type SelectedCreative,
} from "@/lib/ads/engine";

export interface AdProvider {
  /** Identificador estável para logs/relatórios. */
  name: string;
  /** Seleciona um criativo para a posição; null = colapsa. */
  selectCreative(context: AdContext): Promise<SelectedCreative | null>;
}

/** Veiculação direta — motor próprio Conexão Ads (banco + segmentação + rotação). */
export const DirectAdsProvider: AdProvider = {
  name: "direct",
  selectCreative: (context) => selectAdForSlot(context),
};

/**
 * Google Ad Manager — adaptador futuro. Retorna null até que as credenciais
 * reais sejam fornecidas (network code, ad unit IDs) e o size mapping seja
 * configurado (seção 67). Nunca injetar script GPT sem credencial válida.
 */
export const GoogleAdManagerProvider: AdProvider = {
  name: "google-ad-manager",
  async selectCreative() {
    return null;
  },
};

/** Seleciona o provider ativo (env AD_PROVIDER; padrão: venda direta). */
export function getAdProvider(): AdProvider {
  if (
    process.env.AD_PROVIDER === "google-ad-manager" &&
    process.env.GAM_NETWORK_CODE
  ) {
    return GoogleAdManagerProvider;
  }
  return DirectAdsProvider;
}
