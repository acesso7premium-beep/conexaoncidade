import { headers } from "next/headers";
import { getAdProvider } from "@/lib/ads/providers";
import { recordAdImpression } from "@/lib/ads/events";
import { MobileAnchorClient } from "@/components/ads/mobile-anchor-client";

/**
 * ÂNCORA MOBILE (seção 31) — AD-MOBILE-ANCHOR.
 * Veiculação server-side (segmentação + frequency cap do motor);
 * colapsa sem campanha; usuário pode fechar; nunca aparece em desktop.
 */
export async function MobileAnchor() {
  const headerList = await headers();
  const userAgent = headerList.get("user-agent") ?? "";
  const isMobileDevice = /mobile|android|iphone/i.test(userAgent);
  if (!isMobileDevice) return null;

  const creative = await getAdProvider().selectCreative({
    slotCode: "AD-MOBILE-ANCHOR",
    page: "global",
    device: "mobile",
  });
  if (!creative) return null;

  await recordAdImpression({
    campaignId: creative.campaignId,
    creativeId: creative.creativeId,
    slotCode: "AD-MOBILE-ANCHOR",
    page: "global",
    device: "mobile",
    sessionKey: null,
    userAgent,
  });

  return (
    <div data-ads-slot="true">
    <MobileAnchorClient
      href={`/ads/click/${creative.clickToken}`}
      fileUrl={creative.fileUrl}
      alt={creative.alt ?? creative.campaignName}
      slotNumber={creative.slotNumber ?? null}
    />
    </div>
  );
}
