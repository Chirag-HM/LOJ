import tomeData from "@/data/calculators/tome.json";

export const TOME_WISDOM: number[] = tomeData.wisdom;
export const TOME_KNOWLEDGE: number[] = tomeData.knowledge;
export const TOME_STATS: number[] = tomeData.statPerLevel;

export function tomeBonus(level: number): number {
  if (level >= 12) return 45;
  if (level >= 9) return 34;
  if (level >= 6) return 23;
  if (level >= 3) return 12;
  return 0;
}

export function calcTome(
  from: number,
  to: number,
  troopTypes: number,
  tomesPerTroop: number
): { wisdom: number; knowledge: number; count: number; valid: boolean } {
  const count = troopTypes * tomesPerTroop;
  if (to <= from) return { wisdom: 0, knowledge: 0, count, valid: false };
  let wisdom = 0;
  let knowledge = 0;
  for (let i = from; i < to; i++) {
    wisdom += (TOME_WISDOM[i] ?? 0) * count;
    knowledge += (TOME_KNOWLEDGE[i] ?? 0) * count;
  }
  return { wisdom, knowledge, count, valid: true };
}
