"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HousePlates } from "@/components/story/HousePlates";
import { SERVER_STORY_COPY } from "@/content/copy";
import storyHouseData from "@/data/story-house.json";
import type { HouseProfileAnchors } from "@/lib/story/house";
import {
  computeFireGrowth,
  computeLighterTarget,
  computePullbackCamera,
  deriveActState,
  FIRE_GROW_DURATION_MS,
  FOLLOW_LERP,
  HOLD_DURATION_MS,
  PULLBACK_START,
  resolveReleaseTransition,
  RETURN_LERP,
  stepHoldProgress,
  stepReturnPosition,
  TAP_MAX_DURATION_MS,
  type IgnitionPhase,
  type Point2D
} from "@/lib/story/ignition";
import {
  createPerfGuardState,
  recordPerfFrame,
  type PerfGuardState
} from "@/lib/story/perfGuard";

interface FirePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  kind: "flame" | "smoke" | "ember" | "plume" | "ground" | "edgeL" | "edgeR";
}

interface BurningHouseActProps {
  reducedMotion: boolean;
  onProgress?: (p: number) => void;
}

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function projectAnchor(
  pt: { x: number; y: number },
  profile: HouseProfileAnchors,
  containerW: number,
  containerH: number
): Point2D {
  const imgRatio = profile.width / profile.height;
  const boxRatio = containerW / Math.max(1, containerH);
  let drawW = containerW;
  let drawH = containerH;
  if (boxRatio > imgRatio) {
    drawH = containerW / imgRatio;
  } else {
    drawW = containerH * imgRatio;
  }
  const offsetX = (containerW - drawW) * 0.5;
  const offsetY = (containerH - drawH) * 0.5;
  return {
    x: offsetX + pt.x * drawW,
    y: offsetY + pt.y * drawH
  };
}

/**
 * Seamless pinned 420svh act bridging Frames 7 -> 8 -> 9:
 *  - Idle lighter sits at bottom centre; follows pointer/touch with easing, labelled "Hold".
 *  - Hold (pointer, finger, or Space/Enter) for 2s to glide & tilt to the roof beside the chimney.
 *  - Once at the roof, label changes to "You can let go."; releasing removes lighter & ignites.
 *  - Early release eases lighter back to pointer/idle so the hold can restart.
 *  - Scroll or quick tap plays the exact same sequence automatically.
 *  - Fire starts at roof beside chimney, spreads, blows windows white, creeps across grass (10s).
 *  - After ignition, continuous scroll-driven camera pull-back & tilt-up fades slowly through grey
 *    into Frame 9's pale haze background.
 */
export function BurningHouseAct({ reducedMotion, onProgress }: BurningHouseActProps) {
  const wrapRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const houseSvgRef = useRef<SVGSVGElement | null>(null);
  const cameraRef = useRef<HTMLDivElement | null>(null);

  const skyRef = useRef<HTMLDivElement | null>(null);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const whisperRef = useRef<HTMLDivElement | null>(null);
  const standCueRef = useRef<HTMLParagraphElement | null>(null);
  const houseGroupRef = useRef<HTMLDivElement | null>(null);
  const doorPanelRef = useRef<SVGGElement | null>(null);
  const interiorRef = useRef<HTMLDivElement | null>(null);
  const winGlowRef = useRef<SVGGElement | null>(null);
  const winBlowRef = useRef<SVGGElement | null>(null);
  const lighterRef = useRef<HTMLButtonElement | null>(null);
  const lighterLabelRef = useRef<HTMLSpanElement | null>(null);
  const frame8WrapRef = useRef<HTMLDivElement | null>(null);
  const frame8LineRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const fogVeilRef = useRef<HTMLDivElement | null>(null);
  const grassFireRef = useRef<HTMLDivElement | null>(null);
  const marqueeTrackRef = useRef<HTMLDivElement | null>(null);
  const plateSkyRef = useRef<HTMLDivElement | null>(null);
  const plateTreelineRef = useRef<HTMLDivElement | null>(null);
  const plateFieldRef = useRef<HTMLDivElement | null>(null);
  const plateTreeRef = useRef<HTMLDivElement | null>(null);
  const plateFenceRef = useRef<HTMLDivElement | null>(null);
  const plateHouseRef = useRef<HTMLDivElement | null>(null);
  const plateWinLitRef = useRef<HTMLDivElement | null>(null);
  const plateWinBlowRef = useRef<HTMLDivElement | null>(null);
  const plateLanternRef = useRef<HTMLDivElement | null>(null);

  const [ignitedUi, setIgnitedUi] = useState(false);
  const [labelUi, setLabelUi] = useState<"hold" | "release" | "none">("hold");
  const [perfStatic, setPerfStatic] = useState(false);
  const [platesFailed, setPlatesFailed] = useState(false);
  const isStatic = reducedMotion || perfStatic;

  const pRef = useRef(0);
  const visibleRef = useRef(false);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  // Interactive ignition state kept in refs for 60 FPS animation without React thrashing
  const phaseRef = useRef<IgnitionPhase>("idle");
  const holdingRef = useRef(false);
  const holdProgressRef = useRef(0);
  const ignitedRef = useRef(false);
  const manualSourceRef = useRef<"none" | "hold" | "tap" | "scroll">("none");
  const ignitedAtMsRef = useRef<number | null>(null);
  const autoReadyAtMsRef = useRef<number | null>(null);
  const fireProgressRef = useRef(0);
  const pointerPosRef = useRef<Point2D | null>(null);
  const currentLighterPosRef = useRef<Point2D>({ x: 640, y: 580 });
  const currentTiltRef = useRef(0);
  const downAtMsRef = useRef(0);
  const downPosRef = useRef<Point2D>({ x: 0, y: 0 });
  const lastLabelRef = useRef<"hold" | "release" | "none">("hold");

  const setLabelText = useCallback((kind: "hold" | "release" | "none") => {
    if (lastLabelRef.current === kind) return;
    lastLabelRef.current = kind;
    setLabelUi(kind);
  }, []);

  const igniteNow = useCallback(
    (nowMs = performance.now(), source: "hold" | "tap" | "scroll" = "hold") => {
      if (ignitedRef.current) return;
      ignitedRef.current = true;
      manualSourceRef.current = source;
      holdingRef.current = false;
      holdProgressRef.current = 1;
      phaseRef.current = "ignited";
      ignitedAtMsRef.current = nowMs;
      autoReadyAtMsRef.current = null;
      setIgnitedUi(true);
      setLabelText("none");
    },
    [setLabelText]
  );

  const resetIgnitionState = useCallback(
    (viewportW: number, viewportH: number) => {
      ignitedRef.current = false;
      manualSourceRef.current = "none";
      holdingRef.current = false;
      holdProgressRef.current = 0;
      ignitedAtMsRef.current = null;
      autoReadyAtMsRef.current = null;
      fireProgressRef.current = 0;
      pointerPosRef.current = null;
      phaseRef.current = "idle";
      currentLighterPosRef.current = { x: viewportW * 0.5, y: viewportH - 104 };
      currentTiltRef.current = 0;
      setIgnitedUi(false);
      setLabelText("hold");
    },
    [setLabelText]
  );

  const startHold = useCallback(
    (clientX?: number, clientY?: number) => {
      if (ignitedRef.current || isStatic) return;
      downAtMsRef.current = performance.now();
      downPosRef.current = { x: clientX ?? 0, y: clientY ?? 0 };
      holdingRef.current = true;
      autoReadyAtMsRef.current = null;
      phaseRef.current = holdProgressRef.current >= 1 ? "ready" : "holding";
    },
    [isStatic]
  );

  const endHold = useCallback(
    (clientX?: number, clientY?: number, allowTapAuto = true) => {
      if (ignitedRef.current) return;
      if (!holdingRef.current && phaseRef.current !== "ready") return;
      holdingRef.current = false;

      const elapsed = performance.now() - downAtMsRef.current;
      const moved =
        clientX !== undefined && clientY !== undefined
          ? Math.hypot(clientX - downPosRef.current.x, clientY - downPosRef.current.y)
          : 0;

      // If lighter already reached the roof -> ignite on release
      const decision = resolveReleaseTransition({
        holdProgress: holdProgressRef.current,
        ignited: ignitedRef.current
      });
      if (decision.shouldIgnite) {
        igniteNow();
        return;
      }

      // Quick tap plays the entire sequence automatically
      if (allowTapAuto && elapsed < TAP_MAX_DURATION_MS && moved < 14) {
        phaseRef.current = "auto";
        return;
      }

      // Early release returns lighter smoothly to pointer/idle
      phaseRef.current = "returning";
    },
    [igniteNow]
  );

  // Main loop: scroll choreography + lighter physics + 10s fire growth + scaled canvas + perf guard
  useEffect(() => {
    if (isStatic) return;
    const wrapEl = wrapRef.current;
    if (!wrapEl) return;
    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext("2d") : null;
    const puffs: FirePuff[] = [];

    let w = window.innerWidth;
    let h = window.innerHeight;
    let isPhone = w < 768;
    let renderScale = isPhone ? 0.35 : 1; // cap devicePixelRatio at 1; 0.35x buffer on phones
    let rafId = 0;
    let prevMs = performance.now();
    let lastDrawMs = 0;
    let perfState: PerfGuardState = createPerfGuardState();
    let canvasAllocated = false;

    const allocateCanvas = () => {
      if (!canvas || !ctx) return;
      w = window.innerWidth;
      h = window.innerHeight;
      isPhone = w < 768;
      renderScale = isPhone ? 0.35 : 1;
      canvas.width = Math.max(1, Math.round(w * renderScale));
      canvas.height = Math.max(1, Math.round(h * renderScale));
      ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
      canvasAllocated = true;
    };

    const freeCanvas = () => {
      puffs.length = 0;
      if (canvas && canvasAllocated) {
        canvas.width = 0;
        canvas.height = 0;
        canvasAllocated = false;
      }
    };

    currentLighterPosRef.current = { x: w * 0.5, y: h - 108 };

    const getStickyRect = () => skyRef.current?.getBoundingClientRect() ?? { left: 0, top: 0, width: w, height: h };

    const getActiveProfile = (): HouseProfileAnchors =>
      w < 768 ? storyHouseData.mobile : storyHouseData.desktop;

    const getRoofAnchor = (): Point2D => {
      const sRect = getStickyRect();
      if (!platesFailed) {
        return projectAnchor(getActiveProfile().roofIgnition, getActiveProfile(), sRect.width, sRect.height);
      }
      const svg = houseSvgRef.current;
      if (svg) {
        const r = svg.getBoundingClientRect();
        return {
          x: r.left - sRect.left + (336 / 560) * r.width,
          y: r.top - sRect.top + (134 / 320) * r.height
        };
      }
      return { x: sRect.width * 0.34, y: sRect.height * 0.52 };
    };

    const getCaps = () => {
      const halfMul = perfState.stage === "halved" ? 0.5 : 1;
      const maxEdge = Math.max(1, Math.round((isPhone ? 40 : 80) * halfMul));
      const maxFrame7 = Math.max(1, Math.round((isPhone ? 50 : 120) * halfMul));
      return { maxEdge, maxFrame7 };
    };

    const spawn = (kind: FirePuff["kind"], x: number, y: number, spread: number, scaleFactor: number) => {
      const { maxEdge, maxFrame7 } = getCaps();
      if (kind === "edgeL" || kind === "edgeR") {
        let sideCount = 0;
        for (let i = 0; i < puffs.length; i++) {
          if (puffs[i].kind === kind) sideCount++;
        }
        if (sideCount >= maxEdge) return;
        const fromLeft = kind === "edgeL";
        puffs.push({
          x: fromLeft ? Math.random() * Math.min(180, w * 0.22) : w - Math.random() * Math.min(180, w * 0.22),
          y: h * (0.2 + Math.random() * 0.8),
          vx: (fromLeft ? 1 : -1) * (0.25 + Math.random() * 0.65),
          vy: -(1.4 + Math.random() * 2.8),
          r: (26 + Math.random() * 48) * Math.max(0.7, scaleFactor),
          life: 0,
          maxLife: 34 + Math.random() * 28,
          kind
        });
        return;
      }
      let mainCount = 0;
      for (let i = 0; i < puffs.length; i++) {
        if (puffs[i].kind !== "edgeL" && puffs[i].kind !== "edgeR") mainCount++;
      }
      if (mainCount >= maxFrame7) return;
      const sf = Math.max(0.6, scaleFactor);
      if (kind === "flame") {
        puffs.push({
          x: x + (Math.random() - 0.5) * spread * sf,
          y: y + (Math.random() - 0.5) * 26 * sf,
          vx: (Math.random() - 0.5) * 1.15,
          vy: -(2.3 + Math.random() * 3.8) * sf,
          r: (16 + Math.random() * 34) * sf,
          life: 0,
          maxLife: 28 + Math.random() * 28,
          kind
        });
      } else if (kind === "ground") {
        puffs.push({
          x: x + Math.random() * spread,
          y: y + (Math.random() - 0.5) * 10,
          vx: 0.4 + Math.random() * 0.9,
          vy: -(1.2 + Math.random() * 2.1),
          r: (10 + Math.random() * 18) * sf,
          life: 0,
          maxLife: 24 + Math.random() * 22,
          kind: "flame"
        });
      } else if (kind === "smoke") {
        puffs.push({
          x: x + (Math.random() - 0.5) * 34 * sf,
          y,
          vx: (Math.random() - 0.35) * 0.55,
          vy: -(0.8 + Math.random() * 1.25),
          r: (12 + Math.random() * 24) * sf,
          life: 0,
          maxLife: 65 + Math.random() * 40,
          kind
        });
      } else if (kind === "plume") {
        puffs.push({
          x: x + (Math.random() - 0.5) * w * 0.85,
          y: y + (Math.random() - 0.5) * h * 0.25,
          vx: 0.9 + Math.random() * 1.6,
          vy: -(0.7 + Math.random() * 1.6),
          r: 76 + Math.random() * 130,
          life: 0,
          maxLife: 92 + Math.random() * 42,
          kind
        });
      } else {
        puffs.push({
          x: x + (Math.random() - 0.5) * spread * sf,
          y,
          vx: (Math.random() - 0.5) * 1.9,
          vy: -(2.6 + Math.random() * 3.4),
          r: 1.4 + Math.random() * 2.1,
          life: 0,
          maxLife: 45 + Math.random() * 35,
          kind
        });
      }
    };

    const onResize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      if (visibleRef.current) allocateCanvas();
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      freeCanvas();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!visibleRef.current || ignitedRef.current) return;
      const sRect = getStickyRect();
      pointerPosRef.current = { x: e.clientX - sRect.left, y: e.clientY - sRect.top };
      if (phaseRef.current === "idle") {
        phaseRef.current = "following";
      }
    };

    const onGlobalPointerUp = () => {
      if (holdingRef.current) {
        endHold(undefined, undefined, false);
      }
    };

    const tick = (nowMs: number) => {
      rafId = 0;
      if (!visibleRef.current || document.hidden) {
        freeCanvas();
        return;
      }

      const dt = Math.min(250, Math.max(0, nowMs - prevMs));
      prevMs = nowMs;

      // Throttle canvas rendering to 24 fps on phones (< 768px)
      const minInterval = isPhone ? 1000 / 24 : 0;
      if (minInterval > 0 && nowMs - lastDrawMs < minInterval) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastDrawMs = nowMs;

      // Performance guard: halve particles after 2s > 50ms avg, switch to static after another 2s
      perfState = recordPerfFrame(perfState, dt);
      if (perfState.stage === "static") {
        stopLoop();
        setPerfStatic(true);
        return;
      }

      if (!canvasAllocated) allocateCanvas();

      const wrap = wrapRef.current;
      if (wrap) {
        const r = wrap.getBoundingClientRect();
        const vh = window.innerHeight || 1;
        const total = Math.max(1, r.height - vh);
        const p = clamp(-r.top / total);
        pRef.current = p;
        onProgressRef.current?.(p);

        if (true) {
          // Top SVS marquee parallax
          if (marqueeTrackRef.current) {
            const mShift = clamp((vh - r.top) / (vh * 2.2));
            marqueeTrackRef.current.style.transform = `translate3d(${(-mShift * 26).toFixed(2)}%, 0, 0)`;
          }

          // 1) Words FAP / SIN / KTM sink downward fully visible (above roof z-index 7) then fade cleanly
          const sinkP = clamp(p / 0.28);
          const sinkEase = sinkP * sinkP;
          wordRefs.current.forEach((el, i) => {
            if (!el) return;
            const dropPx = sinkEase * (96 + i * 18);
            const fade = 1 - clamp((p - 0.22) / 0.08);
            el.style.transform = `translate3d(0, ${dropPx.toFixed(1)}px, 0)`;
            el.style.opacity = fade.toFixed(3);
          });

          // 2) Derive pure scene state from progress + ignition state (with hysteresis reset at IGNITE_START - 0.02)
          const timeFireProgress =
            ignitedRef.current && ignitedAtMsRef.current !== null
              ? clamp((nowMs - ignitedAtMsRef.current) / FIRE_GROW_DURATION_MS)
              : 0;

          if (!ignitedRef.current && p >= 0.32) {
            if (holdingRef.current) {
              holdProgressRef.current = stepHoldProgress(holdProgressRef.current, dt, true, HOLD_DURATION_MS);
              if (holdProgressRef.current >= 1) phaseRef.current = "ready";
            } else if (phaseRef.current === "auto") {
              holdProgressRef.current = stepHoldProgress(holdProgressRef.current, dt, true, HOLD_DURATION_MS);
              if (holdProgressRef.current >= 1) {
                if (autoReadyAtMsRef.current === null) {
                  autoReadyAtMsRef.current = nowMs;
                  phaseRef.current = "ready";
                }
              }
            }
            if (phaseRef.current === "ready" && autoReadyAtMsRef.current !== null && nowMs - autoReadyAtMsRef.current >= 320) {
              igniteNow(nowMs, "tap");
            }
          }

          const derived = deriveActState(p, {
            ignited: ignitedRef.current,
            holdProgress: holdProgressRef.current,
            manualSource: manualSourceRef.current,
            timeFireProgress
          });

          if (derived.shouldReset) {
            puffs.length = 0;
            if (ctx && canvas) ctx.clearRect(0, 0, w, h);
            if (ignitedRef.current || holdProgressRef.current > 0 || phaseRef.current !== "idle") {
              resetIgnitionState(w, h);
            }
          } else {
            if (derived.ignited && !ignitedRef.current) {
              igniteNow(nowMs, "scroll");
            }
            if (!derived.ignited && !holdingRef.current && phaseRef.current !== "auto") {
              holdProgressRef.current = derived.holdProgress;
              if (holdProgressRef.current === 0 && phaseRef.current === "returning") {
                phaseRef.current = pointerPosRef.current ? "following" : "idle";
              }
            }
          }

          // Quiet whispers fade in cleanly AFTER FAP/SIN/KTM finish fading out so zero text overlaps
          if (whisperRef.current) {
            const wIn = clamp((p - 0.27) / 0.08);
            const wOut = derived.ignited ? 0 : 1 - clamp((p - 0.46) / 0.06);
            whisperRef.current.style.opacity = (wIn * wOut * (holdingRef.current ? 0.3 : 1)).toFixed(3);
            whisperRef.current.style.transform = `translate3d(0, ${((1 - wIn) * 14).toFixed(1)}px, 0)`;
          }

          // 3) Position lighter cleanly (resets to bottom-center idle when derived.shouldReset)
          const idlePos: Point2D = { x: w * 0.5, y: h - 104 };
          const roofPos = getRoofAnchor();
          const target = computeLighterTarget({
            idlePos,
            pointerPos: derived.shouldReset ? null : pointerPosRef.current,
            roofPos,
            holdProgress: derived.holdProgress,
            phase: derived.ignited ? "ignited" : phaseRef.current
          });

          const lerpRate = holdingRef.current || phaseRef.current === "auto" ? 0.22 : phaseRef.current === "returning" ? RETURN_LERP : FOLLOW_LERP;
          const nextPos = derived.shouldReset
            ? idlePos
            : stepReturnPosition(currentLighterPosRef.current, { x: target.x, y: target.y }, lerpRate);
          currentLighterPosRef.current = nextPos;
          if (derived.shouldReset) currentTiltRef.current = 0;
          else currentTiltRef.current += (target.tiltDeg - currentTiltRef.current) * 0.16;

          if (lighterRef.current) {
            const finalOp = derived.ignited ? 0 : derived.lighterVisible ? target.opacity : 0;
            lighterRef.current.style.left = `${nextPos.x.toFixed(1)}px`;
            lighterRef.current.style.top = `${nextPos.y.toFixed(1)}px`;
            lighterRef.current.style.transform = `translate3d(-50%, -48%, 0) rotate(${currentTiltRef.current.toFixed(2)}deg)`;
            lighterRef.current.style.opacity = finalOp.toFixed(3);
            lighterRef.current.style.pointerEvents = derived.ignited || !derived.lighterVisible ? "none" : "auto";
          }
          setLabelText(target.label);

          // 4) Fire growth derived from derived.fireIntensity (clears cleanly on scroll-back)
          const fireGrowth = computeFireGrowth(derived.fireIntensity * FIRE_GROW_DURATION_MS, FIRE_GROW_DURATION_MS);
          fireProgressRef.current = derived.fireIntensity;

          const wSoft = clamp((p - 0.1) / 0.14);
          if (winGlowRef.current) winGlowRef.current.style.opacity = wSoft.toFixed(3);
          if (winBlowRef.current) winBlowRef.current.style.opacity = (derived.ignited ? fireGrowth.windowBlow : 0).toFixed(3);
          // Cross-fade layered WebP windows-lit -> windows-blowout during fire
          if (plateWinLitRef.current) {
            const litOp = derived.ignited ? Math.max(0, 1 - fireGrowth.windowBlow * 0.9) : Math.max(0.25, wSoft);
            plateWinLitRef.current.style.opacity = litOp.toFixed(3);
          }
          if (plateWinBlowRef.current) {
            plateWinBlowRef.current.style.opacity = (derived.ignited ? fireGrowth.windowBlow : 0).toFixed(3);
          }
          if (plateLanternRef.current) {
            const lanOp = derived.ignited ? Math.max(0.35, 1 - fireGrowth.roofSpread * 0.55) : 1;
            plateLanternRef.current.style.opacity = lanOp.toFixed(3);
          }

          if (grassFireRef.current) {
            const gOp = derived.ignited ? fireGrowth.groundCreep * (1 - clamp((p - 0.84) / 0.14)) * 0.92 : 0;
            grassFireRef.current.style.opacity = gOp.toFixed(3);
            grassFireRef.current.style.transform = `scaleX(${(0.15 + fireGrowth.groundCreep * 0.85).toFixed(3)})`;
          }

          // afterFire caption ONLY renders when ignited && fireIntensity > 0
          if (standCueRef.current) {
            const cueOp = derived.afterFireVisible ? clamp(derived.fireIntensity / 0.12) : 0;
            standCueRef.current.style.opacity = cueOp.toFixed(3);
          }

          // 5) Continuous door push -> swing open -> warm interior -> edge fire -> pullback -> pale grey haze
          const scrollAfterIgnition = derived.ignited ? clamp((p - PULLBACK_START) / (1 - PULLBACK_START)) : 0;
          const cam = computePullbackCamera(scrollAfterIgnition);

          if (houseGroupRef.current) {
            houseGroupRef.current.style.transform = `translate3d(${cam.translateX.toFixed(2)}%, ${cam.translateY.toFixed(2)}%, 0) scale(${cam.scale.toFixed(3)})`;
          }
          // Independent parallax speeds across all 9 cottage plates + door push-through transform
          const parShift = (p - 0.35) * 42;
          if (plateSkyRef.current) plateSkyRef.current.style.transform = `translate3d(0, ${(parShift * 0.08).toFixed(1)}px, 0)`;
          if (plateTreelineRef.current) plateTreelineRef.current.style.transform = `translate3d(0, ${(parShift * 0.22).toFixed(1)}px, 0)`;
          if (plateFieldRef.current) plateFieldRef.current.style.transform = `translate3d(0, ${(parShift * 0.45).toFixed(1)}px, 0)`;
          if (plateFenceRef.current) plateFenceRef.current.style.transform = `translate3d(0, ${(parShift * 0.58).toFixed(1)}px, 0)`;
          if (plateTreeRef.current) plateTreeRef.current.style.transform = `translate3d(0, ${(parShift * 0.65).toFixed(1)}px, 0)`;
          if (plateHouseRef.current) {
            plateHouseRef.current.style.transform = `translate3d(${(cam.translateX * 0.45).toFixed(2)}%, ${(cam.translateY * 0.45).toFixed(2)}%, 0) scale(${cam.scale.toFixed(3)})`;
          }
          if (doorPanelRef.current) {
            const openScale = Math.max(0.08, 1 - derived.doorOpen * 0.88);
            doorPanelRef.current.style.transform = `scaleX(${openScale.toFixed(3)})`;
          }
          if (interiorRef.current) {
            interiorRef.current.style.opacity = (derived.ignited ? cam.interiorOpacity : 0).toFixed(3);
          }
          if (cameraRef.current) {
            cameraRef.current.style.transform = `translate3d(0, ${(cam.tiltPct * 0.38).toFixed(2)}%, 0)`;
          }

          // Frame 8 stacked lines inside smoke during camera pull-back
          if (frame8WrapRef.current) {
            const f8In = derived.ignited ? clamp((p - 0.66) / 0.06) : 0;
            const f8Out = 1 - clamp((p - 0.9) / 0.08);
            frame8WrapRef.current.style.opacity = (f8In * f8Out).toFixed(3);
            const lines = SERVER_STORY_COPY.frame8.lines.length;
            frame8LineRefs.current.forEach((el, i) => {
              if (!el) return;
              const local = clamp((p - (0.66 + (i / lines) * 0.15)) / 0.05);
              el.style.opacity = (0.2 + 0.8 * local).toFixed(3);
              el.style.transform = `translate3d(0, ${((1 - local) * 16).toFixed(1)}px, 0)`;
            });
          }

          if (skyRef.current) {
            const L = derived.ignited ? cam.skyLum : 5;
            skyRef.current.style.backgroundColor = `rgb(${L}, ${L}, ${Math.min(255, L + 3)})`;
          }
          if (fogVeilRef.current) {
            fogVeilRef.current.style.opacity = (derived.ignited ? cam.greyFade : 0).toFixed(3);
          }

          // 6) Procedural monochrome fire, smoke & edge fire ONLY when ignited && fireIntensity > 0
          if (ctx && canvas) {
            ctx.clearRect(0, 0, w, h);
            if (!derived.ignited || (derived.fireIntensity <= 0 && derived.smokeIntensity <= 0)) {
              puffs.length = 0;
            } else {
              const canvasRect = canvas.getBoundingClientRect();
              const profile = getActiveProfile();
              const sRect = getStickyRect();
              const anchorRoof = !platesFailed
                ? projectAnchor(profile.roofIgnition, profile, sRect.width, sRect.height)
                : null;
              const anchorDoor = !platesFailed
                ? projectAnchor(profile.doorCenter, profile, sRect.width, sRect.height)
                : null;
              const anchorHorizon = !platesFailed ? profile.horizonY * sRect.height : h * 0.82;
              const svgRect = houseSvgRef.current?.getBoundingClientRect();
              const roofX = anchorRoof
                ? anchorRoof.x
                : svgRect ? svgRect.left - canvasRect.left + (336 / 560) * svgRect.width : w * 0.34;
              const roofY = anchorRoof
                ? anchorRoof.y
                : svgRect ? svgRect.top - canvasRect.top + (138 / 320) * svgRect.height : h * 0.5;
              const houseCenterX = anchorDoor
                ? anchorDoor.x - w * 0.08
                : svgRect ? svgRect.left - canvasRect.left + svgRect.width * 0.52 : w * 0.29;
              const groundY = !platesFailed
                ? anchorHorizon + h * 0.025
                : svgRect ? svgRect.bottom - canvasRect.top - svgRect.height * 0.1 : h * 0.82;
              const houseScale = cam.scale;

              const roofWidth = (platesFailed ? (svgRect ? svgRect.width : 420) : Math.min(w * 0.42, 460)) * (0.14 + fireGrowth.roofSpread * 0.62);
              const originX = roofX + (houseCenterX - roofX) * fireGrowth.roofSpread * 0.85;
              const flameCount = Math.max(1, Math.ceil(fireGrowth.roofSpread * 4));
              for (let k = 0; k < flameCount; k++) {
                spawn("flame", originX, roofY + 12 * houseScale, roofWidth, 0.72 + fireGrowth.roofSpread * 0.7);
              }
              if (Math.random() < 0.4 + fireGrowth.roofSpread * 0.35) {
                spawn("ember", originX, roofY - 6 * houseScale, roofWidth, houseScale);
              }
              if (fireGrowth.groundCreep > 0.04 && Math.random() < 0.55) {
                const grassStart = svgRect ? svgRect.right - 30 : w * 0.42;
                spawn("ground", grassStart, groundY, w * 0.42 * fireGrowth.groundCreep, 0.75 + fireGrowth.groundCreep * 0.4);
              }

              if (derived.edgeFire > 0.04) {
                const eCount = Math.ceil(derived.edgeFire * (isPhone ? 2 : 3));
                for (let k = 0; k < eCount; k++) {
                  spawn("edgeL", 0, 0, 0, 0.75 + derived.edgeFire * 0.65);
                  spawn("edgeR", 0, 0, 0, 0.75 + derived.edgeFire * 0.65);
                }
              }

              if (derived.smokeIntensity > 0.05 && Math.random() < 0.65) {
                spawn("plume", w * 0.5, h * 0.46, 0, 1);
              }

              for (let i = puffs.length - 1; i >= 0; i--) {
                const pf = puffs[i];
                pf.life += 1;
                if (pf.life >= pf.maxLife) {
                  puffs.splice(i, 1);
                  continue;
                }
                const t = pf.life / pf.maxLife;
                pf.x += pf.vx + Math.sin(pf.life * 0.08 + i) * 0.35;
                pf.y += pf.vy;
                if (pf.kind === "edgeL" || pf.kind === "edgeR") {
                  const rad = pf.r * (1 - t * 0.35);
                  const distFromEdge = pf.kind === "edgeL" ? pf.x : w - pf.x;
                  const centerFade = clamp(1 - distFromEdge / Math.max(120, w * 0.34));
                  const alpha = (1 - t) * derived.edgeFire * centerFade * 0.58;
                  const g = ctx.createRadialGradient(pf.x, pf.y, 0, pf.x, pf.y, rad);
                  g.addColorStop(0, `rgba(255,212,150,${alpha.toFixed(3)})`);
                  g.addColorStop(0.45, `rgba(235,96,38,${(alpha * 0.75).toFixed(3)})`);
                  g.addColorStop(1, "rgba(120,24,10,0)");
                  ctx.fillStyle = g;
                  ctx.beginPath();
                  ctx.arc(pf.x, pf.y, rad, 0, Math.PI * 2);
                  ctx.fill();
                } else if (pf.kind === "flame") {
                  const rad = pf.r * (1 - t * 0.42);
                  const alpha = (1 - t) * 0.44 * derived.fireIntensity;
                  const g = ctx.createRadialGradient(pf.x, pf.y, 0, pf.x, pf.y, rad);
                  g.addColorStop(0, `rgba(255,255,252,${alpha.toFixed(3)})`);
                  g.addColorStop(0.45, `rgba(220,222,226,${(alpha * 0.72).toFixed(3)})`);
                  g.addColorStop(1, "rgba(110,112,118,0)");
                  ctx.fillStyle = g;
                  ctx.beginPath();
                  ctx.arc(pf.x, pf.y, rad, 0, Math.PI * 2);
                  ctx.fill();
                } else if (pf.kind === "smoke") {
                  const rad = pf.r * (1 + t * 1.4);
                  const alpha = (1 - t) * 0.16 * derived.smokeIntensity;
                  const g = ctx.createRadialGradient(pf.x, pf.y, 0, pf.x, pf.y, rad);
                  g.addColorStop(0, `rgba(180,182,188,${alpha.toFixed(3)})`);
                  g.addColorStop(1, "rgba(90,92,98,0)");
                  ctx.fillStyle = g;
                  ctx.beginPath();
                  ctx.arc(pf.x, pf.y, rad, 0, Math.PI * 2);
                  ctx.fill();
                } else if (pf.kind === "plume") {
                  const rad = pf.r * (1 + t * 0.65);
                  const alpha = Math.sin(t * Math.PI) * 0.28 * derived.smokeIntensity;
                  const g = ctx.createRadialGradient(pf.x, pf.y, 0, pf.x, pf.y, rad);
                  g.addColorStop(0, `rgba(166,170,178,${alpha.toFixed(3)})`);
                  g.addColorStop(1, "rgba(120,124,132,0)");
                  ctx.fillStyle = g;
                  ctx.beginPath();
                  ctx.arc(pf.x, pf.y, rad, 0, Math.PI * 2);
                  ctx.fill();
                } else {
                  ctx.fillStyle = `rgba(255,255,255,${((1 - t) * 0.85 * derived.fireIntensity).toFixed(3)})`;
                  ctx.beginPath();
                  ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const ensureRunning = () => {
      if (visibleRef.current && !document.hidden && !rafId) {
        prevMs = performance.now();
        allocateCanvas();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const isVis = Boolean(entries[0]?.isIntersecting);
        visibleRef.current = isVis;
        if (isVis) ensureRunning();
        else stopLoop();
      },
      { threshold: 0.01 }
    );
    observer.observe(wrapEl);

    const onVisibility = () => {
      if (document.hidden) stopLoop();
      else ensureRunning();
    };

    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onGlobalPointerUp, { passive: true });
    window.addEventListener("pointercancel", onGlobalPointerUp, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopLoop();
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onGlobalPointerUp);
      window.removeEventListener("pointercancel", onGlobalPointerUp);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [endHold, igniteNow, isStatic, platesFailed, resetIgnitionState, setLabelText]);

  // Reduced-motion (or perf-guard fallback) static illustrated sequence with Continue button
  if (isStatic) {
    return (
      <section id="frame-7" className="bh-act bh-reduced" aria-label="SvS ignition story">
        <div id="frame-8" className="bh-mid-anchor" aria-hidden="true" />
        <div className="bh-reduced-card">
          <p className="bh-reduced-kicker">{SERVER_STORY_COPY.frame7.reducedTitle}</p>
          <div className="bh-reduced-house" aria-hidden="true">
            <svg className="bh-house-svg" viewBox="0 0 560 280">
              <rect x="350" y="96" width="28" height="44" fill="#0d0e11" stroke="rgba(236,234,228,.22)" strokeWidth="1.2" />
              <polygon points="154,154 244,50 334,154" fill="#0a0b0e" stroke="rgba(236,234,228,.24)" strokeWidth="1.2" />
              <rect x="168" y="152" width="152" height="96" fill="#07080a" stroke="rgba(236,234,228,.22)" strokeWidth="1.2" />
              <rect x="228" y="90" width="32" height="36" fill="#f5f5f2" />
              <rect x="194" y="172" width="52" height="44" fill="#f5f5f2" />
              <path d="M326,102 C338,68 358,78 356,112 C340,118 326,116 326,102 Z" fill="rgba(245,245,242,.82)" />
            </svg>
          </div>
          <ol className="bh-reduced-steps">
            {SERVER_STORY_COPY.frame7.reducedSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="bh-reduced-callouts">
            <span className="bh-callout c0">{SERVER_STORY_COPY.frame7.callouts.left}</span>
            <span className="bh-callout c1">{SERVER_STORY_COPY.frame7.callouts.center}</span>
            <span className="bh-callout c2">{SERVER_STORY_COPY.frame7.callouts.right}</span>
          </div>
          <p className="bh-reduced-after">{SERVER_STORY_COPY.frame7.afterFire}</p>
          <div className="bh-reduced-f8">
            {SERVER_STORY_COPY.frame8.lines.map((line) => (
              <p key={line} className="bh-f8-line">
                {line}
              </p>
            ))}
          </div>
          <a href="#frame-9" className="nf-raw-btn bh-reduced-cta">
            {SERVER_STORY_COPY.frame7.continueBtn}
          </a>
        </div>
      </section>
    );
  }

  return (
    <section
      id="frame-7"
      ref={wrapRef}
      className="bh-act"
      aria-label="SvS burning house transition"
    >
      <div id="frame-8" className="bh-mid-anchor" aria-hidden="true" />

      <div ref={skyRef} className="bh-sticky">
        <div className="nf-marquee bh-marquee" aria-hidden="true">
          <div ref={marqueeTrackRef} className="nf-marquee-track">
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
          </div>
        </div>

        <div ref={cameraRef} className="bh-camera">
          {/* Sinking words behind house roof */}
          <div className="bh-sinking-words" aria-hidden="true">
            {["FAP", "SIN", "KTM"].map((word, i) => (
              <span
                key={word}
                ref={(el) => {
                  wordRefs.current[i] = el;
                }}
                className={`bh-sink-word w${i}`}
              >
                {word}
              </span>
            ))}
          </div>

          {!platesFailed ? (
            <HousePlates
              refs={{
                sky: plateSkyRef,
                treeline: plateTreelineRef,
                field: plateFieldRef,
                tree: plateTreeRef,
                fence: plateFenceRef,
                house: plateHouseRef,
                windowsLit: plateWinLitRef,
                windowsBlowout: plateWinBlowRef,
                lantern: plateLanternRef
              }}
              doorOrigin={storyHouseData.desktop.doorCenter}
              onLoadError={() => setPlatesFailed(true)}
            />
          ) : (
            <>
              <div className="bh-horizon" aria-hidden="true">
                <svg viewBox="0 0 1440 160" preserveAspectRatio="none">
                  <path
                    d="M0,160 L0,96 L40,84 L75,98 L120,76 L170,92 L225,82 L270,98 L330,86 L390,94 L445,74 L500,90 L555,80 L610,96 L675,78 L735,92 L790,72 L845,88 L905,76 L960,94 L1025,80 L1085,96 L1150,74 L1210,90 L1275,78 L1335,92 L1395,82 L1440,94 L1440,160 Z"
                    fill="#0b0c0e"
                  />
                </svg>
              </div>
              <div className="bh-ground" aria-hidden="true" />
              <div ref={houseGroupRef} className="bh-house-wrap">
                <svg ref={houseSvgRef} className="bh-house-svg" viewBox="0 0 560 320" aria-hidden="true">
                  <g stroke="#0c0d0f" strokeLinecap="round" fill="none">
                    <path d="M98,278 L96,170 L80,126 M96,170 L114,132 M90,152 L58,128 M104,158 L134,138 M80,126 L62,102 M80,126 L94,96 M114,132 L136,106" strokeWidth="4" />
                    <path d="M62,102 L48,88 M136,106 L152,94 M58,128 L38,118" strokeWidth="2" />
                  </g>
                  <rect x="350" y="128" width="28" height="44" fill="#070809" stroke="rgba(236,234,228,.16)" strokeWidth="1" />
                  <polygon points="154,186 244,82 334,186" fill="#060708" stroke="rgba(236,234,228,.18)" strokeWidth="1.2" />
                  <rect x="168" y="184" width="152" height="96" fill="#050607" stroke="rgba(236,234,228,.16)" strokeWidth="1.2" />
                  <polygon points="320,188 320,148 418,148 438,188" fill="#070809" stroke="rgba(236,234,228,.16)" strokeWidth="1.2" />
                  <rect x="320" y="188" width="108" height="92" fill="#050607" stroke="rgba(236,234,228,.14)" strokeWidth="1.2" />
                  <g ref={winGlowRef} className="bh-win-soft">
                    <rect x="228" y="122" width="32" height="36" fill="#d8dae0" opacity="0.88" />
                    <rect x="194" y="204" width="52" height="44" fill="#cfd2da" opacity="0.88" />
                    <rect x="336" y="206" width="36" height="38" fill="#c8cbd4" opacity="0.85" />
                    <rect x="386" y="210" width="22" height="34" fill="#c0c3cc" opacity="0.8" />
                  </g>
                  <g ref={winBlowRef} className="bh-win-blow">
                    <rect x="228" y="122" width="32" height="36" fill="#ffffff" />
                    <rect x="194" y="204" width="52" height="44" fill="#ffffff" />
                    <rect x="336" y="206" width="36" height="38" fill="#ffffff" />
                    <rect x="386" y="210" width="22" height="34" fill="#ffffff" />
                  </g>
                  <rect x="388" y="218" width="28" height="62" fill="#2c160b" stroke="rgba(236,234,228,.22)" strokeWidth="1" />
                  <g ref={doorPanelRef} className="bh-door-panel">
                    <rect x="388" y="218" width="28" height="62" fill="#0d0e11" stroke="rgba(236,234,228,.28)" strokeWidth="1.2" />
                    <circle cx="410" cy="252" r="2" fill="#d8c094" />
                  </g>
                </svg>
              </div>
            </>
          )}
          <div ref={grassFireRef} className="bh-grass-fire" aria-hidden="true" />
        </div>

        {/* Dark warm interior fade while camera passes through doorway */}
        <div ref={interiorRef} className="bh-door-interior" aria-hidden="true" />

        {/* Fire & left/right edge-fire emitters render cleanly above the interior fade and below Frame 8 text */}
        <canvas ref={canvasRef} className="bh-fire-canvas" aria-hidden="true" />

        {/* Quiet whispered trio (staircase indent, small tight-spaced text) */}
        <div ref={whisperRef} className="bh-whispers">
          <span className="bh-callout c0">{SERVER_STORY_COPY.frame7.callouts.left}</span>
          <span className="bh-callout c1">{SERVER_STORY_COPY.frame7.callouts.center}</span>
          <span className="bh-callout c2">{SERVER_STORY_COPY.frame7.callouts.right}</span>
        </div>

        <p ref={standCueRef} className="bh-stand-cue">
          {SERVER_STORY_COPY.frame7.afterFire}
        </p>

        {/* Interactive SVG lighter — idle at bottom center, follows pointer, hold 2s to roof, tap to auto-play */}
        {!ignitedUi && (
          <button
            ref={lighterRef}
            type="button"
            className={`bh-lighter-btn ${labelUi === "release" ? "is-ready" : ""}`}
            aria-label={SERVER_STORY_COPY.frame7.lighterAria}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              const sRect = skyRef.current?.getBoundingClientRect();
              pointerPosRef.current = sRect
                ? { x: e.clientX - sRect.left, y: e.clientY - sRect.top }
                : { x: e.clientX, y: e.clientY };
              startHold(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              endHold(e.clientX, e.clientY, true);
            }}
            onPointerCancel={() => endHold(undefined, undefined, false)}
            onKeyDown={(e) => {
              if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                e.preventDefault();
                startHold();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                endHold(undefined, undefined, false);
              }
            }}
          >
            <svg viewBox="0 0 90 190" width="64" height="136" aria-hidden="true">
              <defs>
                <linearGradient id="bhMetal" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#1b1c20" />
                  <stop offset="28%" stopColor="#08090a" />
                  <stop offset="76%" stopColor="#141518" />
                  <stop offset="100%" stopColor="#2a2b30" />
                </linearGradient>
              </defs>
              <path className="bh-l-flame" d="M36,4 C47,30 49,48 36,62 C23,48 25,30 36,4 Z" fill="#f3f3f0" />
              <path className="bh-l-core" d="M36,20 C42,38 42,48 36,60 C30,48 30,38 36,20 Z" fill="#ffffff" />
              <path d="M52,74 L72,50 L82,58 L64,82 Z" fill="#17181c" stroke="rgba(236,234,228,.35)" strokeWidth="1.2" />
              <rect x="26" y="60" width="22" height="18" fill="#232428" stroke="rgba(236,234,228,.32)" strokeWidth="1" />
              <circle cx="52" cy="68" r="6" fill="#1e1f24" stroke="rgba(236,234,228,.4)" strokeWidth="1" />
              <rect x="18" y="78" width="54" height="106" rx="4" fill="url(#bhMetal)" stroke="rgba(236,234,228,.34)" strokeWidth="1.2" />
              <line x1="25" y1="88" x2="25" y2="176" stroke="rgba(236,234,228,.18)" strokeWidth="1" />
            </svg>
            {labelUi !== "none" && (
              <span ref={lighterLabelRef} className="bh-lighter-label">
                {labelUi === "release"
                  ? SERVER_STORY_COPY.frame7.releaseLabel
                  : SERVER_STORY_COPY.frame7.holdLabel}
              </span>
            )}
          </button>
        )}

        {/* Frame 8 stacked lines drifting through smoke */}
        <div ref={frame8WrapRef} className="bh-frame8-lines">
          {SERVER_STORY_COPY.frame8.lines.map((line, i) => (
            <p
              key={line}
              ref={(el) => {
                frame8LineRefs.current[i] = el;
              }}
              className="bh-f8-line"
            >
              {line}
            </p>
          ))}
        </div>

        {/* Continuous slow fade through grey into Frame 9's pale mist background */}
        <div ref={fogVeilRef} className="bh-fog-cut" aria-hidden="true" />
      </div>
    </section>
  );
}
