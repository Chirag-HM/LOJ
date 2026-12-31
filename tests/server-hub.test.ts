import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import alliancesJson from "@/data/alliances.json";
import hubJson from "@/data/server-hub.json";
import { SERVER_HUB_COPY } from "@/content/copy";
import { ACTIVE_ALLIANCES, GBK_MENTION, MERGED_ALLIANCES, validateAlliancesData } from "@/lib/alliances";
import { formatUtcSlot } from "@/lib/guides/time";
import {
  HUB_DEFAULT_ALLIANCES,
  HUB_DEFAULT_RECRUITS,
  HUB_SCHEDULE,
  formatCountdownMs,
  getNextScheduledRun,
  getScheduleForAlliance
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
      path.resolve(__dirname, "..", "data", "server-hub.json"),
      path.resolve(__dirname, "..", "data", "alliances.json")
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

describe("Server Hub shared alliances & schedule helpers", () => {
  it("reads 3 active alliances (FAP, SIN, KTM) and merged GBK from data/alliances.json", () => {
    expect(hubJson.timeZone).toBe("UTC");
    expect(validateAlliancesData(alliancesJson)).toEqual({ ok: true, errors: [] });
    expect(ACTIVE_ALLIANCES.map((a) => a.tag)).toEqual(["FAP", "SIN", "KTM"]);
    expect(HUB_DEFAULT_ALLIANCES.map((a) => a.tag)).toEqual(["FAP", "SIN", "KTM"]);
    expect(HUB_DEFAULT_RECRUITS.map((r) => r.tag)).toEqual(["FAP", "SIN", "KTM"]);
    expect(MERGED_ALLIANCES.map((a) => a.tag)).toEqual(["GBK"]);
    expect(GBK_MENTION).toBe("Honorable mention to GBK");
    // Ensure old 6-sample alliances are gone from server-hub.json
    expect("alliances" in hubJson).toBe(false);
  });

  it("derives UTC HH:MM schedule items per active alliance from data/alliances.json", () => {
    expect(HUB_SCHEDULE.length).toBe(4);
    for (const tag of ["FAP", "SIN", "KTM"]) {
      const sched = getScheduleForAlliance(tag);
      expect(sched).toHaveLength(4);
      for (const ev of sched) {
        expect(ev.utcTimes.length).toBeGreaterThan(0);
        for (const t of ev.utcTimes) {
          expect(t).toMatch(/^\d{2}:\d{2}$/);
        }
      }
    }
    expect(getScheduleForAlliance("FAP")[0].utcTimes[0]).not.toBe(
      getScheduleForAlliance("SIN")[0].utcTimes[0]
    );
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
    const fapSched = getScheduleForAlliance("FAP");
    const beforeCage = new Date("2026-12-26T13:30:00Z");
    const next1 = getNextScheduledRun(fapSched, beforeCage);
    expect(next1?.item.name).toBe("Cage");
    expect(next1?.utcTime).toBe("14:00");
    expect(next1?.countdown).toBe("00:30:00");

    const lateNight = new Date("2026-12-26T23:00:00Z");
    const next2 = getNextScheduledRun(fapSched, lateNight);
    expect(next2?.utcTime).toBe("14:00");
    expect(next2?.countdown).toBe("15:00:00");
  });

  it("formatCountdownMs formats days, hours, minutes, and expired cleanly", () => {
    expect(formatCountdownMs(0)).toBe("LIVE / PAST");
    expect(formatCountdownMs(2 * 86400000 + 3 * 3600000 + 15 * 60000)).toBe("2d 03h 15m");
  });
});
