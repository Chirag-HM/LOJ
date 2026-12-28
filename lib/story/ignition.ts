export const HOLD_DURATION_MS = 2000;
export const FIRE_GROW_DURATION_MS = 10000;
export const TAP_MAX_DURATION_MS = 260;
export const FOLLOW_LERP = 0.14;
export const RETURN_LERP = 0.14;
export const IGNITE_START = 0.34;
export const IGNITE_HYSTERESIS = 0.02;
export const IGNITE_RESET_THRESHOLD = Number((IGNITE_START - IGNITE_HYSTERESIS).toFixed(4)); // 0.32
export const PULLBACK_START = 0.56;

export interface ActIgnitionInput {
  ignited: boolean;
  holdProgress: number;
  manualSource?: "none" | "hold" | "tap" | "scroll";
  timeFireProgress?: number;
}

export interface DerivedActState {
  lighterVisible: boolean;
  holdProgress: number;
  ignited: boolean;
  shouldReset: boolean;
  fireIntensity: number;
  smokeIntensity: number;
  afterFireVisible: boolean;
}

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
  translateY: number;
  tiltPct: number;
  smokeCoverage: number;
  fadeToGrey: number;
  skyLum: number;
  textOpacity: [number, number, number];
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

function smoothstep(x: number): number {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
}

/**
 * Pure derivation of the Frame 7 & 8 scene state from scroll progress [0..1]
 * plus the current ignition state.
 * - Dropping below IGNITE_START - 0.02 (0.32) fully resets everything (including hold/tap ignition).
 * - Between IGNITE_START and PULLBACK_START, scrolling back smoothly lowers fireIntensity & smokeIntensity.
 * - Smoke and the afterFire caption render ONLY when ignited === true and fireIntensity > 0.
 */
export function deriveActState(
  progress: number,
  ignition: ActIgnitionInput
): DerivedActState {
  const p = clamp01(progress);

  if (p < IGNITE_RESET_THRESHOLD) {
    return {
      lighterVisible: p >= 0.08,
      holdProgress: 0,
      ignited: false,
      shouldReset: true,
      fireIntensity: 0,
      smokeIntensity: 0,
      afterFireVisible: false
    };
  }

  const scrollIgnited = p >= 0.49;
  const ignited = ignition.ignited || scrollIgnited;

  if (!ignited) {
    const scrollHold = clamp01((p - IGNITE_START) / (0.5 - IGNITE_START));
    return {
      lighterVisible: true,
      holdProgress: Number(Math.max(clamp01(ignition.holdProgress), scrollHold).toFixed(4)),
      ignited: false,
      shouldReset: false,
      fireIntensity: 0,
      smokeIntensity: 0,
      afterFireVisible: false
    };
  }

  const scrollFire =
    p >= PULLBACK_START
      ? 1
      : clamp01((p - IGNITE_START) / (PULLBACK_START - IGNITE_START));
  const manualBoost =
    ignition.ignited &&
    (ignition.manualSource === "hold" || ignition.manualSource === "tap") &&
    p >= IGNITE_START + 0.04
      ? clamp01(ignition.timeFireProgress ?? 0)
      : 0;
  const fireIntensity = Number(Math.max(scrollFire, manualBoost).toFixed(4));

  const cam = computePullbackCamera(p);
  const smokeIntensity =
    fireIntensity <= 0
      ? 0
      : Number(Math.max(fireIntensity * 0.55, cam.smokeCoverage).toFixed(4));

  const afterFireVisible = ignited && fireIntensity > 0 && p < 0.6;

  return {
    lighterVisible: false,
    holdProgress: 1,
    ignited: true,
    shouldReset: false,
    fireIntensity,
    smokeIntensity,
    afterFireVisible
  };
}

/**
 * Advances hold progress from 0 to 1 linearly over durationMs (default 2000 ms).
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
  if (holding) return clamp01(c + dt / dur);
  return clamp01(c - (dt / dur) * 2.2);
}

/**
 * Resolves pointer/finger/Space/Enter release:
 * ignites ONLY once holdProgress reaches 1; otherwise returns to pointer/idle.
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
 * Smoothly eases a point toward a target (snaps cleanly within 0.5px).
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

export function getLighterLabelKind(
  phase: IgnitionPhase,
  holdProgress: number
): "hold" | "release" | "none" {
  if (phase === "ignited") return "none";
  if (holdProgress >= 1 || phase === "ready") return "release";
  return "hold";
}

export function computeLighterTarget(params: {
  idlePos: Point2D;
  pointerPos: Point2D | null;
  roofPos: Point2D;
  holdProgress: number;
  phase: IgnitionPhase;
}): { x: number; y: number; tiltDeg: number; opacity: number; label: "hold" | "release" | "none" } {
  const { idlePos, pointerPos, roofPos, phase } = params;
  const hp = clamp01(params.holdProgress);
  const eased = smoothstep(hp);

  if (phase === "ignited") {
    return { x: roofPos.x, y: roofPos.y, tiltDeg: -26, opacity: 0, label: "none" };
  }

  const base = pointerPos ?? idlePos;
  return {
    x: Number(lerp(base.x, roofPos.x, eased).toFixed(2)),
    y: Number(lerp(base.y, roofPos.y, eased).toFixed(2)),
    tiltDeg: Number((-26 * eased).toFixed(2)),
    opacity: 1,
    label: getLighterLabelKind(phase, hp)
  };
}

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
 * One continuous pull-back and upward-tilt camera move driven by act scroll progress [0..1]:
 *  - <= PULLBACK_START (0.56): house at scale 1, zero tilt, zero grey fade, text hidden
 *  - 0.56 -> 0.94: house shrinks smoothly (1 -> 0.45), view tilts upward (horizon drops),
 *                  rising smoke thickens to cover the viewport
 *  - 0.62 -> 0.92: Frame 8 lines appear one after another (blurry -> sharp), then fade out
 *  - 0.80 -> 1.00: monotonic smooth fade through grey to Frame 9's pale frosted glass (#e1e2e4 / lum 225)
 */
export function computePullbackCamera(progress: number): CameraKeyframe {
  const t = clamp01((clamp01(progress) - PULLBACK_START) / (1 - PULLBACK_START));

  const pullEase = smoothstep(t / 0.82);
  const tiltEase = smoothstep(t / 0.92);
  const smokeCoverage = smoothstep((t - 0.04) / 0.82);

  // Monotonic slow fade (no flashing or sudden jumps) into Frame 9's pale #e1e2e4 (rgb 225,226,228)
  const fadeToGrey = smoothstep((t - 0.36) / 0.64);
  const skyLum = Math.round(lerp(5, 225, fadeToGrey));

  // Sequential Frame 8 text line opacity envelopes (enter blurry->sharp, exit into full smoke)
  const lineWindow = (inStart: number, inEnd: number, outStart: number, outEnd: number) => {
    const enter = smoothstep((t - inStart) / Math.max(0.001, inEnd - inStart));
    const exit = 1 - smoothstep((t - outStart) / Math.max(0.001, outEnd - outStart));
    return Number((enter * exit).toFixed(4));
  };
  const textOpacity: [number, number, number] = [
    lineWindow(0.08, 0.24, 0.72, 0.88),
    lineWindow(0.24, 0.42, 0.76, 0.92),
    lineWindow(0.4, 0.58, 0.8, 0.95)
  ];

  return {
    scale: Number(lerp(1, 0.45, pullEase).toFixed(4)),
    translateY: Number(lerp(0, 22, pullEase).toFixed(2)),
    tiltPct: Number(lerp(0, -34, tiltEase).toFixed(2)),
    smokeCoverage: Number(smokeCoverage.toFixed(4)),
    fadeToGrey: Number(fadeToGrey.toFixed(4)),
    skyLum,
    textOpacity
  };
}
