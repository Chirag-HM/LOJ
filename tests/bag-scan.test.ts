import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_BAG_KEYS, extractBagMatches, normalizeImportedBag, parseAmt } from "@/lib/bag";
import { TOOL_REGISTRY } from "@/lib/calculators/registry";
import armorData from "@/data/calculators/armor.json";
import collectionData from "@/data/calculators/collection.json";
import fcLabData from "@/data/calculators/fc-lab.json";
import heroEquipData from "@/data/calculators/hero-equip.json";

/**
 * Collects every resource name read/emitted by the NEW Next.js Growth Planner
 * from its registry, data/calculators/*.json files, and planner component prefill bindings.
 */
function collectNewPlannerResourceNames(): Set<string> {
  const names = new Set<string>();

  // 1. Resource lists directly defined in data/calculators/*.json
  fcLabData.resources.forEach((n) => names.add(n));
  armorData.names.forEach((n) => names.add(n));
  heroEquipData.names.forEach((n) => names.add(n));
  collectionData.names.forEach((n) => names.add(`${n} coins`));

  // 2. Literal bag keys bound via getBagAmount(...) / useBagPrefill(...) in the new planner UI
  const plannerDir = path.resolve(__dirname, "..", "components", "planner");
  for (const file of ["ForticladCalc.tsx", "StandardCalcs.tsx"]) {
    const src = fs.readFileSync(path.join(plannerDir, file), "utf8");
    for (const m of src.matchAll(/getBagAmount\([^,]+,\s*"([^"]+)"\)/g)) {
      names.add(m[1]);
    }
    for (const m of src.matchAll(/useBagPrefill\([^,]+,\s*\[([^\]]+)\]\)/g)) {
      for (const s of m[1].matchAll(/"([^"]+)"/g)) {
        names.add(s[1]);
      }
    }
  }

  return names;
}

describe("Bag Scanner ↔ New Growth Planner alignment", () => {
  it("keeps all 10 resource calculators registered in TOOL_REGISTRY", () => {
    const ids = new Set(TOOL_REGISTRY.map((t) => t.id));
    for (const req of ["fort", "lab", "sat", "col", "hq", "hstar", "eqp", "tom", "arm", "vip"]) {
      expect(ids.has(req as never)).toBe(true);
    }
  });

  it("matches every one of the 26 planner bag fields verbatim plus standalone Stamina", () => {
    expect(ALL_BAG_KEYS).toHaveLength(27);
    expect(ALL_BAG_KEYS).toContain("Stamina");
    const plannerFields = collectNewPlannerResourceNames();
    const standalone = new Set(["Stamina"]);
    const unmatched = ALL_BAG_KEYS.filter((key) => !standalone.has(key) && !plannerFields.has(key));
    expect(unmatched).toEqual([]);
  });

  it("contains no duplicate bag field names", () => {
    expect(new Set(ALL_BAG_KEYS).size).toBe(ALL_BAG_KEYS.length);
  });
});

describe("Bag Scanner helpers", () => {
  it("parseAmt parses numbers, commas, and K/M/B suffixes", () => {
    expect(parseAmt("1,250")).toBe(1250);
    expect(parseAmt("4.5K")).toBe(4500);
    expect(parseAmt("12m")).toBe(12000000);
    expect(parseAmt("1.2B")).toBe(1200000000);
    expect(parseAmt("")).toBe(0);
    expect(parseAmt("abc")).toBe(0);
  });

  it("extractBagMatches maps sample OCR lines including 1.2M, 5K, and 1,000 without newline bleed", () => {
    const sample = [
      "Forticlad Cores: 3,450",
      "Data Disks 5K",
      "Food 1.2M",
      "Diamonds: 1,000",
      "Seal of Wisdom  2,500",
      "Bolts",
      "45.5K",
      "Steel 120M",
      "Unknown Thing 999"
    ].join("\n");

    expect(extractBagMatches(sample)).toEqual({
      "Forticlad Cores": 3450,
      "Data Disks": 5000,
      Food: 1200000,
      Diamonds: 1000,
      "Seal of Wisdom": 2500,
      Bolts: 45500,
      Steel: 120000000
    });
  });

  it("normalizeImportedBag keeps only valid planner keys and merges snapshots", () => {
    const current = { inv: { "Data Disks": 100 }, snaps: [] };
    const imported = normalizeImportedBag(
      {
        inv: { "Data Disks": "5K", "Bogus Key": 999, Gears: 300 },
        snaps: [{ id: "s1", date: "2026-12-20 03:00", inv: { Gears: 300 } }]
      },
      current
    );
    expect(imported?.inv).toEqual({ "Data Disks": 5000, Gears: 300 });
    expect(imported?.snaps).toHaveLength(1);
  });
});
