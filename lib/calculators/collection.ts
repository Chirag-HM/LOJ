import colData from "@/data/calculators/collection.json";

export interface CollectionStage {
  name: string;
  values: [number, number, number, number];
}

export interface CollectionTier {
  name: string;
  stages: (string | number)[][];
}

export const COL_NAMES: string[] = colData.names;
export const COL_TIERS: CollectionTier[] = colData.tiers;

export const COL_STAGES: CollectionStage[] = COL_TIERS.flatMap((tier) =>
  tier.stages.map((s) => ({
    name: `${tier.name} ${s[0]}`,
    values: [Number(s[1]), Number(s[2]), Number(s[3]), Number(s[4])] as [number, number, number, number]
  }))
);

export function calcCollection(
  fromIdx: number,
  toIdx: number,
  pieces: number
): { totals: [number, number, number, number]; valid: boolean } {
  if (toIdx <= fromIdx) return { totals: [0, 0, 0, 0], valid: false };
  const totals: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = fromIdx; i < toIdx; i++) {
    const st = COL_STAGES[i];
    if (!st) continue;
    for (let k = 0; k < 4; k++) {
      totals[k] += st.values[k] * pieces;
    }
  }
  return { totals, valid: true };
}
