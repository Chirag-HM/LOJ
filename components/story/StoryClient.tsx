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
const RING_RADIUS = 44;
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
    setFrame4Progress(0);
    setFrame5Progress(0);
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

  // Initial state: admin flag, reduced-motion, localStorage completion, sessionStorage loader, and #orbit return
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

  // Close loader shortly after hitting 100%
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
      setOverallProgress(Math.max(0, Math.min(1, scrollY / docMax)));

      // Track exact visible frame relative to viewport midline for ?admin=1 HUD label
      const midY = vh * 0.5;
      const frameEntries: Array<[StorySceneId, HTMLElement | null]> = [
        ["frame-2", frame2Ref.current],
        ["frame-3", frame3Ref.current],
        ["frame-4", frame4Ref.current],
        ["frame-5", frame5Ref.current],
        ["frame-5-1", orbitRef.current],
        ["frame-6", frame6Ref.current]
      ];
      let detected: StorySceneId = scrollProgressToScene(Math.max(0, Math.min(1, scrollY / docMax)));
      for (const [id, el] of frameEntries) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= midY && r.bottom >= midY) {
          detected = id;
          break;
        }
      }
      setActiveScene(detected);

      // Frame 3: first scroll into view fires the bullet
      if (frame3Ref.current) {
        const r3 = frame3Ref.current.getBoundingClientRect();
        if (r3.top < vh * 0.55 && r3.bottom > vh * 0.1) {
          setBulletFired(true);
        }
      }

      // Frame 4: polygon shards crack & fall
      if (frame4Ref.current) {
        const r4 = frame4Ref.current.getBoundingClientRect();
        const total4 = Math.max(1, r4.height - vh * 0.4);
        const p4 = Math.max(0, Math.min(1, (vh * 0.25 - r4.top) / total4));
        setFrame4Progress(p4);
      }

      // Frame 5: words spread one step per scroll, then FAP/SIN/KTM rise
      if (frame5Ref.current) {
        const r5 = frame5Ref.current.getBoundingClientRect();
        const total5 = Math.max(1, r5.height - vh);
        const p5 = Math.max(0, Math.min(1, -r5.top / total5));
        setFrame5Progress(p5);
      }

      // Frame 5.1: subtle orbit rotation driven by scroll position
      if (orbitRef.current) {
        const ro = orbitRef.current.getBoundingClientRect();
        const po = Math.max(0, Math.min(1, (vh - ro.top) / (vh * 2)));
        setOrbitRotDeg(po * 48);
      }

      // Frame 6 reached: mark story completed in localStorage
      if (frame6Ref.current) {
        const r6 = frame6Ref.current.getBoundingClientRect();
        if (r6.top < vh * 0.6) markCompleted();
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
    <div className={`ss2-root ${reducedMotion ? "ss2-reduced" : ""}`}>
      {/* Persistent Skip story bar + scroll progress indicator (FRAME N only with ?admin=1) */}
      <div className="ss2-top-hud">
        <div className="ss2-progress-track" aria-hidden="true">
          <div
            className="ss2-progress-fill"
            style={{ transform: `scaleX(${reducedMotion ? 1 : overallProgress})` }}
          />
        </div>
        <div className="ss2-hud-row">
          {isAdmin ? (
            <span className="ss2-scene-tag mono">{sceneLabel}</span>
          ) : (
            <span className="ss2-hud-spacer" aria-hidden="true" />
          )}
          <div className="ss2-hud-actions">
            <a
              href="#orbit"
              className="ss2-skip-link"
              onClick={(e) => {
                e.preventDefault();
                jumpToOrbit();
              }}
            >
              {SERVER_STORY_COPY.skipStoryBtn}
            </a>
          </div>
        </div>
      </div>

      {/* FRAME 1: Loading screen (glitching vertical lines <= 3Hz, circular progress ring, penguin/lion icons) */}
      {loaderOpen && (
        <div
          className="ss2-loader"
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
            <div className="ss2-glitch-lines" aria-hidden="true">
              <span className="gl-1" />
              <span className="gl-2" />
              <span className="gl-3" />
              <span className="gl-4" />
            </div>
          )}

          <div className="ss2-loader-core">
            <div className="ss2-ring-wrap">
              <svg viewBox="0 0 110 110" width="110" height="110" aria-hidden="true">
                <circle cx="55" cy="55" r={RING_RADIUS} fill="none" stroke="#252c3e" strokeWidth="6" />
                <circle
                  cx="55"
                  cy="55"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#f0c26b"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 55 55)"
                />
              </svg>
              <span className="ss2-ring-pct mono">{loadPercent}%</span>
            </div>
            <strong className="ss2-loader-title">{SERVER_STORY_COPY.loader.title}</strong>
            <p className="ss2-note">{SERVER_STORY_COPY.loader.hint}</p>
            <div role="status" aria-live="polite" className="ss2-note">
              {loadPercent >= 100
                ? SERVER_STORY_COPY.loader.statusReady
                : SERVER_STORY_COPY.loader.statusLoading}
            </div>
            <div className="ss2-popped mono">
              {SERVER_STORY_COPY.loader.poppedPrefix} {poppedCount}
            </div>
            <button type="button" className="cta gold ss2-btn" onClick={closeLoader}>
              {SERVER_STORY_COPY.loader.skipBtn}
            </button>
          </div>

          <div className="ss2-icon-layer" aria-hidden="true">
            {icons.map((ic) => (
              <img
                key={ic.id}
                src={ic.kind === "penguin" ? data.icons.penguin : data.icons.lion}
                alt=""
                width={ic.size}
                height={ic.size}
                className="ss2-pop-icon"
                style={{ left: ic.x - ic.size / 2, top: ic.y - ic.size / 2, width: ic.size, height: ic.size }}
              />
            ))}
          </div>
        </div>
      )}

      <main>
        {/* FRAME 2: Giant 248 background + "You are not alone" + scroll arrow */}
        <section id="frame-2" ref={frame2Ref} className="ss2-scene ss2-f2" aria-label="Intro">
          <div className="ss2-bg-248" aria-hidden="true">
            {SERVER_STORY_COPY.frame2.bgNumber}
          </div>
          <div className="ss2-fg">
            <h1 className="ss2-fade-in">{SERVER_STORY_COPY.frame2.headline}</h1>
            <a href="#frame-3" className="ss2-scroll-arrow">
              <span>{SERVER_STORY_COPY.frame2.scrollHint}</span>
              <span aria-hidden="true" className="ss2-arrow-glyph">↓</span>
            </a>
          </div>
        </section>

        {/* FRAME 3: Centered "248" hit by bullet on first scroll OR click/tap */}
        <section
          id="frame-3"
          ref={frame3Ref}
          className={`ss2-scene ss2-f3 ${bulletFired ? "fired" : ""}`}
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
          <div className="ss2-f3-num" aria-hidden="true">
            {SERVER_STORY_COPY.frame3.bgNumber}
          </div>
          {!reducedMotion && (
            <>
              <div className="ss2-bullet" aria-hidden="true" />
              <div className="ss2-impact-ring" aria-hidden="true" />
            </>
          )}
          <p className="ss2-f3-prompt">{SERVER_STORY_COPY.frame3.prompt}</p>
        </section>

        {/* FRAME 4: Giant "248" visibly cracks into 7 polygon shards with 1px gold edges */}
        <section id="frame-4" ref={frame4Ref} className="ss2-f4-wrap" aria-label="Shatter transition">
          <div className="ss2-f4-sticky">
            {reducedMotion ? (
              <div className="ss2-f4-static-num" aria-hidden="true">248</div>
            ) : (
              <div className="ss2-shard-stage" aria-hidden="true">
                {shards.map((s) => (
                  <div
                    key={s.id}
                    className="ss2-shard"
                    style={{
                      clipPath: s.clipPath,
                      opacity: s.opacity,
                      transform: `translate3d(${s.xPct}%, ${s.yPct}%, 0) rotate(${s.rotateDeg}deg)`
                    }}
                  >
                    <span className="ss2-shard-num">248</span>
                    <svg
                      className="ss2-shard-edge"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <polygon
                        points={shardPolygonPoints(s.clipPath)}
                        fill="none"
                        stroke="rgba(240, 194, 107, 0.35)"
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

        {/* FRAME 5: "It is weird!" -> words spread -> FAP / SIN / KTM rise */}
        <section id="frame-5" ref={frame5Ref} className="ss2-f5-wrap" aria-label="Three alliances reveal">
          <div className="ss2-f5-sticky">
            <h2 className="ss2-f5-line1">{SERVER_STORY_COPY.frame5.line1}</h2>

            <div className="ss2-spread-row" aria-label={SERVER_STORY_COPY.frame5.spreadWords.join(" ")}>
              {SERVER_STORY_COPY.frame5.spreadWords.map((word, i) => (
                <span
                  key={word}
                  className="ss2-spread-word"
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
              className="ss2-box-row"
              style={{
                opacity: reducedMotion ? 1 : Math.max(0.25, spread.boxesRiseProgress),
                transform: reducedMotion
                  ? "none"
                  : `translate3d(0, ${(1 - spread.boxesRiseProgress) * 90}px, 0)`
              }}
            >
              {data.alliances.map((a) => (
                <button
                  key={a.tag}
                  type="button"
                  className="ss2-alliance-box"
                  style={{ ["--ac" as string]: a.accent }}
                  onClick={() => jumpToOrbit(a.tag)}
                  aria-label={`Open ${a.heading} in the orbit`}
                >
                  <strong>{a.tag}</strong>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* FRAME 5.1: Orbit scene ("248" center, FAP / SIN / KTM orbiting, plain text GBK mention) */}
        <section id="orbit" ref={orbitRef} className="ss2-scene ss2-f51" aria-label={SERVER_STORY_COPY.frame51.orbitAria}>
          <div className="ss2-orbit-stage">
            <div className="ss2-orbit-ring-line" aria-hidden="true" />
            <div className="ss2-orbit-center">
              <span>{SERVER_STORY_COPY.frame51.centerNumber}</span>
            </div>

            <nav className="ss2-orbit-nav" aria-label={SERVER_STORY_COPY.frame51.orbitAria}>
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
                    className={`ss2-orbit-node ${isSelected ? "selected" : ""}`}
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

          <div className="ss2-f51-notes">
            <p className="ss2-tap-hint">{SERVER_STORY_COPY.frame51.tapHint}</p>
            {/* Plain text, intentionally NOT a link */}
            <p className="ss2-gbk">{data.gbkMention || SERVER_STORY_COPY.frame51.gbkMention}</p>
          </div>
        </section>

        {/* FRAME 6: "Aren't you curious?" / "Just ask - SvS" + single Replay story + admin-only TODO-FRAME-7 */}
        <section id="frame-6" ref={frame6Ref} className="ss2-scene ss2-f6" aria-label="Curiosity teaser">
          <div className="ss2-f6-inner">
            <h2 className="ss2-f6-q">{SERVER_STORY_COPY.frame6.question}</h2>
            <p className="ss2-f6-a">{SERVER_STORY_COPY.frame6.answer}</p>
            <p className="ss2-support">{SERVER_STORY_COPY.frame6.svsExplain}</p>
            {returningCompleted && (
              <button type="button" className="ss2-replay-btn" style={{ marginTop: 14 }} onClick={replayStory}>
                {SERVER_STORY_COPY.replayStoryBtn}
              </button>
            )}
          </div>
          {isAdmin && (
            <div className="ss2-todo-f7" data-marker="TODO-FRAME-7" aria-label="Admin placeholder for Frame 7">
              <span className="mono">{SERVER_STORY_COPY.frame6.todoMarker}</span>
            </div>
          )}
        </section>
      </main>

      <footer className="ss2-footer">{SERVER_STORY_COPY.disclaimer}</footer>
    </div>
  );
}
