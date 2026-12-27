import { validateAlliancesData } from "@/lib/alliances";
import { formatUtcSlot, type TimeDisplayMode } from "@/lib/guides/time";
import type { OrbitPosition, ServerStoryData, ShardSpec, SpawnedIcon, StorySceneId } from "./types";

export const ICON_MAX_ACTIVE = 30;
export const ICON_MIN_SIZE = 16;
export const ICON_MAX_SIZE = 32;
export const ICON_LIFETIME_MS = 1200;

export const FRAME10_DESKTOP_EYES_SRC = "/story/eyes.webp";
export const FRAME10_MOBILE_EYES_SRC = "/story/eyes-mobile.webp";

export interface Frame10EyesAvailability {
  desktopExists: boolean;
  mobileExists: boolean;
}

export type Frame10EyesSelection =
  | { mode: "picture"; desktopSrc: string; mobileSrc: string }
  | { mode: "fallback" };

/**
 * Selects Frame 10's static artwork <picture> sources when WebP files exist,
 * otherwise falls back to the static SVG artwork.
 */
export function selectFrame10EyesMedia(media: Frame10EyesAvailability): Frame10EyesSelection {
  if (!media.desktopExists && !media.mobileExists) {
    return { mode: "fallback" };
  }
  return {
    mode: "picture",
    desktopSrc: media.desktopExists ? FRAME10_DESKTOP_EYES_SRC : FRAME10_MOBILE_EYES_SRC,
    mobileSrc: media.mobileExists ? FRAME10_MOBILE_EYES_SRC : FRAME10_DESKTOP_EYES_SRC
  };
}

export const SCENE_IDS: StorySceneId[] = [
  "frame-2",
  "frame-3",
  "frame-4",
  "frame-5",
  "frame-5-1",
  "frame-6",
  "frame-7",
  "frame-8",
  "frame-9",
  "frame-10"
];

/**
 * Diagonal jagged fracture shards (6 pieces) radiating from "248" to all 4 corners,
 * matching the hand-drawn storyboard ("#screen falling apart").
 */
export const CRACK_SHARDS: ShardSpec[] = [
  { id: 0, clipPath: "polygon(0% 0%, 50% 0%, 42% 38%, 26% 42%, 0% 34%)", tx: -22, ty: 74, rot: -14 },
  { id: 1, clipPath: "polygon(50% 0%, 100% 0%, 100% 36%, 72% 40%, 42% 38%)", tx: 22, ty: 78, rot: 13 },
  { id: 2, clipPath: "polygon(0% 34%, 26% 42%, 34% 62%, 0% 100%)", tx: -30, ty: 94, rot: -19 },
  { id: 3, clipPath: "polygon(26% 42%, 42% 38%, 72% 40%, 66% 62%, 34% 62%)", tx: 0, ty: 118, rot: 8 },
  { id: 4, clipPath: "polygon(72% 40%, 100% 36%, 100% 100%, 66% 62%)", tx: 30, ty: 96, rot: 18 },
  { id: 5, clipPath: "polygon(0% 100%, 34% 62%, 66% 62%, 100% 100%)", tx: -4, ty: 132, rot: -7 }
];

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Maps overall story scroll progress [0..1] to the active scene ID.
 */
export function scrollProgressToScene(progress: number): StorySceneId {
  const p = clamp01(progress);
  if (p < 0.1) return "frame-2";
  if (p < 0.2) return "frame-3";
  if (p < 0.34) return "frame-4";
  if (p < 0.48) return "frame-5";
  if (p < 0.58) return "frame-5-1";
  if (p < 0.68) return "frame-6";
  if (p < 0.78) return "frame-7";
  if (p < 0.86) return "frame-8";
  if (p < 0.94) return "frame-9";
  return "frame-10";
}

/**
 * Computes progressive word-spread offsets (Frame 5: "cause", "we", "have", "3", "alliances").
 */
export function computeWordSpread(
  stepProgress: number,
  wordCount = 5
): {
  step: number;
  offsetsPct: number[];
  boxesRiseProgress: number;
  boxesVisible: boolean;
} {
  const p = clamp01(stepProgress);
  const step = Math.min(wordCount, Math.floor(p * (wordCount + 1)));
  const center = (wordCount - 1) / 2;
  const spreadFactor = clamp01(p / 0.72);
  const offsetsPct = Array.from({ length: wordCount }, (_, i) => {
    const dist = i - center;
    const active = Math.min(1, Math.max(0, step / wordCount));
    return Number((dist * spreadFactor * (0.65 + active * 0.55) * 26).toFixed(2));
  });
  const boxesRiseProgress = clamp01((p - 0.52) / 0.42);
  return {
    step,
    offsetsPct,
    boxesRiseProgress: Number(boxesRiseProgress.toFixed(4)),
    boxesVisible: p >= 0.5
  };
}

/**
 * Computes transform & opacity for each crack shard at progress [0..1].
 */
export function computeShardTransforms(progress: number, shards: ShardSpec[] = CRACK_SHARDS): Array<{
  id: number;
  clipPath: string;
  xPct: number;
  yPct: number;
  rotateDeg: number;
  opacity: number;
}> {
  const p = clamp01(progress);
  const eased = p * p;
  return shards.map((s) => ({
    id: s.id,
    clipPath: s.clipPath,
    xPct: Number((s.tx * eased).toFixed(2)),
    yPct: Number((s.ty * eased).toFixed(2)),
    rotateDeg: Number((s.rot * eased).toFixed(2)),
    opacity: Number(clamp01(1 - Math.max(0, p - 0.24) * 1.32).toFixed(4))
  }));
}

/**
 * Computes orbiting percentage coordinates around (50%, 50%) for alliances.
 */
export function computeOrbitPositions(
  items: Array<{ tag: string; orbitAngleDeg: number }>,
  rotationOffsetDeg = 0,
  radiusPct = 36
): OrbitPosition[] {
  return items.map((item) => {
    const angleDeg = item.orbitAngleDeg + rotationOffsetDeg;
    const rad = (angleDeg * Math.PI) / 180;
    return {
      tag: item.tag,
      angleDeg,
      xPct: Number((50 + Math.cos(rad) * radiusPct).toFixed(2)),
      yPct: Number((50 + Math.sin(rad) * radiusPct).toFixed(2))
    };
  });
}

/**
 * Computes circular loading progress value (40% -> 50% -> 100%).
 */
export function computeLoadPercent(flags: {
  dataReady: boolean;
  emblemReady: boolean;
  fontsReady: boolean;
}): number {
  if (flags.dataReady && flags.emblemReady && flags.fontsReady) return 100;
  if (flags.dataReady && flags.emblemReady) return 50;
  if (flags.dataReady) return 40;
  return 10;
}

export function pruneExpiredIcons(
  icons: SpawnedIcon[],
  nowMs: number,
  lifetimeMs = ICON_LIFETIME_MS
): SpawnedIcon[] {
  return icons.filter((ic) => nowMs - ic.createdAt < lifetimeMs);
}

/**
 * Spawns a penguin or lion icon (16-32px) with a hard cap of ICON_MAX_ACTIVE (30).
 */
export function addSpawnedIcon(
  current: SpawnedIcon[],
  params: { id: number; x: number; y: number; nowMs: number; rng?: () => number }
): SpawnedIcon[] {
  const rand = params.rng ?? Math.random;
  const fresh = pruneExpiredIcons(current, params.nowMs);
  const kind: "penguin" | "lion" = rand() < 0.5 ? "penguin" : "lion";
  const size = Math.round(ICON_MIN_SIZE + clamp01(rand()) * (ICON_MAX_SIZE - ICON_MIN_SIZE));
  const combined = [...fresh, { id: params.id, kind, x: params.x, y: params.y, size, createdAt: params.nowMs }];
  return combined.length > ICON_MAX_ACTIVE ? combined.slice(combined.length - ICON_MAX_ACTIVE) : combined;
}

/**
 * Formats an event UTC window into UTC or local time via the shared lib/guides/time.ts helper.
 */
export function formatEventWindow(
  startUtc: string,
  endUtc: string,
  options: { mode: TimeDisplayMode; timeZone?: string; referenceDate?: Date; locale?: string }
): string {
  const s = formatUtcSlot(startUtc, { ...options, showZone: options.mode === "local" });
  const e = formatUtcSlot(endUtc, { ...options, showZone: options.mode === "local" });
  return `${s} – ${e}`;
}

/**
 * Validates story config (icons) and the assembled ServerStoryData sourced from data/alliances.json.
 */
export function validateServerStoryData(
  raw: unknown,
  alliancesRaw?: unknown
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") return { ok: false, errors: ["Story data must be an object."] };
  const d = raw as Partial<ServerStoryData>;

  if (!d.icons?.emblem || !d.icons?.penguin || !d.icons?.lion) {
    errors.push("Missing required icon paths (emblem, penguin, lion).");
  }

  if (alliancesRaw !== undefined) {
    const aRes = validateAlliancesData(alliancesRaw);
    errors.push(...aRes.errors);
  } else {
    if (!d.gbkMention || typeof d.gbkMention !== "string") {
      errors.push("Missing gbkMention placeholder string.");
    }
    if (!Array.isArray(d.alliances) || d.alliances.length !== 3) {
      errors.push("Expected exactly 3 active alliances (FAP, SIN, KTM).");
    }
  }

  return { ok: errors.length === 0, errors };
}
