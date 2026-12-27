"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SERVER_STORY_COPY } from "@/content/copy";
import { KEYS } from "@/lib/storage";
import {
  addSpawnedIcon,
  computeLoadPercent,
  computeOrbitPositions,
  computeShardTransforms,
  computeWordSpread,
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

export function StoryClient({ data }: StoryClientProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [loaderOpen, setLoaderOpen] = useState(false);
  const [loadFlags, setLoadFlags] = useState({ dataReady: true, emblemReady: false, fontsReady: false });
  const [icons, setIcons] = useState<SpawnedIcon[]>([]);
  const [poppedCount, setPoppedCount] = useState(0);

  const [overallProgress, setOverallProgress] = useState(0);
  const [activeScene, setActiveScene] = useState<StorySceneId>("frame-2");
  const [frame4Progress, setFrame4Progress] = useState(0);
  const [frame5Progress, setFrame5Progress] = useState(0);
  const [bulletFired, setBulletFired] = useState(false);
  const [lighterLit, setLighterLit] = useState(false);
  const [frame8Progress, setFrame8Progress] = useState(0);
  const [orbitRotDeg, setOrbitRotDeg] = useState(0);
  const [selectedAlliance, setSelectedAlliance] = useState<string | null>(null);
  const [returningCompleted, setReturningCompleted] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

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
  const orbitLinkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const iconSeqRef = useRef(0);
  const loaderClosedRef = useRef(false);

  const loadPercent = computeLoadPercent(loadFlags);

  const markCompleted = useCallback(() => {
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
    setReturningCompleted(false);
    setBulletFired(false);
    setLighterLit(false);
    setFrame4Progress(0);
    setFrame5Progress(0);
    setFrame8Progress(0);
    setOrbitRotDeg(0);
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
        setReturningCompleted(true);
      }
    } catch {
      // Ignore storage errors
    }

    if (window.location.hash === "#orbit") {
      loaderClosedRef.current = true;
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

  // Passive scroll + rAF loop (paused when tab is hidden or under reduced motion)
  useEffect(() => {
    if (reducedMotion) return;

    let rafId = 0;
    let ticking = false;

    const update = () => {
      ticking = false;
      if (document.hidden) return;
      const vh = window.innerHeight || 1;
      const docMax = Math.max(1, document.documentElement.scrollHeight - vh);
      const scrollY = window.scrollY;
      const pAll = Math.max(0, Math.min(1, scrollY / docMax));
      setOverallProgress(pAll);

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
      setActiveScene(detected);

      if (frame3Ref.current) {
        const r3 = frame3Ref.current.getBoundingClientRect();
        if (r3.top < vh * 0.5 && r3.bottom > vh * 0.15) {
          setBulletFired(true);
        }
      }

      if (frame4Ref.current) {
        const r4 = frame4Ref.current.getBoundingClientRect();
        const total4 = Math.max(1, r4.height - vh * 0.35);
        setFrame4Progress(Math.max(0, Math.min(1, (vh * 0.2 - r4.top) / total4)));
      }

      if (frame5Ref.current) {
        const r5 = frame5Ref.current.getBoundingClientRect();
        const total5 = Math.max(1, r5.height - vh);
        setFrame5Progress(Math.max(0, Math.min(1, -r5.top / total5)));
      }

      if (orbitRef.current) {
        const ro = orbitRef.current.getBoundingClientRect();
        setOrbitRotDeg(Math.max(0, Math.min(1, (vh - ro.top) / (vh * 2))) * 32);
      }

      if (frame7Ref.current) {
        const r7 = frame7Ref.current.getBoundingClientRect();
        if (r7.top < vh * 0.45 && r7.bottom > vh * 0.2) {
          setLighterLit(true);
        }
      }

      if (frame8Ref.current) {
        const r8 = frame8Ref.current.getBoundingClientRect();
        const total8 = Math.max(1, r8.height - vh * 0.4);
        setFrame8Progress(Math.max(0, Math.min(1, (vh * 0.35 - r8.top) / total8)));
      }

      // Finishing Frame 10 marks the story completed in localStorage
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
  }, [markCompleted, reducedMotion]);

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

  const shards = computeShardTransforms(reducedMotion ? 0 : frame4Progress, CRACK_SHARDS);
  const spread = computeWordSpread(reducedMotion ? 1 : frame5Progress, SERVER_STORY_COPY.frame5.spreadWords.length);
  const orbitPositions = computeOrbitPositions(data.alliances, reducedMotion ? 0 : orbitRotDeg, 36);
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
    <div className={`nf-root ${reducedMotion ? "nf-reduced" : ""}`}>
      {/* Subtle monochrome film grain overlay (zero runtime JS) */}
      <div className="nf-grain" aria-hidden="true" />

      {/* Minimal brutalist hairline HUD */}
      <div className="nf-hud">
        <div className="nf-progress-track" aria-hidden="true">
          <div
            className="nf-progress-fill"
            style={{ transform: `scaleX(${reducedMotion ? 1 : overallProgress})` }}
          />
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

          {/* Top-right circular progress ring (matches storyboard sketch) */}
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
        {/* FRAME 2: Giant outlined "248" background + raw "YOU ARE NOT / ALONE" + scroll arrow */}
        <section id="frame-2" ref={frame2Ref} className="nf-scene nf-f2" aria-label="Intro">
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

        {/* FRAME 3: Giant stark "248" + diagonal bullet shot from bottom-left */}
        <section
          id="frame-3"
          ref={frame3Ref}
          className={`nf-scene nf-f3 ${bulletFired ? "fired" : ""}`}
          aria-label="Impact scene"
          tabIndex={0}
          onClick={() => setBulletFired(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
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
            </>
          )}
          <p className="nf-caption">{SERVER_STORY_COPY.frame3.prompt}</p>
        </section>

        {/* FRAME 4: Diagonal corner-to-corner fracture lines tearing "248" apart */}
        <section id="frame-4" ref={frame4Ref} className="nf-f4-wrap" aria-label="Screen falling apart">
          <div className="nf-f4-sticky">
            {reducedMotion ? (
              <div className="nf-f4-static" aria-hidden="true">248</div>
            ) : (
              <div className="nf-shard-stage" aria-hidden="true">
                {shards.map((s) => (
                  <div
                    key={s.id}
                    className="nf-shard"
                    style={{
                      clipPath: s.clipPath,
                      opacity: s.opacity,
                      transform: `translate3d(${s.xPct}%, ${s.yPct}%, 0) rotate(${s.rotateDeg}deg)`
                    }}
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
                        stroke="rgba(236, 234, 228, 0.42)"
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

        {/* FRAME 5: Underlined "It is weird!" -> spreading words -> sharp connected [FAP | SIN | KTM] bar */}
        <section id="frame-5" ref={frame5Ref} className="nf-f5-wrap" aria-label="Three alliances">
          <div className="nf-f5-sticky">
            <h2 className="nf-f5-weird">It is weird!</h2>

            <div className="nf-spread-row" aria-label={SERVER_STORY_COPY.frame5.spreadWords.join(" ")}>
              {SERVER_STORY_COPY.frame5.spreadWords.map((word, i) => (
                <span
                  key={word}
                  className="nf-spread-word"
                  style={
                    reducedMotion
                      ? undefined
                      : ({ ["--ox" as string]: spread.offsetsPct[i] } as React.CSSProperties)
                  }
                >
                  {word}
                </span>
              ))}
            </div>

            <div
              className="nf-alliance-strip"
              style={{
                opacity: reducedMotion ? 1 : Math.max(0.2, spread.boxesRiseProgress),
                transform: reducedMotion
                  ? "none"
                  : `translate3d(0, ${(1 - spread.boxesRiseProgress) * 70}px, 0)`
              }}
            >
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

        {/* FRAME 5.1: Hand-drawn orbital diagram ("248" center, FAP / SIN / KTM orbiting, plain text GBK) */}
        <section id="orbit" ref={orbitRef} className="nf-scene nf-f51" aria-label={SERVER_STORY_COPY.frame51.orbitAria}>
          <div className="nf-orbit-stage">
            <svg className="nf-orbit-svg" viewBox="0 0 400 400" aria-hidden="true">
              <circle
                cx="200"
                cy="200"
                r="144"
                fill="none"
                stroke="rgba(236,234,228,0.28)"
                strokeWidth="1"
                strokeDasharray="6 6"
              />
              <circle cx="200" cy="200" r="144" fill="none" stroke="rgba(240,194,107,0.16)" strokeWidth="1" />
            </svg>
            <div className="nf-orbit-center">
              <span>248</span>
            </div>

            <nav className="nf-orbit-nav" aria-label={SERVER_STORY_COPY.frame51.orbitAria}>
              {data.alliances.map((a, idx) => {
                const pos = orbitPositions[idx];
                const isSelected = selectedAlliance === a.tag;
                return (
                  <Link
                    key={a.tag}
                    href={`/server-248/alliances/${a.slug}`}
                    ref={(el) => {
                      orbitLinkRefs.current[idx] = el;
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
            {/* Plain text, intentionally NOT a link */}
            <p className="nf-gbk">{data.gbkMention || SERVER_STORY_COPY.frame51.gbkMention}</p>
          </div>
        </section>

        {/* FRAME 6: Stark editorial cliffhanger ("Aren't You Curious?" / "Just Ask - SvS") */}
        <section id="frame-6" ref={frame6Ref} className="nf-scene nf-f6" aria-label="Curiosity teaser">
          <div className="nf-frame-chrome" aria-hidden="true" />
          <div className="nf-f6-inner">
            <h2 className="nf-f6-q">{SERVER_STORY_COPY.frame6.question}</h2>
            <p className="nf-f6-a">{SERVER_STORY_COPY.frame6.answer}</p>
          </div>
        </section>

        {/* FRAME 7: Horizontal SVS marquee + silhouette house + interactive flip lighter */}
        <section
          id="frame-7"
          ref={frame7Ref}
          className={`nf-scene nf-f7 ${lighterLit || reducedMotion ? "lit" : ""}`}
          aria-label="SvS house and lighter"
        >
          <div className="nf-marquee" aria-hidden="true">
            <div className="nf-marquee-track">
              <span>{SERVER_STORY_COPY.frame7.marquee}</span>
              <span>{SERVER_STORY_COPY.frame7.marquee}</span>
              <span>{SERVER_STORY_COPY.frame7.marquee}</span>
              <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            </div>
          </div>

          <div className="nf-house-stage">
            {/* Dark monochrome house silhouette (original SVG, inspired by noir reference film) */}
            <svg className="nf-house-svg" viewBox="0 0 360 220" aria-hidden="true">
              <defs>
                <radialGradient id="nfWindowGlow" cx="50%" cy="50%" r="60%">
                  <stop offset="0%" stopColor="#ffae42" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#b02216" stopOpacity="0.2" />
                </radialGradient>
              </defs>
              {/* Ground */}
              <rect x="0" y="190" width="360" height="30" fill="#050506" />
              {/* House silhouette */}
              <polygon points="70,115 180,38 290,115" fill="#0c0d10" stroke="rgba(236,234,228,.22)" strokeWidth="1.5" />
              <rect x="92" y="114" width="176" height="78" fill="#090a0c" stroke="rgba(236,234,228,.2)" strokeWidth="1.5" />
              {/* Chimney */}
              <rect x="234" y="54" width="18" height="36" fill="#090a0c" stroke="rgba(236,234,228,.18)" strokeWidth="1" />
              {/* Arched door matching storyboard */}
              <path d="M162,192 L162,154 A18,18 0 0 1 198,154 L198,192 Z" fill={lighterLit || reducedMotion ? "url(#nfWindowGlow)" : "#15171c"} stroke="rgba(236,234,228,.25)" strokeWidth="1.2" />
              {/* Windows */}
              <rect x="112" y="132" width="32" height="28" fill={lighterLit || reducedMotion ? "url(#nfWindowGlow)" : "#14161b"} stroke="rgba(236,234,228,.22)" strokeWidth="1" />
              <rect x="216" y="132" width="32" height="28" fill={lighterLit || reducedMotion ? "url(#nfWindowGlow)" : "#14161b"} stroke="rgba(236,234,228,.22)" strokeWidth="1" />
            </svg>

            {/* Interactive flip lighter matching hand-drawn sketch */}
            <button
              type="button"
              className="nf-lighter-btn"
              onClick={() => setLighterLit((v) => !v)}
              aria-label={lighterLit ? "Extinguish lighter flame" : "Spark lighter flame"}
              aria-pressed={lighterLit}
            >
              <svg viewBox="0 0 70 120" width="64" height="110" aria-hidden="true">
                {/* Flame */}
                <path
                  className="nf-flame"
                  d="M35,8 C44,24 46,35 35,44 C24,35 26,24 35,8 Z"
                  fill="#ffae42"
                />
                <path
                  className="nf-flame-core"
                  d="M35,19 C40,29 40,36 35,42 C30,36 30,29 35,19 Z"
                  fill="#fff4d1"
                />
                {/* Open lid */}
                <path d="M18,52 L8,26 L20,22 L28,50 Z" fill="#1b1c20" stroke="rgba(236,234,228,.45)" strokeWidth="1.2" />
                {/* Chimney */}
                <rect x="27" y="46" width="16" height="14" fill="#23252a" stroke="rgba(236,234,228,.35)" strokeWidth="1" />
                {/* Body */}
                <rect x="18" y="60" width="34" height="52" fill="#0d0e11" stroke="rgba(236,234,228,.45)" strokeWidth="1.5" />
                <line x1="23" y1="68" x2="23" y2="104" stroke="rgba(236,234,228,.18)" strokeWidth="1" />
              </svg>
            </button>
          </div>

          <p className="nf-caption">{SERVER_STORY_COPY.frame7.hint}</p>
        </section>

        {/* FRAME 8: Burning sides — scrolling inside the burning house */}
        <section id="frame-8" ref={frame8Ref} className="nf-f8-wrap" aria-label="Inside the burning house">
          <div className="nf-f8-sticky">
            <div
              className="nf-fire-edge left"
              aria-hidden="true"
              style={{ opacity: reducedMotion ? 0.5 : 0.25 + frame8Progress * 0.75 }}
            />
            <div
              className="nf-fire-edge right"
              aria-hidden="true"
              style={{ opacity: reducedMotion ? 0.5 : 0.25 + frame8Progress * 0.75 }}
            />

            <div className="nf-f8-lines">
              {SERVER_STORY_COPY.frame8.lines.map((line, i) => {
                const threshold = i / SERVER_STORY_COPY.frame8.lines.length;
                const lit = reducedMotion || frame8Progress >= threshold * 0.85;
                return (
                  <p
                    key={line}
                    className={`nf-f8-line ${lit ? "in" : ""}`}
                    style={{
                      opacity: lit ? 1 : 0.16,
                      transform: lit ? "translate3d(0,0,0)" : "translate3d(0,18px,0)"
                    }}
                  >
                    {line}
                  </p>
                );
              })}
            </div>
          </div>
        </section>

        {/* FRAME 9: Misty silhouette standing behind Server 248 SvS battle log */}
        <section id="frame-9" ref={frame9Ref} className="nf-scene nf-f9" aria-label="SvS battle log">
          <div className="nf-fog" aria-hidden="true" />
          <svg className="nf-silhouette" viewBox="0 0 260 440" aria-hidden="true">
            <defs>
              <filter id="nfBlur" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="8" />
              </filter>
            </defs>
            <g filter="url(#nfBlur)" fill="rgba(236,234,228,0.22)">
              <circle cx="130" cy="74" r="36" />
              <path d="M56,162 C56,128 84,114 130,114 C176,114 204,128 204,162 L214,310 L176,314 L168,430 L92,430 L84,314 L46,310 Z" />
            </g>
          </svg>

          <div className="nf-f9-content">
            <span className="nf-kicker">{SERVER_STORY_COPY.frame9.kicker}</span>
            <ul className="nf-svs-list">
              {data.svsLog.map((m, i) => (
                <li key={`${m.srv}-${i}`}>
                  <span className="nf-svs-dot" aria-hidden="true" />
                  <span>
                    <strong>248</strong> {m.war === "W" ? SERVER_STORY_COPY.frame9.wonLabel : SERVER_STORY_COPY.frame9.lostLabel}{" "}
                    <strong>#{m.srv}</strong>
                    {m.prep === "W" ? ` · ${SERVER_STORY_COPY.frame9.prepLabel} #${m.srv}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* FRAME 10: Glowing crimson eyes in pitch darkness + "BE PART OF US OR ELSE..." + bottom deck */}
        <section id="frame-10" ref={frame10Ref} className="nf-scene nf-f10" aria-label="Join Server 248">
          <div className="nf-crimson-vignette" aria-hidden="true" />
          <div className="nf-eyes" aria-hidden="true">
            <svg viewBox="0 0 360 110" width="320" height="98">
              <defs>
                <radialGradient id="nfEyeGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ff2e55" stopOpacity="0.95" />
                  <stop offset="55%" stopColor="#b1092a" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#07080a" stopOpacity="0" />
                </radialGradient>
              </defs>
              {/* Glow halos */}
              <ellipse cx="96" cy="58" rx="68" ry="42" fill="url(#nfEyeGlow)" />
              <ellipse cx="264" cy="58" rx="68" ry="42" fill="url(#nfEyeGlow)" />
              {/* Sharp angled brows matching sketch */}
              <path d="M40,34 L144,48" stroke="#eceae4" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M320,34 L216,48" stroke="#eceae4" strokeWidth="3.5" strokeLinecap="round" />
              {/* Almond eyes */}
              <path d="M52,60 Q96,38 140,62 Q96,82 52,60 Z" fill="#180207" stroke="#ff5574" strokeWidth="1.8" />
              <path d="M308,60 Q264,38 220,62 Q264,82 308,60 Z" fill="#180207" stroke="#ff5574" strokeWidth="1.8" />
              {/* Pupils */}
              <circle cx="96" cy="61" r="8" fill="#ff335c" />
              <circle cx="264" cy="61" r="8" fill="#ff335c" />
              <circle cx="96" cy="61" r="3" fill="#fff0f3" />
              <circle cx="264" cy="61" r="3" fill="#fff0f3" />
            </svg>
          </div>

          <h2 className="nf-f10-title">
            {SERVER_STORY_COPY.frame10.lines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </h2>

          {/* Sharp bottom deck strip: Tools | Guide | Graveyard | Bag */}
          <nav className="nf-f10-deck" aria-label="Quick command links">
            {SERVER_STORY_COPY.frame10.links.map((lk) => (
              <Link key={lk.href} href={lk.href} className="nf-deck-link">
                {lk.label}
              </Link>
            ))}
          </nav>

          {/* Single Replay story button — shown ONLY after loj-s248-story-done is saved */}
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
