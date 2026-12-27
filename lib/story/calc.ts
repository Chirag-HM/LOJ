import { validateAlliancesData } from "@/lib/alliances";
import { formatUtcSlot, type TimeDisplayMode } from "@/lib/guides/time";
import type { OrbitPosition, ServerStoryData, ShardSpec, SpawnedIcon, StorySceneId } from "./types";

export const ICON_MAX_ACTIVE = 30;
export const ICON_MIN_SIZE = 16;
export const ICON_MAX_SIZE = 32;
export const ICON_LIFETIME_MS = 1200;

export const SCENE_IDS: StorySceneId[] = [
  "frame-2",
  "frame-3",
  "frame-4",
  "frame-5",
  "frame-5-1",
  "frame-6"
];

/**
 * Polygon shards (7 pieces) that crack and fall apart during Frame 4.
 * Every clip-path covers a clean slice of the full 100% × 100% viewport.
 */
export const CRACK_SHARDS: ShardSpec[] = [
  { id: 0, clipPath: "polygon(0% 0%, 38% 0%, 28% 36%, 0% 28%)", tx: -26, ty: 88, rot: -18 },
  { id: 1, clipPath: "polygon(38% 0%, 72% 0%, 60% 42%, 28% 36%)", tx: -8, ty: 105, rot: 12 },
  { id: 2, clipPath: "polygon(72% 0%, 100% 0%, 100% 34%, 60% 42%)", tx: 28, ty: 94, rot: 21 },
  { id: 3, clipPath: "polygon(0% 28%, 28% 36%, 34% 72%, 0% 68%)", tx: -34, ty: 112, rot: -24 },
  { id: 4, clipPath: "polygon(28% 36%, 60% 42%, 52% 76%, 34% 72%)", tx: 4, ty: 126, rot: 15 },
  { id: 5, clipPath: "polygon(60% 42%, 100% 34%, 100% 74%, 52% 76%)", tx: 32, ty: 108, rot: -14 },
  { id: 6, clipPath: "polygon(0% 68%, 34% 72%, 52% 76%, 100% 74%, 100% 100%, 0% 100%)", tx: -6, ty: 132, rot: 9 }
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
  if (p < 0.16) return "frame-2";
  if (p < 0.32) return "frame-3";
  if (p < 0.48) return "frame-4";
  if (p < 0.72) return "frame-5";
  if (p < 0.86) return "frame-5-1";
  return "frame-6";
}

/**
 * Computes progressive word-spread offsets (Frame 5: "cause", "we", "have", "3", "alliances").
 * Returns 5 symmetric horizontal offsets plus box-rise progress.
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
    opacity: Number(clamp01(1 - Math.max(0, p - 0.2) * 1.25).toFixed(4))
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
    } else {
      const expectedTags = ["FAP", "SIN", "KTM"];
      const expectedEvents = ["cage", "crystal-clash", "sandsea", "turmoil-surge"];
      const hhmmRe = /^([01]\d|2[0-3]):[0-5]\d$/;
      for (const tag of expectedTags) {
        const found = d.alliances.find((a) => a.tag === tag);
        if (!found) {
          errors.push(`Missing alliance ${tag}.`);
          continue;
        }
        if (!Array.isArray(found.events) || found.events.length !== 4) {
          errors.push(`Alliance ${tag} must have exactly 4 events.`);
          continue;
        }
        for (const slug of expectedEvents) {
          const ev = found.events.find((e) => e.slug === slug);
          if (!ev) {
            errors.push(`Alliance ${tag} missing event ${slug}.`);
            continue;
          }
          if (!hhmmRe.test(ev.startUtc) || !hhmmRe.test(ev.endUtc)) {
            errors.push(`Alliance ${tag} event ${slug} has invalid UTC time.`);
          }
          if (!Array.isArray(ev.rules) || ev.rules.length === 0) {
            errors.push(`Alliance ${tag} event ${slug} must include at least one rule.`);
          }
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
