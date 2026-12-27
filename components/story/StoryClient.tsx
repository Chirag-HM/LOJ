"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BurningHouseAct } from "@/components/story/BurningHouseAct";
import { Frame10Eyes } from "@/components/story/Frame10Eyes";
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
import { selectFrame10EyesMedia, type Frame10EyesAvailability } from "@/lib/story/calc";
import type { ServerStoryData, SpawnedIcon, StorySceneId } from "@/lib/story/types";

const LOADER_KEY = "loj-story-loader-seen";
const COMPLETED_KEY = KEYS.STORY_DONE;
const ACTIVE_ALLIANCE_KEY = "loj-story-active-alliance";
const RING_RADIUS = 30;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface StoryClientProps {
  data: ServerStoryData;
  frame10Eyes: Frame10EyesAvailability;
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

export function StoryClient({ data, frame10Eyes }: StoryClientProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [loaderOpen, setLoaderOpen] = useState(false);
  const [loadFlags, setLoadFlags] = useState({ dataReady: true, emblemReady: false, fontsReady: false });
  const [icons, setIcons] = useState<SpawnedIcon[]>([]);
  const [poppedCount, setPoppedCount] = useState(0);

  const [activeScene, setActiveScene] = useState<StorySceneId>("frame-2");
  const [bulletFired, setBulletFired] = useState(false);
  const [selectedAlliance, setSelectedAlliance] = useState<string | null>(null);
  const [returningCompleted, setReturningCompleted] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const scrollPctRef = useRef(0);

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
  const frame9ItemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const orbitLinkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const iconSeqRef = useRef(0);
  const loaderClosedRef = useRef(false);
  const lastSceneRef = useRef<StorySceneId>("frame-2");
  const bulletFiredRef = useRef(false);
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
    setReturningCompleted(false);
    setBulletFired(false);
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

      // FRAME 7 & 8 handled at 60 FPS inside <BurningHouseAct />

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

      // FRAME 10: Mark story completed once scrolled into view (eyes are a static art piece)
      if (frame10Ref.current) {
        const r10 = frame10Ref.current.getBoundingClientRect();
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

  // Frame 10 renders static eye artwork with zero pointer tracking or animation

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
          {activeScene !== "frame-10" && (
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
          )}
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

        {/* FRAMES 7 -> 8 -> 9 SEAMLESS BURNING HOUSE ACT */}
        <BurningHouseAct reducedMotion={reducedMotion} />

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

        {/* FRAME 10: Static crimson eyes artwork in near-black darkness (#050304) */}
        <Frame10Eyes
          sectionRef={frame10Ref}
          media={selectFrame10EyesMedia(frame10Eyes)}
          returningCompleted={returningCompleted}
          onReplay={replayStory}
        />
      </main>

      <footer className="nf-footer">{SERVER_STORY_COPY.disclaimer}</footer>
    </div>
  );
}
