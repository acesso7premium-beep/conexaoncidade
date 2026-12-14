/**
 * PRT 020 C04 — PACOTES COMERCIAIS (configurados, nunca ativados por
 * padrão). Snapshot dos itens congelado na proposta; indisponibilidade
 * de QUALQUER componente impede a confirmação; preço ausente propaga
 * como null ("Sob consulta") — nunca 0.
 */

import { resolvePrice, type PriceVersion } from "./service";

export interface PackageItem {
  slotCode: string;
  slotNumber: number | null;
  periodDays: number;
}

export interface PackageRow {
  code: string;
  name: string;
  items: PackageItem[];
  discountCents: number | null;
  active: boolean;
  validFrom: Date | null;
  validTo: Date | null;
}

export interface ComponentAvailability {
  slotCode: string;
  available: boolean;
}

export function packageInValidity(pkg: PackageRow, now: Date): boolean {
  if (pkg.validFrom && pkg.validFrom.getTime() > now.getTime()) return false;
  if (pkg.validTo && pkg.validTo.getTime() <= now.getTime()) return false;
  return true;
}

/** Todos os componentes disponíveis? Um só indisponível → pacote não confirma. */
export function packageIsAvailable(
  pkg: PackageRow,
  components: ComponentAvailability[],
  now: Date
): boolean {
  if (!pkg.active || !packageInValidity(pkg, now)) return false;
  const byCode = new Map(components.map((c) => [c.slotCode, c.available]));
  return pkg.items.every((i) => byCode.get(i.slotCode) === true);
}

/**
 * Preço do pacote na data: soma dos itens pelas versões vigentes;
 * qualquer item sem preço → null (sob consulta). Desconto em centavos
 * só aplicado quando configurado (null = sem desconto).
 */
export function resolvePackagePrice(
  pkg: PackageRow,
  pricesBySlotCode: Map<string, PriceVersion[]>,
  territorySlug: string | null,
  now: Date
): number | null {
  let total = 0;
  for (const item of pkg.items) {
    const versions = pricesBySlotCode.get(item.slotCode) ?? [];
    // resolvePrice casa por slotId (uuid real da versão), não pelo código
    const price = resolvePrice(versions, versions[0]?.slotId ?? "", territorySlug ?? null, now);
    if (price === null) return null;
    total += price;
  }
  if (pkg.discountCents !== null) {
    total = Math.max(0, total - pkg.discountCents);
  }
  return total;
}
