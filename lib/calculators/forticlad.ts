import fortData from "@/data/calculators/forticlad.json";
import type { FortBuildingState } from "./types";

export interface FortBuilding {
  id: string;
  name: string;
  short: string;
  maxLevel: number;
  icon: string | null;
  steps: [number, number][];
}

export const FORT_BUILDINGS: FortBuilding[] = fortData.buildings as FortBuilding[];

export function defaultFortBuildings(): FortBuildingState[] {
  return FORT_BUILDINGS.map((b) => ({
    on: true,
    cur: 0,
    step: 0,
    tgt: b.maxLevel
  }));
}

export function fcCostFor(
  index: number,
  st: FortBuildingState
): { fc: number; ad: number; steps: number; gap: boolean } {
  if (!st.on || st.tgt <= st.cur) return { fc: 0, ad: 0, steps: 0, gap: false };
  const building = FORT_BUILDINGS[index];
  if (!building) return { fc: 0, ad: 0, steps: 0, gap: false };
  let fc = 0;
  let ad = 0;
  let steps = 0;
  let gap = false;
  for (let lvl = st.cur + 1; lvl <= st.tgt; lvl++) {
    const c = building.steps[lvl - 1];
    if (!c) {
      gap = true;
      continue;
    }
    const mult = lvl === st.cur + 1 ? 5 - st.step : 5;
    fc += c[0] * mult;
    ad += c[1] * mult;
    steps += mult;
  }
  return { fc, ad, steps, gap };
}

export function fcStageTotal(stage: number): { fc: number; ad: number } {
  let fc = 0;
  let ad = 0;
  for (const b of FORT_BUILDINGS) {
    const c = b.steps[stage - 1];
    if (c) {
      fc += c[0] * 5;
      ad += c[1] * 5;
    }
  }
  return { fc, ad };
}

export function calcFortTotal(states: FortBuildingState[]): {
  fc: number;
  ad: number;
  steps: number;
  count: number;
  gap: boolean;
} {
  let fc = 0;
  let ad = 0;
  let steps = 0;
  let count = 0;
  let gap = false;
  states.forEach((st, i) => {
    if (!st.on) return;
    count++;
    const c = fcCostFor(i, st);
    fc += c.fc;
    ad += c.ad;
    steps += c.steps;
    if (c.gap) gap = true;
  });
  return { fc, ad, steps, count, gap };
}
