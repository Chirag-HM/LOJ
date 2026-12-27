"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { SERVER_STORY_COPY } from "@/content/copy";

interface Frame10EyesProps {
  sectionRef: React.MutableRefObject<HTMLElement | null>;
  reducedMotion: boolean;
  returningCompleted: boolean;
  onReplay: () => void;
}

const IRIS_RADIUS = 74;
const MAX_PUPIL_OFFSET = IRIS_RADIUS * 0.12; // 12% of iris radius
const LERP_FACTOR = 0.12;
const BLINK_CLOSE_MS = 120;
const BLINK_OPEN_MS = 160;
const BLINK_TOTAL_MS = BLINK_CLOSE_MS + BLINK_OPEN_MS;

function randomBlinkDelay(): number {
  return 4000 + Math.random() * 3000; // 4 to 7 seconds
}

function EyeSvg({
  side,
  pupilRef,
  lidRef
}: {
  side: "left" | "right";
  pupilRef: React.RefObject<SVGGElement | null>;
  lidRef: React.RefObject<SVGRectElement | null>;
}) {
  const isLeft = side === "left";
  const clipId = isLeft ? "f10ClipL" : "f10ClipR";
  const irisGradId = isLeft ? "f10IrisL" : "f10IrisR";
  const lidGradId = isLeft ? "f10LidL" : "f10LidR";
  // Soft predatory slope downward toward the center nose bridge
  const eyePath = isLeft
    ? "M26,76 C84,78 192,102 290,114 C272,170 212,186 154,182 C88,176 38,142 26,76 Z"
    : "M294,76 C236,78 128,102 30,114 C48,170 108,186 166,182 C232,176 282,142 294,76 Z";
  const cx = isLeft ? 164 : 156;
  const cy = 114;

  // 4 soft concentric lower-lid arcs at low opacity
  const lowerArcs = isLeft
    ? [
        { d: "M38,136 C68,176 112,190 162,190 C216,190 258,172 280,136", o: 0.42, w: 1.4 },
        { d: "M50,152 C80,186 122,198 168,197 C216,196 250,182 272,152", o: 0.3, w: 1.1 },
        { d: "M66,166 C94,194 130,204 172,203 C214,202 242,190 262,168", o: 0.22, w: 0.9 },
        { d: "M86,180 C112,200 140,208 176,207 C208,206 232,198 248,182", o: 0.14, w: 0.8 }
      ]
    : [
        { d: "M282,136 C252,176 208,190 158,190 C104,190 62,172 40,136", o: 0.42, w: 1.4 },
        { d: "M270,152 C240,186 198,198 152,197 C104,196 70,182 48,152", o: 0.3, w: 1.1 },
        { d: "M254,166 C226,194 190,204 148,203 C106,202 78,190 58,168", o: 0.22, w: 0.9 },
        { d: "M234,180 C208,200 180,208 144,207 C112,206 88,198 72,182", o: 0.14, w: 0.8 }
      ];

  return (
    <div className={`f10-eye f10-eye-${side}`}>
      {/* Static pre-blurred glow layer (filter never animated; opacity pulses gently) */}
      <div className="f10-eye-glow" aria-hidden="true" />

      <svg className="f10-eye-svg" viewBox="0 0 320 218" aria-hidden="true">
        <defs>
          <radialGradient id={irisGradId} cx="50%" cy="56%" r="54%">
            <stop offset="0%" stopColor="#ff1744" stopOpacity="1" />
            <stop offset="62%" stopColor="#bf1030" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#7a0a1c" stopOpacity="1" />
          </radialGradient>
          <linearGradient id={lidGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#050304" stopOpacity="0.82" />
            <stop offset="56%" stopColor="#050304" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#050304" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clipId}>
            <path d={eyePath} />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          {/* Softened iris container (static 1.5px blur via CSS class, never animated) */}
          <g className="f10-iris-soft">
            {/* Base lower-lit crimson iris */}
            <circle cx={cx} cy={cy + 8} r={IRIS_RADIUS + 28} fill={`url(#${irisGradId})`} />
            {/* Original organic subtle highlight crescent (not a bullseye) */}
            <path
              d={
                isLeft
                  ? `M${cx - 50},${cy + 28} Q${cx - 12},${cy + 62} ${cx + 42},${cy + 42} Q${cx + 8},${cy + 72} ${cx - 50},${cy + 28} Z`
                  : `M${cx + 50},${cy + 28} Q${cx + 12},${cy + 62} ${cx - 42},${cy + 42} Q${cx - 8},${cy + 72} ${cx + 50},${cy + 28} Z`
              }
              fill="rgba(255,140,162,0.34)"
            />
            {/* Delicate radial depth strokes */}
            <g stroke="rgba(122,10,28,0.28)" strokeWidth="1.2">
              <line x1={cx} y1={cy + 24} x2={cx - 44} y2={cy + 68} />
              <line x1={cx} y1={cy + 24} x2={cx + 46} y2={cy + 64} />
              <line x1={cx} y1={cy + 24} x2={cx - 18} y2={cy + 76} />
              <line x1={cx} y1={cy + 24} x2={cx + 20} y2={cy + 76} />
            </g>
            {/* Dark pupil moving up to 12% of iris radius */}
            <g ref={pupilRef} className="f10-pupil">
              <circle cx={cx} cy={cy + 14} r="31" fill="#090103" />
              <ellipse cx={cx - (isLeft ? 8 : -8)} cy={cy + 8} rx="5" ry="3.5" fill="rgba(255,180,196,0.22)" />
            </g>
          </g>

          {/* Soft dark upper lid shadow sloping toward center */}
          <path
            d={
              isLeft
                ? "M14,62 L308,108 L308,144 C214,118 96,98 14,104 Z"
                : "M306,62 L12,108 L12,144 C106,118 224,98 306,104 Z"
            }
            fill={`url(#${lidGradId})`}
          />

          {/* Clipped eyelid blink shutter — closes seamlessly INSIDE the eye shape (zero black rectangle!) */}
          <rect
            ref={lidRef}
            className="f10-eyelid-svg"
            x="0"
            y="60"
            width="320"
            height="140"
            fill="#050304"
          />
        </g>

        {/* Subtle low-opacity lower-lid arcs */}
        <g fill="none" stroke="#d91638" strokeLinecap="round">
          {lowerArcs.map((arc, idx) => (
            <path key={idx} d={arc.d} strokeWidth={arc.w} opacity={arc.o} />
          ))}
        </g>
      </svg>
    </div>
  );
}

/**
 * FRAME 10: Glowing soft crimson eyes in near-black darkness (#050304).
 * - Single requestAnimationFrame loop paused when off-screen or tab is hidden.
 * - Pupils ease toward pointer/touch (lerp 0.12, max 12% iris radius) or drift in a small figure-eight.
 * - Random blinks every 4-7s (120ms close, 160ms open), transform-only inside eye clipPath.
 * - Static under prefers-reduced-motion.
 */
export function Frame10Eyes({
  sectionRef,
  reducedMotion,
  returningCompleted,
  onReplay
}: Frame10EyesProps) {
  const leftPupilRef = useRef<SVGGElement | null>(null);
  const rightPupilRef = useRef<SVGGElement | null>(null);
  const leftLidRef = useRef<SVGRectElement | null>(null);
  const rightLidRef = useRef<SVGRectElement | null>(null);

  useEffect(() => {
    if (reducedMotion) {
      if (leftPupilRef.current) leftPupilRef.current.style.transform = "translate(0px, 0px)";
      if (rightPupilRef.current) rightPupilRef.current.style.transform = "translate(0px, 0px)";
      if (leftLidRef.current) leftLidRef.current.style.transform = "scaleY(0)";
      if (rightLidRef.current) rightLidRef.current.style.transform = "scaleY(0)";
      return;
    }

    const sectionEl = sectionRef.current;
    if (!sectionEl) return;

    let visible = false;
    let rafId = 0;
    let hasPointer = false;
    let targetX = 0;
    let targetY = 0;
    let curLX = 0;
    let curLY = 0;
    let curRX = 0;
    let curRY = 0;

    let blinkActive = false;
    let blinkStartMs = 0;
    let nextBlinkMs = performance.now() + randomBlinkDelay();

    const setPointer = (x: number, y: number) => {
      hasPointer = true;
      targetX = x;
      targetY = y;
    };

    const onPointerMove = (e: PointerEvent) => setPointer(e.clientX, e.clientY);
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0] || e.changedTouches[0];
      if (t) setPointer(t.clientX, t.clientY);
    };
    const onForceBlink = () => {
      blinkActive = true;
      blinkStartMs = performance.now();
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const stepEye = (
      el: SVGGElement | null,
      curX: number,
      curY: number,
      nowMs: number,
      phaseOffset: number
    ): [number, number] => {
      if (!el) return [curX, curY];
      let goalX = 0;
      let goalY = 0;
      if (hasPointer) {
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const vx = targetX - cx;
        const vy = targetY - cy;
        const dist = Math.hypot(vx, vy) || 1;
        const norm = Math.min(1, dist / 280);
        goalX = (vx / dist) * norm * MAX_PUPIL_OFFSET;
        goalY = (vy / dist) * norm * MAX_PUPIL_OFFSET;
      } else {
        // Gentle figure-eight idle drift within 12% radius
        const t = nowMs * 0.00055 + phaseOffset;
        goalX = Math.sin(t) * MAX_PUPIL_OFFSET * 0.72;
        goalY = Math.sin(t * 2) * MAX_PUPIL_OFFSET * 0.42;
      }
      const nx = curX + (goalX - curX) * LERP_FACTOR;
      const ny = curY + (goalY - curY) * LERP_FACTOR;
      el.style.transform = `translate(${nx.toFixed(2)}px, ${ny.toFixed(2)}px)`;
      return [nx, ny];
    };

    const tick = (nowMs: number) => {
      rafId = 0;
      if (!visible || document.hidden) return;

      [curLX, curLY] = stepEye(leftPupilRef.current, curLX, curLY, nowMs, 0);
      [curRX, curRY] = stepEye(rightPupilRef.current, curRX, curRY, nowMs, 0.15);

      // Blink state machine (close 120ms, open 160ms)
      let lidScale = 0;
      if (!blinkActive && nowMs >= nextBlinkMs) {
        blinkActive = true;
        blinkStartMs = nowMs;
      }
      if (blinkActive) {
        const elapsed = nowMs - blinkStartMs;
        if (elapsed <= BLINK_CLOSE_MS) {
          lidScale = elapsed / BLINK_CLOSE_MS;
        } else if (elapsed <= BLINK_TOTAL_MS) {
          lidScale = 1 - (elapsed - BLINK_CLOSE_MS) / BLINK_OPEN_MS;
        } else {
          blinkActive = false;
          nextBlinkMs = nowMs + randomBlinkDelay();
          lidScale = 0;
        }
      }
      const lidTransform = `scaleY(${Math.max(0, Math.min(1, lidScale)).toFixed(3)})`;
      if (leftLidRef.current) leftLidRef.current.style.transform = lidTransform;
      if (rightLidRef.current) rightLidRef.current.style.transform = lidTransform;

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
      { threshold: 0.05 }
    );
    observer.observe(sectionEl);

    const onVisibility = () => {
      if (document.hidden) stopLoop();
      else ensureRunning();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("touchstart", onTouch, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    window.addEventListener("s248:f10-blink", onForceBlink);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopLoop();
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("s248:f10-blink", onForceBlink);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reducedMotion, sectionRef]);

  return (
    <section
      id="frame-10"
      ref={(el) => {
        sectionRef.current = el;
      }}
      className="f10-scene"
      aria-label="Join Server 248"
    >
      {/* Tiled SVG film grain (<1 KB), stepped motion when motion allowed */}
      <div className="f10-grain" aria-hidden="true" />

      {/* Top third: pair of soft glowing crimson eyes, zero overlap */}
      <div className="f10-eyes-row" aria-hidden="true">
        <EyeSvg side="left" pupilRef={leftPupilRef} lidRef={leftLidRef} />
        <EyeSvg side="right" pupilRef={rightPupilRef} lidRef={rightLidRef} />
      </div>

      {/* Headline below the eyes */}
      <div className="f10-content">
        <h2 className="f10-title">
          <span className="f10-line">
            <span className="f10-w">BE PART OF</span>{" "}
            <span className="f10-r">US</span>
          </span>
          <span className="f10-line">
            <span className="f10-w">OR</span>{" "}
            <span className="f10-g">ELSE...</span>
          </span>
        </h2>

        {/* Footer links with >= 32px clearance above headline */}
        <nav className="f10-deck" aria-label="Quick command links">
          {SERVER_STORY_COPY.frame10.links.map((lk) => (
            <Link key={lk.href} href={lk.href} className="f10-deck-link">
              {lk.label}
            </Link>
          ))}
        </nav>

        {/* Single Replay story button — shown only on Frame 10 once finished */}
        {returningCompleted && (
          <button type="button" className="nf-raw-btn f10-replay" onClick={onReplay}>
            {SERVER_STORY_COPY.replayStoryBtn}
          </button>
        )}
      </div>
    </section>
  );
}
