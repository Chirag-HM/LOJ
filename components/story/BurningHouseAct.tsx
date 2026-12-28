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
  kind: "flame" | "smoke" | "ember" | "plume";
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
 *  - Hold / tap / scroll carries the SVG lighter to the roof beside the stone chimney and ignites.
 *  - Scrolling back above IGNITE_START - 0.02 (0.32) fully resets everything (zero smoke/fire).
 *  - From PULLBACK_START (0.56) -> 1.0, one continuous camera move pulls back and tilts upward
 *    (house shrinks 1 -> 0.45, horizon drops, fire/smoke stay attached to the house), thick rising
 *    smoke fills the frame, Frame 8 lines appear blurry -> sharp then fade out into Frame 9's
 *    pale frosted-glass grey (#e1e2e4).
 *  - Reduced motion: 4 static stills (house, lighter, burning house, smoke) with a Continue button.
 */
export function BurningHouseAct({ reducedMotion, onProgress }: BurningHouseActProps) {
  const wrapRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const houseSvgRef = useRef<SVGSVGElement | null>(null);
  const skyRef = useRef<HTMLDivElement | null>(null);

  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const whisperRef = useRef<HTMLDivElement | null>(null);
  const standCueRef = useRef<HTMLParagraphElement | null>(null);
  const houseGroupRef = useRef<HTMLDivElement | null>(null);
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

  const phaseRef = useRef<IgnitionPhase>("idle");
  const holdingRef = useRef(false);
  const holdProgressRef = useRef(0);
  const ignitedRef = useRef(false);
  const manualSourceRef = useRef<"none" | "hold" | "tap" | "scroll">("none");
  const ignitedAtMsRef = useRef<number | null>(null);
  const autoReadyAtMsRef = useRef<number | null>(null);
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

      const decision = resolveReleaseTransition({
        holdProgress: holdProgressRef.current,
        ignited: ignitedRef.current
      });
      if (decision.shouldIgnite) {
        igniteNow(performance.now(), "hold");
        return;
      }

      if (allowTapAuto && elapsed < TAP_MAX_DURATION_MS && moved < 14) {
        phaseRef.current = "auto";
        return;
      }

      phaseRef.current = "returning";
    },
    [igniteNow]
  );

  // Main animation loop: lighter physics, pure deriveActState reset, continuous pullback & smoke canvas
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

    currentLighterPosRef.current = { x: w * 0.5, y: h - 104 };

    const getStickyRect = () =>
      skyRef.current?.getBoundingClientRect() ?? { left: 0, top: 0, width: w, height: h };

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

    // Particle caps stay strictly at 50 on phones and 120 on desktop (never increased)
    const getMaxParticles = () => {
      const base = isPhone ? 50 : 120;
      const halfMul = perfState.stage === "halved" ? 0.5 : 1;
      return Math.max(1, Math.round(base * halfMul));
    };

    const spawn = (kind: FirePuff["kind"], x: number, y: number, spread: number, scaleFactor: number) => {
      if (puffs.length >= getMaxParticles()) return;
      const sf = Math.max(0.55, scaleFactor);
      if (kind === "flame") {
        puffs.push({
          x: x + (Math.random() - 0.5) * spread * sf,
          y: y + (Math.random() - 0.5) * 24 * sf,
          vx: (Math.random() - 0.5) * 1.1,
          vy: -(2.1 + Math.random() * 3.4) * sf,
          r: (18 + Math.random() * 34) * sf,
          life: 0,
          maxLife: 28 + Math.random() * 26,
          kind
        });
      } else if (kind === "smoke") {
        puffs.push({
          x: x + (Math.random() - 0.5) * Math.max(36, spread) * sf,
          y,
          vx: (Math.random() - 0.35) * 0.6,
          vy: -(0.9 + Math.random() * 1.5),
          r: (22 + Math.random() * 44) * sf,
          life: 0,
          maxLife: 62 + Math.random() * 42,
          kind
        });
      } else if (kind === "plume") {
        puffs.push({
          x: x + (Math.random() - 0.5) * w * 0.9,
          y: y + (Math.random() - 0.5) * h * 0.28,
          vx: (Math.random() - 0.5) * 1.4,
          vy: -(0.85 + Math.random() * 1.8),
          r: 86 + Math.random() * 150,
          life: 0,
          maxLife: 88 + Math.random() * 42,
          kind
        });
      } else {
        puffs.push({
          x: x + (Math.random() - 0.5) * spread * sf,
          y,
          vx: (Math.random() - 0.5) * 1.8,
          vy: -(2.5 + Math.random() * 3.2),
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
      if (phaseRef.current === "idle") phaseRef.current = "following";
    };

    const onGlobalPointerUp = () => {
      if (holdingRef.current) endHold(undefined, undefined, false);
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

        if (marqueeTrackRef.current) {
          const mShift = clamp((vh - r.top) / (vh * 2.2));
          marqueeTrackRef.current.style.transform = `translate3d(${(-mShift * 26).toFixed(2)}%, 0, 0)`;
        }

        // 1) Words FAP / SIN / KTM sink visibly (z-index 7 above house) then fade cleanly
        const sinkP = clamp(p / 0.28);
        const sinkEase = sinkP * sinkP;
        wordRefs.current.forEach((el, i) => {
          if (!el) return;
          const dropPx = sinkEase * (96 + i * 18);
          const fade = 1 - clamp((p - 0.22) / 0.08);
          el.style.transform = `translate3d(0, ${dropPx.toFixed(1)}px, 0)`;
          el.style.opacity = fade.toFixed(3);
        });

        // 2) Derive pure scene state (with hysteresis reset below IGNITE_START - 0.02)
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
            if (holdProgressRef.current >= 1 && autoReadyAtMsRef.current === null) {
              autoReadyAtMsRef.current = nowMs;
              phaseRef.current = "ready";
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

        // Quiet callout trio fades in cleanly after FAP/SIN/KTM exit
        if (whisperRef.current) {
          const wIn = clamp((p - 0.27) / 0.08);
          const wOut = derived.ignited ? 0 : 1 - clamp((p - 0.46) / 0.06);
          whisperRef.current.style.opacity = (wIn * wOut * (holdingRef.current ? 0.3 : 1)).toFixed(3);
          whisperRef.current.style.transform = `translate3d(0, ${((1 - wIn) * 14).toFixed(1)}px, 0)`;
        }

        // 3) Lighter positioning
        const idlePos: Point2D = { x: w * 0.5, y: h - 104 };
        const roofPos = getRoofAnchor();
        const target = computeLighterTarget({
          idlePos,
          pointerPos: derived.shouldReset ? null : pointerPosRef.current,
          roofPos,
          holdProgress: derived.holdProgress,
          phase: derived.ignited ? "ignited" : phaseRef.current
        });
        const lerpRate =
          holdingRef.current || phaseRef.current === "auto"
            ? 0.22
            : phaseRef.current === "returning"
              ? RETURN_LERP
              : FOLLOW_LERP;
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

        // 4) Fire growth & window blowout cross-fade
        const fireGrowth = computeFireGrowth(derived.fireIntensity * FIRE_GROW_DURATION_MS, FIRE_GROW_DURATION_MS);
        const wSoft = clamp((p - 0.1) / 0.14);
        if (winGlowRef.current) winGlowRef.current.style.opacity = wSoft.toFixed(3);
        if (winBlowRef.current) winBlowRef.current.style.opacity = (derived.ignited ? fireGrowth.windowBlow : 0).toFixed(3);
        if (plateWinLitRef.current) {
          const litOp = derived.ignited ? Math.max(0, 1 - fireGrowth.windowBlow * 0.9) : Math.max(0.28, wSoft);
          plateWinLitRef.current.style.opacity = litOp.toFixed(3);
        }
        if (plateWinBlowRef.current) {
          plateWinBlowRef.current.style.opacity = (derived.ignited ? fireGrowth.windowBlow : 0).toFixed(3);
        }
        if (plateLanternRef.current) {
          plateLanternRef.current.style.opacity = (derived.ignited ? Math.max(0.35, 1 - fireGrowth.roofSpread * 0.55) : 1).toFixed(3);
        }

        if (grassFireRef.current) {
          const gOp = derived.ignited ? fireGrowth.groundCreep * (1 - clamp((p - 0.8) / 0.14)) * 0.9 : 0;
          grassFireRef.current.style.opacity = gOp.toFixed(3);
          grassFireRef.current.style.transform = `scaleX(${(0.15 + fireGrowth.groundCreep * 0.85).toFixed(3)})`;
        }

        if (standCueRef.current) {
          const cueOp = derived.afterFireVisible ? clamp(derived.fireIntensity / 0.12) : 0;
          standCueRef.current.style.opacity = cueOp.toFixed(3);
        }

        // 5) One continuous pull-back & upward-tilt camera move (pure function of progress)
        const cam = derived.ignited ? computePullbackCamera(p) : computePullbackCamera(0);
        const parShift = (p - 0.35) * 42;
        if (plateSkyRef.current) {
          plateSkyRef.current.style.transform = `translate3d(0, ${(parShift * 0.08 + cam.tiltPct * 0.35).toFixed(1)}px, 0)`;
        }
        if (plateTreelineRef.current) {
          plateTreelineRef.current.style.transform = `translate3d(0, ${(parShift * 0.22 + cam.translateY * 1.1).toFixed(1)}%, 0)`;
        }
        if (plateFieldRef.current) {
          plateFieldRef.current.style.transform = `translate3d(0, ${(parShift * 0.45 + cam.translateY * 1.4).toFixed(1)}%, 0)`;
        }
        if (plateFenceRef.current) {
          plateFenceRef.current.style.transform = `translate3d(0, ${(parShift * 0.58).toFixed(1)}px, 0)`;
        }
        if (plateTreeRef.current) {
          plateTreeRef.current.style.transform = `translate3d(0, ${(parShift * 0.65).toFixed(1)}px, 0)`;
        }
        if (plateHouseRef.current) {
          plateHouseRef.current.style.transform = `translate3d(0, ${cam.translateY.toFixed(2)}%, 0) scale(${cam.scale.toFixed(3)})`;
        }
        if (houseGroupRef.current) {
          houseGroupRef.current.style.transform = `translate3d(0, ${cam.translateY.toFixed(2)}%, 0) scale(${cam.scale.toFixed(3)})`;
        }

        // Frame 8 sequential lines over rising smoke (blurry -> sharp, then fade out into pale grey)
        if (frame8WrapRef.current) {
          const anyVisible = derived.ignited && cam.textOpacity.some((o) => o > 0.01);
          frame8WrapRef.current.style.opacity = anyVisible ? "1" : "0";
          frame8LineRefs.current.forEach((el, i) => {
            if (!el) return;
            const op = derived.ignited ? cam.textOpacity[i] ?? 0 : 0;
            const blurPx = (1 - Math.min(1, op * 1.15)) * 6;
            el.style.opacity = op.toFixed(3);
            el.style.transform = `translate3d(0, ${((1 - op) * 14).toFixed(1)}px, 0)`;
            el.style.filter = op > 0.98 ? "none" : `blur(${blurPx.toFixed(1)}px)`;
          });
        }

        // Slow monotonic fade through grey to Frame 9's pale #e1e2e4 backdrop
        if (skyRef.current) {
          const L = derived.ignited ? cam.skyLum : 5;
          skyRef.current.style.backgroundColor = `rgb(${L}, ${L}, ${Math.min(255, L + 2)})`;
        }
        if (fogVeilRef.current) {
          fogVeilRef.current.style.opacity = (derived.ignited ? cam.fadeToGrey : 0).toFixed(3);
        }

        // 6) Fire & rising smoke attached to the shrinking house (no edge fire!)
        if (ctx && canvas) {
          ctx.clearRect(0, 0, w, h);
          if (!derived.ignited || (derived.fireIntensity <= 0 && derived.smokeIntensity <= 0)) {
            puffs.length = 0;
          } else {
            const canvasRect = canvas.getBoundingClientRect();
            const profile = getActiveProfile();
            const sRect = getStickyRect();
            const baseRoof = !platesFailed
              ? projectAnchor(profile.roofIgnition, profile, sRect.width, sRect.height)
              : { x: w * 0.42, y: h * 0.48 };
            const baseChimney = !platesFailed
              ? projectAnchor(profile.chimneyTop, profile, sRect.width, sRect.height)
              : { x: w * 0.45, y: h * 0.44 };

            // Keep fire & smoke attached to the scaled/translated house layer (transformOrigin: 44% 72%)
            const ox = sRect.width * 0.44;
            const oy = sRect.height * 0.72;
            const tyPx = (cam.translateY / 100) * sRect.height;
            const attach = (pt: Point2D): Point2D => ({
              x: ox + (pt.x - ox) * cam.scale,
              y: oy + (pt.y - oy) * cam.scale + tyPx
            });

            const roofPt = attach(baseRoof);
            const chimPt = attach(baseChimney);
            const houseScale = cam.scale;
            const svgRect = houseSvgRef.current?.getBoundingClientRect();
            const roofWidth = (platesFailed ? (svgRect ? svgRect.width : 420) : Math.min(w * 0.42, 440)) * (0.18 + fireGrowth.roofSpread * 0.65);

            // Fade flames gradually as smoke covers the frame
            const flameGate = Math.max(0.12, 1 - cam.fadeToGrey * 0.85);
            const flameCount = Math.max(1, Math.ceil(fireGrowth.roofSpread * 3 * flameGate));
            for (let k = 0; k < flameCount; k++) {
              spawn("flame", roofPt.x, roofPt.y + 8 * houseScale, roofWidth, (0.72 + fireGrowth.roofSpread * 0.55) * Math.max(0.55, houseScale));
            }
            if (Math.random() < 0.42 * flameGate) {
              spawn("ember", roofPt.x, roofPt.y - 6 * houseScale, roofWidth, Math.max(0.6, houseScale));
            }
            if (derived.smokeIntensity > 0.05) {
              const sCount = Math.max(1, Math.ceil(derived.smokeIntensity * (isPhone ? 2 : 3)));
              for (let k = 0; k < sCount; k++) {
                spawn("smoke", chimPt.x, chimPt.y, roofWidth * 0.8, 0.8 + cam.smokeCoverage * 0.9);
              }
            }
            if (cam.smokeCoverage > 0.18 && Math.random() < 0.45 + cam.smokeCoverage * 0.45) {
              spawn("plume", w * 0.5, h * (0.58 - cam.smokeCoverage * 0.2), 0, 1);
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
              if (pf.kind === "flame") {
                const rad = pf.r * (1 - t * 0.42);
                const alpha = (1 - t) * 0.46 * derived.fireIntensity * flameGate;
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
                const alpha = (1 - t) * (0.2 + cam.smokeCoverage * 0.26) * derived.smokeIntensity;
                const g = ctx.createRadialGradient(pf.x, pf.y, 0, pf.x, pf.y, rad);
                g.addColorStop(0, `rgba(196,198,202,${alpha.toFixed(3)})`);
                g.addColorStop(1, "rgba(120,122,128,0)");
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(pf.x, pf.y, rad, 0, Math.PI * 2);
                ctx.fill();
              } else if (pf.kind === "plume") {
                const rad = pf.r * (1 + t * 0.7);
                const alpha = Math.sin(t * Math.PI) * (0.22 + cam.smokeCoverage * 0.26);
                const g = ctx.createRadialGradient(pf.x, pf.y, 0, pf.x, pf.y, rad);
                g.addColorStop(0, `rgba(204,206,210,${alpha.toFixed(3)})`);
                g.addColorStop(1, "rgba(140,142,148,0)");
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(pf.x, pf.y, rad, 0, Math.PI * 2);
                ctx.fill();
              } else {
                ctx.fillStyle = `rgba(255,255,255,${((1 - t) * 0.85 * derived.fireIntensity * flameGate).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            void canvasRect;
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

  // Reduced-motion (or perf-guard fallback): 4 static stills (house, lighter, burning house, smoke) + Continue
  if (isStatic) {
    return (
      <section id="frame-7" className="bh-act bh-reduced" aria-label="SvS ignition story">
        <div id="frame-8" className="bh-mid-anchor" aria-hidden="true" />
        <div className="bh-reduced-card">
          <p className="bh-reduced-kicker">{SERVER_STORY_COPY.frame7.reducedTitle}</p>
          <div className="bh-stills-grid">
            <figure className="bh-still">
              <img src="/story/house/house-body.webp" alt="" width={2400} height={1200} />
              <figcaption>{SERVER_STORY_COPY.frame7.callouts.left}</figcaption>
            </figure>
            <figure className="bh-still bh-still-lighter">
              <svg viewBox="0 0 90 140" width="52" height="80" aria-hidden="true">
                <path d="M45,8 C55,28 56,42 45,54 C34,42 35,28 45,8 Z" fill="#f3f3f0" />
                <rect x="28" y="60" width="34" height="68" rx="4" fill="#18191d" stroke="rgba(236,234,228,.4)" strokeWidth="1.5" />
              </svg>
              <figcaption>{SERVER_STORY_COPY.frame7.holdLabel}</figcaption>
            </figure>
            <figure className="bh-still">
              <img src="/story/house/windows-blowout.webp" alt="" width={2400} height={1200} />
              <figcaption>{SERVER_STORY_COPY.frame7.afterFire}</figcaption>
            </figure>
            <figure className="bh-still bh-still-smoke">
              <div className="bh-still-smoke-copy">
                {SERVER_STORY_COPY.frame8.lines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </figure>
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

        {/* Sinking words above house (z-index 7) */}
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
                  <path d="M98,278 L96,170 L80,126 M96,170 L114,132 M90,152 L58,128 M104,158 L134,138" strokeWidth="4" />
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
                </g>
                <g ref={winBlowRef} className="bh-win-blow">
                  <rect x="228" y="122" width="32" height="36" fill="#ffffff" />
                  <rect x="194" y="204" width="52" height="44" fill="#ffffff" />
                  <rect x="336" y="206" width="36" height="38" fill="#ffffff" />
                </g>
              </svg>
            </div>
          </>
        )}

        <div ref={grassFireRef} className="bh-grass-fire" aria-hidden="true" />
        <canvas ref={canvasRef} className="bh-fire-canvas" aria-hidden="true" />

        <div ref={whisperRef} className="bh-whispers">
          <span className="bh-callout c0">{SERVER_STORY_COPY.frame7.callouts.left}</span>
          <span className="bh-callout c1">{SERVER_STORY_COPY.frame7.callouts.center}</span>
          <span className="bh-callout c2">{SERVER_STORY_COPY.frame7.callouts.right}</span>
        </div>

        <p ref={standCueRef} className="bh-stand-cue">
          {SERVER_STORY_COPY.frame7.afterFire}
        </p>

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

        {/* Frame 8 sequential lines over rising smoke (blurry -> sharp, then fade into pale grey) */}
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

        {/* Continuous slow fade through grey to Frame 9's pale #e1e2e4 backdrop */}
        <div ref={fogVeilRef} className="bh-fog-cut" aria-hidden="true" />
      </div>
    </section>
  );
}
