import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import storyData from "@/data/server-story.json";
import {
  addSpawnedIcon,
  computeClockArcs,
  computeHeroLayers,
  computeSatelliteStates,
  computeTrackOffset,
  ICON_LIFETIME_MS,
  ICON_MAX_ACTIVE,
  ICON_MAX_SIZE,
  ICON_MIN_SIZE,
  parseUtcMinutes,
  pruneExpiredIcons,
  validateServerStoryData
} from "@/lib/story/calc";
import type { SpawnedIcon } from "@/lib/story/types";

describe("Server 248 Story data & assets", () => {
  it("validates data/server-story.json structure", () => {
    const res = validateServerStoryData(storyData);
    expect(res.errors).toEqual([]);
    expect(res.ok).toBe(true);
  });

  it("keeps all placeholder SVGs under 60 KB", () => {
    for (const file of ["emblem.svg", "penguin.svg", "lion.svg"]) {
      const full = path.resolve("public/story", file);
      expect(fs.existsSync(full), file).toBe(true);
      const stat = fs.statSync(full);
      expect(stat.size).toBeLessThan(60 * 1024);
    }
  });
});

describe("Server 248 Story pure animation functions", () => {
  it("maps scroll progress to distinct parallax layer offsets and clamps out-of-range values", () => {
    const start = computeHeroLayers(0);
    const mid = computeHeroLayers(0.5);
    const end = computeHeroLayers(1);

    expect(start.topWordX).toBe(0);
    expect(start.bottomWordX).toBe(0);
    expect(mid.topWordX).toBeLessThan(0);
    expect(mid.bottomWordX).toBeGreaterThan(0);
    expect(Math.abs(end.bottomWordX)).toBeGreaterThan(Math.abs(end.topWordX));
    expect(end.emblemScale).toBeGreaterThan(start.emblemScale);

    expect(computeHeroLayers(-5)).toEqual(start);
    expect(computeHeroLayers(99)).toEqual(end);
  });

  it("maps vertical scroll progress to horizontal translateX track offset", () => {
    expect(computeTrackOffset(0, 4)).toBe(0);
    expect(computeTrackOffset(1, 4)).toBe(-75);
    expect(computeTrackOffset(0.5, 4)).toBe(-37.5);
    expect(computeTrackOffset(0.5, 1)).toBe(0);
  });

  it("computes satellite visibility and opacity around scroll thresholds", () => {
    const sats = [
      { id: "a", threshold: 0.2 },
      { id: "b", threshold: 0.5 }
    ];
    const early = computeSatelliteStates(0.1, sats);
    expect(early.a.visible).toBe(false);
    expect(early.a.opacity).toBe(0);
    expect(early.b.visible).toBe(false);

    const mid = computeSatelliteStates(0.35, sats);
    expect(mid.a.visible).toBe(true);
    expect(mid.a.opacity).toBe(1);
    expect(mid.b.visible).toBe(false);

    const late = computeSatelliteStates(0.8, sats);
    expect(late.a.opacity).toBe(1);
    expect(late.b.opacity).toBe(1);
  });

  it("enforces icon spawn limiter (max 30 active, 16-32px, 1.2s expiry)", () => {
    let icons: SpawnedIcon[] = [];
    const baseMs = 10000;
    for (let i = 0; i < 45; i++) {
      icons = addSpawnedIcon(icons, {
        id: i,
        x: 100,
        y: 200,
        nowMs: baseMs + i * 10,
        rng: () => (i % 2 === 0 ? 0.2 : 0.8)
      });
    }
    expect(icons.length).toBe(ICON_MAX_ACTIVE);
    expect(icons[0].id).toBe(15); // oldest 15 evicted
    for (const ic of icons) {
      expect(["penguin", "lion"]).toContain(ic.kind);
      expect(ic.size).toBeGreaterThanOrEqual(ICON_MIN_SIZE);
      expect(ic.size).toBeLessThanOrEqual(ICON_MAX_SIZE);
    }

    const afterExpiry = pruneExpiredIcons(icons, baseMs + 45 * 10 + ICON_LIFETIME_MS);
    expect(afterExpiry.length).toBe(0);
  });
});

describe("Server 248 Story 24h clock arcs", () => {
  it("parses HH:MM UTC times accurately", () => {
    expect(parseUtcMinutes("00:00")).toBe(0);
    expect(parseUtcMinutes("12:30")).toBe(750);
    expect(parseUtcMinutes("23:59")).toBe(1439);
    expect(parseUtcMinutes("24:00")).toBeNull();
    expect(parseUtcMinutes("bad")).toBeNull();
  });

  it("splits events crossing midnight UTC into two clean arcs", () => {
    const arcs = computeClockArcs(
      [
        { slug: "day", name: "Day", color: "#fff", startUtc: "06:00", endUtc: "12:00" },
        { slug: "cross", name: "Cross", color: "#f0c", startUtc: "23:00", endUtc: "02:00" }
      ],
      0
    );
    expect(arcs.length).toBe(3);
    expect(arcs[0]).toMatchObject({ slug: "day", startDeg: 90, endDeg: 180, wrapsMidnight: false });
    expect(arcs[1]).toMatchObject({ slug: "cross", startDeg: 345, endDeg: 360, wrapsMidnight: true });
    expect(arcs[2]).toMatchObject({ slug: "cross", startDeg: 0, endDeg: 30, wrapsMidnight: true });
  });

  it("applies local timezone offset and splits newly wrapping events", () => {
    // 20:00 -> 22:00 UTC shifted +330 min (IST +5:30) becomes 01:30 -> 03:30 next day
    const ist = computeClockArcs(
      [{ slug: "ev", name: "Ev", color: "#0f0", startUtc: "20:00", endUtc: "22:00" }],
      330
    );
    expect(ist.length).toBe(1);
    expect(ist[0].startDeg).toBeCloseTo(22.5, 1);
    expect(ist[0].endDeg).toBeCloseTo(52.5, 1);

    // 18:00 -> 21:00 UTC shifted +330 min becomes 23:30 -> 02:30 (splits across midnight!)
    const wrapIst = computeClockArcs(
      [{ slug: "wrap", name: "Wrap", color: "#0f0", startUtc: "18:00", endUtc: "21:00" }],
      330
    );
    expect(wrapIst.length).toBe(2);
    expect(wrapIst[0].wrapsMidnight).toBe(true);
    expect(wrapIst[0].endDeg).toBe(360);
    expect(wrapIst[1].startDeg).toBe(0);
  });
});
