export type ReportTab = "feed" | "overview" | "battle" | "alliance" | "power" | "vault";
export type AnalyzerTab = "overview" | "battle" | "alliance" | "power" | "vault";
export type SharedReportKind = "win" | "loss" | "alliance";

export interface BattleRecord {
  id: string;
  ts: number;
  title: string;
  date: string;
  type: string;
  outcome: string;
  opponent: string;
  tag: string;
  myPower: number;
  enPower: number;
  myTroops: number;
  enTroops: number;
  myLoss: number;
  enLoss: number;
  myInj: number;
  enInj: number;
  notes: string;
  imgId: string | null;
}

export interface AllianceRow {
  player: string;
  score: number;
  kills: number;
  power: number;
  rank: number;
  note: string;
}

export interface AllianceEventRecord {
  id: string;
  ts: number;
  name: string;
  date: string;
  target: number;
  rows: AllianceRow[];
}

export interface PowerSnapshotRecord {
  id: string;
  ts: number;
  date: string;
  player: string;
  total: number;
  troop: number;
  hero: number;
  tech: number;
  build: number;
  kills: number;
  notes: string;
}

export interface VaultRecord {
  id: string;
  ts: number;
  imgId: string;
  title: string;
  category: string;
  tag: string;
  date: string;
  notes: string;
}

export interface FeedPostRecord {
  id: string;
  ts: number;
  date: string;
  author: string;
  type: string;
  outcome: string;
  title: string;
  opponent: string;
  enLoss: number;
  myLoss: number;
  myPower: number;
  enPower: number;
  tag: string;
  caption: string;
  imgId: string | null;
  sample?: boolean;
  sharedId?: string;
  sharePending?: boolean;
}

export interface CommentRecord {
  id: string;
  author: string;
  text: string;
  ts: number;
  likes: number;
  liked: boolean;
}

export interface SocialRecord {
  likes: number;
  liked: boolean;
  saved: boolean;
  comments: CommentRecord[];
}

export interface ReportsStore {
  battles: BattleRecord[];
  events: AllianceEventRecord[];
  power: PowerSnapshotRecord[];
  vault: VaultRecord[];
  feed: FeedPostRecord[];
  social: Record<string, SocialRecord>;
  profile: string;
  seeded: boolean;
}

export interface SharedReportStats {
  kills?: number;
  losses?: number;
  power?: number;
  kd?: number;
}

export interface SharedReportDTO {
  id: string;
  createdAt: string;
  authorName: string;
  kind: SharedReportKind;
  title: string;
  body: string;
  stats: SharedReportStats;
  tags: string[];
  likeCount: number;
  likedByMe: boolean;
  isMine: boolean;
  flagCount: number;
  hidden?: boolean;
  deviceHash?: string;
  deviceBlocked?: boolean;
}

export interface FeedDisplayItem {
  id: string;
  rawId?: string;
  source: "shared" | "feed" | "battle" | "vault";
  ts: number;
  date: string;
  author: string;
  type: string;
  outcome: "Win" | "Loss" | "Info";
  title: string;
  opponent: string;
  caption: string;
  tag: string;
  tags: string[];
  enLoss: number;
  myLoss: number;
  myPower: number;
  enPower: number;
  imgId: string | null;
  sample: boolean;
  targetTab: "battle" | "alliance" | "vault";
  likeCount: number;
  likedByMe: boolean;
  isMine: boolean;
  sharePending?: boolean;
  sharedId?: string;
}
