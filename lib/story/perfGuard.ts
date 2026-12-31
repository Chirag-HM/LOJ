export const PERF_THRESHOLD_MS = 50;
export const PERF_WINDOW_MS = 2000;

export type PerfGuardStage = "full" | "halved" | "static";

export interface PerfGuardState {
  stage: PerfGuardStage;
  windowElapsedMs: number;
  windowFrameSumMs: number;
  windowFrames: number;
}

export function createPerfGuardState(): PerfGuardState {
  return {
    stage: "full",
    windowElapsedMs: 0,
    windowFrameSumMs: 0,
    windowFrames: 0
  };
}

/**
 * Feeds one observed frame delta (ms) into the performance guard.
 * - If average frame time stays > 50 ms for 2 seconds in "full", steps down to "halved".
 * - If average frame time stays > 50 ms for another 2 seconds in "halved", steps down to "static".
 * - If a 2-second window finishes with average <= 50 ms, resets the window without downgrading.
 */
export function recordPerfFrame(
  state: PerfGuardState,
  frameDeltaMs: number,
  thresholdMs = PERF_THRESHOLD_MS,
  windowMs = PERF_WINDOW_MS
): PerfGuardState {
  if (state.stage === "static") return state;
  const dt = Math.max(0, Number.isFinite(frameDeltaMs) ? frameDeltaMs : 0);
  const elapsed = state.windowElapsedMs + dt;
  const sum = state.windowFrameSumMs + dt;
  const frames = state.windowFrames + 1;

  if (elapsed < windowMs) {
    return {
      stage: state.stage,
      windowElapsedMs: elapsed,
      windowFrameSumMs: sum,
      windowFrames: frames
    };
  }

  const avg = sum / Math.max(1, frames);
  if (avg > thresholdMs) {
    return {
      stage: state.stage === "full" ? "halved" : "static",
      windowElapsedMs: 0,
      windowFrameSumMs: 0,
      windowFrames: 0
    };
  }

  return {
    stage: state.stage,
    windowElapsedMs: 0,
    windowFrameSumMs: 0,
    windowFrames: 0
  };
}
