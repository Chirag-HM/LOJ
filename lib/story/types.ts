import type { ActiveAlliance, AllianceEvent } from "@/lib/alliances";

export type StorySceneId =
  | "frame-2"
  | "frame-3"
  | "frame-4"
  | "frame-5"
  | "frame-5-1"
  | "frame-6"
  | "frame-7"
  | "frame-8"
  | "frame-9"
  | "frame-10";

export type AllianceEventItem = AllianceEvent;
export type StoryAllianceItem = ActiveAlliance;

export interface SvsLogEntry {
  srv: string;
  war: "W" | "L";
  prep: "W" | "L";
}

export interface ServerStoryConfig {
  icons: {
    emblem: string;
    penguin: string;
    lion: string;
  };
}

export interface ServerResultEntry {
  winner: string;
  opponentServer: string;
  type: "war" | "prep";
  date: string;
}

export interface ServerResultsFile {
  note?: string;
  results: ServerResultEntry[];
}

export interface ServerStoryData extends ServerStoryConfig {
  gbkMention: string;
  alliances: StoryAllianceItem[];
  results: ServerResultEntry[];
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
