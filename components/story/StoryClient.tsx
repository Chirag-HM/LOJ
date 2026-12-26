"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SERVER_STORY_COPY } from "@/content/copy";
import {
  addSpawnedIcon,
  computeHeroLayers,
  computeSatelliteStates,
  computeTrackOffset,
  ICON_LIFETIME_MS,
  pruneExpiredIcons
} from "@/lib/story/calc";
import type { ServerStoryData, SpawnedIcon } from "@/lib/story/types";

const LOADER_KEY = "loj-story-loader-seen";
const SCROLL_KEY = "loj-story-scroll-y";

interface StoryClientProps {
  data: ServerStoryData;
}

export function StoryClient({ data }: StoryClientProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [loaderOpen, setLoaderOpen] = useState(false);
  const [loaderStatus, setLoaderStatus] = useState(SERVER_STORY_COPY.loader.statusLoading);
  const [icons, setIcons] = useState<SpawnedIcon[]>([]);
  const [poppedCount, setPoppedCount] = useState(0);

  const [heroProgress, setHeroProgress] = useState(0);
  const [trackProgress, setTrackProgress] = useState(0);
  const [activeChapters, setActiveChapters] = useState<Record<string, boolean>>({});

  const heroRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLElement | null>(null);
  const iconSeqRef = useRef(0);
  const satRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const loaderClosedRef = useRef(false);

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

  // Detect reduced motion & initialize first-visit-per-session loader (max 3s)
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const prefersReduced = Boolean(mq?.matches);
    setReducedMotion(prefersReduced);

    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq?.addEventListener?.("change", onMq);

    // Restore scroll position when coming back via "Back to the orbit"
    if (window.location.hash === "#orbit") {
      try {
        const savedY = Number(window.sessionStorage.getItem(SCROLL_KEY) || "0");
        if (savedY > 0) {
          window.requestAnimationFrame(() => window.scrollTo({ top: savedY, behavior: "auto" }));
        }
      } catch {
        // Ignore storage errors
      }
      loaderClosedRef.current = true;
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

    // Close as soon as fonts, emblem SVG, and JSON data (already bundled) are ready
    const img = new window.Image();
    const imgReady = new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = data.icons.emblem;
    });
    const fontsReady =
      typeof document !== "undefined" && "fonts" in document
        ? document.fonts.ready.then(() => undefined)
        : Promise.resolve();

    Promise.all([imgReady, fontsReady]).then(() => {
      setLoaderStatus(SERVER_STORY_COPY.loader.statusReady);
      window.setTimeout(closeLoader, 350);
    });

    return () => {
      window.clearTimeout(maxTimer);
      mq?.removeEventListener?.("change", onMq);
    };
  }, [closeLoader, data.icons.emblem]);

  // Passive scroll + rAF transform-only loop (paused when tab is hidden or reduced motion)
  useEffect(() => {
    if (reducedMotion) return;

    let rafId = 0;
    let ticking = false;

    const update = () => {
      ticking = false;
      if (document.hidden) return;
      const vh = window.innerHeight || 1;

      if (trackRef.current) {
        const rect = trackRef.current.getBoundingClientRect();
        const total = Math.max(1, rect.height - vh);
        setTrackProgress(Math.max(0, Math.min(1, -rect.top / total)));
      }
      if (heroRef.current) {
        const rect = heroRef.current.getBoundingClientRect();
        const total = Math.max(1, rect.height - vh);
        setHeroProgress(Math.max(0, Math.min(1, -rect.top / total)));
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
  }, [reducedMotion]);

  // Chapter reveal observer (content stays visible immediately without JS; subtle reveal enhancement)
  useEffect(() => {
    if (reducedMotion || typeof IntersectionObserver === "undefined") {
      const all: Record<string, boolean> = {};
      data.chapters.forEach((c) => {
        all[c.id] = true;
      });
      setActiveChapters(all);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        setActiveChapters((prev) => {
          const next = { ...prev };
          for (const entry of entries) {
            if (entry.isIntersecting) {
              next[entry.target.id] = true;
            }
          }
          return next;
        });
      },
      { threshold: 0.2 }
    );

    data.chapters.forEach((c) => {
      const el = document.getElementById(c.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [data.chapters, reducedMotion]);

  const effectiveHeroP = reducedMotion ? 1 : heroProgress;
  const layers = computeHeroLayers(effectiveHeroP);
  const satStates = computeSatelliteStates(effectiveHeroP, data.satellites);
  const trackShiftPct = reducedMotion ? 0 : computeTrackOffset(trackProgress, data.dispatchPanels.length);

  const saveScrollBeforeLeave = () => {
    try {
      window.sessionStorage.setItem(SCROLL_KEY, String(Math.round(window.scrollY)));
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className={`st-root ${reducedMotion ? "st-reduced" : ""}`}>
      {/* 1. First-visit-per-session loading screen (<= 3s, interactive penguin/lion icons) */}
      {loaderOpen && (
        <div
          className="st-loader"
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
          <div className="st-loader-inner">
            <img
              src={data.icons.emblem}
              alt=""
              width={96}
              height={96}
              className="st-loader-emblem"
              aria-hidden="true"
            />
            <span className="st-kicker">{SERVER_STORY_COPY.loader.kicker}</span>
            <strong className="st-loader-title">{SERVER_STORY_COPY.loader.title}</strong>
            <p className="st-note">{SERVER_STORY_COPY.loader.hint}</p>
            <div className="st-loader-meta">
              <span role="status" aria-live="polite" className="st-status-msg">
                {loaderStatus}
              </span>
              <span className="st-popped mono">
                {SERVER_STORY_COPY.loader.poppedPrefix} {poppedCount}
              </span>
            </div>
            <button type="button" className="cta gold st-skip-btn" onClick={closeLoader}>
              {SERVER_STORY_COPY.loader.skipBtn}
            </button>
          </div>

          <div className="st-icon-layer" aria-hidden="true">
            {icons.map((ic) => (
              <img
                key={ic.id}
                src={ic.kind === "penguin" ? data.icons.penguin : data.icons.lion}
                alt=""
                width={ic.size}
                height={ic.size}
                className="st-pop-icon"
                style={{
                  left: ic.x - ic.size / 2,
                  top: ic.y - ic.size / 2,
                  width: ic.size,
                  height: ic.size
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* 2. Editorial Prologue (in-depth text BEFORE the orbit section) */}
      <main>
        <section className="st-prologue">
          <div className="st-prologue-in">
            <span className="st-kicker">{SERVER_STORY_COPY.prologue.kicker}</span>
            <h1 className="st-prologue-title">{SERVER_STORY_COPY.prologue.heading}</h1>
            <p className="st-lead">{SERVER_STORY_COPY.prologue.lead}</p>
            <p className="st-prose">{SERVER_STORY_COPY.prologue.body}</p>
            <div className="st-prologue-stats">
              {SERVER_STORY_COPY.prologue.stats.map((st) => (
                <div key={st.label} className="st-stat-cell">
                  <strong>{st.value}</strong>
                  <span>{st.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Creative Awwwards horizontal-scrubbed dispatch track driven by vertical scroll (zero sideways overflow) */}
        <section
          className={`st-track-section ${reducedMotion ? "reduced" : ""}`}
          ref={trackRef}
          aria-label={SERVER_STORY_COPY.prologue.trackHeading}
        >
          <div className="st-track-sticky">
            <div className="st-track-head">
              <span className="st-kicker">{SERVER_STORY_COPY.prologue.trackKicker}</span>
              <h2>{SERVER_STORY_COPY.prologue.trackHeading}</h2>
            </div>
            <div className="st-track-viewport">
              <div
                className="st-track-rail"
                style={{
                  width: reducedMotion ? "100%" : `${data.dispatchPanels.length * 100}%`,
                  transform: reducedMotion ? "none" : `translate3d(${trackShiftPct}%, 0, 0)`
                }}
              >
                {data.dispatchPanels.map((panel) => (
                  <article key={panel.code} className="st-dispatch-card">
                    <span className="st-dispatch-code mono">{panel.code}</span>
                    <h3>{panel.title}</h3>
                    <p>{panel.body}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Pinned 300vh Orbit Hero */}
        <section id="orbit" className="st-hero" ref={heroRef} aria-label={SERVER_STORY_COPY.hero.ariaLabel}>
          <div className="st-hero-sticky">
            <div className="st-hero-words" aria-hidden="true">
              <span
                className="st-word-top"
                style={{ transform: `translate3d(${layers.topWordX}%, 0, 0)` }}
              >
                {SERVER_STORY_COPY.hero.wordTop}
              </span>
              <span
                className="st-word-bottom"
                style={{ transform: `translate3d(${layers.bottomWordX}%, 0, 0)` }}
              >
                {SERVER_STORY_COPY.hero.wordBottom}
              </span>
            </div>

            <div className="st-orbit-stage">
              <div
                className="st-emblem-center"
                style={{
                  transform: `scale(${layers.emblemScale})`,
                  opacity: layers.emblemOpacity
                }}
              >
                <img
                  src={data.icons.emblem}
                  alt="Server 248 emblem"
                  width={180}
                  height={180}
                />
              </div>

              <nav className="st-sat-ring" aria-label={SERVER_STORY_COPY.hero.ariaLabel}>
                {data.satellites.map((sat, idx) => {
                  const st = satStates[sat.id];
                  const rad = (sat.angleDeg * Math.PI) / 180;
                  const xPct = 50 + Math.cos(rad) * 39;
                  const yPct = 50 + Math.sin(rad) * 39;
                  return (
                    <Link
                      key={sat.id}
                      href={sat.href}
                      ref={(el) => {
                        satRefs.current[idx] = el;
                      }}
                      className="st-sat-link"
                      aria-label={`Open ${sat.label} page`}
                      onClick={saveScrollBeforeLeave}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                          e.preventDefault();
                          satRefs.current[(idx + 1) % data.satellites.length]?.focus();
                        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                          e.preventDefault();
                          satRefs.current[
                            (idx - 1 + data.satellites.length) % data.satellites.length
                          ]?.focus();
                        }
                      }}
                      style={{
                        left: `${xPct}%`,
                        top: `${yPct}%`,
                        opacity: reducedMotion ? 1 : Math.max(0.25, st.opacity),
                        transform: reducedMotion
                          ? "none"
                          : `translate(-50%, -50%) translate3d(0, ${st.offsetY}px, 0) scale(${st.scale})`
                      }}
                    >
                      <span className="st-sat-dot" aria-hidden="true" />
                      <span>{sat.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <p className="st-hero-sub" style={{ opacity: reducedMotion ? 1 : Math.max(0.6, layers.subtitleOpacity) }}>
              {SERVER_STORY_COPY.hero.subtitle}
            </p>
          </div>
        </section>

        {/* 4. Five Full-Viewport Story Chapters */}
        <section className="st-chapters" aria-label={SERVER_STORY_COPY.chaptersIntro.heading}>
          {data.chapters.map((ch) => {
            const revealed = reducedMotion || activeChapters[ch.id] !== false;
            return (
              <article
                key={ch.id}
                id={ch.id}
                className={`st-chapter ${revealed ? "in" : ""}`}
              >
                <div className="st-chapter-sticky-lbl" aria-hidden="true">
                  {ch.label}
                </div>
                <div className="st-chapter-card">
                  <span className="st-kicker">{ch.label}</span>
                  <h2>{ch.heading}</h2>
                  <p className="st-lead">{ch.summary}</p>
                  <p className="st-prose">{ch.detail}</p>
                </div>
              </article>
            );
          })}
        </section>
      </main>

      <footer className="st-footer">{SERVER_STORY_COPY.disclaimer}</footer>
    </div>
  );
}
