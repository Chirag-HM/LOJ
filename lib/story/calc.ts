import type { ClockArcSegment, ServerStoryData, SpawnedIcon, StoryEvent, StorySatellite } from "./types";

export const ICON_MAX_ACTIVE = 30;
export const ICON_MIN_SIZE = 16;
export const ICON_MAX_SIZE = 32;
export const ICON_LIFETIME_MS = 1200;
export const MINUTES_PER_DAY = 1440;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Maps hero scroll progress [0..1] to transform-only layer offsets.
 * Top and bottom stacked words move at different parallax speeds.
 */
export function computeHeroLayers(progress: number): {
  topWordX: number;
  bottomWordX: number;
  emblemScale: number;
  emblemOpacity: number;
  subtitleOpacity: number;
} {
  const p = clamp01(progress);
  return {
    topWordX: Number((-p * 14).toFixed(3)), // % translateX left
    bottomWordX: Number((p * 22).toFixed(3)), // % translateX right (faster)
    emblemScale: Number((0.68 + p * 0.42).toFixed(4)),
    emblemOpacity: Number(clamp01(0.25 + p * 1.4).toFixed(4)),
    subtitleOpacity: Number(clamp01((p - 0.08) / 0.3).toFixed(4))
  };
}

/**
 * Maps vertical scroll progress [0..1] inside a pinned editorial band
 * to a horizontal translateX percentage for zero-overflow horizontal storytelling.
 */
export function computeTrackOffset(progress: number, panelCount: number): number {
  if (panelCount <= 1) return 0;
  const p = clamp01(progress);
  const maxShiftPct = ((panelCount - 1) / panelCount) * 100;
  return Number((-p * maxShiftPct).toFixed(3));
}

/**
 * Computes opacity/scale/y-offset for each orbit satellite at scroll progress [0..1].
 */
export function computeSatelliteStates(
  progress: number,
  satellites: Array<Pick<StorySatellite, "id" | "threshold">>
): Record<string, { visible: boolean; opacity: number; scale: number; offsetY: number }> {
  const p = clamp01(progress);
  const out: Record<string, { visible: boolean; opacity: number; scale: number; offsetY: number }> = {};
  const fadeSpan = 0.14;

  for (const s of satellites) {
    const local = clamp01((p - s.threshold) / fadeSpan);
    out[s.id] = {
      visible: p >= s.threshold,
      opacity: Number(local.toFixed(4)),
      scale: Number((0.8 + local * 0.2).toFixed(4)),
      offsetY: Number(((1 - local) * 18).toFixed(2))
    };
  }
  return out;
}

/**
 * Prunes icons whose lifetime (>= 1.2s) has elapsed.
 */
export function pruneExpiredIcons(icons: SpawnedIcon[], nowMs: number, lifetimeMs = ICON_LIFETIME_MS): SpawnedIcon[] {
  return icons.filter((ic) => nowMs - ic.createdAt < lifetimeMs);
}

/**
 * Adds a newly spawned icon (random penguin/lion, 16-32px), removing expired icons
 * and capping the active list at ICON_MAX_ACTIVE (30) by evicting the oldest first.
 */
export function addSpawnedIcon(
  current: SpawnedIcon[],
  params: { id: number; x: number; y: number; nowMs: number; rng?: () => number }
): SpawnedIcon[] {
  const rand = params.rng ?? Math.random;
  const fresh = pruneExpiredIcons(current, params.nowMs);
  const kind: "penguin" | "lion" = rand() < 0.5 ? "penguin" : "lion";
  const size = Math.round(ICON_MIN_SIZE + clamp01(rand()) * (ICON_MAX_SIZE - ICON_MIN_SIZE));
  const next: SpawnedIcon = {
    id: params.id,
    kind,
    x: params.x,
    y: params.y,
    size,
    createdAt: params.nowMs
  };
  const combined = [...fresh, next];
  return combined.length > ICON_MAX_ACTIVE ? combined.slice(combined.length - ICON_MAX_ACTIVE) : combined;
}

/**
 * Parses "HH:MM" into minutes since midnight [0..1439], or null if invalid.
 */
export function parseUtcMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function wrapDayMinutes(m: number): number {
  const mod = m % MINUTES_PER_DAY;
  return mod < 0 ? mod + MINUTES_PER_DAY : mod;
}

/**
 * Converts a UTC event list into 24-hour ring arc segments in degrees [0..360].
 * Events that cross midnight (either in UTC or after applying local offsetMinutes)
 * are split cleanly into two segments ending/starting at 0°/360°.
 */
export function computeClockArcs(
  events: Array<Pick<StoryEvent, "slug" | "name" | "color" | "startUtc" | "endUtc">>,
  offsetMinutes = 0
): ClockArcSegment[] {
  const out: ClockArcSegment[] = [];
  for (const ev of events) {
    const rawStart = parseUtcMinutes(ev.startUtc);
    const rawEnd = parseUtcMinutes(ev.endUtc);
    if (rawStart === null || rawEnd === null) continue;

    const startMin = wrapDayMinutes(rawStart + offsetMinutes);
    const endMin = wrapDayMinutes(rawEnd + offsetMinutes);
    const wrapsMidnight = rawEnd < rawStart || (rawEnd > rawStart && endMin < startMin);

    if (startMin <= endMin) {
      out.push({
        slug: ev.slug,
        name: ev.name,
        color: ev.color,
        startDeg: Number(((startMin / MINUTES_PER_DAY) * 360).toFixed(2)),
        endDeg: Number(((endMin / MINUTES_PER_DAY) * 360).toFixed(2)),
        wrapsMidnight,
        startUtc: ev.startUtc,
        endUtc: ev.endUtc
      });
    } else {
      // Split across 24:00 -> 00:00 seam into two clean SVG arcs
      out.push({
        slug: ev.slug,
        name: ev.name,
        color: ev.color,
        startDeg: Number(((startMin / MINUTES_PER_DAY) * 360).toFixed(2)),
        endDeg: 360,
        wrapsMidnight: true,
        startUtc: ev.startUtc,
        endUtc: ev.endUtc
      });
      if (endMin > 0) {
        out.push({
          slug: ev.slug,
          name: ev.name,
          color: ev.color,
          startDeg: 0,
          endDeg: Number(((endMin / MINUTES_PER_DAY) * 360).toFixed(2)),
          wrapsMidnight: true,
          startUtc: ev.startUtc,
          endUtc: ev.endUtc
        });
      }
    }
  }
  return out;
}

export function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: Number((cx + r * Math.cos(rad)).toFixed(2)),
    y: Number((cy + r * Math.sin(rad)).toFixed(2))
  };
}

export function describeArcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const span = Math.max(0.5, Math.min(359.5, endDeg - startDeg));
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, startDeg + span);
  const largeArc = span > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

/**
 * Validates the structure of data/server-story.json (used in tests and guards).
 */
export function validateServerStoryData(raw: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") return { ok: false, errors: ["Story data must be an object."] };
  const d = raw as Partial<ServerStoryData>;

  if (!d.icons?.emblem || !d.icons?.penguin || !d.icons?.lion) {
    errors.push("Missing required icon paths (emblem, penguin, lion).");
  }
  if (!Array.isArray(d.satellites) || d.satellites.length !== 6) {
    errors.push("Expected exactly 6 orbit satellites.");
  }
  if (!Array.isArray(d.chapters) || d.chapters.length !== 5) {
    errors.push("Expected exactly 5 story chapters.");
  }
  if (!Array.isArray(d.dispatchPanels) || d.dispatchPanels.length < 3) {
    errors.push("Expected at least 3 dispatch panels.");
  }
  if (!Array.isArray(d.alliances) || d.alliances.length === 0) {
    errors.push("Alliances array must be non-empty.");
  } else {
    for (const a of d.alliances) {
      if (!a.tag || !a.name) errors.push("Each alliance must have tag and name.");
    }
  }
  if (!Array.isArray(d.events) || d.events.length === 0) {
    errors.push("Events array must be non-empty.");
  } else {
    for (const ev of d.events) {
      if (!ev.slug || !ev.name) errors.push("Each event must have slug and name.");
      if (parseUtcMinutes(ev.startUtc) === null || parseUtcMinutes(ev.endUtc) === null) {
        errors.push(`Event "${ev.slug}" has invalid HH:MM UTC time.`);
      }
    }
  }
  if (!Array.isArray(d.rules) || d.rules.length === 0) errors.push("Rules array must be non-empty.");
  if (!Array.isArray(d.milestones) || d.milestones.length === 0) errors.push("Milestones array must be non-empty.");
  if (!Array.isArray(d.joinSteps) || d.joinSteps.length === 0) errors.push("Join steps array must be non-empty.");

  return { ok: errors.length === 0, errors };
}
