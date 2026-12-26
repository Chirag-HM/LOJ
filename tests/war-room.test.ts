import { describe, expect, it } from "vitest";
import fixture from "./fixtures/war-room-legacy.json";
import supremePrisonData from "@/data/war-room/supreme-prison.json";
import crystalClashData from "@/data/war-room/crystal-clash.json";
import sandseaRoutesData from "@/data/war-room/sandsea-routes.json";
import sandseaAcademyData from "@/data/war-room/sandsea-academy.json";
import wrData from "@/data/war-room/war-room.json";
import { WAR_ROOM_COPY } from "@/content/copy";
import {
  academyTotalStars,
  findNextOp,
  fmtC,
  formatOpCountdown,
  graveyardTotals,
  normalizeRatio,
  parseAmt,
  scoreDrill,
  spRule1,
  ssRates
} from "@/lib/war-room/calc";
import { decodePlanHash, encodePlanHash, MAX_SHARE_HASH_LEN } from "@/lib/war-room/share";
import type { DrillDef, MapsState, WarOpRecord } from "@/lib/war-room/types";

const drills = sandseaAcademyData.drills as DrillDef[];

describe("War Room characterization tests (legacy fixture)", () => {
  it("matches legacy parseAmt outputs exactly", () => {
    for (const c of fixture.parseAmtCases) {
      expect(parseAmt(c.input), `input=${JSON.stringify(c.input)}`).toBe(c.expected);
    }
  });

  it("matches legacy fmtC outputs exactly", () => {
    for (const c of fixture.fmtCCases) {
      expect(fmtC(c.input), `input=${c.input}`).toBe(c.expected);
    }
  });

  it("matches legacy Sandsea Academy drill scoring across all 7 drills", () => {
    for (const c of fixture.drillCases) {
      const drill = drills.find((d) => d.id === c.drillId);
      expect(drill, `drill ${c.drillId} missing`).toBeDefined();
      expect(scoreDrill(drill!, c.picks), `drill=${c.drillId} picks=${c.picks.join(",")}`).toEqual(
        c.expected
      );
    }
  });

  it("matches legacy formation ratio normalization outputs exactly", () => {
    for (const c of fixture.ratioCases) {
      expect(normalizeRatio(c.input.s, c.input.b, c.input.t)).toEqual(c.expected);
    }
  });

  it("matches legacy Supreme Prison Rule 1 outputs exactly", () => {
    for (const c of fixture.spRuleCases) {
      expect(
        spRule1(c.input as { axis: "h" | "v"; side: "a" | "b"; ours: string; them: string })
      ).toBe(c.expected);
    }
  });

  it("matches legacy rally countdown formatting outputs exactly", () => {
    for (const c of fixture.countdownCases) {
      expect(formatOpCountdown(c.diffMs)).toBe(c.expected);
    }
  });

  it("matches legacy Sandsea board income rates exactly", () => {
    for (const c of fixture.ssRateCases) {
      expect(ssRates(c.tiles as Array<{ owner: "blue" | "red" | "neutral"; p: number }>)).toEqual(
        c.expected
      );
    }
  });
});

describe("War Room pure helpers & data integrity", () => {
  it("contains expected map/drill datasets", () => {
    expect(drills).toHaveLength(7);
    expect(sandseaAcademyData.boardLayout).toHaveLength(35);
    expect(crystalClashData.nodes).toHaveLength(11);
    expect(crystalClashData.squads).toHaveLength(5);
    expect(sandseaRoutesData.nodes).toHaveLength(26);
    expect(supremePrisonData.turrets).toHaveLength(4);
    expect(wrData.checklist).toHaveLength(7);
  });

  it("sums academy stars and selects next upcoming operation", () => {
    expect(academyTotalStars(drills, { 1: 3, 2: 2, 7: 3 })).toBe(8);
    const ops: WarOpRecord[] = [
      { id: "past", name: "Old", lead: "", time: "2026-01-01T00:00:00Z", coords: "", pri: "High", note: "" },
      { id: "later", name: "Later", lead: "", time: "2027-06-02T00:00:00Z", coords: "", pri: "Low", note: "" },
      { id: "next", name: "Next", lead: "", time: "2027-06-01T01:00:00Z", coords: "", pri: "High", note: "" }
    ];
    expect(findNextOp(ops, new Date("2027-06-01T00:00:00Z").getTime())?.id).toBe("next");
  });

  it("combines Graveyard and Report Analyzer totals", () => {
    const res = graveyardTotals(
      [{ lost: 1000, kills: 2500 }, { lost: 500, kills: 1000 }],
      [{ myLoss: 4000, enLoss: 6500 }]
    );
    expect(res).toEqual({
      rLost: 4000,
      rKills: 6500,
      gLost: 1500,
      gKills: 3500,
      totalLost: 5500,
      totalKills: 10000
    });
  });

  it("warns players not to enter real-world info in Graveyard copy", () => {
    expect(WAR_ROOM_COPY.graveyard.privacyBanner.toLowerCase()).toContain("real-world");
  });
});

describe("War Room share link encoding", () => {
  it("round-trips a full tactical maps plan under 2,000 characters", async () => {
    const sample: MapsState = {
      sub: "routes",
      sp: {
        axis: "v",
        side: "a",
        ours: "248",
        them: "310",
        noAtk: true,
        rules: [...supremePrisonData.defaultRules]
      },
      cc: {
        legion: "2",
        side: "right",
        phase: "late",
        active: "E",
        assign: { "ironhold-w": ["1", "2"], refinement: ["E"], ironprison: ["1"] },
        players: ["Alex", "Sarah", "Mike", "Jin", "Kira", "Leo", "Nova", "Vex"],
        squads: { "1": ["Alex", "Sarah"], "2": ["Mike"], "3": ["Jin"], "4": ["Kira"], E: ["Leo"], R: ["Nova", "Vex"] }
      },
      sr: {
        side: "C",
        active: 1,
        note: "Push Lighthouse 2m early",
        squads: sandseaRoutesData.defaultState.squads.map((s) => ({ ...s, nodes: [...s.nodes] }))
      }
    };

    const encoded = await encodePlanHash(sample);
    expect(encoded.ok).toBe(true);
    expect(encoded.length).toBeLessThan(MAX_SHARE_HASH_LEN);
    expect(encoded.hash.startsWith("#plan=")).toBe(true);

    const decoded = await decodePlanHash(encoded.hash);
    expect(decoded).toEqual(sample);
  });

  it("rejects invalid hashes safely", async () => {
    expect(await decodePlanHash("")).toBeNull();
    expect(await decodePlanHash("#sandsea")).toBeNull();
    expect(await decodePlanHash("#plan=bad.payload")).toBeNull();
    expect(await decodePlanHash("#plan=j.not-valid-json")).toBeNull();
  });
});
