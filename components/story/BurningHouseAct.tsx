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
  computeFrame7Layout,
  computeLighterLabelRect,
  computeSvSMarqueeOpacity,
  projectAnchor
} from "@/lib/story/layout";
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
  w: number;
  h: number;
  rot: number;
  vRot: number;
  life: number;
  maxLife: number;
  spriteIdx: number;
  kind: "flame" | "smoke" | "ember" | "plume";
}

interface BurningHouseActProps {
  reducedMotion: boolean;
  onProgress?: (p: number) => void;
}

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Seamless pinned 420svh act bridging Frames 7 -> 8 -> 9:
 *  - Uses pre-rendered flame sprite sheet (additive blending, tall flickering tongues)
 *    and 3 irregular noise-textured smoke plume sprites, with film grain over them.
 *  - SvS marquee band fades out as soon as ignition starts (0 by progress 0.5) and stays hidden.
 *  - Words (FAP/SIN/KTM), callouts, after-fire caption, and horizontal "Hold the flame" label
 *    are positioned dynamically from data/story-house.json anchors via lib/story/layout.ts.
 *  - Scroll-back reset below IGNITE_START - 0.02 (0.32) fully resets everything.
 *  - Continuous pullback & upward-tilt camera move from PULLBACK_START (0.56) -> 1.0.
 */
export function BurningHouseAct({ reducedMotion, onProgress }: BurningHouseActProps) {
  const wrapRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const houseSvgRef = useRef<SVGSVGElement | null>(null);
  const skyRef = useRef<HTMLDivElement | null>(null);

  const marqueeRef = useRef<HTMLDivElement | null>(null);
  const marqueeTrackRef = useRef<HTMLDivElement | null>(null);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const calloutRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const whisperRef = useRef<HTMLDivElement | null>(null);
  const standCueRef = useRef<HTMLParagraphElement | null>(null);
  const houseGroupRef = useRef<HTMLDivElement | null>(null);
  const winGlowRef = useRef<SVGGElement | null>(null);
  const winBlowRef = useRef<SVGGElement | null>(null);
  const lighterRef = useRef<HTMLButtonElement | null>(null);
  const lighterLabelRef = useRef<HTMLDivElement | null>(null);
  const ridgeGlowRef = useRef<HTMLDivElement | null>(null);
  const frame8WrapRef = useRef<HTMLDivElement | null>(null);
  const frame8LineRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const fogVeilRef = useRef<HTMLDivElement | null>(null);
  const grassFireRef = useRef<HTMLDivElement | null>(null);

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

  // Main animation loop: sprite-based fire/smoke, anchor-driven text placement, pullback & reset
  useEffect(() => {
    if (isStatic) return;
    const wrapEl = wrapRef.current;
    if (!wrapEl) return;
    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext("2d") : null;
    const puffs: FirePuff[] = [];

    // Preload flame sprite sheet + 3 irregular smoke plume sprites
    const fireSheet = new Image();
    fireSheet.decoding = "async";
    fireSheet.src = "/story/fire-sheet.webp";

    const smokeImgs = [1, 2, 3].map((n) => {
      const img = new Image();
      img.decoding = "async";
      img.src = `/story/smoke-${n}.webp`;
      return img;
    });

    let w = window.innerWidth;
    let h = window.innerHeight;
    let isPhone = w < 768;
    let renderScale = isPhone ? 0.35 : 1; // 0.35x canvas buffer on phones; DPR capped at 1
    let rafId = 0;
    let prevMs = performance.now();
    let lastDrawMs = 0;
    let perfState: PerfGuardState = createPerfGuardState();
    let canvasAllocated = false;

    const getStickyRect = () =>
      skyRef.current?.getBoundingClientRect() ?? { left: 0, top: 0, width: w, height: h };

    const getActiveProfile = (): HouseProfileAnchors =>
      w < 768 ? storyHouseData.mobile : storyHouseData.desktop;

    let layout = computeFrame7Layout(getActiveProfile(), w, h);

    const applyAnchorTextLayout = () => {
      const sRect = getStickyRect();
      layout = computeFrame7Layout(getActiveProfile(), sRect.width, sRect.height);

      wordRefs.current.forEach((el, i) => {
        if (!el) return;
        const r = layout.wordStartRects[i];
        if (!r) return;
        el.style.left = `${r.x}px`;
        el.style.top = `${r.y}px`;
      });

      const cRects = [layout.callouts.left, layout.callouts.center, layout.callouts.right];
      calloutRefs.current.forEach((el, i) => {
        if (!el) return;
        const r = cRects[i];
        if (!r) return;
        el.style.left = `${r.x}px`;
        el.style.top = `${r.y}px`;
        el.style.width = `${r.w}px`;
      });

      if (standCueRef.current) {
        standCueRef.current.style.left = `${layout.afterFire.x}px`;
        standCueRef.current.style.top = `${layout.afterFire.y}px`;
        standCueRef.current.style.width = `${layout.afterFire.w}px`;
      }
    };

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
      applyAnchorTextLayout();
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
    applyAnchorTextLayout();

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
      return { x: sRect.width * 0.44, y: sRect.height * 0.52 };
    };

    // Strict particle caps: 50 on phones, 120 on desktop (never increased)
    const getMaxParticles = () => {
      const base = isPhone ? 50 : 120;
      const halfMul = perfState.stage === "halved" ? 0.5 : 1;
      return Math.max(1, Math.round(base * halfMul));
    };

    const spawn = (kind: FirePuff["kind"], x: number, y: number, spread: number, heightBase: number) => {
      if (puffs.length >= getMaxParticles()) return;
      if (kind === "flame") {
        // Tall, narrow flickering teardrop flame tongue
        const fh = heightBase * (0.72 + Math.random() * 0.68);
        const fw = fh * (0.28 + Math.random() * 0.16);
        puffs.push({
          x: x + (Math.random() - 0.5) * spread,
          y: y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 0.45,
          vy: -(1.4 + Math.random() * 1.9),
          w: fw,
          h: fh,
          rot: (Math.random() - 0.5) * 0.18,
          vRot: (Math.random() - 0.5) * 0.008,
          life: 0,
          maxLife: 20 + Math.random() * 20,
          spriteIdx: Math.floor(Math.random() * 4),
          kind
        });
      } else if (kind === "smoke") {
        // Elongated, irregular turbulent smoke plume drifting with wind
        const sh = heightBase * (0.85 + Math.random() * 0.65);
        const sw = sh * (0.72 + Math.random() * 0.25);
        puffs.push({
          x: x + (Math.random() - 0.5) * Math.max(24, spread * 0.85),
          y: y - Math.random() * 18,
          vx: 0.45 + Math.random() * 0.85,
          vy: -(1.05 + Math.random() * 1.45),
          w: sw,
          h: sh,
          rot: (Math.random() - 0.5) * 0.9,
          vRot: (Math.random() - 0.5) * 0.012,
          life: 0,
          maxLife: 68 + Math.random() * 48,
          spriteIdx: Math.floor(Math.random() * 3),
          kind
        });
      } else if (kind === "plume") {
        // Broad rolling smoke sheet filling sky during pullback into Frame 9
        const sh = 190 + Math.random() * 210;
        const sw = sh * (1.1 + Math.random() * 0.45);
        puffs.push({
          x: x + (Math.random() - 0.5) * w * 1.05,
          y: y + (Math.random() - 0.5) * h * 0.34,
          vx: (Math.random() - 0.35) * 1.1,
          vy: -(0.75 + Math.random() * 1.3),
          w: sw,
          h: sh,
          rot: (Math.random() - 0.5) * 1.6,
          vRot: (Math.random() - 0.5) * 0.006,
          life: 0,
          maxLife: 92 + Math.random() * 46,
          spriteIdx: Math.floor(Math.random() * 3),
          kind
        });
      } else {
        puffs.push({
          x: x + (Math.random() - 0.5) * spread,
          y,
          vx: 0.35 + (Math.random() - 0.5) * 1.6,
          vy: -(2.6 + Math.random() * 3.1),
          w: 1.4 + Math.random() * 2.0,
          h: 1.4 + Math.random() * 2.0,
          rot: 0,
          vRot: 0,
          life: 0,
          maxLife: 42 + Math.random() * 34,
          spriteIdx: 0,
          kind
        });
      }
    };

    const onResize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      if (visibleRef.current) allocateCanvas();
      else applyAnchorTextLayout();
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

        // 1) Words FAP / SIN / KTM fall cleanly within open sky above & left of roof
        const sinkP = clamp(p / 0.25);
        const sinkEase = sinkP * sinkP;
        wordRefs.current.forEach((el, i) => {
          if (!el) return;
          const dropPx = sinkEase * (layout.wordDropsPx[i] ?? 26);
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

        // Fade SvS marquee band out as soon as ignition starts (0 by p=0.5, hidden in F8/F9)
        if (marqueeRef.current) {
          marqueeRef.current.style.opacity = computeSvSMarqueeOpacity(p, derived.ignited).toFixed(3);
        }

        // Quiet callouts (strictly anchored in open sky)
        if (whisperRef.current) {
          const wIn = clamp((p - 0.25) / 0.06);
          const wOut = derived.ignited ? 0 : 1 - clamp((p - 0.45) / 0.05);
          whisperRef.current.style.opacity = (wIn * wOut * (holdingRef.current ? 0.3 : 1)).toFixed(3);
          whisperRef.current.style.transform = `translate3d(0, ${((1 - wIn) * 10).toFixed(1)}px, 0)`;
        }

        // 3) Lighter positioning + separate horizontal non-overlapping label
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

        const finalLighterOp = derived.ignited ? 0 : derived.lighterVisible ? target.opacity : 0;
        if (lighterRef.current) {
          lighterRef.current.style.left = `${nextPos.x.toFixed(1)}px`;
          lighterRef.current.style.top = `${nextPos.y.toFixed(1)}px`;
          lighterRef.current.style.transform = `translate3d(-50%, -48%, 0) rotate(${currentTiltRef.current.toFixed(2)}deg)`;
          lighterRef.current.style.opacity = finalLighterOp.toFixed(3);
          lighterRef.current.style.pointerEvents = derived.ignited || !derived.lighterVisible ? "none" : "auto";
        }
        setLabelText(target.label);

        if (lighterLabelRef.current) {
          const sRect = getStickyRect();
          const lRect = computeLighterLabelRect(
            nextPos,
            layout.windowRects,
            sRect.width,
            target.label === "release" ? 142 : 132,
            26
          );
          lighterLabelRef.current.style.left = `${lRect.x}px`;
          lighterLabelRef.current.style.top = `${lRect.y}px`;
          lighterLabelRef.current.style.opacity =
            !derived.ignited && derived.lighterVisible && target.label !== "none" ? "1" : "0";
        }

        // 4) Fire growth, window blowout, roof ridge glow, and grass light spill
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

        // After-fire line in clear sky right of house
        if (standCueRef.current) {
          const cueOp = derived.afterFireVisible ? clamp(derived.fireIntensity / 0.1) : 0;
          standCueRef.current.style.opacity = cueOp.toFixed(3);
        }

        // 5) One continuous pull-back & upward-tilt camera move
        const cam = derived.ignited ? computePullbackCamera(p) : computePullbackCamera(0);
        const parShift = (p - 0.35) * 34;
        if (plateSkyRef.current) {
          plateSkyRef.current.style.transform = `translate3d(0, ${(parShift * 0.08 + cam.tiltPct * 0.35).toFixed(1)}px, 0)`;
        }
        if (plateTreelineRef.current) {
          plateTreelineRef.current.style.transform = `translate3d(0, ${(parShift * 0.2 + cam.translateY * 1.1).toFixed(1)}%, 0)`;
        }
        if (plateFieldRef.current) {
          plateFieldRef.current.style.transform = `translate3d(0, ${(parShift * 0.4 + cam.translateY * 1.4).toFixed(1)}%, 0)`;
        }
        if (plateFenceRef.current) {
          plateFenceRef.current.style.transform = `translate3d(0, ${(parShift * 0.52).toFixed(1)}px, 0)`;
        }
        if (plateTreeRef.current) {
          plateTreeRef.current.style.transform = `translate3d(0, ${(parShift * 0.58).toFixed(1)}px, 0)`;
        }
        if (plateHouseRef.current) {
          plateHouseRef.current.style.transform = `translate3d(0, ${cam.translateY.toFixed(2)}%, 0) scale(${cam.scale.toFixed(3)})`;
        }
        if (houseGroupRef.current) {
          houseGroupRef.current.style.transform = `translate3d(0, ${cam.translateY.toFixed(2)}%, 0) scale(${cam.scale.toFixed(3)})`;
        }

        // Attach roof ridge glow & grass fire light spill to house anchors
        const sRect = getStickyRect();
        const profile = getActiveProfile();
        const baseRoof = !platesFailed
          ? projectAnchor(profile.roofIgnition, profile, sRect.width, sRect.height)
          : { x: w * 0.42, y: h * 0.48 };
        const baseChimney = !platesFailed
          ? projectAnchor(profile.chimneyTop, profile, sRect.width, sRect.height)
          : { x: w * 0.45, y: h * 0.44 };

        const ox = sRect.width * 0.44;
        const oy = sRect.height * 0.72;
        const tyPx = (cam.translateY / 100) * sRect.height;
        const attach = (pt: Point2D): Point2D => ({
          x: ox + (pt.x - ox) * cam.scale,
          y: oy + (pt.y - oy) * cam.scale + tyPx
        });
        const roofPt = attach(baseRoof);
        const chimPt = attach(baseChimney);
        const houseHeightPx = Math.max(120, layout.houseRect.h * cam.scale);

        if (ridgeGlowRef.current) {
          const glowOp = derived.ignited ? Math.min(0.85, fireGrowth.roofSpread * 0.9) * (1 - cam.fadeToGrey * 0.85) : 0;
          ridgeGlowRef.current.style.left = `${roofPt.x.toFixed(1)}px`;
          ridgeGlowRef.current.style.top = `${roofPt.y.toFixed(1)}px`;
          ridgeGlowRef.current.style.width = `${(Math.max(120, layout.wingRect.w * 2.1) * cam.scale).toFixed(1)}px`;
          ridgeGlowRef.current.style.height = `${(houseHeightPx * 0.95).toFixed(1)}px`;
          ridgeGlowRef.current.style.opacity = glowOp.toFixed(3);
        }

        if (grassFireRef.current) {
          const gOp = derived.ignited
            ? (0.28 + fireGrowth.groundCreep * 0.72) * (1 - cam.fadeToGrey * 0.9)
            : 0;
          const houseBottomY = oy + (layout.houseRect.y + layout.houseRect.h - oy) * cam.scale + tyPx;
          grassFireRef.current.style.left = `${(layout.houseRect.x * 0.85).toFixed(1)}px`;
          grassFireRef.current.style.top = `${(houseBottomY - 10).toFixed(1)}px`;
          grassFireRef.current.style.width = `${Math.max(220, layout.houseRect.w * 1.35 * cam.scale).toFixed(1)}px`;
          grassFireRef.current.style.opacity = gOp.toFixed(3);
          grassFireRef.current.style.transform = `scaleX(${(0.35 + fireGrowth.groundCreep * 0.65).toFixed(3)})`;
        }

        // Frame 8 sequential lines (blurry -> sharp, then fade out into pale grey)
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

        // 6) Sprite-based tall additive flames + turbulent noise-textured smoke plumes
        if (ctx && canvas) {
          ctx.globalCompositeOperation = "source-over";
          ctx.clearRect(0, 0, w, h);
          if (!derived.ignited || (derived.fireIntensity <= 0 && derived.smokeIntensity <= 0)) {
            puffs.length = 0;
          } else {
            const wingSpread = Math.max(36, layout.wingRect.w * cam.scale * 0.72);
            // Flame height target: ~1/3 of full house height clearly visible at p ~ 0.5
            const targetFlameH = Math.max(72, houseHeightPx * (0.32 + fireGrowth.roofSpread * 0.16));
            const flameGate = Math.max(0.1, 1 - cam.fadeToGrey * 0.88);
            const smokeReady = smokeImgs.every((im) => im.complete && im.naturalWidth > 0);
            const fireReady = fireSheet.complete && fireSheet.naturalWidth > 0;

            // Spawn smoke plumes from chimney / ridge
            if (derived.smokeIntensity > 0.04) {
              const sSpawn = Math.max(1, Math.ceil(derived.smokeIntensity * (isPhone ? 1 : 2)));
              for (let k = 0; k < sSpawn; k++) {
                if (Math.random() < 0.72) {
                  spawn("smoke", chimPt.x - 10 * cam.scale, chimPt.y, wingSpread * 0.9, Math.max(90, houseHeightPx * (0.48 + cam.smokeCoverage * 0.45)));
                }
              }
            }
            if (cam.smokeCoverage > 0.15 && Math.random() < 0.35 + cam.smokeCoverage * 0.4) {
              spawn("plume", w * 0.5, h * (0.56 - cam.smokeCoverage * 0.18), 0, 1);
            }

            // Spawn tall narrow flickering flame particles rising beside chimney
            const fCount = Math.max(2, Math.ceil((0.6 + fireGrowth.roofSpread * 2.2) * (isPhone ? 1.5 : 2.2) * flameGate));
            for (let k = 0; k < fCount; k++) {
              spawn("flame", roofPt.x, roofPt.y + 10 * cam.scale, wingSpread, targetFlameH);
            }
            if (Math.random() < 0.35 * flameGate) {
              spawn("ember", roofPt.x, roofPt.y - 6 * cam.scale, wingSpread * 1.15, 2);
            }

            // Pass 1: Draw elongated turbulent smoke sprites behind flames (source-over)
            ctx.globalCompositeOperation = "source-over";
            for (let i = puffs.length - 1; i >= 0; i--) {
              const pf = puffs[i];
              if (pf.kind !== "smoke" && pf.kind !== "plume") continue;
              pf.life += 1;
              if (pf.life >= pf.maxLife) {
                puffs.splice(i, 1);
                continue;
              }
              const t = pf.life / pf.maxLife;
              pf.x += pf.vx + Math.sin(pf.life * 0.05 + i) * 0.45;
              pf.y += pf.vy;
              pf.rot += pf.vRot;

              const grow = pf.kind === "plume" ? 1 + t * 0.85 : 1 + t * 1.35;
              const dw = pf.w * grow;
              const dh = pf.h * grow;
              const alpha =
                pf.kind === "plume"
                  ? Math.sin(t * Math.PI) * (0.28 + cam.smokeCoverage * 0.34)
                  : Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5) * (1 - t) * (0.34 + cam.smokeCoverage * 0.28) * derived.smokeIntensity;

              if (smokeReady && alpha > 0.01) {
                const img = smokeImgs[pf.spriteIdx % 3];
                ctx.save();
                ctx.globalAlpha = Math.min(0.85, alpha);
                ctx.translate(pf.x, pf.y);
                ctx.rotate(pf.rot);
                ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
                ctx.restore();
              }
            }

            // Pass 2: Draw anchored hero flame tongues + flame particles with additive blending
            ctx.globalCompositeOperation = "lighter";
            if (fireReady && derived.fireIntensity > 0.04) {
              const fwCell = fireSheet.naturalWidth / 4;
              const fhCell = fireSheet.naturalHeight;
              const baseCount = isPhone ? 5 : 8;
              for (let b = 0; b < baseCount; b++) {
                const frac = b / (baseCount - 1);
                const bx = roofPt.x + (frac - 0.5) * wingSpread * 1.05;
                const by = roofPt.y + (Math.sin(b * 2.1) * 4 + 8) * cam.scale;
                const frame = Math.floor((nowMs * 0.01 + b * 1.7) % 4);
                const hVar = targetFlameH * (0.78 + 0.42 * Math.sin(nowMs * 0.013 + b * 2.4) ** 2) * (frac > 0.2 && frac < 0.85 ? 1.15 : 0.85);
                const wVar = hVar * 0.38;
                const tilt = Math.sin(nowMs * 0.008 + b * 1.3) * 0.09 + 0.06;
                ctx.save();
                ctx.globalAlpha = Math.min(1, (0.58 + derived.fireIntensity * 0.35) * flameGate);
                ctx.translate(bx, by);
                ctx.rotate(tilt);
                ctx.drawImage(
                  fireSheet,
                  frame * fwCell,
                  0,
                  fwCell,
                  fhCell,
                  -wVar * 0.5,
                  -hVar * 0.92,
                  wVar,
                  hVar
                );
                ctx.restore();
              }
            }

            for (let i = puffs.length - 1; i >= 0; i--) {
              const pf = puffs[i];
              if (pf.kind !== "flame" && pf.kind !== "ember") continue;
              pf.life += 1;
              if (pf.life >= pf.maxLife) {
                puffs.splice(i, 1);
                continue;
              }
              const t = pf.life / pf.maxLife;
              pf.x += pf.vx + Math.sin(pf.life * 0.14 + i) * 0.4;
              pf.y += pf.vy;
              pf.rot += pf.vRot;

              if (pf.kind === "flame") {
                const alpha = (1 - t) * 0.68 * derived.fireIntensity * flameGate;
                if (fireReady && alpha > 0.01) {
                  const fwCell = fireSheet.naturalWidth / 4;
                  const fhCell = fireSheet.naturalHeight;
                  const frame = Math.floor((pf.life * 0.35 + pf.spriteIdx) % 4);
                  const dw = pf.w * (1 - t * 0.25);
                  const dh = pf.h * (0.95 + t * 0.35);
                  ctx.save();
                  ctx.globalAlpha = alpha;
                  ctx.translate(pf.x, pf.y);
                  ctx.rotate(pf.rot);
                  ctx.drawImage(
                    fireSheet,
                    frame * fwCell,
                    0,
                    fwCell,
                    fhCell,
                    -dw * 0.5,
                    -dh * 0.85,
                    dw,
                    dh
                  );
                  ctx.restore();
                }
              } else {
                ctx.globalAlpha = (1 - t) * 0.9 * derived.fireIntensity * flameGate;
                ctx.fillStyle = "#ffffff";
                ctx.beginPath();
                ctx.arc(pf.x, pf.y, pf.w, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = "source-over";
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
              <img src="/story/house/house-body.webp" alt="" width={2400} height={1200} loading="lazy" decoding="async" />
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
              <img src="/story/house/windows-blowout.webp" alt="" width={2400} height={1200} loading="lazy" decoding="async" />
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
        <div ref={marqueeRef} className="nf-marquee bh-marquee" aria-hidden="true">
          <div ref={marqueeTrackRef} className="nf-marquee-track">
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
          </div>
        </div>

        {/* Sinking words strictly anchored in open sky above & left of the house */}
        <div className="bh-sinking-words" aria-hidden="true">
          {["FAP", "SIN", "KTM"].map((word, i) => (
            <span
              key={word}
              ref={(el) => {
                wordRefs.current[i] = el;
              }}
              className="bh-sink-word"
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
                <rect x="350" y="138" width="28" height="44" fill="#070809" stroke="rgba(236,234,228,.16)" strokeWidth="1" />
                <polygon points="154,186 244,82 334,186" fill="#060708" stroke="rgba(236,234,228,.18)" strokeWidth="1.2" />
                <rect x="168" y="184" width="152" height="96" fill="#050607" stroke="rgba(236,234,228,.16)" strokeWidth="1.2" />
                <polygon points="320,188 320,164 418,164 438,188" fill="#070809" stroke="rgba(236,234,228,.16)" strokeWidth="1.2" />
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

        {/* Roof ridge glow + light spilling onto foreground grass */}
        <div ref={ridgeGlowRef} className="bh-ridge-glow" aria-hidden="true" />
        <div ref={grassFireRef} className="bh-grass-fire" aria-hidden="true" />

        {/* Pre-rendered flame sprite sheet + 3 irregular smoke plume sprites */}
        <canvas ref={canvasRef} className="bh-fire-canvas" aria-hidden="true" />

        {/* Static film grain overlaid ON TOP of flames and smoke */}
        <div className="bh-grain-over" aria-hidden="true" />

        {/* Anchor-positioned quiet callouts in clear sky */}
        <div ref={whisperRef} className="bh-whispers">
          {[
            SERVER_STORY_COPY.frame7.callouts.left,
            SERVER_STORY_COPY.frame7.callouts.center,
            SERVER_STORY_COPY.frame7.callouts.right
          ].map((txt, i) => (
            <span
              key={txt}
              ref={(el) => {
                calloutRefs.current[i] = el;
              }}
              className={`bh-callout c${i}`}
            >
              {txt}
            </span>
          ))}
        </div>

        {/* Anchor-positioned "Server versus server. We answer as one." in clear sky right of house */}
        <p ref={standCueRef} className="bh-stand-cue">
          {SERVER_STORY_COPY.frame7.afterFire}
        </p>

        {!ignitedUi && (
          <>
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
            </button>
            {/* Horizontal label kept separate from tilted lighter so it stays horizontal & clear of windows */}
            {labelUi !== "none" && (
              <div
                ref={lighterLabelRef}
                className={`bh-lighter-label ${labelUi === "release" ? "is-ready" : ""}`}
                aria-hidden="true"
              >
                {labelUi === "release"
                  ? SERVER_STORY_COPY.frame7.releaseLabel
                  : SERVER_STORY_COPY.frame7.holdLabel}
              </div>
            )}
          </>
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
