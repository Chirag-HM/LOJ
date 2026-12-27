"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SERVER_STORY_COPY } from "@/content/copy";
import { KEYS } from "@/lib/storage";
import {
  addSpawnedIcon,
  computeLoadPercent,
  computeOrbitPositions,
  CRACK_SHARDS,
  ICON_LIFETIME_MS,
  pruneExpiredIcons,
  scrollProgressToScene
} from "@/lib/story/calc";
import type { ServerStoryData, SpawnedIcon, StorySceneId } from "@/lib/story/types";

const LOADER_KEY = "loj-story-loader-seen";
const COMPLETED_KEY = KEYS.STORY_DONE;
const ACTIVE_ALLIANCE_KEY = "loj-story-active-alliance";
const RING_RADIUS = 30;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface StoryClientProps {
  data: ServerStoryData;
}

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  a: number;
  seed: number;
}

export function StoryClient({ data }: StoryClientProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [loaderOpen, setLoaderOpen] = useState(false);
  const [loadFlags, setLoadFlags] = useState({ dataReady: true, emblemReady: false, fontsReady: false });
  const [icons, setIcons] = useState<SpawnedIcon[]>([]);
  const [poppedCount, setPoppedCount] = useState(0);

  const [activeScene, setActiveScene] = useState<StorySceneId>("frame-2");
  const [bulletFired, setBulletFired] = useState(false);
  const [lighterLit, setLighterLit] = useState(false);
  const [selectedAlliance, setSelectedAlliance] = useState<string | null>(null);
  const [returningCompleted, setReturningCompleted] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const scrollPctRef = useRef(0);
  const eyeLeftRef = useRef<SVGGElement | null>(null);
  const eyeRightRef = useRef<SVGGElement | null>(null);

  const frame2Ref = useRef<HTMLElement | null>(null);
  const frame3Ref = useRef<HTMLElement | null>(null);
  const frame4Ref = useRef<HTMLElement | null>(null);
  const frame5Ref = useRef<HTMLElement | null>(null);
  const orbitRef = useRef<HTMLElement | null>(null);
  const frame6Ref = useRef<HTMLElement | null>(null);
  const frame7Ref = useRef<HTMLElement | null>(null);
  const frame8Ref = useRef<HTMLElement | null>(null);
  const frame9Ref = useRef<HTMLElement | null>(null);
  const frame10Ref = useRef<HTMLElement | null>(null);
  const shardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const orbitNodeRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const orbitSvgRef = useRef<SVGSVGElement | null>(null);
  const frame8LineRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const frame8LeftRef = useRef<HTMLDivElement | null>(null);
  const frame8RightRef = useRef<HTMLDivElement | null>(null);
  const frame9ItemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const marqueeTrackRef = useRef<HTMLDivElement | null>(null);
  const orbitLinkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const iconSeqRef = useRef(0);
  const loaderClosedRef = useRef(false);
  const lastSceneRef = useRef<StorySceneId>("frame-2");
  const bulletFiredRef = useRef(false);
  const lighterLitRef = useRef(false);
  const completedRef = useRef(false);

  const loadPercent = computeLoadPercent(loadFlags);

  const markCompleted = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setReturningCompleted(true);
    try {
      window.localStorage.setItem(COMPLETED_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }, []);

  const closeLoader = useCallback(() => {
    if (loaderClosedRef.current) return;
    loaderClosedRef.current = true;
    try {
      window.sessionStorage.setItem(LOADER_KEY, "1");
    } catch {
      // Ignore storage errors
    }
    setLoaderOpen(false);
    setIcons([]);
  }, []);

  const replayStory = useCallback(() => {
    try {
      window.localStorage.removeItem(COMPLETED_KEY);
      window.sessionStorage.removeItem(LOADER_KEY);
    } catch {
      // Ignore storage errors
    }
    loaderClosedRef.current = false;
    completedRef.current = false;
    bulletFiredRef.current = false;
    lighterLitRef.current = false;
    setReturningCompleted(false);
    setBulletFired(false);
    setLighterLit(false);
    setIcons([]);
    setPoppedCount(0);
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
    if (!reducedMotion) {
      setLoadFlags({ dataReady: true, emblemReady: true, fontsReady: false });
      setLoaderOpen(true);
      window.setTimeout(() => setLoadFlags({ dataReady: true, emblemReady: true, fontsReady: true }), 700);
      window.setTimeout(closeLoader, 1600);
    }
  }, [closeLoader, reducedMotion]);

  const spawnAt = useCallback(
    (x: number, y: number) => {
      if (reducedMotion || !loaderOpen) return;
      const nowMs = Date.now();
      iconSeqRef.current += 1;
      const id = iconSeqRef.current;
      setIcons((prev) => addSpawnedIcon(prev, { id, x, y, nowMs }));
      setPoppedCount((n) => n + 1);
      window.setTimeout(() => {
        setIcons((prev) => pruneExpiredIcons(prev, Date.now()));
      }, ICON_LIFETIME_MS + 40);
    },
    [loaderOpen, reducedMotion]
  );

  // Initial state: admin flag, reduced-motion, localStorage completion, sessionStorage loader, #orbit return
  useEffect(() => {
    try {
      setIsAdmin(new URLSearchParams(window.location.search).get("admin") === "1");
    } catch {
      setIsAdmin(false);
    }

    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const prefersReduced = Boolean(mq?.matches);
    setReducedMotion(prefersReduced);
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq?.addEventListener?.("change", onMq);

    try {
      const lastTag = window.sessionStorage.getItem(ACTIVE_ALLIANCE_KEY);
      if (lastTag) setSelectedAlliance(lastTag);
      if (window.localStorage.getItem(COMPLETED_KEY) === "1") {
        completedRef.current = true;
        setReturningCompleted(true);
      }
    } catch {
      // Ignore storage errors
    }

    if (window.location.hash === "#orbit") {
      loaderClosedRef.current = true;
      bulletFiredRef.current = true;
      setBulletFired(true);
      window.requestAnimationFrame(() => {
        orbitRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
      });
      return () => mq?.removeEventListener?.("change", onMq);
    }

    let seen = false;
    try {
      seen = window.sessionStorage.getItem(LOADER_KEY) === "1";
    } catch {
      seen = false;
    }

    if (prefersReduced || seen) {
      loaderClosedRef.current = true;
      return () => mq?.removeEventListener?.("change", onMq);
    }

    setLoaderOpen(true);
    const maxTimer = window.setTimeout(closeLoader, 3000);

    const img = new window.Image();
    img.onload = () => setLoadFlags((f) => ({ ...f, emblemReady: true }));
    img.onerror = () => setLoadFlags((f) => ({ ...f, emblemReady: true }));
    img.src = data.icons.emblem;

    const fontsP =
      typeof document !== "undefined" && "fonts" in document
        ? document.fonts.ready.then(() => setLoadFlags((f) => ({ ...f, fontsReady: true })))
        : Promise.resolve().then(() => setLoadFlags((f) => ({ ...f, fontsReady: true })));

    void fontsP;

    return () => {
      window.clearTimeout(maxTimer);
      mq?.removeEventListener?.("change", onMq);
    };
  }, [closeLoader, data.icons.emblem]);

  useEffect(() => {
    if (!loaderOpen || loadPercent < 100) return;
    const id = window.setTimeout(closeLoader, 280);
    return () => window.clearTimeout(id);
  }, [closeLoader, loaderOpen, loadPercent]);

  // 60 FPS direct DOM/CSS-variable scroll choreography (ZERO React re-renders per scroll frame!)
  useEffect(() => {
    if (reducedMotion) return;

    let rafId = 0;
    let ticking = false;

    const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

    const update = () => {
      ticking = false;
      if (document.hidden) return;
      const vh = window.innerHeight || 1;
      const vw = window.innerWidth || 1;
      const docMax = Math.max(1, document.documentElement.scrollHeight - vh);
      const scrollY = window.scrollY;
      const pAll = clamp(scrollY / docMax);
      scrollPctRef.current = pAll;

      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleX(${pAll.toFixed(4)})`;
      }

      // Active scene tracking (only calls setState when scene actually changes!)
      const midY = vh * 0.5;
      const frameEntries: Array<[StorySceneId, HTMLElement | null]> = [
        ["frame-2", frame2Ref.current],
        ["frame-3", frame3Ref.current],
        ["frame-4", frame4Ref.current],
        ["frame-5", frame5Ref.current],
        ["frame-5-1", orbitRef.current],
        ["frame-6", frame6Ref.current],
        ["frame-7", frame7Ref.current],
        ["frame-8", frame8Ref.current],
        ["frame-9", frame9Ref.current],
        ["frame-10", frame10Ref.current]
      ];
      let detected: StorySceneId = scrollProgressToScene(pAll);
      for (const [id, el] of frameEntries) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= midY && r.bottom >= midY) {
          detected = id;
          break;
        }
      }
      if (detected !== lastSceneRef.current) {
        lastSceneRef.current = detected;
        setActiveScene(detected);
      }

      // FRAME 2: Giant 248 zooms toward camera while headline drifts upward smoothly
      if (frame2Ref.current) {
        const r2 = frame2Ref.current.getBoundingClientRect();
        const p2 = clamp(-r2.top / vh);
        frame2Ref.current.style.setProperty("--p", p2.toFixed(4));
      }

      // FRAME 3: Fire diagonal bullet when frame enters view
      if (frame3Ref.current) {
        const r3 = frame3Ref.current.getBoundingClientRect();
        const p3 = clamp((vh - r3.top) / (vh * 1.4));
        frame3Ref.current.style.setProperty("--p", p3.toFixed(4));
        if (!bulletFiredRef.current && r3.top < vh * 0.52 && r3.bottom > vh * 0.15) {
          bulletFiredRef.current = true;
          setBulletFired(true);
        }
      }

      // FRAME 4: 3D tumbling fracture plates + glowing crack fissure behind them
      if (frame4Ref.current) {
        const r4 = frame4Ref.current.getBoundingClientRect();
        const total4 = Math.max(1, r4.height - vh * 0.35);
        const p4 = clamp((vh * 0.18 - r4.top) / total4);
        const eased = p4 * p4;
        frame4Ref.current.style.setProperty("--p", p4.toFixed(4));
        CRACK_SHARDS.forEach((s, i) => {
          const el = shardRefs.current[i];
          if (!el) return;
          const x = s.tx * eased;
          const y = s.ty * eased;
          const rz = s.rot * eased;
          const rx = (i % 2 === 0 ? 1 : -1) * 18 * eased;
          const ry = (i % 3 === 0 ? -1 : 1) * 22 * eased;
          const op = clamp(1 - Math.max(0, p4 - 0.28) * 1.45);
          el.style.transform = `perspective(1100px) translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) rotateZ(${rz.toFixed(2)}deg)`;
          el.style.opacity = op.toFixed(3);
        });
      }

      // FRAME 5: Underlined "It is weird!" retreats as words spread & [FAP|SIN|KTM] rises
      if (frame5Ref.current) {
        const r5 = frame5Ref.current.getBoundingClientRect();
        const total5 = Math.max(1, r5.height - vh);
        const p5 = clamp(-r5.top / total5);
        frame5Ref.current.style.setProperty("--p", p5.toFixed(4));
        const wordCount = SERVER_STORY_COPY.frame5.spreadWords.length;
        const center = (wordCount - 1) / 2;
        const spreadFactor = clamp(p5 / 0.72);
        const mobileScale = vw <= 600 ? 0.14 : 1;
        wordRefs.current.forEach((el, i) => {
          if (!el) return;
          const dist = i - center;
          const ox = dist * spreadFactor * 30 * mobileScale;
          const oy = Math.max(0, 1 - clamp(p5 / 0.45)) * 18;
          el.style.transform = `translate3d(${ox.toFixed(2)}%, ${oy.toFixed(1)}px, 0)`;
          el.style.opacity = (0.35 + 0.65 * clamp((p5 + 0.15) / 0.45)).toFixed(3);
        });
        if (stripRef.current) {
          const rise = clamp((p5 - 0.42) / 0.42);
          stripRef.current.style.opacity = (0.15 + 0.85 * rise).toFixed(3);
          stripRef.current.style.transform = `translate3d(0, ${((1 - rise) * 68).toFixed(1)}px, 0)`;
        }
      }

      // FRAME 5.1: Smooth scroll-linked orbit rotation around 248 core
      if (orbitRef.current) {
        const ro = orbitRef.current.getBoundingClientRect();
        const po = clamp((vh - ro.top) / (vh * 2));
        const rotDeg = po * 56;
        if (orbitSvgRef.current) {
          orbitSvgRef.current.style.transform = `rotate(${(rotDeg * 1.4).toFixed(2)}deg)`;
        }
        const pos = computeOrbitPositions(data.alliances, rotDeg, 36);
        pos.forEach((pt, idx) => {
          const el = orbitNodeRefs.current[idx];
          if (!el) return;
          el.style.left = `${pt.xPct}%`;
          el.style.top = `${pt.yPct}%`;
        });
      }

      // FRAME 6: Ghost SVS parallax + expanding crimson tension
      if (frame6Ref.current) {
        const r6 = frame6Ref.current.getBoundingClientRect();
        const p6 = clamp((vh - r6.top) / (vh * 1.8));
        frame6Ref.current.style.setProperty("--p", p6.toFixed(4));
      }

      // FRAME 7: Scroll-coupled SVS marquee + house mist + auto-light lighter
      if (frame7Ref.current) {
        const r7 = frame7Ref.current.getBoundingClientRect();
        const p7 = clamp((vh - r7.top) / (vh * 1.6));
        frame7Ref.current.style.setProperty("--p", p7.toFixed(4));
        if (marqueeTrackRef.current) {
          marqueeTrackRef.current.style.transform = `translate3d(${(-p7 * 28).toFixed(2)}%, 0, 0)`;
        }
        if (!lighterLitRef.current && r7.top < vh * 0.45 && r7.bottom > vh * 0.2) {
          lighterLitRef.current = true;
          setLighterLit(true);
        }
      }

      // FRAME 8: Burning side flames climb + stacked lines sharpen into focus
      if (frame8Ref.current) {
        const r8 = frame8Ref.current.getBoundingClientRect();
        const total8 = Math.max(1, r8.height - vh * 0.35);
        const p8 = clamp((vh * 0.3 - r8.top) / total8);
        frame8Ref.current.style.setProperty("--p", p8.toFixed(4));
        const flameScale = 0.72 + p8 * 0.38;
        const flameOp = 0.25 + p8 * 0.75;
        if (frame8LeftRef.current) {
          frame8LeftRef.current.style.opacity = flameOp.toFixed(3);
          frame8LeftRef.current.style.transform = `scaleY(${flameScale.toFixed(3)})`;
        }
        if (frame8RightRef.current) {
          frame8RightRef.current.style.opacity = flameOp.toFixed(3);
          frame8RightRef.current.style.transform = `scaleY(${flameScale.toFixed(3)})`;
        }
        const count = SERVER_STORY_COPY.frame8.lines.length;
        frame8LineRefs.current.forEach((el, i) => {
          if (!el) return;
          const local = clamp((p8 - (i / count) * 0.72) / 0.24);
          el.style.opacity = (0.1 + 0.9 * local).toFixed(3);
          el.style.transform = `translate3d(0, ${((1 - local) * 26).toFixed(1)}px, 0) scale(${(0.92 + 0.08 * local).toFixed(3)})`;
        });
      }

      // FRAME 9: Rolling fog + rising silhouette + staggered SvS war log reveal
      if (frame9Ref.current) {
        const r9 = frame9Ref.current.getBoundingClientRect();
        const p9 = clamp((vh * 0.85 - r9.top) / (vh * 1.1));
        frame9Ref.current.style.setProperty("--p", p9.toFixed(4));
        frame9ItemRefs.current.forEach((el, i) => {
          if (!el) return;
          const local = clamp((p9 - 0.15 - i * 0.11) / 0.28);
          el.style.opacity = local.toFixed(3);
          el.style.transform = `translate3d(${((1 - local) * -28).toFixed(1)}px, 0, 0)`;
        });
      }

      // FRAME 10: Eyelids open wide as you scroll in + mark completed
      if (frame10Ref.current) {
        const r10 = frame10Ref.current.getBoundingClientRect();
        const p10 = clamp((vh * 0.9 - r10.top) / (vh * 0.85));
        frame10Ref.current.style.setProperty("--p", p10.toFixed(4));
        if (r10.top < vh * 0.65) markCompleted();
      }
    };

    const onScroll = () => {
      if (document.hidden || ticking) return;
      ticking = true;
      rafId = window.requestAnimationFrame(update);
    };

    const onVisibility = () => {
      if (!document.hidden) onScroll();
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [data.alliances, markCompleted, reducedMotion]);

  // Ambient living 2D <canvas> particle layer (dust -> rising embers -> smoke -> crimson ash)
  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    let rafId = 0;

    const count = Math.min(48, Math.max(24, Math.floor((w * h) / 26000)));
    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.9 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 0.28,
      vy: -0.18 - Math.random() * 0.55,
      a: 0.16 + Math.random() * 0.42,
      seed: i * 1.7
    }));

    const onResize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };

    const tick = (t: number) => {
      if (!document.hidden) {
        const p = scrollPctRef.current;
        ctx.clearRect(0, 0, w, h);

        // Smooth palette morph across the story: dust -> gold/orange fire embers -> gray smoke -> crimson ash
        let r = 236, g = 234, b = 228, speedMul = 0.85, sizeMul = 0.9;
        if (p >= 0.6 && p < 0.88) {
          // Fire & burning house (Frames 7–8)
          r = 255; g = 148; b = 52; speedMul = 2.6; sizeMul = 1.25;
        } else if (p >= 0.88 && p < 0.93) {
          // Misty silhouette (Frame 9)
          r = 215; g = 218; b = 224; speedMul = 0.65; sizeMul = 1.9;
        } else if (p >= 0.93) {
          // Crimson finale (Frame 10)
          r = 255; g = 52; b = 92; speedMul = 1.1; sizeMul = 1.2;
        }

        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          pt.x += pt.vx + Math.sin(t * 0.0008 + pt.seed) * 0.22;
          pt.y += pt.vy * speedMul;
          if (pt.y < -12) {
            pt.y = h + 10;
            pt.x = Math.random() * w;
          }
          if (pt.x < -12) pt.x = w + 10;
          if (pt.x > w + 12) pt.x = -10;

          const flicker = 0.72 + 0.28 * Math.sin(t * 0.002 + pt.seed);
          ctx.fillStyle = `rgba(${r},${g},${b},${(pt.a * flicker).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r * sizeMul, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener("resize", onResize, { passive: true });
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
    };
  }, [reducedMotion]);

  // Smooth lerp-interpolated independent cursor tracking for Frame 10 eyes
  useEffect(() => {
    if (reducedMotion) return;
    let targetX = 0;
    let targetY = 0;
    let hasPointer = false;
    let curLX = 0, curLY = 0;
    let curRX = 0, curRY = 0;
    let rafId = 0;

    const onMove = (e: PointerEvent) => {
      hasPointer = true;
      targetX = e.clientX;
      targetY = e.clientY;
    };

    const tick = () => {
      if (!document.hidden && hasPointer) {
        const updateEye = (el: SVGGElement | null, curX: number, curY: number): [number, number] => {
          if (!el) return [curX, curY];
          const rect = el.getBoundingClientRect();
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.5;
          const vx = targetX - cx;
          const vy = targetY - cy;
          const dist = Math.hypot(vx, vy) || 1;
          const norm = Math.min(1, dist / 260);
          const goalX = (vx / dist) * norm * 38;
          const goalY = (vy / dist) * norm * 22;
          const nx = curX + (goalX - curX) * 0.14;
          const ny = curY + (goalY - curY) * 0.14;
          el.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px)`;
          return [nx, ny];
        };
        [curLX, curLY] = updateEye(eyeLeftRef.current, curLX, curLY);
        [curRX, curRY] = updateEye(eyeRightRef.current, curRX, curRY);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const jumpToOrbit = (allianceTag?: string) => {
    markCompleted();
    if (allianceTag) {
      setSelectedAlliance(allianceTag);
      try {
        window.sessionStorage.setItem(ACTIVE_ALLIANCE_KEY, allianceTag);
      } catch {
        // Ignore storage errors
      }
    }
    window.history.replaceState(null, "", "#orbit");
    orbitRef.current?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
  };

  const initialOrbit = computeOrbitPositions(data.alliances, 0, 36);
  const ringOffset = RING_CIRCUMFERENCE * (1 - loadPercent / 100);
  const sceneLabel = activeScene === "frame-5-1" ? "FRAME 5.1" : activeScene.replace("-", " ").toUpperCase();

  const shardPolygonPoints = (clipPath: string): string => {
    const inner = clipPath.replace(/^polygon\(/, "").replace(/\)$/, "");
    return inner
      .split(",")
      .map((pair) =>
        pair
          .trim()
          .split(/\s+/)
          .map((n) => n.replace("%", ""))
          .join(",")
      )
      .join(" ");
  };

  return (
    <div ref={rootRef} className={`nf-root ${reducedMotion ? "nf-reduced" : ""}`}>
      {/* Ambient living canvas particles (dust -> embers -> smoke -> crimson ash) */}
      {!reducedMotion && <canvas ref={canvasRef} className="nf-ambient-canvas" aria-hidden="true" />}

      {/* Analog monochrome film grain overlay */}
      <div className="nf-grain" aria-hidden="true" />

      {/* Minimal brutalist hairline HUD */}
      <div className="nf-hud">
        <div className="nf-progress-track" aria-hidden="true">
          <div ref={progressFillRef} className="nf-progress-fill" />
        </div>
        <div className="nf-hud-row">
          {isAdmin ? (
            <span className="nf-scene-tag">{sceneLabel}</span>
          ) : (
            <span className="nf-brand-mark" aria-hidden="true">S·248</span>
          )}
          <a
            href="#orbit"
            className="nf-skip-link"
            onClick={(e) => {
              e.preventDefault();
              jumpToOrbit();
            }}
          >
            {SERVER_STORY_COPY.skipStoryBtn}
          </a>
        </div>
      </div>

      {/* FRAME 1: CRT horizontal+vertical glitch grid + circular progress ring top-right */}
      {loaderOpen && (
        <div
          className="nf-loader"
          role="dialog"
          aria-modal="true"
          aria-label={SERVER_STORY_COPY.loader.title}
          tabIndex={0}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("button")) return;
            spawnAt(e.clientX, e.clientY);
          }}
          onKeyDown={(e) => {
            if (e.key === " " || e.key === "Enter") {
              if ((e.target as HTMLElement).tagName === "BUTTON") return;
              e.preventDefault();
              spawnAt(window.innerWidth / 2, window.innerHeight / 2);
            } else if (e.key === "Escape") {
              closeLoader();
            }
          }}
        >
          {!reducedMotion && (
            <div className="nf-crt-grid" aria-hidden="true">
              <span className="gl-v v1" />
              <span className="gl-v v2" />
              <span className="gl-v v3" />
              <span className="gl-v v4" />
              <span className="gl-h h1" />
              <span className="gl-h h2" />
              <span className="gl-h h3" />
            </div>
          )}

          <div className="nf-loader-corner">
            <svg viewBox="0 0 76 76" width="76" height="76" aria-hidden="true">
              <circle cx="38" cy="38" r={RING_RADIUS} fill="none" stroke="rgba(236,234,228,.16)" strokeWidth="2.5" />
              <circle
                cx="38"
                cy="38"
                r={RING_RADIUS}
                fill="none"
                stroke="#eceae4"
                strokeWidth="2.5"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 38 38)"
              />
            </svg>
            <span className="nf-loader-pct">{loadPercent}%</span>
          </div>

          <div className="nf-loader-bottom">
            <div role="status" aria-live="polite" className="nf-loader-status">
              {loadPercent >= 100
                ? SERVER_STORY_COPY.loader.statusReady
                : SERVER_STORY_COPY.loader.statusLoading}
            </div>
            <div className="nf-loader-meta">
              <span>{SERVER_STORY_COPY.loader.poppedPrefix} {poppedCount}</span>
              <button type="button" className="nf-raw-btn" onClick={closeLoader}>
                {SERVER_STORY_COPY.loader.skipBtn}
              </button>
            </div>
          </div>

          <div className="nf-icon-layer" aria-hidden="true">
            {icons.map((ic) => (
              <img
                key={ic.id}
                src={ic.kind === "penguin" ? data.icons.penguin : data.icons.lion}
                alt=""
                width={ic.size}
                height={ic.size}
                className="nf-pop-icon"
                style={{ left: ic.x - ic.size / 2, top: ic.y - ic.size / 2, width: ic.size, height: ic.size }}
              />
            ))}
          </div>
        </div>
      )}

      <main>
        {/* FRAME 2: Giant outlined "248" zooming forward with scroll parallax */}
        <section id="frame-2" ref={frame2Ref} className="nf-scene nf-f2" aria-label="Intro">
          <div className="nf-f2-beam" aria-hidden="true" />
          <div className="nf-frame-chrome" aria-hidden="true" />
          <div className="nf-bg-248" aria-hidden="true">248</div>
          <div className="nf-f2-fg">
            <h1 className="nf-f2-title">
              <span>YOU ARE NOT</span>
              <span>ALONE</span>
            </h1>
            <a href="#frame-3" className="nf-scroll-cue">
              <span>scroll</span>
              <span aria-hidden="true" className="nf-arrow-glyph">↓</span>
            </a>
          </div>
        </section>

        {/* FRAME 3: Stark "248" + diagonal bullet streak + spiderweb crack overlay on impact */}
        <section
          id="frame-3"
          ref={frame3Ref}
          className={`nf-scene nf-f3 ${bulletFired ? "fired" : ""}`}
          aria-label="Impact scene"
          tabIndex={0}
          onClick={() => {
            bulletFiredRef.current = true;
            setBulletFired(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              bulletFiredRef.current = true;
              setBulletFired(true);
            }
          }}
        >
          <div className="nf-f3-num" aria-hidden="true">248</div>
          {!reducedMotion && (
            <>
              <div className="nf-bullet-diag" aria-hidden="true" />
              <div className="nf-impact-flash" aria-hidden="true" />
              <div className="nf-impact-ring" aria-hidden="true" />
              <svg className="nf-crack-web" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
                <g stroke="rgba(236,234,228,0.62)" strokeWidth="1.6" fill="none">
                  <path d="M500,300 L420,220 L260,110 L0,0" />
                  <path d="M500,300 L590,235 L780,140 L1000,0" />
                  <path d="M500,300 L390,340 L180,460 L0,600" />
                  <path d="M500,300 L615,355 L810,470 L1000,600" />
                  <path d="M420,220 L480,165 L590,235" />
                  <path d="M390,340 L485,405 L615,355" />
                </g>
              </svg>
            </>
          )}
          <p className="nf-caption">{SERVER_STORY_COPY.frame3.prompt}</p>
        </section>

        {/* FRAME 4: 3D perspective fracture shards glowing fissure light peeking underneath */}
        <section id="frame-4" ref={frame4Ref} className="nf-f4-wrap" aria-label="Screen falling apart">
          <div className="nf-f4-sticky">
            <div className="nf-f4-fissure" aria-hidden="true" />
            {reducedMotion ? (
              <div className="nf-f4-static" aria-hidden="true">248</div>
            ) : (
              <div className="nf-shard-stage" aria-hidden="true">
                {CRACK_SHARDS.map((s, i) => (
                  <div
                    key={s.id}
                    ref={(el) => {
                      shardRefs.current[i] = el;
                    }}
                    className="nf-shard"
                    style={{ clipPath: s.clipPath }}
                  >
                    <span className="nf-shard-num">248</span>
                    <svg
                      className="nf-shard-edge"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <polygon
                        points={shardPolygonPoints(s.clipPath)}
                        fill="none"
                        stroke="rgba(240, 194, 107, 0.45)"
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* FRAME 5: Underlined "It is weird!" -> words separate smoothly -> sharp [FAP | SIN | KTM] bar */}
        <section id="frame-5" ref={frame5Ref} className="nf-f5-wrap" aria-label="Three alliances">
          <div className="nf-f5-sticky">
            <div className="nf-f5-axis" aria-hidden="true" />
            <h2 className="nf-f5-weird">It is weird!</h2>

            <div className="nf-spread-row" aria-label={SERVER_STORY_COPY.frame5.spreadWords.join(" ")}>
              {SERVER_STORY_COPY.frame5.spreadWords.map((word, i) => (
                <span
                  key={word}
                  ref={(el) => {
                    wordRefs.current[i] = el;
                  }}
                  className="nf-spread-word"
                >
                  {word}
                </span>
              ))}
            </div>

            <div ref={stripRef} className="nf-alliance-strip">
              {data.alliances.map((a) => (
                <button
                  key={a.tag}
                  type="button"
                  className="nf-strip-cell"
                  style={{ ["--ac" as string]: a.accent }}
                  onClick={() => jumpToOrbit(a.tag)}
                  aria-label={`Open ${a.heading} in the orbit`}
                >
                  <span>{a.tag}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* FRAME 5.1: Counter-rotating orbital rings + nodes gliding smoothly on the path */}
        <section id="orbit" ref={orbitRef} className="nf-scene nf-f51" aria-label={SERVER_STORY_COPY.frame51.orbitAria}>
          <div className="nf-orbit-glow" aria-hidden="true" />
          <div className="nf-orbit-stage">
            <svg ref={orbitSvgRef} className="nf-orbit-svg" viewBox="0 0 400 400" aria-hidden="true">
              <circle cx="200" cy="200" r="144" fill="none" stroke="rgba(236,234,228,0.28)" strokeWidth="1" strokeDasharray="6 6" />
              <circle cx="200" cy="200" r="172" fill="none" stroke="rgba(240,194,107,0.14)" strokeWidth="1" strokeDasharray="2 12" />
              <path d="M200,56 A144,144 0 0 1 324,128" fill="none" stroke="rgba(240,194,107,0.55)" strokeWidth="1.5" />
              <path d="M200,344 A144,144 0 0 1 76,272" fill="none" stroke="rgba(56,217,232,0.45)" strokeWidth="1.5" />
            </svg>
            <div className="nf-orbit-center">
              <span>248</span>
            </div>

            <nav className="nf-orbit-nav" aria-label={SERVER_STORY_COPY.frame51.orbitAria}>
              {data.alliances.map((a, idx) => {
                const pos = initialOrbit[idx];
                const isSelected = selectedAlliance === a.tag;
                return (
                  <Link
                    key={a.tag}
                    href={`/server-248/alliances/${a.slug}`}
                    ref={(el) => {
                      orbitLinkRefs.current[idx] = el;
                      orbitNodeRefs.current[idx] = el;
                    }}
                    className={`nf-orbit-node ${isSelected ? "selected" : ""}`}
                    style={{
                      ["--ac" as string]: a.accent,
                      left: `${pos.xPct}%`,
                      top: `${pos.yPct}%`
                    }}
                    aria-label={`Open ${a.heading} events`}
                    onClick={() => {
                      markCompleted();
                      try {
                        window.sessionStorage.setItem(ACTIVE_ALLIANCE_KEY, a.tag);
                      } catch {
                        // Ignore storage errors
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                        e.preventDefault();
                        orbitLinkRefs.current[(idx + 1) % data.alliances.length]?.focus();
                      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                        e.preventDefault();
                        orbitLinkRefs.current[(idx - 1 + data.alliances.length) % data.alliances.length]?.focus();
                      }
                    }}
                  >
                    <strong>{a.tag}</strong>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="nf-f51-notes">
            <p className="nf-tap-hint">{SERVER_STORY_COPY.frame51.tapHint}</p>
            <p className="nf-gbk">{data.gbkMention || SERVER_STORY_COPY.frame51.gbkMention}</p>
          </div>
        </section>

        {/* FRAME 6: Ghost SVS parallax + expanding crimson tension */}
        <section id="frame-6" ref={frame6Ref} className="nf-scene nf-f6" aria-label="Curiosity teaser">
          <div className="nf-f6-ghost" aria-hidden="true">SVS</div>
          <div className="nf-frame-chrome" aria-hidden="true" />
          <div className="nf-f6-inner">
            <h2 className="nf-f6-q">{SERVER_STORY_COPY.frame6.question}</h2>
            <p className="nf-f6-a">{SERVER_STORY_COPY.frame6.answer}</p>
          </div>
        </section>

        {/* FRAME 7: Scroll-linked SVS marquee + noir house + chimney smoke + realistic lighter */}
        <section
          id="frame-7"
          ref={frame7Ref}
          className={`nf-scene nf-f7 ${lighterLit || reducedMotion ? "lit" : ""}`}
          aria-label="SvS house and lighter"
        >
          <div className="nf-marquee" aria-hidden="true">
            <div ref={marqueeTrackRef} className="nf-marquee-track">
              <span>{SERVER_STORY_COPY.frame7.marquee}</span>
              <span>{SERVER_STORY_COPY.frame7.marquee}</span>
              <span>{SERVER_STORY_COPY.frame7.marquee}</span>
              <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            </div>
          </div>

          <div className="nf-house-stage">
            <svg className="nf-house-svg" viewBox="0 0 420 250" aria-hidden="true">
              <defs>
                <radialGradient id="nfWinFire" cx="50%" cy="60%" r="65%">
                  <stop offset="0%" stopColor="#fff3c4" stopOpacity="1" />
                  <stop offset="45%" stopColor="#ff8820" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#7a1106" stopOpacity="0.65" />
                </radialGradient>
              </defs>
              {/* Drifting chimney smoke wisps */}
              <g className="nf-smoke">
                <circle cx="274" cy="48" r="14" fill="rgba(220,222,228,0.14)" />
                <circle cx="288" cy="30" r="20" fill="rgba(220,222,228,0.1)" />
                <circle cx="308" cy="14" r="24" fill="rgba(220,222,228,0.06)" />
              </g>
              {/* Horizon mist & ground */}
              <ellipse cx="210" cy="222" rx="205" ry="18" fill="rgba(236,234,228,0.06)" />
              <rect x="0" y="216" width="420" height="34" fill="#040405" />
              {/* House body & steep pitched roof */}
              <polygon points="74,132 210,44 346,132" fill="#0c0d11" stroke="rgba(236,234,228,.26)" strokeWidth="1.5" />
              <rect x="100" y="131" width="220" height="86" fill="#08090c" stroke="rgba(236,234,228,.22)" strokeWidth="1.5" />
              {/* Chimney */}
              <rect x="260" y="58" width="22" height="44" fill="#0b0c10" stroke="rgba(236,234,228,.24)" strokeWidth="1.2" />
              {/* Roof ridge detail */}
              <line x1="128" y1="112" x2="292" y2="112" stroke="rgba(236,234,228,.08)" strokeWidth="1" />
              {/* Arched doorway */}
              <path
                d="M190,217 L190,174 A20,20 0 0 1 230,174 L230,217 Z"
                fill={lighterLit || reducedMotion ? "url(#nfWinFire)" : "#14161b"}
                stroke="rgba(236,234,228,.28)"
                strokeWidth="1.2"
              />
              {/* Windows with muntins */}
              <rect x="124" y="150" width="38" height="32" fill={lighterLit || reducedMotion ? "url(#nfWinFire)" : "#13151a"} stroke="rgba(236,234,228,.26)" strokeWidth="1.2" />
              <line x1="143" y1="150" x2="143" y2="182" stroke="#08090c" strokeWidth="1.5" />
              <line x1="124" y1="166" x2="162" y2="166" stroke="#08090c" strokeWidth="1.5" />
              <rect x="258" y="150" width="38" height="32" fill={lighterLit || reducedMotion ? "url(#nfWinFire)" : "#13151a"} stroke="rgba(236,234,228,.26)" strokeWidth="1.2" />
              <line x1="277" y1="150" x2="277" y2="182" stroke="#08090c" strokeWidth="1.5" />
              <line x1="258" y1="166" x2="296" y2="166" stroke="#08090c" strokeWidth="1.5" />
            </svg>

            <button
              type="button"
              className="nf-lighter-btn"
              onClick={() => {
                lighterLitRef.current = !lighterLitRef.current;
                setLighterLit(lighterLitRef.current);
              }}
              aria-label={lighterLit ? "Extinguish lighter flame" : "Spark lighter flame"}
              aria-pressed={lighterLit}
            >
              <svg viewBox="0 0 80 140" width="74" height="128" aria-hidden="true">
                {/* Outer roar flame */}
                <path className="nf-flame" d="M40,4 C54,28 58,44 40,56 C22,44 26,28 40,4 Z" fill="#ff5a1f" />
                <path className="nf-flame" d="M40,16 C49,33 51,44 40,53 C29,44 31,33 40,16 Z" fill="#ffae42" />
                <path className="nf-flame-core" d="M40,29 C45,39 45,46 40,52 C35,46 35,39 40,29 Z" fill="#fff8d6" />
                {/* Flip lid */}
                <path d="M22,68 L10,36 L24,32 L34,64 Z" fill="#18191d" stroke="rgba(236,234,228,.5)" strokeWidth="1.4" />
                {/* Guard chimney */}
                <rect x="30" y="60" width="20" height="16" fill="#23252a" stroke="rgba(236,234,228,.4)" strokeWidth="1.2" />
                {/* Metallic body */}
                <rect x="20" y="76" width="40" height="58" fill="#0d0e11" stroke="rgba(236,234,228,.5)" strokeWidth="1.5" />
                <line x1="27" y1="84" x2="27" y2="126" stroke="rgba(236,234,228,.2)" strokeWidth="1" />
              </svg>
            </button>
          </div>

          <p className="nf-caption">{SERVER_STORY_COPY.frame7.hint}</p>
        </section>

        {/* FRAME 8: Animated multi-layer SVG flames licking both sides inside the burning house */}
        <section id="frame-8" ref={frame8Ref} className="nf-f8-wrap" aria-label="Inside the burning house">
          <div className="nf-f8-sticky">
            <div ref={frame8LeftRef} className="nf-fire-edge left" aria-hidden="true">
              <svg viewBox="0 0 180 600" preserveAspectRatio="none">
                <path d="M0,0 L120,0 C90,70 155,130 95,210 C150,290 70,350 130,440 C85,510 140,560 95,600 L0,600 Z" fill="rgba(255,64,12,0.42)" />
                <path d="M0,0 L70,0 C105,90 45,170 85,260 C35,340 95,420 55,500 C95,555 50,585 72,600 L0,600 Z" fill="rgba(255,165,45,0.48)" />
              </svg>
            </div>
            <div ref={frame8RightRef} className="nf-fire-edge right" aria-hidden="true">
              <svg viewBox="0 0 180 600" preserveAspectRatio="none">
                <path d="M180,0 L60,0 C90,70 25,130 85,210 C30,290 110,350 50,440 C95,510 40,560 85,600 L180,600 Z" fill="rgba(255,64,12,0.42)" />
                <path d="M180,0 L110,0 C75,90 135,170 95,260 C145,340 85,420 125,500 C85,555 130,585 108,600 L180,600 Z" fill="rgba(255,165,45,0.48)" />
              </svg>
            </div>

            <div className="nf-f8-lines">
              {SERVER_STORY_COPY.frame8.lines.map((line, i) => (
                <p
                  key={line}
                  ref={(el) => {
                    frame8LineRefs.current[i] = el;
                  }}
                  className="nf-f8-line"
                >
                  {line}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* FRAME 9: Rolling fog bands + rising silhouette + staggered SvS war record */}
        <section id="frame-9" ref={frame9Ref} className="nf-scene nf-f9" aria-label="SvS battle log">
          <div className="nf-fog-band b1" aria-hidden="true" />
          <div className="nf-fog-band b2" aria-hidden="true" />
          <svg className="nf-silhouette" viewBox="0 0 260 440" aria-hidden="true">
            <defs>
              <filter id="nfBlur" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="8" />
              </filter>
            </defs>
            <g filter="url(#nfBlur)" fill="rgba(236,234,228,0.28)">
              <circle cx="130" cy="74" r="36" />
              <path d="M56,162 C56,128 84,114 130,114 C176,114 204,128 204,162 L214,310 L176,314 L168,430 L92,430 L84,314 L46,310 Z" />
            </g>
          </svg>

          <div className="nf-f9-content">
            <span className="nf-kicker">{SERVER_STORY_COPY.frame9.kicker}</span>
            <ul className="nf-svs-list">
              {data.svsLog.map((m, i) => (
                <li
                  key={`${m.srv}-${i}`}
                  ref={(el) => {
                    frame9ItemRefs.current[i] = el;
                  }}
                >
                  <span className="nf-svs-dot" aria-hidden="true" />
                  <span>
                    <strong>248</strong>{" "}
                    {m.war === "W" ? SERVER_STORY_COPY.frame9.wonLabel : SERVER_STORY_COPY.frame9.lostLabel}{" "}
                    <strong>#{m.srv}</strong>
                    {m.prep === "W" ? ` · ${SERVER_STORY_COPY.frame9.prepLabel} #${m.srv}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* FRAME 10: Wide-set hooded crimson glowing eyes tracking the cursor */}
        <section id="frame-10" ref={frame10Ref} className="nf-scene nf-f10" aria-label="Join Server 248">
          <div className="nf-crimson-vignette" aria-hidden="true" />
          <div className="nf-eyes-backdrop" aria-hidden="true">
            <svg className="nf-eyes-svg" viewBox="0 0 1280 560" preserveAspectRatio="xMidYMid slice">
              <defs>
                {/* Wide smoky crimson bleed around each socket */}
                <radialGradient id="nfSocketGlow" cx="50%" cy="52%" r="50%">
                  <stop offset="0%" stopColor="#ff143b" stopOpacity="0.58" />
                  <stop offset="48%" stopColor="#a80522" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#030204" stopOpacity="0" />
                </radialGradient>
                {/* Textured crimson eye glow */}
                <radialGradient id="nfIrisBase" cx="50%" cy="62%" r="58%">
                  <stop offset="0%" stopColor="#ff224a" stopOpacity="1" />
                  <stop offset="55%" stopColor="#c90829" stopOpacity="0.96" />
                  <stop offset="100%" stopColor="#42010c" stopOpacity="1" />
                </radialGradient>
                {/* Deep menacing brow shadow falling across the top */}
                <linearGradient id="nfHoodShadow" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#030204" stopOpacity="1" />
                  <stop offset="46%" stopColor="#030204" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#030204" stopOpacity="0" />
                </linearGradient>
                <filter id="nfEyeSmoke" x="-25%" y="-25%" width="150%" height="150%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="3" seed="9" result="noise" />
                  <feColorMatrix type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.34 0" in="noise" result="redNoise" />
                  <feComposite operator="atop" in="redNoise" in2="SourceGraphic" />
                </filter>
                <filter id="nfBlurSoft" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="20" />
                </filter>
                {/* Left wide hooded eye bowl */}
                <clipPath id="nfBowlL">
                  <path d="M96,136 C210,148 370,210 478,248 C462,368 358,412 252,396 C158,382 100,286 96,136 Z" />
                </clipPath>
                {/* Right wide hooded eye bowl */}
                <clipPath id="nfBowlR">
                  <path d="M1184,136 C1070,148 910,210 802,248 C818,368 922,412 1028,396 C1122,382 1180,286 1184,136 Z" />
                </clipPath>
              </defs>

              {/* Soft atmospheric red bleed halos */}
              <ellipse cx="290" cy="278" rx="260" ry="200" fill="url(#nfSocketGlow)" filter="url(#nfBlurSoft)" />
              <ellipse cx="990" cy="278" rx="260" ry="200" fill="url(#nfSocketGlow)" filter="url(#nfBlurSoft)" />

              {/* LEFT EYE */}
              <g>
                <g clipPath="url(#nfBowlL)">
                  <rect x="60" y="100" width="460" height="340" fill="url(#nfIrisBase)" filter="url(#nfEyeSmoke)" />
                  {/* Independent cursor-tracking iris & hollow ring */}
                  <g ref={eyeLeftRef}>
                    <circle cx="296" cy="236" r="144" fill="none" stroke="#1e0207" strokeWidth="26" opacity="0.9" />
                    <circle cx="296" cy="236" r="102" fill="#210207" opacity="0.92" />
                    <circle cx="296" cy="236" r="82" fill="none" stroke="#e61237" strokeWidth="22" opacity="0.88" />
                    <circle cx="296" cy="236" r="56" fill="#180105" />
                  </g>
                  {/* Heavy hooded upper lid shadow */}
                  <path d="M60,96 L520,218 L520,290 C380,236 220,174 60,156 Z" fill="url(#nfHoodShadow)" />
                </g>
                {/* Engraved concentric under-eye sketch arcs */}
                <g fill="none" stroke="#e81038" strokeLinecap="round" opacity="0.72">
                  <path d="M108,266 C140,368 206,408 292,408 C382,408 446,356 476,262" strokeWidth="2.4" />
                  <path d="M118,302 C158,390 220,420 300,420 C386,420 442,374 470,298" strokeWidth="1.6" strokeDasharray="160 18 90 12" />
                  <path d="M142,340 C186,412 246,436 320,434 C386,432 430,400 456,348" strokeWidth="1.2" strokeDasharray="120 22 60 18" />
                </g>
              </g>

              {/* RIGHT EYE */}
              <g>
                <g clipPath="url(#nfBowlR)">
                  <rect x="760" y="100" width="460" height="340" fill="url(#nfIrisBase)" filter="url(#nfEyeSmoke)" />
                  {/* Independent cursor-tracking iris & hollow ring */}
                  <g ref={eyeRightRef}>
                    <circle cx="984" cy="236" r="144" fill="none" stroke="#1e0207" strokeWidth="26" opacity="0.9" />
                    <circle cx="984" cy="236" r="102" fill="#210207" opacity="0.92" />
                    <circle cx="984" cy="236" r="82" fill="none" stroke="#e61237" strokeWidth="22" opacity="0.88" />
                    <circle cx="984" cy="236" r="56" fill="#180105" />
                  </g>
                  {/* Heavy hooded upper lid shadow */}
                  <path d="M1220,96 L760,218 L760,290 C900,236 1060,174 1220,156 Z" fill="url(#nfHoodShadow)" />
                </g>
                {/* Engraved concentric under-eye sketch arcs */}
                <g fill="none" stroke="#e81038" strokeLinecap="round" opacity="0.72">
                  <path d="M1172,266 C1140,368 1074,408 988,408 C898,408 834,356 804,262" strokeWidth="2.4" />
                  <path d="M1162,302 C1122,390 1060,420 980,420 C894,420 838,374 810,298" strokeWidth="1.6" strokeDasharray="160 18 90 12" />
                  <path d="M1138,340 C1094,412 1034,436 960,434 C894,432 850,400 824,348" strokeWidth="1.2" strokeDasharray="120 22 60 18" />
                </g>
              </g>
            </svg>
          </div>

          <h2 className="nf-f10-title">
            {SERVER_STORY_COPY.frame10.lines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </h2>

          <nav className="nf-f10-deck" aria-label="Quick command links">
            {SERVER_STORY_COPY.frame10.links.map((lk) => (
              <Link key={lk.href} href={lk.href} className="nf-deck-link">
                {lk.label}
              </Link>
            ))}
          </nav>

          {returningCompleted && (
            <button type="button" className="nf-raw-btn nf-replay-end" onClick={replayStory}>
              {SERVER_STORY_COPY.replayStoryBtn}
            </button>
          )}
        </section>
      </main>

      <footer className="nf-footer">{SERVER_STORY_COPY.disclaimer}</footer>
    </div>
  );
}
