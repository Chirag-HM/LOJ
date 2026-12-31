import fs from "node:fs";
import path from "node:path";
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
import {
  decodePlanHash,
  decodePlanHashResult,
  encodePlanHash,
  hasPlanHash,
  MAX_SHARE_HASH_LEN,
  SHARE_LIMITS,
  validatePlanPayload
} from "@/lib/war-room/share";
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
    expect(await decodePlanHash("#plan=")).toBeNull();
    expect(await decodePlanHash("#plan=bad.payload")).toBeNull();
    expect(await decodePlanHash("#plan=j.not-valid-json")).toBeNull();
    expect(await decodePlanHash("#plan=z.!!!invalid!!!")).toBeNull();

    const overLen = `#plan=j.${"A".repeat(MAX_SHARE_HASH_LEN)}`;
    const overRes = await decodePlanHashResult(overLen);
    expect(overRes.ok).toBe(false);
  });

  it("enforces strict schema: rejects unknown keys, dangerous keys, bad enums/IDs, and oversized fields", async () => {
    const validPayload = () => ({
      v: 1,
      u: "prison",
      p: { a: "h", s: "b", o: "248", t: "280", n: true, r: ["Stay on your side."] },
      c: {
        l: "1",
        s: "left",
        p: "early",
        k: "1",
        as: { "ironhold-w": ["1"] },
        pl: ["Alex"],
        sq: { "1": ["Alex"], "2": [], "3": [], "4": [], E: [], R: [] }
      },
      r: {
        s: "C",
        k: 0,
        n: "Hold C6",
        sq: [{ i: "A", c: "#ff5c5c", n: ["C1", "S100"], t: "Main push" }]
      }
    });

    // Baseline valid passes
    expect(validatePlanPayload(validPayload()).ok).toBe(true);

    // Extra/unknown keys rejected at every nesting level
    expect(validatePlanPayload({ ...validPayload(), extra: 1 }).ok).toBe(false);
    const badP = validPayload();
    (badP.p as Record<string, unknown>).evil = true;
    expect(validatePlanPayload(badP).ok).toBe(false);
    const badC = validPayload();
    (badC.c as Record<string, unknown>).evil = true;
    expect(validatePlanPayload(badC).ok).toBe(false);
    const badR = validPayload();
    (badR.r as Record<string, unknown>).evil = true;
    expect(validatePlanPayload(badR).ok).toBe(false);
    const badSq = validPayload();
    (badSq.r.sq[0] as Record<string, unknown>).evil = true;
    expect(validatePlanPayload(badSq).ok).toBe(false);

    // __proto__ / constructor key injection via JSON.parse rejected
    const protoJson = JSON.parse(JSON.stringify(validPayload()).replace('"v":1', '"__proto__":{"polluted":true},"v":1'));
    expect(validatePlanPayload(protoJson).ok).toBe(false);

    // Wrong version & enums
    expect(validatePlanPayload({ ...validPayload(), v: 2 }).ok).toBe(false);
    expect(validatePlanPayload({ ...validPayload(), u: "hacked" }).ok).toBe(false);
    const badAxis = validPayload();
    badAxis.p.a = "x";
    expect(validatePlanPayload(badAxis).ok).toBe(false);
    const badSrv = validPayload();
    badSrv.p.o = "<248>";
    expect(validatePlanPayload(badSrv).ok).toBe(false);

    // Unknown node/squad IDs & bad colors
    const badCcNode = validPayload();
    (badCcNode.c as Record<string, unknown>).as = { "fake-node": ["1"] };
    expect(validatePlanPayload(badCcNode).ok).toBe(false);
    const badCcSquad = validPayload();
    badCcSquad.c.as = { "ironhold-w": ["Z"] };
    expect(validatePlanPayload(badCcSquad).ok).toBe(false);
    const badSrNode = validPayload();
    badSrNode.r.sq[0].n = ["C1", "FAKE"];
    expect(validatePlanPayload(badSrNode).ok).toBe(false);
    const badColor = validPayload();
    badColor.r.sq[0].c = "javascript:alert(1)";
    expect(validatePlanPayload(badColor).ok).toBe(false);

    // Oversized arrays and strings rejected
    const tooManyRules = validPayload();
    tooManyRules.p.r = Array.from({ length: SHARE_LIMITS.maxRules + 1 }, () => "rule");
    expect(validatePlanPayload(tooManyRules).ok).toBe(false);
    const longRule = validPayload();
    longRule.p.r = ["x".repeat(SHARE_LIMITS.maxRuleLen + 1)];
    expect(validatePlanPayload(longRule).ok).toBe(false);
    const tooManyPlayers = validPayload();
    tooManyPlayers.c.pl = Array.from({ length: SHARE_LIMITS.maxPlayers + 1 }, (_, i) => `P${i}`);
    expect(validatePlanPayload(tooManyPlayers).ok).toBe(false);
    const longNote = validPayload();
    longNote.r.n = "n".repeat(SHARE_LIMITS.maxNoteLen + 1);
    expect(validatePlanPayload(longNote).ok).toBe(false);
    const tooManyNodes = validPayload();
    tooManyNodes.r.sq[0].n = Array.from({ length: SHARE_LIMITS.maxRouteNodes + 1 }, () => "C1");
    expect(validatePlanPayload(tooManyNodes).ok).toBe(false);

    // Encoded malformed payload rejected by decodePlanHashResult with visible reason
    const b64 = Buffer.from(JSON.stringify({ ...validPayload(), extra: "nope" })).toString("base64url");
    const badDecoded = await decodePlanHashResult(`#plan=j.${b64}`);
    expect(badDecoded.ok).toBe(false);
    if (!badDecoded.ok) expect(badDecoded.reason.length).toBeGreaterThan(0);

    // Decompression bomb (> MAX_DECOMPRESSED_BYTES) rejected
    const bombText = JSON.stringify({
      ...validPayload(),
      p: { ...validPayload().p, r: Array.from({ length: 20 }, () => "A".repeat(500)) }
    });
    const cs = new CompressionStream("deflate-raw");
    const writer = cs.writable.getWriter();
    await writer.write(new TextEncoder().encode(bombText));
    await writer.close();
    const bombBuf = new Uint8Array(await new Response(cs.readable).arrayBuffer());
    const bombB64 = Buffer.from(bombBuf).toString("base64url");
    const bombRes = await decodePlanHashResult(`#plan=z.${bombB64}`);
    expect(bombRes.ok).toBe(false);
  });

  it("renders share-link strings as plain text and never uses HTML injection APIs", async () => {
    const xss = '<img src=x onerror="alert(1)">';
    const sample: MapsState = {
      sub: "prison",
      sp: { axis: "h", side: "b", ours: "248", them: "280", noAtk: true, rules: [xss] },
      cc: {
        legion: "1",
        side: "left",
        phase: "early",
        active: "1",
        assign: { "ironhold-w": ["1"] },
        players: [xss],
        squads: { "1": [xss], "2": [], "3": [], "4": [], E: [], R: [] }
      },
      sr: {
        side: "C",
        active: 0,
        note: xss,
        squads: [{ id: "A", color: "#ff5c5c", nodes: ["C1", "S100"], note: xss }]
      }
    };

    const enc = await encodePlanHash(sample);
    expect(enc.ok).toBe(true);
    const dec = await decodePlanHashResult(enc.hash);
    expect(dec.ok).toBe(true);
    if (dec.ok) {
      expect(dec.state.sp.rules[0]).toBe(xss);
      expect(dec.state.cc.players[0]).toBe(xss);
      expect(dec.state.sr.note).toBe(xss);
    }

    // Ensure no War Room component injects raw HTML
    const wrFiles = [
      "components/WarRoomClient.tsx",
      "components/war-room/TacticalMaps.tsx",
      "components/war-room/SandseaPractice.tsx",
      "components/war-room/FormationsTab.tsx",
      "components/war-room/WarRoomOpsTab.tsx",
      "components/war-room/GraveyardTab.tsx"
    ];
    for (const rel of wrFiles) {
      const src = fs.readFileSync(path.resolve(rel), "utf8");
      expect(src, `${rel} must not use dangerouslySetInnerHTML`).not.toContain("dangerouslySetInnerHTML");
      expect(src, `${rel} must not use innerHTML`).not.toContain("innerHTML");
      expect(src, `${rel} must not use outerHTML`).not.toContain("outerHTML");
    }
  });
});

describe("War Room #plan= hash isolation across all pages", () => {
  it("does not collide with any tab hash used on other routes", () => {
    const samplePlanHash = "#plan=z.abc123";
    expect(hasPlanHash(samplePlanHash)).toBe(true);

    const otherPageTabs = {
      bagScan: ["scan", "gaps", "history"],
      guides: ["f2p", "average", "whale", "events", "compare", "matrix", "notes"],
      points: ["points", "scores"],
      serverHub: ["events", "server", "recruiting", "town"],
      warRoom: ["maps", "sandsea", "formations", "warroom", "graveyard"],
      today: ["hub"],
      reports: ["feed", "analyze"]
    };

    const strippedPlan = samplePlanHash.replace(/^#/, "");
    for (const [page, tabs] of Object.entries(otherPageTabs)) {
      expect(tabs.includes(strippedPlan), `${page} must not treat #plan=... as a tab`).toBe(false);
      for (const tab of tabs) {
        expect(hasPlanHash(`#${tab}`), `#${tab} on ${page} must not trigger share-plan loader`).toBe(
          false
        );
      }
    }
  });
});
