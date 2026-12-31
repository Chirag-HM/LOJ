"use client";

import { useEffect, useRef } from "react";
import { SERVER_STORY_COPY } from "@/content/copy";
import type { ServerResultEntry } from "@/lib/story/types";

interface Frame9FrostedGlassProps {
  sectionRef: React.MutableRefObject<HTMLElement | null>;
  results: ServerResultEntry[];
  reducedMotion: boolean;
}

const HAND_LERP = 0.12;

/**
 * FRAME 9: Pale frosted-glass war record (#d9dadd -> #e8e8ea).
 * - Blurred human silhouette behind a static frosted-glass layer + subtle grain.
 * - Original SVG hand pressing on the glass, eased (lerp 0.12) toward pointer/touch,
 *   gentle idle drift, soft radial condensation fog tracking beneath the palm.
 * - Single requestAnimationFrame loop paused off-screen & when tab is hidden.
 * - Dark typography (>= 4.5:1 contrast) with results from data/server-results.json
 *   revealed one per scroll step.
 * - Reduced motion: still hand pose, zero tracking, all lines immediately readable.
 */
export function Frame9FrostedGlass({
  sectionRef,
  results,
  reducedMotion
}: Frame9FrostedGlassProps) {
  const handRef = useRef<HTMLDivElement | null>(null);
  const fogRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);

  useEffect(() => {
    const sectionEl = sectionRef.current;
    if (!sectionEl) return;

    if (reducedMotion) {
      itemRefs.current.forEach((el) => {
        if (!el) return;
        el.style.opacity = "1";
        el.style.transform = "none";
      });
      return;
    }

    let visible = false;
    let rafId = 0;
    let hasPointer = false;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    const initCenter = () => {
      const r = sectionEl.getBoundingClientRect();
      curX = r.width * 0.5;
      curY = r.height * 0.52;
      targetX = curX;
      targetY = curY;
    };
    initCenter();

    const updateScrollReveal = () => {
      const r = sectionEl.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const p9 = Math.max(0, Math.min(1, (vh * 0.9 - r.top) / (vh * 1.15)));
      sectionEl.style.setProperty("--p", p9.toFixed(4));
      itemRefs.current.forEach((el, i) => {
        if (!el) return;
        const start = 0.08 + i * 0.1;
        const local = Math.max(0, Math.min(1, (p9 - start) / 0.18));
        el.style.opacity = local.toFixed(3);
        el.style.transform = `translate3d(${((1 - local) * -22).toFixed(1)}px, 0, 0)`;
      });
    };

    const setPointer = (clientX: number, clientY: number) => {
      const r = sectionEl.getBoundingClientRect();
      if (clientY < r.top - 40 || clientY > r.bottom + 40) return;
      hasPointer = true;
      targetX = Math.max(40, Math.min(r.width - 40, clientX - r.left));
      targetY = Math.max(40, Math.min(r.height - 40, clientY - r.top));
    };

    const onPointerMove = (e: PointerEvent) => setPointer(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0] || e.changedTouches[0];
      if (t) setPointer(t.clientX, t.clientY);
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    let lastDrawMs = 0;

    const tick = (nowMs: number) => {
      rafId = 0;
      if (!visible || document.hidden) return;

      const isPhone = window.innerWidth < 768;
      if (isPhone && nowMs - lastDrawMs < 1000 / 24) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastDrawMs = nowMs;

      const r = sectionEl.getBoundingClientRect();
      let gx = targetX;
      let gy = targetY;
      if (!hasPointer) {
        // Gentle idle drift when no pointer or touch
        const t = nowMs * 0.00055;
        gx = r.width * 0.5 + Math.sin(t) * Math.min(140, r.width * 0.22);
        gy = r.height * 0.52 + Math.sin(t * 1.6) * Math.min(64, r.height * 0.12);
      }

      curX += (gx - curX) * HAND_LERP;
      curY += (gy - curY) * HAND_LERP;

      const tx = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0) translate(-50%, -50%)`;
      if (handRef.current) handRef.current.style.transform = tx;
      if (fogRef.current) fogRef.current.style.transform = tx;

      updateScrollReveal();
      rafId = window.requestAnimationFrame(tick);
    };

    const ensureRunning = () => {
      if (visible && !document.hidden && !rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        visible = Boolean(entries[0]?.isIntersecting);
        if (visible) ensureRunning();
        else stopLoop();
      },
      { threshold: 0.04 }
    );
    observer.observe(sectionEl);

    const onVisibility = () => {
      if (document.hidden) stopLoop();
      else ensureRunning();
    };
    const onResize = () => {
      initCenter();
      updateScrollReveal();
    };

    updateScrollReveal();
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("touchstart", onTouchMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("scroll", updateScrollReveal, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopLoop();
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchstart", onTouchMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("scroll", updateScrollReveal);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reducedMotion, sectionRef]);

  return (
    <section
      id="frame-9"
      ref={(el) => {
        sectionRef.current = el;
      }}
      className={`nf-scene f9-scene ${reducedMotion ? "f9-reduced" : ""}`}
      aria-label="SvS battle record"
    >
      {/* Blurred human silhouette behind the frosted glass */}
      <svg className="f9-silhouette" viewBox="0 0 260 440" aria-hidden="true">
        <defs>
          <filter id="f9SilBlur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="10" />
          </filter>
        </defs>
        <g filter="url(#f9SilBlur)" fill="rgba(46,50,58,0.28)">
          <circle cx="130" cy="76" r="38" />
          <path d="M54,166 C54,126 84,114 130,114 C176,114 206,126 206,166 L218,318 L176,322 L168,434 L92,434 L84,322 L42,318 Z" />
        </g>
      </svg>

      {/* Static frosted glass pane + subtle film grain */}
      <div className="f9-frost-pane" aria-hidden="true" />
      <div className="f9-grain" aria-hidden="true" />

      {/* Fog condensation patch + original SVG hand pressing against the glass */}
      <div ref={fogRef} className="f9-hand-fog" aria-hidden="true" />
      <div ref={handRef} className="f9-hand" aria-hidden="true">
        <svg viewBox="0 0 180 220" width="164" height="200">
          <defs>
            <radialGradient id="f9PalmGrad" cx="50%" cy="56%" r="54%">
              <stop offset="0%" stopColor="rgba(52,56,66,0.44)" />
              <stop offset="68%" stopColor="rgba(78,84,96,0.26)" />
              <stop offset="100%" stopColor="rgba(120,126,136,0.06)" />
            </radialGradient>
            <filter id="f9HandBlur" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.6" />
            </filter>
          </defs>
          <g filter="url(#f9HandBlur)" fill="url(#f9PalmGrad)">
            {/* Palm */}
            <path d="M58,128 C54,104 72,96 92,96 C114,96 130,108 130,132 L126,174 C122,192 108,200 90,200 C72,200 60,188 58,168 Z" />
            {/* Thumb */}
            <path d="M56,144 C38,136 24,118 28,104 C32,94 46,98 56,116 Z" />
            {/* Index finger */}
            <rect x="58" y="34" width="18" height="70" rx="9" transform="rotate(-6 67 69)" />
            {/* Middle finger */}
            <rect x="82" y="18" width="19" height="84" rx="9.5" />
            {/* Ring finger */}
            <rect x="106" y="32" width="18" height="74" rx="9" transform="rotate(5 115 69)" />
            {/* Pinky finger */}
            <rect x="128" y="58" width="15" height="58" rx="7.5" transform="rotate(12 135 87)" />
          </g>
        </svg>
      </div>

      {/* Foreground high-contrast dark content */}
      <div className="f9-content">
        <span className="f9-kicker">{SERVER_STORY_COPY.frame9.kicker}</span>
        <h2 className="f9-heading">{SERVER_STORY_COPY.frame9.heading}</h2>
        <p className="f9-subline">{SERVER_STORY_COPY.frame9.subline}</p>

        <ul className="f9-results-list">
          {results.map((entry, i) => {
            const isWin = entry.winner === "248";
            const opponent = isWin ? entry.opponentServer : entry.winner;
            const verb = isWin
              ? SERVER_STORY_COPY.frame9.wonLabel
              : SERVER_STORY_COPY.frame9.lostLabel;
            return (
              <li
                key={`${entry.winner}-${entry.opponentServer}-${entry.type}-${entry.date}-${i}`}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                className="f9-result-row"
              >
                <span className={`f9-dot ${isWin ? "win" : "loss"}`} aria-hidden="true" />
                <span className="f9-result-main">
                  <strong>248</strong> {verb} <strong>#{opponent}</strong>
                </span>
                <span className="f9-result-meta">
                  {entry.type.toUpperCase()} · {entry.date}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
