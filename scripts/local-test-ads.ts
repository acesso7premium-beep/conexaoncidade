/**
 * SEED DE TESTE LOCAL — PRT 020.1 (Fases A1/A2).
 * Cria 1 anunciante + 1 campanha + 3 criativos (2 "all", 1 "desktop-only")
 * vinculados à posição AD-HOME-01, EXCLUSIVAMENTE no banco LOCAL do lab.
 *
 * SEGURANÇA: recusa executar se o DATABASE_URL não apontar para
 * localhost/127.0.0.1 (nunca roda em produção — regra §85: fixtures só
 * em testes). Idempotente: remove a campanha de teste anterior e recria.
 *
 * Uso: npx tsx scripts/local-test-ads.ts
 */
import { config as loadEnv } from "dotenv";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  adCampaignSlots,
  adCampaigns,
  adCreatives,
  adEvents,
  advertisers,
  adSlots,
} from "@/lib/db/schema/business";

loadEnv({ path: ".env.local" });

const TEST_ADVERTISER = "TESTE LOCAL PRT 020 (nunca produzir)";

function isLocalUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /localhost|127\.0\.0\.1/.test(url);
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!isLocalUrl(url)) {
    console.error(`ABORTADO: DATABASE_URL não é local (${url ? "remoto" : "ausente"}). Este script só roda no lab.`);
    process.exit(1);
  }
  const db = getDb();
  if (!db) {
    console.error("ABORTADO: sem conexão com o banco.");
    process.exit(1);
  }

  // Idempotência: limpa a campanha de teste anterior (events → slots → criativos → campanha → anunciante)
  const prev = await db.query.advertisers.findFirst({
    where: eq(advertisers.name, TEST_ADVERTISER),
  });
  if (prev) {
    const prevCampaigns = await db.query.adCampaigns.findMany({
      where: eq(adCampaigns.advertiserId, prev.id),
    });
    for (const campaign of prevCampaigns) {
      await db.delete(adEvents).where(eq(adEvents.campaignId, campaign.id));
      await db.delete(adCampaignSlots).where(eq(adCampaignSlots.campaignId, campaign.id));
    }
    await db.delete(adCampaigns).where(eq(adCampaigns.advertiserId, prev.id));
    await db.delete(advertisers).where(eq(advertisers.id, prev.id));
    console.log("Removida campanha de teste anterior.");
  }

  const [advertiser] = await db
    .insert(advertisers)
    .values({ name: TEST_ADVERTISER, contact: "Lab PRT 020", status: "ativo" })
    .returning();

  const [campaign] = await db
    .insert(adCampaigns)
    .values({
      name: "Campanha Slide Teste Local",
      advertiserId: advertiser.id,
      status: "ativa",
      isActive: true,
      priority: 10,
      weight: 1,
      urlTarget: "https://conexaonacidade.com.br/",
      model: "periodo_fixo",
    })
    .returning();

  const slot = await db.query.adSlots.findFirst({ where: eq(adSlots.code, "AD-HOME-01") });
  if (!slot) {
    console.error("ABORTADO: posição AD-HOME-01 não encontrada no banco local.");
    process.exit(1);
  }
  await db.insert(adCampaignSlots).values({ campaignId: campaign.id, slotId: slot.id });

  const creatives = [
    { name: "Teste 1", viewport: "all", width: 970, height: 250, alt: "Banner de teste 1 (ambiente local)" },
    { name: "Teste 2", viewport: "all", width: 970, height: 250, alt: "Banner de teste 2 (ambiente local)" },
    { name: "Teste 3 (desktop)", viewport: "desktop", width: 970, height: 250, alt: "Banner de teste 3 — somente desktop (ambiente local)" },
  ];
  for (const [i, c] of creatives.entries()) {
    await db.insert(adCreatives).values({
      campaignId: campaign.id,
      name: c.name,
      type: "banner",
      viewport: c.viewport,
      width: c.width,
      height: c.height,
      fileUrl: `https://placehold.co/970x250/FFC20A/1a1a1a.png?text=Teste+${i + 1}+PRT020`,
      alt: c.alt,
      active: true,
    });
  }

  console.log(`OK: anunciante "${TEST_ADVERTISER}", campanha "${campaign.name}" (ativa) com 3 criativos em AD-HOME-01.`);
}

main().catch((error) => {
  console.error("Falha no seed local:", error);
  process.exit(1);
});
