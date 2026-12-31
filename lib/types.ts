export interface ProfileData {
  name: string;
  tag: string;
  style: "F2P" | "Average Spender" | "Whale";
  server: string;
}

export interface CalEvent {
  id: string;
  group: "Gator Stash" | "Special Offers" | "Regular Events" | string;
  name: string;
  start: number;
  span: number;
  color: "gold" | "red" | "blue" | "green" | string;
  guide?: string;
}

export interface ScheduleData {
  startDate: string;
  sections?: string[];
  events: CalEvent[];
}

export interface HeroSkill {
  name: string;
  tag: string | null;
  effect: string;
}

export interface Hero {
  id: string;
  name: string;
  title?: string;
  season: string;
  tier?: string;
  troopType: "Shield" | "Bomber" | "Shooter" | string;
  roles: string[];
  reinforcementSpin?: boolean;
  highlight?: string | null;
  stats?: Record<string, string | number> | null;
  warTroopAtkDefPct?: number | null;
  skills: {
    war: HeroSkill[];
    arrest: HeroSkill[];
  };
  exclusiveEquipment?: {
    name?: string | null;
    war?: { name?: string | null; effect?: string | null } | null;
    arrest?: { name?: string | null; effect?: string | null } | null;
  } | null;
  shardSources?: string[] | null;
  bestWayToObtain?: string | null;
  note?: string | null;
  image: string;
}

export interface HeroOverrides {
  added: Hero[];
  updated: Record<string, Hero>;
  deletedIds: string[];
}

export const DEFAULT_PROFILE: ProfileData = {
  name: "S248 Player",
  tag: "",
  style: "F2P",
  server: "248"
};
