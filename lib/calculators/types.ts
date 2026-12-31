export type ToolId =
  | "home"
  | "plan"
  | "upg"
  | "fort"
  | "sat"
  | "lab"
  | "col"
  | "hq"
  | "hstar"
  | "eqp"
  | "tom"
  | "arm"
  | "vip"
  | "spd"
  | "res"
  | "chk";

export interface ToolMeta {
  id: Exclude<ToolId, "home">;
  title: string;
  tabLabel: string;
  desc: string;
  cat: "base" | "hero" | "gear" | "util";
  catLabel: string;
  color: string;
  icon: string | null;
  bestEvents: string[];
}

export interface PlanItem {
  title: string;
  items: [string, number][];
}

export interface ChecklistItem {
  t: string;
  d: boolean;
}

export interface ChecklistStore {
  daily: ChecklistItem[];
  weekly: ChecklistItem[];
}

export interface FortBuildingState {
  on: boolean;
  cur: number;
  step: number;
  tgt: number;
}

export interface FortStore {
  b: FortBuildingState[];
  own: { f: number; a: number };
}

export interface BagStore {
  inv: Record<string, number>;
  snaps?: unknown[];
}

export interface BestDayResult {
  live: boolean;
  diff: number | null;
  evDay: number;
  name: string;
  dateStr: string;
  fallbackTarget: string;
}
