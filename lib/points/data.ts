export type PointEventId = "svs" | "duel" | "prestige";
export type ScoreModeId = "svs" | "gorilla" | "cage";

export interface PointEventDef {
  id: PointEventId;
  name: string;
  icon: string;
  match: string;
  fallback: string;
}

export interface PointItemDef {
  id: string;
  name: string;
  bag?: string;
  unit?: "min";
  img?: string;
  icon?: string;
  rates: Record<PointEventId, number>;
}

export interface ScoreModeDef {
  id: ScoreModeId;
  name: string;
  icon: string;
}

export interface ScoreEntry {
  date: string;
  pts: number;
}

export interface EventPointsState {
  ev: PointEventId;
  qty: Record<string, number>;
  rates: Record<string, number>;
  editRates: boolean;
  onlyActive: boolean;
}

export interface ScoresState {
  mode: ScoreModeId;
  data: Record<ScoreModeId, ScoreEntry[]>;
  mins: Record<ScoreModeId, number>;
}

export const POINT_EVENTS: PointEventDef[] = [
  { id: "svs", name: "SvS Prep", icon: "⚔️", match: "SvS", fallback: "Every 4 weeks" },
  { id: "duel", name: "Alliance Duel", icon: "🛡️", match: "Alliance Duel", fallback: "Rotation" },
  { id: "prestige", name: "Prestige", icon: "👑", match: "Prestige Warden", fallback: "Weekly" }
];

export const EP_ITEMS: PointItemDef[] = [
  { id: "fc", name: "Forticlad Core", bag: "Forticlad Cores", img: "/assets/icons/core-normal.jpg", rates: { svs: 1500, duel: 1500, prestige: 1500 } },
  { id: "afc", name: "Advanced Core", bag: "Advanced Cores", img: "/assets/icons/core-adv.jpg", rates: { svs: 30000, duel: 30000, prestige: 30000 } },
  { id: "hyp", name: "Hyperalloy", bag: "Hyperalloy", img: "/assets/icons/fc-lab.jpg", rates: { svs: 900, duel: 900, prestige: 900 } },
  { id: "spd_b", name: "Building Speed-up", unit: "min", icon: "🏗️", rates: { svs: 40, duel: 40, prestige: 40 } },
  { id: "spd_r", name: "Research Speed-up", unit: "min", icon: "🔬", rates: { svs: 40, duel: 40, prestige: 40 } },
  { id: "spd_t", name: "Training Speed-up", unit: "min", icon: "🪖", rates: { svs: 40, duel: 40, prestige: 40 } },
  { id: "spd_u", name: "Universal Speed-up", unit: "min", icon: "⚡", rates: { svs: 40, duel: 40, prestige: 40 } },
  { id: "sh_r", name: "Rare Hero Shard", icon: "🔹", rates: { svs: 500, duel: 500, prestige: 500 } },
  { id: "sh_e", name: "Epic Hero Shard", icon: "🟣", rates: { svs: 2000, duel: 2000, prestige: 2000 } },
  { id: "sh_l", name: "Legendary Hero Shard", bag: "Hero Shards", img: "/assets/icons/hero-star.jpg", rates: { svs: 4500, duel: 4500, prestige: 4500 } },
  { id: "gears", name: "Gears", bag: "Gears", img: "/assets/icons/equipment.jpg", rates: { svs: 2250, duel: 2250, prestige: 2250 } },
  { id: "mags", name: "Magnets", bag: "Magnets", icon: "🧲", rates: { svs: 1125, duel: 1125, prestige: 1125 } },
  { id: "coils", name: "Potential Coils", bag: "Potential Coils", img: "/assets/icons/hero-equip.jpg", rates: { svs: 12000, duel: 12000, prestige: 12000 } },
  { id: "disks", name: "Data Disks", bag: "Data Disks", img: "/assets/icons/satellite.jpg", rates: { svs: 100, duel: 100, prestige: 100 } },
  { id: "pcoins", name: "Planet Coins", bag: "Planet Coins", icon: "🪐", rates: { svs: 4500, duel: 4500, prestige: 4500 } },
  { id: "wisdom", name: "Seal of Wisdom", bag: "Seal of Wisdom", img: "/assets/icons/tome.jpg", rates: { svs: 100, duel: 100, prestige: 100 } },
  { id: "know", name: "Seal of Knowledge", bag: "Seal of Knowledge", icon: "📜", rates: { svs: 100, duel: 100, prestige: 100 } },
  { id: "lcoins", name: "Legendary Coins", bag: "Legendary coins", img: "/assets/icons/collection.jpg", rates: { svs: 500, duel: 500, prestige: 500 } },
  { id: "lcard", name: "Lightning Card", bag: "Lightning Card", img: "/assets/icons/armor.jpg", rates: { svs: 50, duel: 50, prestige: 50 } }
];

export const SCORE_MODES: ScoreModeDef[] = [
  { id: "svs", name: "SvS", icon: "⚔️" },
  { id: "gorilla", name: "Gorilla", icon: "🦍" },
  { id: "cage", name: "Trial Cage", icon: "🏆" }
];

export const FALLBACK_POINTS_CAL = {
  startDate: "2026-12-17",
  events: [
    { name: "Prestige Warden", start: 4, span: 3 },
    { name: "Alliance Duel", start: 0, span: 4 }
  ]
};
