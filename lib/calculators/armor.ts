import armorData from "@/data/calculators/armor.json";

export const ARMOR_NAMES: string[] = armorData.names;
const DAILY_STEPS: number[] = armorData.dailySteps;
const BREAKTHROUGHS = armorData.breakthroughs as Record<string, number[]>;
const BLOCKS = armorData.blocks as Record<string, number[]>;

export function calcArmor(
  from: number,
  to: number
): { totals: [number, number, number]; valid: boolean } {
  if (to <= from) return { totals: [0, 0, 0], valid: false };
  const c: [number, number, number] = [0, 0, 0];
  for (let L = from; L < Math.min(to, 80); L++) {
    c[0] += DAILY_STEPS[L - 1] ?? 0;
  }
  for (let n = 10; n <= Math.min(to, 80); n += 10) {
    if (n > from) {
      const bt = BREAKTHROUGHS[String(n)];
      if (bt) {
        c[1] += bt[0];
        c[2] += bt[1];
      }
    }
  }
  for (const n of [90, 100]) {
    if (n > from && n <= to) {
      const blk = BLOCKS[String(n)];
      if (blk) {
        c[0] += blk[0];
        c[1] += blk[1];
        c[2] += blk[2];
      }
    }
  }
  return { totals: c, valid: true };
}
