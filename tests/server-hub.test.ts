import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import hubJson from "@/data/server-hub.json";
import { SERVER_HUB_COPY } from "@/content/copy";
import { formatUtcSlot } from "@/lib/guides/time";
import {
  HUB_DEFAULT_ALLIANCES,
  HUB_SCHEDULE,
  formatCountdownMs,
  getNextScheduledRun
} from "@/lib/server-hub";

const FORBIDDEN = [
  "who plays when",
  "every alliance matters",
  "we fight. we win. we have fun.",
  "when svs comes, 248 fights as one"
];

describe("Server Hub copy guardrails", () => {
  it("does not reuse any forbidden legacy slogans or headings", () => {
    const files = [
      path.resolve(__dirname, "..", "content", "copy.ts"),
      path.resolve(__dirname, "..", "components", "ServerHubClient.tsx"),
      path.resolve(__dirname, "..", "data", "server-hub.json")
    ];
    for (const f of files) {
      const text = fs.readFileSync(f, "utf8").toLowerCase();
      for (const phrase of FORBIDDEN) {
        expect(text).not.toContain(phrase);
      }
    }
  });

  it("includes explicit local-only wording for shared edits", () => {
    expect(SERVER_HUB_COPY.localOnlyBanner.toLowerCase()).toContain("this browser");
    expect(SERVER_HUB_COPY.wheel.localNote.toLowerCase()).toContain("this browser");
    expect(SERVER_HUB_COPY.radar.hint.toLowerCase()).toContain("this browser");
    expect(SERVER_HUB_COPY.charter.sub.toLowerCase()).toContain("this browser");
    expect(SERVER_HUB_COPY.recruiting.sub.toLowerCase()).toContain("this browser");
  });
});

describe("Server Hub data & schedule helpers", () => {
  it("keeps 6 default alliances and UTC HH:MM schedule times in data/server-hub.json", () => {
    expect(hubJson.timeZone).toBe("UTC");
    expect(HUB_DEFAULT_ALLIANCES).toHaveLength(6);
    expect(HUB_SCHEDULE.length).toBeGreaterThanOrEqual(4);
    for (const ev of HUB_SCHEDULE) {
      expect(ev.utcTimes.length).toBeGreaterThan(0);
      for (const t of ev.utcTimes) {
        expect(t).toMatch(/^\d{2}:\d{2}$/);
      }
    }
  });

  it("reuses shared formatUtcSlot helper with DST awareness", () => {
    const winter = new Date("2026-01-15T00:00:00Z");
    const summer = new Date("2026-07-15T00:00:00Z");
    expect(
      formatUtcSlot("12:00", { mode: "local", timeZone: "America/New_York", referenceDate: winter, locale: "en-US" })
    ).toBe("07:00");
    expect(
      formatUtcSlot("12:00", { mode: "local", timeZone: "America/New_York", referenceDate: summer, locale: "en-US" })
    ).toBe("08:00");
  });

  it("getNextScheduledRun picks next upcoming event and wraps past midnight", () => {
    const beforeCage1 = new Date("2026-12-26T11:30:00Z");
    const next1 = getNextScheduledRun(HUB_SCHEDULE, beforeCage1);
    expect(next1?.item.name).toBe("Cage");
    expect(next1?.utcTime).toBe("12:00");
    expect(next1?.countdown).toBe("00:30:00");

    const lateNight = new Date("2026-12-26T23:00:00Z");
    const next2 = getNextScheduledRun(HUB_SCHEDULE, lateNight);
    expect(next2?.utcTime).toBe("12:00");
    expect(next2?.countdown).toBe("13:00:00");
  });

  it("formatCountdownMs formats days, hours, minutes, and expired cleanly", () => {
    expect(formatCountdownMs(0)).toBe("LIVE / PAST");
    expect(formatCountdownMs(2 * 86400000 + 3 * 3600000 + 15 * 60000)).toBe("2d 03h 15m");
  });
});
