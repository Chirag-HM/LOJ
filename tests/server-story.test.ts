import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import alliancesJson from "@/data/alliances.json";
import serverResultsJson from "@/data/server-results.json";
import storyConfig from "@/data/server-story.json";
import { validateServerResults } from "@/lib/story/results";
import storyHouseJson from "@/data/story-house.json";
import { validateStoryHouseData } from "@/lib/story/house";
import {
  computeFrame7Layout,
  computeLighterLabelRect,
  computeSvSMarqueeOpacity,
  projectAnchor,
  rectsOverlap
} from "@/lib/story/layout";
import { createPerfGuardState, recordPerfFrame } from "@/lib/story/perfGuard";
import { ACTIVE_ALLIANCES, GBK_MENTION, validateAlliancesData } from "@/lib/alliances";
import { KEYS } from "@/lib/storage";
import {
  addSpawnedIcon,
  computeLoadPercent,
  computeOrbitPositions,
  computeShardTransforms,
  computeWordSpread,
  CRACK_SHARDS,
  formatEventWindow,
  ICON_LIFETIME_MS,
  ICON_MAX_ACTIVE,
  ICON_MAX_SIZE,
  ICON_MIN_SIZE,
  pruneExpiredIcons,
  scrollProgressToScene,
  validateServerStoryData
} from "@/lib/story/calc";
import {
  computeFireGrowth,
  computeLighterTarget,
  computePullbackCamera,
  deriveActState,
  FIRE_GROW_DURATION_MS,
  HOLD_DURATION_MS,
  IGNITE_START,
  resolveReleaseTransition,
  stepHoldProgress,
  stepReturnPosition
} from "@/lib/story/ignition";
import { SERVER_STORY_COPY } from "@/content/copy";
import type { SpawnedIcon } from "@/lib/story/types";

describe("Server 248 Our story data & SVGs", () => {
  it("validates data/server-story.json + shared data/alliances.json (FAP, SIN, KTM active + GBK merged)", () => {
    const aRes = validateAlliancesData(alliancesJson);
    expect(aRes.errors).toEqual([]);
    expect(aRes.ok).toBe(true);

    const res = validateServerStoryData(storyConfig, alliancesJson);
    expect(res.errors).toEqual([]);
    expect(res.ok).toBe(true);

    // Ensure times/rules actually differ per alliance
    const cageTimes = new Set(
      ACTIVE_ALLIANCES.map((a) => a.events.find((e) => e.slug === "cage")?.startUtc)
    );
    expect(cageTimes.size).toBe(3);
    expect(GBK_MENTION).toBe("Honorable mention to GBK");
  });

  it("rejects malformed story config or making GBK active", () => {
    expect(validateServerStoryData(null).ok).toBe(false);
    expect(validateAlliancesData({ ...alliancesJson, alliances: [] }).ok).toBe(false);
    expect(
      validateAlliancesData({
        ...alliancesJson,
        alliances: alliancesJson.alliances.map((a) =>
          a.tag === "GBK" ? { ...a, status: "active" } : a
        )
      }).ok
    ).toBe(false);
  });

  it("uses loj-s248-story-done storage key and Our story nav label", () => {
    expect(KEYS.STORY_DONE).toBe("loj-s248-story-done");
    expect(SERVER_STORY_COPY.navLabel).toBe("OUR STORY");
    expect(SERVER_STORY_COPY.replayStoryBtn).toBe("Replay story");
  });

  it("keeps original placeholder SVGs under 60 KB", () => {
    for (const file of ["emblem.svg", "penguin.svg", "lion.svg"]) {
      const full = path.resolve("public/story", file);
      expect(fs.existsSync(full), file).toBe(true);
      expect(fs.statSync(full).size).toBeLessThan(60 * 1024);
    }
  });

  it("keeps required storyboard wording in SERVER_STORY_COPY", () => {
    expect(SERVER_STORY_COPY.frame2.headline).toBe("You are not alone");
    expect(SERVER_STORY_COPY.frame5.line1).toBe("It is weird!");
    expect(SERVER_STORY_COPY.frame5.spreadWords).toEqual(["cause", "we", "have", "3", "alliances"]);
    expect(SERVER_STORY_COPY.frame51.gbkMention).toBe("Honorable mention to GBK");
    expect(SERVER_STORY_COPY.frame6.question).toBe("Aren't you curious?");
    expect(SERVER_STORY_COPY.frame6.answer).toBe("Just ask - SvS");
    expect(SERVER_STORY_COPY.frame7.callouts).toEqual({
      left: "Quiet street. Warm windows. Nothing to see here.",
      center: "Until the other server arrives.",
      right: "Then three alliances light up at once."
    });
    expect(SERVER_STORY_COPY.frame7.holdLabel).toBe("Hold the flame");
    expect(SERVER_STORY_COPY.frame7.releaseLabel).toBe("Ready? Let go.");
    expect(SERVER_STORY_COPY.frame7.afterFire).toBe("Server versus server. We answer as one.");
    expect(SERVER_STORY_COPY.frame8.lines).toEqual([
      "I am glad you are still here...",
      "Most people would have scrolled past.",
      "Stay a while. The fire is warm."
    ]);
    expect(SERVER_STORY_COPY.frame9.heading).toBe("The record, honestly kept.");
    expect(SERVER_STORY_COPY.frame9.subline).toBe("Wins, losses, all of it.");
    expect(SERVER_STORY_COPY.frame10.links.map((l) => l.label)).toEqual(["Tools", "Guide", "Graveyard", "Bag"]);
  });
});

describe("Our story pure functions", () => {
  it("maps scroll progress across all 10 storyboard scenes", () => {
    expect(scrollProgressToScene(0)).toBe("frame-2");
    expect(scrollProgressToScene(0.15)).toBe("frame-3");
    expect(scrollProgressToScene(0.28)).toBe("frame-4");
    expect(scrollProgressToScene(0.42)).toBe("frame-5");
    expect(scrollProgressToScene(0.52)).toBe("frame-5-1");
    expect(scrollProgressToScene(0.62)).toBe("frame-6");
    expect(scrollProgressToScene(0.72)).toBe("frame-7");
    expect(scrollProgressToScene(0.82)).toBe("frame-8");
    expect(scrollProgressToScene(0.9)).toBe("frame-9");
    expect(scrollProgressToScene(0.98)).toBe("frame-10");
    expect(scrollProgressToScene(-2)).toBe("frame-2");
    expect(scrollProgressToScene(5)).toBe("frame-10");
  });

  it("spreads the 5 words symmetrically and raises alliance boxes", () => {
    const start = computeWordSpread(0);
    expect(start.offsetsPct).toEqual([0, 0, 0, 0, 0]);
    expect(start.boxesVisible).toBe(false);

    const mid = computeWordSpread(0.6);
    expect(mid.offsetsPct[0]).toBeLessThan(0);
    expect(mid.offsetsPct[2]).toBe(0);
    expect(mid.offsetsPct[4]).toBeGreaterThan(0);
    expect(mid.boxesVisible).toBe(true);

    const end = computeWordSpread(1);
    expect(end.boxesRiseProgress).toBe(1);
  });

  it("computes falling/tilting polygon shard geometry (6 diagonal fracture shards)", () => {
    expect(CRACK_SHARDS.length).toBeGreaterThanOrEqual(6);
    expect(CRACK_SHARDS.length).toBeLessThanOrEqual(8);

    const s0 = computeShardTransforms(0);
    const s1 = computeShardTransforms(1);
    expect(s0.every((s) => s.opacity === 1 && s.yPct === 0)).toBe(true);
    expect(s1.every((s) => s.opacity === 0 && s.yPct > 50)).toBe(true);
    expect(s0.every((s) => s.clipPath.startsWith("polygon("))).toBe(true);
  });

  it("computes evenly distributed orbit positions around center", () => {
    const pos = computeOrbitPositions(ACTIVE_ALLIANCES, 0, 36);
    expect(pos.map((p) => p.tag)).toEqual(["FAP", "SIN", "KTM"]);
    expect(pos[0].xPct).toBeCloseTo(50, 1);
    expect(pos[0].yPct).toBeCloseTo(14, 1);
    const rotated = computeOrbitPositions(ACTIVE_ALLIANCES, 90, 36);
    expect(rotated[0].xPct).toBeCloseTo(86, 1);
    expect(rotated[0].yPct).toBeCloseTo(50, 1);
  });

  it("computes real loading progress steps (40%, 50%, 100%)", () => {
    expect(computeLoadPercent({ dataReady: true, emblemReady: false, fontsReady: false })).toBe(40);
    expect(computeLoadPercent({ dataReady: true, emblemReady: true, fontsReady: false })).toBe(50);
    expect(computeLoadPercent({ dataReady: true, emblemReady: true, fontsReady: true })).toBe(100);
  });

  it("enforces icon spawn limiter (max 30 active, 16-32px, 1.2s expiry)", () => {
    let icons: SpawnedIcon[] = [];
    const baseMs = 10000;
    for (let i = 0; i < 40; i++) {
      icons = addSpawnedIcon(icons, {
        id: i,
        x: 100,
        y: 120,
        nowMs: baseMs + i * 10,
        rng: () => (i % 2 === 0 ? 0.1 : 0.9)
      });
    }
    expect(icons.length).toBe(ICON_MAX_ACTIVE);
    expect(icons[0].id).toBe(10);
    for (const ic of icons) {
      expect(["penguin", "lion"]).toContain(ic.kind);
      expect(ic.size).toBeGreaterThanOrEqual(ICON_MIN_SIZE);
      expect(ic.size).toBeLessThanOrEqual(ICON_MAX_SIZE);
    }
    expect(pruneExpiredIcons(icons, baseMs + 40 * 10 + ICON_LIFETIME_MS).length).toBe(0);
  });

  it("converts alliance event windows between UTC and local time via lib/guides/time.ts", () => {
    const utc = formatEventWindow("22:30", "00:00", { mode: "utc" });
    expect(utc).toBe("22:30 UTC – 00:00 UTC");

    const ist = formatEventWindow("14:00", "15:00", {
      mode: "local",
      timeZone: "Asia/Kolkata",
      referenceDate: new Date("2026-06-01T00:00:00Z"),
      locale: "en-GB"
    });
    expect(ist).toContain("19:30");
    expect(ist).toContain("20:30");
  });
});

describe("Frame 7 ignition pure functions", () => {
  it("advances hold progress from 0 to 1 over 2 seconds and clamps cleanly", () => {
    expect(stepHoldProgress(0, 0, true)).toBe(0);
    expect(stepHoldProgress(0, HOLD_DURATION_MS / 2, true)).toBeCloseTo(0.5, 4);
    expect(stepHoldProgress(0.5, HOLD_DURATION_MS / 2, true)).toBe(1);
    expect(stepHoldProgress(0.9, 1000, true)).toBe(1);
    // Releasing eases progress back down toward 0
    expect(stepHoldProgress(0.6, 200, false)).toBeLessThan(0.6);
    expect(stepHoldProgress(0.1, 2000, false)).toBe(0);
  });

  it("returns lighter cleanly to pointer/idle on early release without igniting", () => {
    const mid = resolveReleaseTransition({ holdProgress: 0.65, ignited: false });
    expect(mid).toEqual({
      phase: "returning",
      shouldIgnite: false,
      returnToPointer: true
    });

    const p0 = { x: 240, y: 180 };
    const pointer = { x: 640, y: 520 };
    const step1 = stepReturnPosition(p0, pointer, 0.25);
    expect(step1.x).toBeGreaterThan(p0.x);
    expect(step1.x).toBeLessThan(pointer.x);
    expect(step1.y).toBeGreaterThan(p0.y);
    expect(step1.y).toBeLessThan(pointer.y);

    // Snaps cleanly once within 0.5px
    expect(stepReturnPosition({ x: 639.8, y: 519.9 }, pointer, 0.14)).toEqual(pointer);
  });

  it("triggers ignition only once hold progress reaches 1, swapping label from Hold to You can let go.", () => {
    const idleTarget = computeLighterTarget({
      idlePos: { x: 640, y: 600 },
      pointerPos: null,
      roofPos: { x: 340, y: 240 },
      holdProgress: 0,
      phase: "idle"
    });
    expect(idleTarget.label).toBe("hold");
    expect(idleTarget.opacity).toBe(1);
    expect(idleTarget.tiltDeg).toBe(0);

    const readyTarget = computeLighterTarget({
      idlePos: { x: 640, y: 600 },
      pointerPos: { x: 500, y: 520 },
      roofPos: { x: 340, y: 240 },
      holdProgress: 1,
      phase: "ready"
    });
    expect(readyTarget.label).toBe("release");
    expect(readyTarget.x).toBe(340);
    expect(readyTarget.y).toBe(240);
    expect(readyTarget.tiltDeg).toBeLessThan(0);

    const release = resolveReleaseTransition({ holdProgress: 1, ignited: false });
    expect(release).toEqual({
      phase: "ignited",
      shouldIgnite: true,
      returnToPointer: false
    });

    // Already ignited stays idempotent (no double trigger)
    expect(resolveReleaseTransition({ holdProgress: 1, ignited: true })).toEqual({
      phase: "ignited",
      shouldIgnite: false,
      returnToPointer: false
    });

    const ignitedTarget = computeLighterTarget({
      idlePos: { x: 640, y: 600 },
      pointerPos: null,
      roofPos: { x: 340, y: 240 },
      holdProgress: 1,
      phase: "ignited"
    });
    expect(ignitedTarget.opacity).toBe(0);
    expect(ignitedTarget.label).toBe("none");
  });

  it("grows fire across roof, windows, and grass over 10 seconds", () => {
    const start = computeFireGrowth(0);
    expect(start.progress).toBe(0);
    expect(start.windowBlow).toBe(0);
    expect(start.groundCreep).toBe(0);

    const early = computeFireGrowth(2000);
    expect(early.roofSpread).toBeGreaterThan(early.groundCreep);

    const full = computeFireGrowth(FIRE_GROW_DURATION_MS);
    expect(full.progress).toBe(1);
    expect(full.roofSpread).toBe(1);
    expect(full.windowBlow).toBe(1);
    expect(full.groundCreep).toBe(1);
  });

  it("validates data/server-results.json schema and rejects invalid records", () => {
    expect(validateServerResults(serverResultsJson)).toEqual({ ok: true, errors: [] });
    expect(validateServerResults(null).ok).toBe(false);
    expect(validateServerResults({ results: [] }).ok).toBe(false);
    expect(
      validateServerResults({
        results: [{ winner: "abc", opponentServer: "991", type: "invalid", date: "not-a-date" }]
      }).ok
    ).toBe(false);
  });

  it("computes continuous pullback and upward-tilt keyframes at 0.56, 0.62, 0.72, 0.82, 0.92, and 1.0", () => {
    const p56 = computePullbackCamera(0.56);
    const p62 = computePullbackCamera(0.62);
    const p72 = computePullbackCamera(0.72);
    const p82 = computePullbackCamera(0.82);
    const p92 = computePullbackCamera(0.92);
    const p100 = computePullbackCamera(1.0);

    // At PULLBACK_START (0.56): untouched house, zero smoke, zero grey fade, text hidden
    expect(p56.scale).toBe(1);
    expect(p56.translateY).toBe(0);
    expect(p56.tiltPct).toBe(0);
    expect(p56.smokeCoverage).toBe(0);
    expect(p56.fadeToGrey).toBe(0);
    expect(p56.textOpacity).toEqual([0, 0, 0]);

    // Continuous pullback & upward tilt across keyframes
    const seq = [p56, p62, p72, p82, p92, p100];
    for (let i = 1; i < seq.length; i++) {
      expect(seq[i].scale).toBeLessThanOrEqual(seq[i - 1].scale);
      expect(seq[i].translateY).toBeGreaterThanOrEqual(seq[i - 1].translateY);
      expect(seq[i].tiltPct).toBeLessThanOrEqual(seq[i - 1].tiltPct);
      expect(seq[i].smokeCoverage).toBeGreaterThanOrEqual(seq[i - 1].smokeCoverage);
      expect(seq[i].fadeToGrey).toBeGreaterThanOrEqual(seq[i - 1].fadeToGrey);
      expect(seq[i].skyLum).toBeGreaterThanOrEqual(seq[i - 1].skyLum);
    }

    // Frame 8 lines appear sequentially then fade out as smoke covers everything
    expect(p72.textOpacity[0]).toBeGreaterThan(0);
    expect(p82.textOpacity[1]).toBeGreaterThan(0);
    expect(p82.textOpacity[2]).toBeGreaterThan(0);
    expect(p100.textOpacity).toEqual([0, 0, 0]);

    // Ends shrunk (~0.45), full smoke, faded smoothly to Frame 9 pale #e1e2e4 (lum 225)
    expect(p100.scale).toBeCloseTo(0.45, 3);
    expect(p100.smokeCoverage).toBe(1);
    expect(p100.fadeToGrey).toBe(1);
    expect(p100.skyLum).toBe(225);

    // Pure function: scrolling back reverses the move identically
    expect(computePullbackCamera(0.72)).toEqual(p72);
    expect(computePullbackCamera(0.56)).toEqual(p56);
  });

  it("ships small pre-rendered static grain.webp and fog.webp textures", () => {
    for (const file of ["grain.webp", "fog.webp"]) {
      const full = path.resolve("public/story", file);
      expect(fs.existsSync(full), file).toBe(true);
      expect(fs.statSync(full).size).toBeLessThan(12 * 1024);
    }
  });

  it("downgrades perf guard full -> halved -> static after two 2s windows above 50ms avg", () => {
    let state = createPerfGuardState();
    expect(state.stage).toBe("full");

    // Fast frames (25ms) for >2s stay "full"
    for (let i = 0; i < 85; i++) {
      state = recordPerfFrame(state, 25);
    }
    expect(state.stage).toBe("full");

    // Slow frames (80ms) for 2s -> steps down to "halved"
    for (let i = 0; i < 26; i++) {
      state = recordPerfFrame(state, 80);
    }
    expect(state.stage).toBe("halved");

    // Still slow (80ms) for another 2s -> steps down to "static"
    for (let i = 0; i < 26; i++) {
      state = recordPerfFrame(state, 80);
    }
    expect(state.stage).toBe("static");

    // Stays static even if fast frames arrive later
    expect(recordPerfFrame(state, 16).stage).toBe("static");
  });

  it("derives pure act state identically on scroll down -> 1 -> back to 0 -> down again (no stale smoke/caption)", () => {
    const checkPoints = [0.1, 0.3, 0.5, 0.9, 0.5, 0.2, 0.1];
    // Simulate a visitor scrolling through 0.1 -> 0.3 -> 0.5 -> 0.9 -> 0.5 -> 0.2 -> 0.1
    let ignited = false;
    let holdProgress = 0;
    const manualSource: "scroll" = "scroll";

    for (const p of checkPoints) {
      const fresh = deriveActState(p, { ignited: false, holdProgress: 0, manualSource: "none" });
      const actual = deriveActState(p, { ignited, holdProgress, manualSource });
      if (actual.shouldReset) {
        ignited = false;
        holdProgress = 0;
      } else {
        ignited = actual.ignited;
        holdProgress = actual.holdProgress;
      }
      expect(actual, `progress=${p}`).toEqual(fresh);
      if (p < IGNITE_START - 0.02) {
        expect(actual.ignited).toBe(false);
        expect(actual.fireIntensity).toBe(0);
        expect(actual.smokeIntensity).toBe(0);
        expect(actual.afterFireVisible).toBe(false);
      }
    }

    // Even if ignition came from hold or tap, scrolling back below IGNITE_START - 0.02 fully resets
    for (const src of ["hold", "tap"] as const) {
      const reset = deriveActState(0.2, {
        ignited: true,
        holdProgress: 1,
        manualSource: src,
        timeFireProgress: 1
      });
      expect(reset.shouldReset).toBe(true);
      expect(reset.ignited).toBe(false);
      expect(reset.fireIntensity).toBe(0);
      expect(reset.smokeIntensity).toBe(0);
      expect(reset.afterFireVisible).toBe(false);
      expect(reset.lighterVisible).toBe(true);
    }
  });

  it("validates data/story-house.json anchors inside [0, 1] and all 18 WebP plates (<= 60 KB each, <= 300 KB total)", () => {
    const check = validateStoryHouseData(storyHouseJson);
    expect(check.errors).toEqual([]);
    expect(check.ok).toBe(true);

    let totalBytes = 0;
    for (const plate of storyHouseJson.plates) {
      for (const file of [`${plate}.webp`, `${plate}-mobile.webp`]) {
        const full = path.resolve("public/story/house", file);
        expect(fs.existsSync(full), file).toBe(true);
        const buf = fs.readFileSync(full);
        expect(buf.subarray(0, 4).toString("ascii"), `${file} RIFF`).toBe("RIFF");
        expect(buf.subarray(8, 12).toString("ascii"), `${file} WEBP`).toBe("WEBP");
        expect(buf.byteLength, `${file} <= 60 KB`).toBeLessThanOrEqual(60 * 1024);
        totalBytes += buf.byteLength;
      }
    }
    expect(totalBytes, "total 18 plates <= 300 KB").toBeLessThanOrEqual(300 * 1024);
  });

  it("ships flame sprite sheet (<= 40 KB) and 3 irregular smoke sprites (<= 20 KB each)", () => {
    const firePath = path.resolve("public/story/fire-sheet.webp");
    expect(fs.existsSync(firePath)).toBe(true);
    expect(fs.statSync(firePath).size).toBeLessThanOrEqual(40 * 1024);

    for (const name of ["smoke-1.webp", "smoke-2.webp", "smoke-3.webp"]) {
      const sp = path.resolve("public/story", name);
      expect(fs.existsSync(sp), name).toBe(true);
      expect(fs.statSync(sp).size, `${name} <= 20 KB`).toBeLessThanOrEqual(20 * 1024);
    }
  });

  it("fades SvS marquee band out as soon as ignition starts and keeps it hidden in Frames 8 and 9", () => {
    expect(computeSvSMarqueeOpacity(0.1, false)).toBe(1);
    expect(computeSvSMarqueeOpacity(0.34, false)).toBe(1);
    expect(computeSvSMarqueeOpacity(0.41, false)).toBeGreaterThan(0);
    expect(computeSvSMarqueeOpacity(0.41, false)).toBeLessThan(1);
    expect(computeSvSMarqueeOpacity(0.48, false)).toBe(0);
    expect(computeSvSMarqueeOpacity(0.5, true)).toBe(0);
    expect(computeSvSMarqueeOpacity(0.85, true)).toBe(0);
    expect(computeSvSMarqueeOpacity(0.3, true)).toBe(0);
  });

  it("keeps right wing ~60% height of main gable and places words, callouts, afterFire, and Hold label clear of all windows on desktop and mobile", () => {
    const cases: Array<{ label: string; profile: typeof storyHouseJson.desktop; vw: number; vh: number }> = [
      { label: "desktop-1280x720", profile: storyHouseJson.desktop, vw: 1280, vh: 720 },
      { label: "mobile-360x740", profile: storyHouseJson.mobile, vw: 360, vh: 740 }
    ];

    for (const { label, profile, vw, vh } of cases) {
      // Right wing ridge height should be ~60% (55-65%) of main gable height
      const base = profile.houseBounds.y + profile.houseBounds.h;
      const mainH = base - profile.roofPeak.y;
      const wingH = base - profile.wingRidge.y;
      const ratio = wingH / mainH;
      expect(ratio, `${label} wing height ratio`).toBeGreaterThanOrEqual(0.55);
      expect(ratio, `${label} wing height ratio`).toBeLessThanOrEqual(0.65);

      const layout = computeFrame7Layout(profile, vw, vh);
      const textBoxes = [
        ...layout.wordEndRects.map((r, i) => ({ name: `word-${i}`, rect: r })),
        { name: "callout-left", rect: layout.callouts.left },
        { name: "callout-center", rect: layout.callouts.center },
        { name: "callout-right", rect: layout.callouts.right },
        { name: "afterFire", rect: layout.afterFire }
      ];

      // None of the words, callouts, or afterFire may intersect ANY window rect
      for (const box of textBoxes) {
        for (const win of layout.windowRects) {
          expect(
            rectsOverlap(box.rect, win),
            `${label}: ${box.name} overlaps window ${win.id}`
          ).toBe(false);
        }
      }

      // All 3 sinking words end strictly above the roof peak
      for (let i = 0; i < layout.wordEndRects.length; i++) {
        const wr = layout.wordEndRects[i];
        expect(
          wr.y + wr.h,
          `${label}: word-${i} ends above roof peak`
        ).toBeLessThanOrEqual(layout.roofPeakPt.y);
      }

      // Center callout & afterFire never overlap wing or chimney
      for (const name of ["callout-center", "afterFire"] as const) {
        const r = name === "afterFire" ? layout.afterFire : layout.callouts.center;
        expect(rectsOverlap(r, layout.wingRect), `${label}: ${name} avoids wing`).toBe(false);
        if (vw >= 768) {
          expect(r.x, `${label}: ${name} sits right of house`).toBeGreaterThanOrEqual(
            layout.houseRect.x + layout.houseRect.w
          );
        }
      }

      // Horizontal "Hold the flame" label at idle AND at roofIgnition avoids all windows
      const idleLabel = computeLighterLabelRect({ x: vw * 0.5, y: vh - 104 }, layout.windowRects, vw);
      const roofPt = projectAnchor(profile.roofIgnition, profile, vw, vh);
      const roofLabel = computeLighterLabelRect(roofPt, layout.windowRects, vw);
      for (const win of layout.windowRects) {
        expect(rectsOverlap(idleLabel, win), `${label}: idle Hold label avoids ${win.id}`).toBe(false);
        expect(rectsOverlap(roofLabel, win), `${label}: roof Hold label avoids ${win.id}`).toBe(false);
      }
    }
  });
});
