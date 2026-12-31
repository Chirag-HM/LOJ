import hqData from "@/data/calculators/hero-equip.json";

export const HQ_TIERS: string[] = hqData.tiers;
export const HQ_NAMES: string[] = hqData.names;
export const HQ_RANGES: [number, number, number][] = hqData.ranges as [number, number, number][];

export function calcHeroEquip(
  fromLevel: number,
  toLevel: number
): { totals: [number, number, number]; fromIdx: number; toIdx: number; valid: boolean } {
  const fromIdx = (fromLevel - 100) / 20;
  const toIdx = (toLevel - 100) / 20;
  if (toLevel <= fromLevel) {
    return { totals: [0, 0, 0], fromIdx, toIdx, valid: false };
  }
  const totals: [number, number, number] = [0, 0, 0];
  for (let i = fromIdx; i < toIdx; i++) {
    const row = HQ_RANGES[i];
    if (!row) continue;
    totals[0] += row[0];
    totals[1] += row[1];
    totals[2] += row[2];
  }
  return { totals, fromIdx, toIdx, valid: true };
}
