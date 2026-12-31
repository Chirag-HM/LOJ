import eqData from "@/data/calculators/equipment.json";

export const EQ_GEARS: number[] = eqData.gears;
export const EQ_MAGNETS: number[] = eqData.magnets;

export function calcEquipment(
  from: number,
  to: number
): { gears: number; magnets: number; valid: boolean } {
  if (to <= from) return { gears: 0, magnets: 0, valid: false };
  let gears = 0;
  let magnets = 0;
  for (let i = from - 1; i < to - 1; i++) {
    gears += EQ_GEARS[i] ?? 0;
    magnets += EQ_MAGNETS[i] ?? 0;
  }
  return { gears, magnets, valid: true };
}
