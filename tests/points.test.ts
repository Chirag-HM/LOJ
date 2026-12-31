import { describe, expect, it } from "vitest";
import fixture from "@/tests/fixtures/points-legacy.json";
import { POINT_EVENTS, type PointEventId } from "@/lib/points/data";
import { calcEventTotals, getEventCalStatus, mergeBagIntoQty } from "@/lib/points/events";
import { parseAmt, parseMins } from "@/lib/points/format";
import { calcScoreStats, removeScore, upsertScore } from "@/lib/points/scores";

describe("Event Points characterization tests (vs legacy HTML)", () => {
  for (const ev of ["svs", "duel", "prestige"] as PointEventId[]) {
    const cases = fixture.eventCases[ev];
    it(`has at least 10 characterization cases for ${ev}`, () => {
      expect(cases.length).toBeGreaterThanOrEqual(10);
    });

    for (const c of cases) {
      it(`${ev} · ${c.name} matches legacy output exactly`, () => {
        const actual = calcEventTotals(ev, c.qty, c.rates as Record<string, number>);
        expect(actual.total).toBe(c.expected.total);
        expect(actual.breakdown).toEqual(c.expected.breakdown);
      });
    }
  }
});

describe("My Scores characterization tests (vs legacy HTML)", () => {
  for (const c of fixture.scoreCases) {
    it(`score mode ${c.mode} KPIs match legacy output exactly`, () => {
      const actual = calcScoreStats(c.entries, c.min);
      expect(actual.best).toBe(c.expected.best);
      expect(actual.last).toBe(c.expected.last);
      expect(actual.days).toBe(c.expected.days);
      expect(actual.avg).toBe(c.expected.avg);
      expect(actual.metCount).toBe(c.expected.metCount);
    });
  }
});

describe("Points helpers", () => {
  it("parseMins handles minutes, hours, days, and commas", () => {
    expect(parseMins("120")).toBe(120);
    expect(parseMins("2h")).toBe(120);
    expect(parseMins("1.5d")).toBe(2160);
    expect(parseMins("1,000m")).toBe(1000);
    expect(parseMins("bad")).toBe(0);
  });

  it("parseAmt handles K/M/B suffixes", () => {
    expect(parseAmt("1.2M")).toBe(1200000);
    expect(parseAmt("5K")).toBe(5000);
    expect(parseAmt("1,000")).toBe(1000);
    expect(parseAmt("0")).toBe(0);
  });

  it("mergeBagIntoQty maps exact Bag Scanner keys", () => {
    const res = mergeBagIntoQty({}, { "Forticlad Cores": 200, "Data Disks": 5000 });
    expect(res.syncedCount).toBe(2);
    expect(res.qty.fc).toBe(200);
    expect(res.qty.disks).toBe(5000);
  });

  it("upsertScore and removeScore update immutably", () => {
    const base = [{ date: "2026-12-10", pts: 100 }];
    const added = upsertScore(base, "2026-12-11", 200);
    expect(added).toHaveLength(2);
    const updated = upsertScore(added, "2026-12-10", 350);
    expect(updated.find((x) => x.date === "2026-12-10")?.pts).toBe(350);
    expect(removeScore(updated, "2026-12-10")).toEqual([{ date: "2026-12-11", pts: 200 }]);
  });

  it("getEventCalStatus detects active day on UTC date", () => {
    const duel = POINT_EVENTS.find((e) => e.id === "duel")!;
    const status = getEventCalStatus(
      duel,
      { startDate: "2026-12-17", events: [{ name: "Alliance Duel", start: 0, span: 4 }] },
      new Date("2026-12-19T12:00:00Z")
    );
    expect(status).toEqual({ text: "DAY 3 · NOW", live: true });
  });
});
