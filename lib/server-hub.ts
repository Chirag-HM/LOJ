import hubData from "@/data/server-hub.json";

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

export const HUB_SLICE_COLORS: string[] = hubData.sliceColors;
export const HUB_DEFAULT_ALLIANCES: HubAlliance[] = hubData.alliances;
export const HUB_SCHEDULE: HubScheduleItem[] = hubData.schedule;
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
