import guidesRaw from "@/data/guides.json";

export type GuideDeckMode = "events" | "f2p" | "average" | "whale";
export type GuideMode = GuideDeckMode | "compare" | "matrix" | "notes";

export interface GuideCard {
  id: string;
  title: string;
  meta: string;
  bar: string;
  top: string;
  glow: string;
  link?: string;
  linkTxt?: string;
  summary: string;
  tips: string[];
  coverImage: string | null;
  slug?: string;
  coverFilename?: string;
  icon?: string;
  plannerHref?: string;
  plannerLabel?: string;
  reportHref?: string;
}

export interface GuideScheduleSlot {
  label: string;
  utcTime: string;
}

export interface GuidePlaybook {
  marches?: [string, string, string][];
  objectives?: [string, string, string][];
  roster?: string[];
  tactician?: string[];
  lead?: string[];
  join?: string[];
  avoid?: { id: string; name: string; img: string }[];
  roles?: [string, string, string][];
  rules?: ["do" | "dont", string][];
  gorilla?: boolean;
  sched?: {
    when: string;
    timeZone: "UTC";
    slots: GuideScheduleSlot[];
    extra: string;
    steps: string[];
  };
  cta?: { label: string; href: string };
}

export interface GuideChecklist {
  key: "f2pDone" | "avgDone" | "whlDone";
  cls: "f2p" | "avg" | "whl";
  title: string;
  items: string[];
}

export interface GuideNote {
  id: string;
  title: string;
  body: string;
  cat: string;
  author: string;
  date: string;
}

export interface GuidesStore {
  f2pDone: Record<string, boolean>;
  avgDone: Record<string, boolean>;
  whlDone: Record<string, boolean>;
  notes: GuideNote[];
  cardNotes: Record<string, string>;
}

const data = guidesRaw as unknown as {
  CARDS: Record<GuideDeckMode, GuideCard[]>;
  CHECKLISTS: Record<"f2p" | "average" | "whale", GuideChecklist>;
  CMP: string[][];
  GORILLA_RATIOS: [string, number, number][];
  PLAYBOOKS: Record<string, GuidePlaybook>;
};

export const GUIDE_CARDS = data.CARDS;
export const GUIDE_CHECKLISTS = data.CHECKLISTS;
export const GUIDE_COMPARE_ROWS = data.CMP;
export const GUIDE_GORILLA_RATIOS = data.GORILLA_RATIOS;
export const GUIDE_PLAYBOOKS = data.PLAYBOOKS;

/**
 * Single shared list of all 10 Server 248 event guides.
 * Cards, modals, Planner links, and tests all read event names and metadata from here.
 */
export const SHARED_EVENT_LIST = GUIDE_CARDS.events.map((ev) => ({
  id: ev.id,
  name: ev.title,
  slug: ev.slug || ev.id.replace(/^ev-/, ""),
  coverFilename: ev.coverFilename || `${ev.slug || ev.id.replace(/^ev-/, "")}.webp`,
  coverImage: ev.coverImage,
  plannerHref: ev.plannerHref || "/planner",
  plannerLabel: ev.plannerLabel || "Growth Planner",
  reportHref: ev.reportHref || "/reports#feed"
}));

export function getSharedEvent(id: string) {
  return SHARED_EVENT_LIST.find((e) => e.id === id);
}
