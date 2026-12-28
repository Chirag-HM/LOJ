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
  doorOpen: number;
  edgeFire: number;
}

/**
 * Pure derivation of the entire Frame 7 & 8 scene state from scroll progress [0..1]
 * plus the current ignition state.
 * - Dropping below IGNITE_START - 0.02 (0.32) fully resets everything (including hold/tap ignition).
 * - Between IGNITE_START and PULLBACK_START, scrolling back smoothly lowers fireIntensity & smokeIntensity.
 * - Smoke and the afterFire caption are ONLY visible when ignited === true and fireIntensity > 0.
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
      afterFireVisible: false,
      doorOpen: 0,
      edgeFire: 0
    };
  }

  const scrollIgnited = p >= 0.5;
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
      afterFireVisible: false,
      doorOpen: 0,
      edgeFire: 0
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

  const scrollAfterIgnition = clamp01((p - PULLBACK_START) / (1 - PULLBACK_START));
  const cam = computePullbackCamera(scrollAfterIgnition);
  const smokeIntensity =
    fireIntensity <= 0
      ? 0
      : Number(Math.max(fireIntensity * 0.65, cam.smokeOpacity).toFixed(4));

  const afterFireVisible = ignited && fireIntensity > 0 && p < 0.63;

  return {
    lighterVisible: false,
    holdProgress: 1,
    ignited: true,
    shouldReset: false,
    fireIntensity,
    smokeIntensity,
    afterFireVisible,
    doorOpen: cam.doorSwing,
    edgeFire: fireIntensity > 0 ? cam.edgeFireIntensity : 0
  };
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
  translateX: number;
  translateY: number;
  doorSwing: number;
  interiorOpacity: number;
  edgeFireIntensity: number;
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
 * Single continuous camera motion after ignition completes (scrollProgress 0..1):
 *  - 0.00-0.34: pushes toward the porch door (scale 1 -> 2.2), swings door open, reveals warm interior
 *  - 0.24-0.58: passes through doorway while edge fire grows along both sides
 *  - 0.56-1.00: pulls back (scale -> 0.48), tilts up through smoke & cloud, fades monotonically
 *               through grey into Frame 9's pale frosted-glass backdrop (#e1e2e4 / lum 226)
 */
export function computePullbackCamera(scrollAfterIgnition: number): CameraKeyframe {
  const t = clamp01(scrollAfterIgnition);
  const smooth = (x: number) => x * x * (3 - 2 * x);

  // Stage A: push in toward porch door (0.00 -> 0.34)
  const pushIn = smooth(clamp01(t / 0.34));
  // Stage B: door swings open as camera approaches (0.10 -> 0.34)
  const doorSwing = smooth(clamp01((t - 0.1) / 0.24));
  // Stage C: pass through dark warm interior (0.28 -> 0.42 peak, clears by 0.60)
  const interiorIn = smooth(clamp01((t - 0.26) / 0.14));
  const interiorOut = 1 - smooth(clamp01((t - 0.46) / 0.16));
  const interiorOpacity = Number((interiorIn * interiorOut).toFixed(4));

  // Stage D: edge fire grows strong along both edges during door pass-through, fades in final smoke
  const edgeIn = smooth(clamp01((t - 0.18) / 0.24));
  const edgeOut = 1 - smooth(clamp01((t - 0.68) / 0.22));
  const edgeFireIntensity = Number((edgeIn * edgeOut).toFixed(4));

  // Stage E: continuous pullback after doorway (0.50 -> 0.86)
  const pullBack = smooth(clamp01((t - 0.5) / 0.36));

  let scale: number;
  let translateX: number;
  let translateY: number;
  if (t <= 0.5) {
    scale = lerp(1, 2.2, pushIn);
    translateX = lerp(0, 6, pushIn);
    translateY = lerp(0, 4, pushIn);
  } else {
    scale = lerp(2.2, 0.48, pullBack);
    translateX = lerp(6, -10, pullBack);
    translateY = lerp(4, 14, pullBack);
  }

  // Tilt upward through billowing smoke & cloud (0.58 -> 0.94)
  const tiltEase = smooth(clamp01((t - 0.58) / 0.36));
  const smoke = clamp01((t - 0.54) / 0.32);

  // Monotonic slow fade (zero flashing) through grey into Frame 9 pale frosted backdrop (#e1e2e4)
  const fadeEase = smooth(clamp01((t - 0.68) / 0.32));
  const skyLum = Math.round(lerp(5, 226, fadeEase));

  return {
    scale: Number(scale.toFixed(4)),
    translateX: Number(translateX.toFixed(2)),
    translateY: Number(translateY.toFixed(2)),
    doorSwing: Number(doorSwing.toFixed(4)),
    interiorOpacity,
    edgeFireIntensity,
    tiltPct: Number(lerp(0, -42, tiltEase).toFixed(2)),
    smokeOpacity: Number(lerp(0, 0.92, smoke).toFixed(4)),
    greyFade: Number(fadeEase.toFixed(4)),
    skyLum
  };
}
