import { describe, expect, it } from "vitest";
import { calcArmor } from "@/lib/calculators/armor";
import { COL_STAGES, calcCollection } from "@/lib/calculators/collection";
import { calcEquipment } from "@/lib/calculators/equipment";
import { calcFcLab, labPresetLevels } from "@/lib/calculators/fc-lab";
import { fcStageTotal } from "@/lib/calculators/forticlad";
import { calcHeroEquip } from "@/lib/calculators/hero-equip";
import { HS_STAGES, calcHeroStar } from "@/lib/calculators/hero-star";
import { calcSatellite } from "@/lib/calculators/satellites";
import { calcTome } from "@/lib/calculators/tome";
import { calcVip } from "@/lib/calculators/vip";
import { parseAmt } from "@/lib/calculators/format";
import { computeBestDay, getBagAmount } from "@/lib/calculators/registry";

describe("Calculator golden totals", () => {
  it("Satellite R, SR, SSR full totals", () => {
    const ssr = calcSatellite("SSR", 0, 90);
    expect(ssr).toEqual({ disks: 135040, coins: 2140, valid: true });

    const r = calcSatellite("R", 0, 40);
    expect(r).toEqual({ disks: 16615, coins: 130, valid: true });

    const sr = calcSatellite("SR", 0, 60);
    expect(sr).toEqual({ disks: 48210, coins: 570, valid: true });
  });

  it("Forticlad FC 9 and FC 10 stage totals (all buildings except Medical)", () => {
    expect(fcStageTotal(9)).toEqual({ fc: 7150, ad: 995 });
    expect(fcStageTotal(10)).toEqual({ fc: 8950, ad: 2340 });
  });

  it("FC Lab all tiers and T11 preset (1 troop type)", () => {
    const all = calcFcLab(labPresetLevels("max"), 1);
    expect(all.any).toBe(true);
    expect(all.totals[0]).toBe(48150); // Hyperalloy
    expect(all.totals[1]).toBe(1024860000); // Food
    expect(all.totals[2]).toBe(1024860000); // Wood (same as Food in guide)
    expect(all.totals[3]).toBe(204984000); // Steel
    expect(all.totals[4]).toBe(127646000); // Gasoline
    expect(all.totals[5]).toBe(7161000); // Gold Card

    const t11 = calcFcLab(labPresetLevels("t11"), 1);
    expect(t11.totals[0]).toBe(25730); // Hyperalloy tiers 1-4
  });

  it("Collection 1 piece Uncommon Base to Exotic T4 3 Star", () => {
    const res = calcCollection(0, COL_STAGES.length, 1);
    expect(res.valid).toBe(true);
    expect(res.totals).toEqual([4418000, 44180, 9745, 880]);
  });

  it("Tome level 0 to 12 (1 tome and 18 tomes)", () => {
    const one = calcTome(0, 12, 1, 1);
    expect(one).toEqual({ wisdom: 5320, knowledge: 6410, count: 1, valid: true });

    const all18 = calcTome(0, 12, 3, 6);
    expect(all18).toEqual({ wisdom: 95760, knowledge: 115380, count: 18, valid: true });
  });

  it("Prisoner armor level 1 to 100", () => {
    const res = calcArmor(1, 100);
    expect(res).toEqual({ totals: [141050, 1040, 425], valid: true });
  });

  it("Equipment reformation level 1 to 20", () => {
    const res = calcEquipment(1, 20);
    expect(res).toEqual({ gears: 3860, magnets: 9000, valid: true });
  });

  it("Hero equipment level 100 to 200", () => {
    const res = calcHeroEquip(100, 200);
    expect(res.valid).toBe(true);
    expect(res.totals).toEqual([1067200, 6600, 300]);
  });
});

describe("Additional calculator helpers", () => {
  it("Hero Star not recruited to full 5★ equals 1,075 shards", () => {
    expect(calcHeroStar(0, HS_STAGES.length, 1)).toEqual({ shards: 1075, valid: true });
  });

  it("VIP 1 to 12 returns positive Diamonds = 2 × EXP", () => {
    const vip = calcVip(1, 12);
    expect(vip.valid).toBe(true);
    expect(vip.diamonds).toBe(vip.exp * 2);
  });

  it("parseAmt supports K/M/B suffixes and commas", () => {
    expect(parseAmt("1,200")).toBe(1200);
    expect(parseAmt("5K")).toBe(5000);
    expect(parseAmt("1.5m")).toBe(1500000);
    expect(parseAmt("2B")).toBe(2000000000);
    expect(parseAmt("")).toBe(0);
  });

  it("getBagAmount returns saved positive values safely", () => {
    expect(getBagAmount({ "Data Disks": 5000 }, "Data Disks")).toBe(5000);
    expect(getBagAmount({ "Data Disks": -10 }, "Data Disks")).toBe(0);
    expect(getBagAmount(null, "Data Disks")).toBe(0);
  });

  it("computeBestDay flags active events on UTC day", () => {
    const res = computeBestDay(
      "fort",
      {
        startDate: "2026-12-17",
        events: [{ name: "Prestige Warden", start: 4, span: 3 }]
      },
      new Date("2026-12-21T12:00:00Z")
    );
    expect(res?.live).toBe(true);
    expect(res?.evDay).toBe(1);
    expect(res?.name).toBe("Prestige Warden");
  });
});
