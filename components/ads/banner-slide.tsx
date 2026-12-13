import { cookies, headers } from "next/headers";
import { Megaphone } from "lucide-react";
import { selectAdPoolForSlot } from "@/lib/ads/engine";
import { recordAdImpression } from "@/lib/ads/events";
import { getSession } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { deviceFromUserAgent } from "@/components/ui/ad-slot";
import { BannerSlideClient } from "@/components/ads/banner-slide-client";

export interface AdsBannerSlideProps {
  /** Código da posição (mesmo mapa de ad_slots — ex.: AD-HOME-01). */
  code: string;
  page: string;
  className?: string;
  /** Intervalo da rotação automática (ms). Padrão: 5000. */
  intervalMs?: number;
  /** Máximo de criativos no carrossel (padrão 6). */
  limit?: number;
}

/**
 * BANNER SLIDE ROTATIVO (PRT 020 A2) — reutiliza o motor Conexão Ads:
 * `selectAdPoolForSlot` entrega a lista ordenada de criativos compatíveis
 * (segmentação, exclusividade, frequency cap). Sem campanha: colapsa
 * completamente — nunca reserva área vazia.
 *
 * Rastreamento pelo sistema existente:
 * - Impressões: 1 chamada por criativo entregue por render. O dedup da
 *   seção 46/47 (lib/ads/events) é POR CAMPANHA+SESSÃO/10min, então:
 *   sem cookie de sessão, grava 1 linha por criativo; com cookie, só a
 *   primeira do render persiste (regra pré-existente preservada).
 *   A rotação do cliente NÃO re-registra eventos (evita duplicidade).
 * - Cliques: /ads/click/[token] (token HMAC existente).
 */
export async function AdsBannerSlide({
  code,
  page,
  className,
  intervalMs,
  limit = 6,
}: AdsBannerSlideProps) {
  const headerList = await headers();
  const userAgent = headerList.get("user-agent") ?? "";
  const device = deviceFromUserAgent(userAgent);
  const store = await cookies();
  const sessionKey = store.get("conexao_visitor")?.value ?? null;

  const pool = await selectAdPoolForSlot(
    { slotCode: code, page, device, sessionKey },
    { limit }
  );
  const slides = pool.filter((creative) => creative.fileUrl);
  if (slides.length === 0) return null;

  for (const creative of slides) {
    await recordAdImpression({
      campaignId: creative.campaignId,
      creativeId: creative.creativeId,
      slotCode: code,
      page,
      device,
      sessionKey,
      userAgent,
    });
  }

  const session = await getSession();
  const isAdmin =
    session && ["administrador", "editor_chefe", "editor"].includes(session.role);

  const slotLabel = slides[0]?.slotNumber
    ? `${String(slides[0].slotNumber).padStart(2, "0")} - Publicidade`
    : "Publicidade";

  return (
    <aside data-ads-slot="true" aria-label={slotLabel} className={cn("relative", className)}>
      <p className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-faint">
        <Megaphone className="size-3" aria-hidden />
        {slotLabel}
      </p>
      <BannerSlideClient
        slides={slides.map((creative) => ({
          key: creative.creativeId,
          image: creative.fileUrl as string,
          alt: creative.alt ?? creative.campaignName,
          href: `/ads/click/${creative.clickToken}`,
          width: creative.width ?? null,
          height: creative.height ?? null,
        }))}
        intervalMs={intervalMs}
      />
      {isAdmin && (
        <span className="absolute right-0 top-0 rounded bg-primary px-1.5 py-0.5 text-[9px] font-bold text-white">
          {code}
        </span>
      )}
    </aside>
  );
}
