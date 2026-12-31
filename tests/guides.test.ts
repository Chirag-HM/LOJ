import { describe, expect, it } from "vitest";
import { GUIDE_CARDS, GUIDE_PLAYBOOKS, SHARED_EVENT_LIST } from "@/lib/guides/events";
import {
  formatLiveClock,
  formatUtcSlot,
  getNextServerResetCountdown,
  getResetTimeLabel
} from "@/lib/guides/time";

describe("Guide UTC → local time conversion (DST-aware)", () => {
  it("formats UTC mode verbatim", () => {
    expect(formatUtcSlot("12:00", { mode: "utc" })).toBe("12:00 UTC");
    expect(formatUtcSlot("18:30", { mode: "utc" })).toBe("18:30 UTC");
  });

  it("converts UTC to Server Time (ST) where 00:00 ST = 07:30 AM IST = 02:00 UTC", () => {
    // 02:00 UTC === 00:00 ST === 07:30 IST
    expect(formatUtcSlot("02:00", { mode: "st" })).toBe("00:00 ST");
    expect(
      formatUtcSlot("02:00", { mode: "local", timeZone: "Asia/Kolkata", referenceDate: new Date("2026-01-15T00:00:00Z"), locale: "en-GB" })
    ).toBe("07:30");

    // Wrap across midnight cleanly
    expect(formatUtcSlot("00:00", { mode: "st" })).toBe("22:00 ST");
    expect(formatUtcSlot("14:00", { mode: "st" })).toBe("12:00 ST");
    expect(formatUtcSlot("14:00", { mode: "st", showZone: false })).toBe("12:00");

    // Live clock & daily reset countdown anchor to 02:00 UTC (00:00 ST / 07:30 AM IST)
    const atReset = new Date("2026-12-31T02:00:00Z");
    expect(formatLiveClock(atReset, "st")).toEqual({ time: "00:00:00", zone: "ST" });
    expect(formatLiveClock(atReset, "local", { timeZone: "Asia/Kolkata", locale: "en-GB" })).toEqual({
      time: "07:30:00",
      zone: "IST"
    });
    expect(getNextServerResetCountdown(new Date("2026-12-31T01:30:00Z"))).toBe("00:30:00");
    expect(getNextServerResetCountdown(new Date("2026-12-31T02:30:00Z"))).toBe("23:30:00");
    expect(getResetTimeLabel("st")).toBe("00:00 ST");
    expect(getResetTimeLabel("local", { timeZone: "Asia/Kolkata", referenceDate: new Date("2026-01-15T00:00:00Z"), locale: "en-GB" })).toBe("07:30 IST");
  });

  it("handles America/New_York winter (EST) vs summer (EDT) DST", () => {
    const winter = new Date("2026-01-15T00:00:00Z");
    const summer = new Date("2026-07-15T00:00:00Z");

    expect(
      formatUtcSlot("12:00", { mode: "local", timeZone: "America/New_York", referenceDate: winter, showZone: true, locale: "en-US" })
    ).toBe("07:00 EST");
    expect(
      formatUtcSlot("12:00", { mode: "local", timeZone: "America/New_York", referenceDate: summer, showZone: true, locale: "en-US" })
    ).toBe("08:00 EDT");
  });

  it("handles Europe/London winter (GMT) vs summer (BST) DST", () => {
    const winter = new Date("2026-01-15T00:00:00Z");
    const summer = new Date("2026-07-15T00:00:00Z");

    expect(
      formatUtcSlot("14:00", { mode: "local", timeZone: "Europe/London", referenceDate: winter, showZone: true, locale: "en-GB" })
    ).toBe("14:00 GMT");
    expect(
      formatUtcSlot("14:00", { mode: "local", timeZone: "Europe/London", referenceDate: summer, showZone: true, locale: "en-GB" })
    ).toBe("15:00 BST");
  });

  it("handles half-hour non-DST offset (Asia/Kolkata)", () => {
    const winter = new Date("2026-01-15T00:00:00Z");
    const summer = new Date("2026-07-15T00:00:00Z");

    expect(
      formatUtcSlot("12:00", { mode: "local", timeZone: "Asia/Kolkata", referenceDate: winter, showZone: false, locale: "en-GB" })
    ).toBe("17:30");
    expect(
      formatUtcSlot("12:00", { mode: "local", timeZone: "Asia/Kolkata", referenceDate: summer, showZone: false, locale: "en-GB" })
    ).toBe("17:30");
  });

  it("handles midnight wrap cleanly and rejects malformed strings safely", () => {
    expect(
      formatUtcSlot("22:00", { mode: "local", timeZone: "Asia/Kolkata", referenceDate: new Date("2026-01-15T00:00:00Z"), locale: "en-GB" })
    ).toBe("03:30");
    expect(formatUtcSlot("TBD", { mode: "local", timeZone: "America/New_York" })).toBe("TBD");
    expect(formatUtcSlot("25:99", { mode: "utc" })).toBe("25:99");
  });
});

describe("Shared event list & guide data integrity", () => {
  it("contains all 10 unique event guides with Planner links and WebP cover specs", () => {
    expect(SHARED_EVENT_LIST).toHaveLength(10);
    expect(new Set(SHARED_EVENT_LIST.map((e) => e.id)).size).toBe(10);

    for (const ev of SHARED_EVENT_LIST) {
      expect(ev.name.trim().length).toBeGreaterThan(0);
      expect(ev.coverFilename).toMatch(/^[a-z0-9-]+\.webp$/);
      expect(ev.plannerHref.startsWith("/")).toBe(true);
      expect(ev.reportHref.startsWith("/")).toBe(true);
      if (ev.coverImage !== null) {
        expect(ev.coverImage).toMatch(/^\/images\/guides\/.+\.webp$/);
      }
    }
  });

  it("stores every scheduled playbook slot in UTC HH:MM format", () => {
    const scheduled = Object.entries(GUIDE_PLAYBOOKS).filter(([, pb]) => pb.sched);
    expect(scheduled.length).toBeGreaterThanOrEqual(4);

    for (const [, pb] of scheduled) {
      expect(pb.sched?.timeZone).toBe("UTC");
      for (const slot of pb.sched?.slots || []) {
        expect(slot.utcTime).toMatch(/^\d{2}:\d{2}$/);
      }
    }
  });

  it("keeps F2P, Average, and Whale decks populated", () => {
    expect(GUIDE_CARDS.f2p.length).toBe(4);
    expect(GUIDE_CARDS.average.length).toBe(4);
    expect(GUIDE_CARDS.whale.length).toBe(4);
  });
});
