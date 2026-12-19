import satData from "@/data/calculators/satellites.json";

export type SatelliteRarity = "R" | "SR" | "SSR";

export const SAT_DATA = satData as Record<
  SatelliteRarity,
  { step: number; d: number[]; c: number[] }
>;

export function satMaxLevel(rarity: SatelliteRarity): number {
  const s = SAT_DATA[rarity];
  return s.step === 10 ? s.d.length * 10 : s.d.length;
}

export function calcSatellite(
  rarity: SatelliteRarity,
  from: number,
  to: number
): { disks: number; coins: number; valid: boolean } {
  if (to <= from) return { disks: 0, coins: 0, valid: false };
  const s = SAT_DATA[rarity];
  let disks = 0;
  let coins = 0;
  if (s.step === 1) {
    for (let i = from; i < to; i++) disks += s.d[i] ?? 0;
  } else {
    for (let i = from / 10; i < to / 10; i++) disks += s.d[i] ?? 0;
  }
  for (let n = 10; n <= to; n += 10) {
    if (n > from) coins += s.c[n / 10 - 1] ?? 0;
  }
  return { disks, coins, valid: true };
}
