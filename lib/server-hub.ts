import hubData from "@/data/server-hub.json";
import { ACTIVE_ALLIANCES, GBK_MENTION, MERGED_ALLIANCES } from "@/lib/alliances";

export interface HubEvent {
  id: string;
  name: string;
  type: string;
  date: string;
  save: string;
  note: string;
}

export interface HubMilestone {
  id: string;
  title: string;
  date: string;
}

export interface HubRecruit {
  id: string;
  tag: string;
  name: string;
  minPow: string;
  tz: string;
  lang: string;
  contact: string;
  pitch: string;
}

export interface HubStore {
  events: HubEvent[];
  rules: string;
  milestones: HubMilestone[];
  recruits: HubRecruit[];
  town: Record<string, string>;
}

export interface HubAlliance {
  tag: string;
  name: string;
}

export interface HubSvsMatch {
  srv: string;
  war: "W" | "L";
  prep: "W" | "L";
}

export interface HubExtrasStore {
  tz: "utc" | "local";
  selTag: number;
  alliances: HubAlliance[];
  svs: HubSvsMatch[];
}

export interface HubScheduleItem {
  id: string;
  name: string;
  color: string;
  utcTimes: string[];
  freq: string;
}

export interface HubBuildingDef {
  k: string;
  n: string;
  i: string;
  core: boolean;
}

// Single source of truth: data/alliances.json
export const HUB_SLICE_COLORS: string[] = ACTIVE_ALLIANCES.map((a) => a.accent);
export const HUB_DEFAULT_ALLIANCES: HubAlliance[] = ACTIVE_ALLIANCES.map((a) => ({
  tag: a.tag,
  name: a.name
}));
export const HUB_MERGED_ALLIANCES = MERGED_ALLIANCES;
export const HUB_GBK_MENTION = GBK_MENTION;

export const HUB_DEFAULT_RECRUITS: HubRecruit[] = ACTIVE_ALLIANCES.map((a) => ({
  id: `default-${a.slug}`,
  tag: a.tag,
  name: a.name,
  minPow: a.recruiting.minPow,
  tz: a.recruiting.tz,
  lang: a.recruiting.lang,
  contact: a.recruiting.contact,
  pitch: a.recruiting.pitch
}));

/**
 * Returns the recurring UTC event schedule for a given active alliance tag
 * (defaults to the first active alliance, FAP).
 */
export function getScheduleForAlliance(tag?: string): HubScheduleItem[] {
  const clean = (tag || "").toUpperCase();
  const target = ACTIVE_ALLIANCES.find((a) => a.tag === clean) || ACTIVE_ALLIANCES[0];
  return target.events.map((ev) => ({
    id: ev.slug,
    name: ev.name,
    color: ev.color,
    utcTimes: [ev.startUtc],
    freq: ev.cadence
  }));
}

export const HUB_SCHEDULE: HubScheduleItem[] = getScheduleForAlliance();
export const HUB_SAMPLE_SVS: HubSvsMatch[] = hubData.sampleSvs as HubSvsMatch[];
export const HUB_SAMPLE_EVENTS = hubData.sampleEvents;
export const HUB_BUILDINGS: HubBuildingDef[] = hubData.buildings;
export const HUB_DEFAULT_TOWN: Record<string, string> = hubData.defaultTown;

export function formatCountdownMs(ms: number): string {
  if (ms <= 0) return "LIVE / PAST";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${d ? `${d}d ` : ""}${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m`;
}

export function getNextScheduledRun(
  schedule: HubScheduleItem[],
  nowDate: Date = new Date()
): { item: HubScheduleItem; utcTime: string; runIndex: number; countdown: string } | null {
  const curMin = nowDate.getUTCHours() * 60 + nowDate.getUTCMinutes() + nowDate.getUTCSeconds() / 60;
  let best: { item: HubScheduleItem; utcTime: string; runIndex: number; diffMin: number } | null = null;

  for (const item of schedule) {
    item.utcTimes.forEach((utcTime, runIndex) => {
      const [h, m] = utcTime.split(":").map(Number);
      if (!Number.isFinite(h) || !Number.isFinite(m)) return;
      let diffMin = h * 60 + m - curMin;
      if (diffMin < 0) diffMin += 1440;
      if (!best || diffMin < best.diffMin) {
        best = { item, utcTime, runIndex, diffMin };
      }
    });
  }

  if (!best) return null;
  const b = best as { item: HubScheduleItem; utcTime: string; runIndex: number; diffMin: number };
  const s = Math.max(0, Math.floor(b.diffMin * 60));
  const hh = String(Math.floor(s / 3600)).padStart(2, "0");
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return {
    item: b.item,
    utcTime: b.utcTime,
    runIndex: b.runIndex,
    countdown: `${hh}:${mm}:${ss}`
  };
}
