import labData from "@/data/calculators/fc-lab.json";

export type LabTierKey = "t1" | "t2" | "t3" | "t4" | "t5";

export interface LabTech {
  name: string;
  tier: LabTierKey;
  req: Record<string, number>;
}

export const LAB_RESOURCES: string[] = labData.resources;
export const LAB_TIERS = labData.tiers as Record<LabTierKey, number[][]>;
export const LAB_TECHS: LabTech[] = labData.techs as LabTech[];

export function labVec(row: number[]): number[] {
  return [row[0], row[1] * 1e3, row[1] * 1e3, row[2] * 1e3, row[3] * 1e3, row[4] * 1e3];
}

export function labPresetLevels(preset: "max" | "t11" | "none"): { from: number; to: number }[] {
  return LAB_TECHS.map((t) => {
    const max = LAB_TIERS[t.tier].length;
    if (preset === "max") return { from: 0, to: max };
    if (preset === "t11") return { from: 0, to: t.tier === "t5" ? 0 : max };
    return { from: 0, to: 0 };
  });
}

export function calcFcLab(
  levels: { from: number; to: number }[],
  troopTypes: number
): {
  totals: number[];
  any: boolean;
  highestLabLevel: number;
} {
  const totals = [0, 0, 0, 0, 0, 0];
  let any = false;
  let highestLabLevel = 0;

  LAB_TECHS.forEach((tech, i) => {
    const a = levels[i]?.from ?? 0;
    const b = levels[i]?.to ?? 0;
    for (let u = a + 1; u <= b; u++) {
      const row = LAB_TIERS[tech.tier][u - 1];
      if (!row) continue;
      any = true;
      labVec(row).forEach((x, k) => {
        totals[k] += x * troopTypes;
      });
      if (tech.req[String(u)]) {
        highestLabLevel = Math.max(highestLabLevel, tech.req[String(u)]);
      }
    }
  });

  return { totals, any, highestLabLevel };
}
