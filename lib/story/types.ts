export type StorySceneId =
  | "frame-2"
  | "frame-3"
  | "frame-4"
  | "frame-5"
  | "frame-5-1"
  | "frame-6";

export interface AllianceEventItem {
  slug: "cage" | "crystal-clash" | "sandsea" | "turmoil-surge" | string;
  name: string;
  icon: string;
  startUtc: string;
  endUtc: string;
  cadence: string;
  rules: string[];
}

export interface StoryAllianceItem {
  tag: "FAP" | "SIN" | "KTM" | string;
  slug: string;
  heading: string;
  tagline: string;
  accent: string;
  orbitAngleDeg: number;
  events: AllianceEventItem[];
}

export interface ServerStoryData {
  icons: {
    emblem: string;
    penguin: string;
    lion: string;
  };
  gbkMention: string;
  alliances: StoryAllianceItem[];
}

export interface SpawnedIcon {
  id: number;
  kind: "penguin" | "lion";
  x: number;
  y: number;
  size: number;
  createdAt: number;
}

export interface ShardSpec {
  id: number;
  clipPath: string;
  tx: number;
  ty: number;
  rot: number;
}

export interface OrbitPosition {
  tag: string;
  xPct: number;
  yPct: number;
  angleDeg: number;
}
