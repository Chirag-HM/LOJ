import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_BAG_KEYS, extractBagMatches, normalizeImportedBag, parseAmt } from "@/lib/bag";

/**
 * Extracts every exact resource name produced by the Growth Planner calculators
 * (both planSet resource names and data arrays in legacy/Lands of Jail Growth Planner.html,
 * and cross-checked with data/calculators/*.json when present after merging feat/page-planner).
 */
function collectPlannerResourceNames(): Set<string> {
  const names = new Set<string>();
  const plannerHtmlPath = path.resolve(__dirname, "..", "legacy", "Lands of Jail Growth Planner.html");
  const html = fs.readFileSync(plannerHtmlPath, "utf8");

  // Direct string literals used in planSet(...) across all calculators:
  // Forticlad, Satellites, Hero Star, Equipment, Tome, VIP
  const literalRegex = /\[\s*['"]([^'"]+)['"]\s*,\s*(?:tf|ta|disks|coins|shards|g|m|w|k|exp|dia)\s*\]/g;
  for (const m of html.matchAll(literalRegex)) {
    names.add(m[1]);
  }

  // Array-backed resource names: LR (FC Lab), AN (Armor), HN (Hero Equip), CN (Collection -> "<name> coins")
  const parseArray = (varName: string): string[] => {
    const match = html.match(new RegExp(`const\\s+${varName}\\s*=\\s*\\[([^\\]]+)\\]`));
    if (!match) return [];
    return Array.from(match[1].matchAll(/['"]([^'"]+)['"]/g)).map((x) => x[1]);
  };

  parseArray("LR").forEach((n) => names.add(n));
  parseArray("AN").forEach((n) => names.add(n));
  parseArray("HN").forEach((n) => names.add(n));
  parseArray("CN").forEach((n) => names.add(`${n} coins`));

  return names;
}

describe("Bag Scanner ↔ Growth Planner field alignment", () => {
  it("has zero bag field names missing from the planner calculators", () => {
    const plannerFields = collectPlannerResourceNames();
    expect(plannerFields.size).toBeGreaterThanOrEqual(26);

    const unmatched = ALL_BAG_KEYS.filter((key) => !plannerFields.has(key));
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

  it("extractBagMatches reads exact resource labels from OCR text including 1.2M, 5K, and 1,000", () => {
    const sample = `
      Forticlad Cores: 3,450
      Data Disks 5K
      Food 1.2M
      Diamonds: 1,000
      Seal of Wisdom  2,500
      Bolts\n45.5K
      Steel 120M
      Unknown Thing 999
    `;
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
