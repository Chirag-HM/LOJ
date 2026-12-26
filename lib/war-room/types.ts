export type WarRoomTab = "maps" | "sandsea" | "formations" | "warroom" | "graveyard";
export type MapSubTab = "prison" | "crystal" | "routes";

export interface PrisonState {
  axis: "h" | "v";
  side: "a" | "b";
  ours: string;
  them: string;
  noAtk: boolean;
  rules: string[];
}

export interface CrystalClashState {
  legion: "1" | "2";
  side: "left" | "right";
  phase: "early" | "late";
  active: string;
  assign: Record<string, string[]>;
  players: string[];
  squads: Record<string, string[]>;
}

export interface SandseaSquad {
  id: string;
  color: string;
  nodes: string[];
  note: string;
}

export interface SandseaRoutesState {
  side: "A" | "B" | "C";
  active: number;
  note: string;
  squads: SandseaSquad[];
}

export interface MapsState {
  sub: MapSubTab;
  sp: PrisonState;
  cc: CrystalClashState;
  sr: SandseaRoutesState;
}

export interface AcademyState {
  stars: Record<number, number>;
  active: number;
}

export interface FormationRecord {
  id: string;
  name: string;
  role: string;
  h1: string;
  h2: string;
  h3: string;
  sh: number;
  bo: number;
  st: number;
  notes: string;
  author: string;
}

export interface WarOpRecord {
  id: string;
  name: string;
  lead: string;
  time: string;
  coords: string;
  pri: "High" | "Medium" | "Backup" | string;
  note: string;
}

export interface GraveyardRecord {
  id: string;
  title: string;
  date: string;
  player: string;
  lost: number;
  kills: number;
  story: string;
}

export interface WarRoomState {
  formations: FormationRecord[];
  ops: WarOpRecord[];
  chk: Record<string, boolean>;
  graveyard: GraveyardRecord[];
}

export interface DrillDef {
  id: number;
  title: string;
  sub: string;
  sit: string;
  opts: string[];
  best: string[];
  why: string;
}

export interface DrillResult {
  score: number;
  stars: 1 | 2 | 3;
}

export interface TileMeta {
  i: string;
  n: string;
  p: number;
}

export interface SandseaTile {
  id: number;
  kind: string;
  owner: "blue" | "red" | "neutral";
  gar: number;
  i: string;
  n: string;
  p: number;
}

export interface SandseaBoardState {
  turn: number;
  maxTurn: number;
  ap: number;
  bluePts: number;
  redPts: number;
  tiles: SandseaTile[];
  log: string[];
}

export interface CrystalSquadDef {
  id: string;
  name: string;
  sub: string;
  col: string;
}

export interface CrystalNodeDef {
  id: string;
  name: string;
  short: string;
  x: number;
  y: number;
  lock: boolean;
  ico: string;
}

export interface RouteNodeDef {
  id: string;
  x: number;
  y: number;
  t: "base" | "out" | "fort" | "cit" | "lh";
  side?: "A" | "B" | "C";
}

export interface ReportBattleLite {
  myLoss?: number;
  enLoss?: number;
}

export interface UserProfileLite {
  name?: string;
  tag?: string;
  style?: string;
}
