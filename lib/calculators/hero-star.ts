import hsData from "@/data/calculators/hero-star.json";

export const HS_ROWS: number[][] = hsData.rows;

export interface HeroStarStage {
  label: string;
  star: number;
  shards: number;
}

export const HS_STAGES: HeroStarStage[] = HS_ROWS.flatMap((row) => {
  const list: HeroStarStage[] = [];
  if (row[1]) list.push({ label: "Recruited (0★)", star: row[0], shards: row[1] });
  for (let p = 1; p <= 6; p++) {
    list.push({
      label: p === 6 ? `${row[0]}★ (Full)` : `${row[0]}★ Part ${p}`,
      star: row[0],
      shards: row[p + 1]
    });
  }
  return list;
});

export function calcHeroStar(
  fromIdx: number,
  toIdx: number,
  heroesCount: number
): { shards: number; valid: boolean } {
  if (toIdx <= fromIdx) return { shards: 0, valid: false };
  let shards = 0;
  for (let i = fromIdx; i < toIdx; i++) {
    shards += (HS_STAGES[i]?.shards ?? 0) * heroesCount;
  }
  return { shards, valid: true };
}
