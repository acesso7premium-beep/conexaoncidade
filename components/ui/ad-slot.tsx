import { cookies, headers } from "next/headers";
import { Megaphone } from "lucide-react";
import { getAdProvider } from "@/lib/ads/providers";
import { selectSponsorshipForSlot, type AdContext } from "@/lib/ads/engine";
import { recordAdImpression } from "@/lib/ads/events";
import { getSession } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export interface AdSlotProps {
  code: string;
  page: string;
  citySlug?: string | null;
  categorySlug?: string | null;
  className?: string;
  /** false = mantém o espaço reservado quando vazio (sem CLS). */
  collapseWhenEmpty?: boolean;
  /** true = selo discreto "Oferecimento" (patrocínio de editoria/cidade, seções 13/14/62). */
  sponsorship?: boolean;
}

export function deviceFromUserAgent(userAgent: string): AdContext["device"] {
  if (/mobile|android|iphone/i.test(userAgent)) return "mobile";
  if (/ipad|tablet/i.test(userAgent)) return "tablet";
  return "desktop";
}

async function sessionKeyForAds(): Promise<string | null> {
  // Sessão anônima para frequency cap — nunca dado pessoal (LGPD).
  const store = await cookies();
  return store.get("conexao_visitor")?.value ?? null;
}

/**
 * POSIÇÃO PUBLICITÁRIA (seções 19-31/67/68) — motor real:
 * campanha ativa + segmentação + rotação + frequency cap.
 * - Sem anúncio: RECOLHE (collapse) — sem retângulo vazio na Home.
 * - Com anúncio: SEMPRE rotulado PUBLICIDADE/PATROCINADO.
 * - Administradores logados veem o código da posição (seção 81).
 */
export async function AdSlot({
  code,
  page,
  citySlug,
  categorySlug,
  className,
  collapseWhenEmpty = true,
  sponsorship = false,
}: AdSlotProps) {
  const headerList = await headers();
  const device = deviceFromUserAgent(headerList.get("user-agent") ?? "");
  const session = await getSession();
  const isAdmin = session && ["administrador", "editor_chefe", "editor"].includes(session.role);

  const creative = await (sponsorship
    ? selectSponsorshipForSlot({
        slotCode: code,
        page,
        citySlug,
        categorySlug,
        device,
        sessionKey: await sessionKeyForAds(),
      })
    : getAdProvider().selectCreative({
        slotCode: code,
        page,
        citySlug,
        categorySlug,
        device,
        sessionKey: await sessionKeyForAds(),
      }));

  if (!creative) {
    if (collapseWhenEmpty) return null;
    return null; // nunca reservar espaço vazio — sem CLS (seção 70)
  }

  if (sponsorship) {
    // PATROCÍNIO — selo discreto, nunca altera a identidade editorial (seção 62)
    return (
      <aside
        aria-label="Patrocínio"
        data-ads-slot="true"
        className={cn(
          "flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-2.5",
          className
        )}
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink-faint">
          Oferecimento:
        </span>
        {/* <a> proposital: Link faria 2 GETs por clique (fetch RSC + navegação) e
            prefetch dispararia cliques falsos (P-021.2) */}
        <a
          href={`/ads/click/${creative.clickToken}`}
          className="flex min-w-0 items-center gap-2 font-semibold text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {creative.fileUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- criativo externo
            <img
              src={creative.fileUrl}
              alt=""
              loading="lazy"
              className="h-6 w-auto max-w-24 rounded object-contain"
            />
          )}
          <span className="truncate">{creative.alt ?? creative.campaignName}</span>
        </a>
        {isAdmin && (
          <span className="ml-auto rounded bg-primary px-1.5 py-0.5 text-[9px] font-bold text-white">
            {code}
          </span>
        )}
      </aside>
    );
  }

  // Impressão real apenas quando renderizado (bots não contam)
  await recordAdImpression({
    campaignId: creative.campaignId,
    creativeId: creative.creativeId,
    slotCode: code,
    page,
    device,
    sessionKey: await sessionKeyForAds(),
    userAgent: headerList.get("user-agent"),
  });

  const clickHref = creative.whatsapp
    ? `/ads/click/${creative.clickToken}`
    : `/ads/click/${creative.clickToken}`;

  const label = creative.slotNumber ? `${String(creative.slotNumber).padStart(2, "0")} - Publicidade` : "Publicidade";

  if (creative.native) {
    // CONEXÃO DESTAQUE — card nativo integrado, SEMPRE identificado (seção 63)
    return (
      <aside
        aria-label="Conteúdo publicitário"
        data-ads-slot="true"
        className={cn("relative rounded-xl border border-primary/40 bg-primary-soft/60 p-4", className)}
      >
        <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.18em] text-ink">
          <Megaphone className="size-3" aria-hidden />
          {label}
        </p>
        <a
          href={clickHref}
          className="mt-2 flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {creative.fileUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- criativo externo
            <img
              src={creative.fileUrl}
              alt={creative.alt ?? creative.campaignName}
              loading="lazy"
              className="size-14 shrink-0 rounded-lg object-cover"
            />
          )}
          <span>
            <span className="block font-editorial text-sm font-bold text-ink">
              {creative.alt ?? creative.campaignName}
            </span>
            {creative.cta && (
              <span className="mt-0.5 block text-xs font-bold text-ink">
                {creative.cta} →
              </span>
            )}
          </span>
        </a>
        {isAdmin && (
          <span className="absolute right-2 top-2 rounded bg-navy px-1.5 py-0.5 text-[9px] font-bold text-white">
            {code}
          </span>
        )}
      </aside>
    );
  }

  // BANNER — clicável com redirect rastreável
  return (
    <aside
      aria-label="Publicidade"
      data-ads-slot="true"
      className={cn("relative flex justify-center overflow-hidden rounded-lg", className)}
    >
      <a href={clickHref} className="block w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        {creative.fileUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- criativo externo
          <img
            src={creative.fileUrl}
            alt={creative.alt ?? creative.campaignName}
            loading="lazy"
            className="mx-auto max-h-64 w-auto max-w-full rounded-lg object-contain"
          />
        ) : (
          <span className="block rounded-lg border border-dashed border-line bg-surface p-6 text-center text-sm font-bold text-ink">
            {creative.alt ?? creative.campaignName}
          </span>
        )}
      </a>
      <span className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
        {label}
      </span>
      {isAdmin && (
        <span className="absolute right-1.5 top-1.5 rounded bg-primary px-1.5 py-0.5 text-[9px] font-bold text-white">
          {code}
        </span>
      )}
    </aside>
  );
}
