export const HOLD_DURATION_MS = 2000;
export const FIRE_GROW_DURATION_MS = 10000;
export const TAP_MAX_DURATION_MS = 260;
export const FOLLOW_LERP = 0.14;
export const RETURN_LERP = 0.14;

export type IgnitionPhase =
  | "idle"
  | "following"
  | "holding"
  | "ready"
  | "returning"
  | "auto"
  | "ignited";

export interface Point2D {
  x: number;
  y: number;
}

export interface CameraKeyframe {
  scale: number;
  translateX: number;
  translateY: number;
  tiltPct: number;
  smokeOpacity: number;
  greyFade: number;
  skyLum: number;
}

export interface FireGrowthState {
  progress: number;
  roofSpread: number;
  windowBlow: number;
  groundCreep: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Advances hold progress from 0 to 1 linearly over durationMs (default 2000 ms).
 * When holding is false, progress steps back toward 0 smoothly.
 */
export function stepHoldProgress(
  current: number,
  deltaMs: number,
  holding: boolean,
  durationMs = HOLD_DURATION_MS
): number {
  const c = clamp01(current);
  const dt = Math.max(0, Number.isFinite(deltaMs) ? deltaMs : 0);
  const dur = Math.max(1, durationMs);
  if (holding) {
    return clamp01(c + dt / dur);
  }
  return clamp01(c - (dt / dur) * 2.2);
}

/**
 * Resolves what happens when the visitor releases pointer/finger/Space/Enter.
 * - Ignites ONLY if holdProgress reached 1 (the lighter reached the roof).
 * - Otherwise triggers smooth return back to the pointer/idle position.
 */
export function resolveReleaseTransition(state: {
  holdProgress: number;
  ignited: boolean;
}): {
  phase: IgnitionPhase;
  shouldIgnite: boolean;
  returnToPointer: boolean;
} {
  if (state.ignited) {
    return { phase: "ignited", shouldIgnite: false, returnToPointer: false };
  }
  if (state.holdProgress >= 1) {
    return { phase: "ignited", shouldIgnite: true, returnToPointer: false };
  }
  return { phase: "returning", shouldIgnite: false, returnToPointer: true };
}

/**
 * Smoothly eases a point toward a target (used for pointer follow & early-release return).
 * Snaps cleanly once within 0.5px so coordinates settle without drifting forever.
 */
export function stepReturnPosition(
  current: Point2D,
  target: Point2D,
  factor = RETURN_LERP
): Point2D {
  const f = clamp01(factor);
  const dx = target.x - current.x;
  const dy = target.y - current.y;
  if (Math.hypot(dx, dy) < 0.5) {
    return { x: target.x, y: target.y };
  }
  return {
    x: Number((current.x + dx * f).toFixed(2)),
    y: Number((current.y + dy * f).toFixed(2))
  };
}

/**
 * Computes the lighter's label state based on ignition phase and hold progress.
 */
export function getLighterLabelKind(
  phase: IgnitionPhase,
  holdProgress: number
): "hold" | "release" | "none" {
  if (phase === "ignited") return "none";
  if (holdProgress >= 1 || phase === "ready") return "release";
  return "hold";
}

/**
 * Computes the lighter's target position, tilt angle, and opacity across idle,
 * follow, hold, early-return, scroll-driven auto advance, and ignited phases.
 */
export function computeLighterTarget(params: {
  idlePos: Point2D;
  pointerPos: Point2D | null;
  roofPos: Point2D;
  holdProgress: number;
  phase: IgnitionPhase;
}): { x: number; y: number; tiltDeg: number; opacity: number; label: "hold" | "release" | "none" } {
  const { idlePos, pointerPos, roofPos, phase } = params;
  const hp = clamp01(params.holdProgress);
  const eased = hp * hp * (3 - 2 * hp); // smoothstep

  if (phase === "ignited") {
    return { x: roofPos.x, y: roofPos.y, tiltDeg: -26, opacity: 0, label: "none" };
  }

  const base = pointerPos ?? idlePos;
  const x = lerp(base.x, roofPos.x, eased);
  const y = lerp(base.y, roofPos.y, eased);
  const tiltDeg = Number((-26 * eased).toFixed(2));
  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    tiltDeg,
    opacity: 1,
    label: getLighterLabelKind(phase, hp)
  };
}

/**
 * Computes continuous fire growth over FIRE_GROW_DURATION_MS (default 10 seconds):
 * starts at the roof beside the chimney, spreads, blows windows to pure white,
 * and creeps across the grass.
 */
export function computeFireGrowth(
  elapsedMs: number,
  durationMs = FIRE_GROW_DURATION_MS
): FireGrowthState {
  const p = clamp01(elapsedMs / Math.max(1, durationMs));
  return {
    progress: Number(p.toFixed(4)),
    roofSpread: Number(clamp01(p / 0.68).toFixed(4)),
    windowBlow: Number(clamp01((p - 0.16) / 0.44).toFixed(4)),
    groundCreep: Number(clamp01((p - 0.24) / 0.7).toFixed(4))
  };
}

/**
 * Single continuous pull-back camera motion after ignition completes (driven by scrollProgress 0..1):
 *  - 0.00-0.50: pulls back and upward as the house shrinks
 *  - 0.30-0.85: tilts upward through smoke and cloud
 *  - 0.50-1.00: fades smoothly (no flashing) through grey into Frame 9's pale haze (#c6c9cf)
 */
export function computePullbackCamera(scrollAfterIgnition: number): CameraKeyframe {
  const t = clamp01(scrollAfterIgnition);
  // Ease-out for pullback so it starts briskly then settles gracefully
  const pull = clamp01(t / 0.55);
  const pullEase = pull * (2 - pull);

  const tilt = clamp01((t - 0.3) / 0.58);
  const tiltEase = tilt * tilt * (3 - 2 * tilt);

  const smoke = clamp01((t - 0.25) / 0.5);
  const fade = clamp01((t - 0.52) / 0.48);
  const fadeEase = fade * fade * (3 - 2 * fade);

  // Monotonic dark -> mid-grey -> pale Frame 9 cloud haze (zero flashing)
  const skyLum = Math.round(lerp(5, 198, fadeEase));

  return {
    scale: Number(lerp(1, 0.48, pullEase).toFixed(4)),
    translateX: Number(lerp(0, -10, pullEase).toFixed(2)),
    translateY: Number(lerp(0, 14, pullEase).toFixed(2)),
    tiltPct: Number(lerp(0, -42, tiltEase).toFixed(2)),
    smokeOpacity: Number(lerp(0, 0.92, smoke).toFixed(4)),
    greyFade: Number(fadeEase.toFixed(4)),
    skyLum
  };
}
