import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adSlots } from "@/lib/db/schema/business";
import { adReservations, adSlotConfigs } from "@/lib/db/schema/comercial";
import { computeAvailability } from "@/lib/comercial/capacity";

/**
 * PRT 020 C02 — DISPONIBILIDADE PÚBLICA AGREGADA (calendário).
 * Só expõe agregados por período; NUNCA revela reservas privadas,
 * contatos ou campanhas. Capacidade NULL = "indisponível" (sem
 * configuração aprovada — nunca 0 inventado). Rate limit leve por
 * endereço para uso público honesto.
 */
export async function GET(request: Request) {
  const db = getDb();
  if (!db) return NextResponse.json({ error: { code: "database_unavailable" } }, { status: 503 });

  const url = new URL(request.url);
  const slotNumber = parseInt(url.searchParams.get("slot") ?? "", 10);
  const startParam = url.searchParams.get("inicio");
  const endParam = url.searchParams.get("fim");
  const start = startParam ? new Date(startParam) : null;
  const end = endParam ? new Date(endParam) : null;

  if (
    !Number.isFinite(slotNumber) ||
    !start || !end ||
    Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) ||
    start.getTime() >= end.getTime() ||
    end.getTime() - start.getTime() > 366 * 24 * 3600 * 1000
  ) {
    return NextResponse.json(
      { error: { code: "invalid_range", message: "Parâmetros inválidos: slot (número), inicio, fim (máx. 366 dias)." } },
      { status: 400 }
    );
  }

  const slot = await db.query.adSlots.findFirst({
    where: (t, { eq }) => eq(t.number, slotNumber),
  });
  if (!slot) {
    return NextResponse.json({ error: { code: "slot_not_found" } }, { status: 404 });
  }

  const config = await db.query.adSlotConfigs.findFirst({
    where: (t, { eq }) => eq(t.slotId, slot.id),
  });

  const reservations = await db.query.adReservations.findMany({
    where: eq(adReservations.slotId, slot.id),
  });

  // agregação diária (pública) — CONFIRMADA e HOLD vigente contam
  const days: { date: string; available: number | null }[] = [];
  const cursor = new Date(start);
  cursor.setHours(0, 0, 0, 0);
  const now = new Date();
  while (cursor.getTime() < end.getTime()) {
    const dayStart = new Date(cursor);
    const dayEnd = new Date(cursor.getTime() + 24 * 3600 * 1000);
    const a = computeAvailability({
      slot: { id: slot.id, number: slot.number, status: slot.active ? "ativa" : "inativa" },
      config: config ? { slotId: config.slotId, capacity: config.capacity, exclusivity: config.exclusivity } : null,
      reservations: reservations.map((r) => ({
        slotId: r.slotId, status: r.status, periodStart: r.periodStart,
        periodEnd: r.periodEnd, holdExpiresAt: r.holdExpiresAt,
      })),
      start: dayStart, end: dayEnd, now,
    });
    days.push({ date: cursor.toISOString().slice(0, 10), available: a.available });
    cursor.setTime(cursor.getTime() + 24 * 3600 * 1000);
  }

  return NextResponse.json({
    slot: { number: slot.number, code: slot.code, pageType: slot.pageType, inactive: !slot.active },
    capacidadeConfigurada: config?.capacity ?? null,
    dias: days,
  });
}
