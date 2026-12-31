"use client";

import {
  CLOCK_MODE_EVENT,
  formatLiveClock,
  readClockMode,
  type ClockMode
} from "@/lib/guides/time";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode
} from "react";

/* ---------------- 1. Magnetic Button ---------------- */
interface MagneticButtonProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  href?: string;
  reducedMotion?: boolean;
  ariaLabel?: string;
}

export function MagneticButton({
  children,
  className = "",
  onClick,
  href,
  reducedMotion = false,
  ariaLabel
}: MagneticButtonProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 260, damping: 18, mass: 0.4 });
  const sy = useSpring(y, { stiffness: 260, damping: 18, mass: 0.4 });

  const onMove = (e: ReactMouseEvent<HTMLElement>) => {
    if (reducedMotion) return;
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    x.set(dx * 0.24);
    y.set(dy * 0.24);
  };
  const onLeave = () => {
    x.set(0);
    y.set(0);
  };

  if (href) {
    return (
      <motion.a
        href={href}
        className={className}
        aria-label={ariaLabel}
        style={reducedMotion ? undefined : { x: sx, y: sy }}
        onMouseMove={onMove}
        onMouseLeave={onLeave}
      >
        {children}
      </motion.a>
    );
  }
  return (
    <motion.button
      type="button"
      className={className}
      aria-label={ariaLabel}
      style={reducedMotion ? undefined : { x: sx, y: sy }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      onClick={onClick}
    >
      {children}
    </motion.button>
  );
}

/* ---------------- 2. 3D Perspective Tilt Card with Moving Specular Sheen ---------------- */
interface TiltCard3DProps {
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  reducedMotion?: boolean;
  onClick?: () => void;
  role?: string;
  ariaSelected?: boolean;
  ariaLabel?: string;
}

export function TiltCard3D({
  children,
  className = "",
  style,
  reducedMotion = false,
  onClick,
  role,
  ariaSelected,
  ariaLabel
}: TiltCard3DProps) {
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const gx = useMotionValue(50);
  const gy = useMotionValue(50);
  const srx = useSpring(rx, { stiffness: 220, damping: 20 });
  const sry = useSpring(ry, { stiffness: 220, damping: 20 });
  const sheenBg = useTransform(
    [gx, gy],
    ([lx, ly]) =>
      `radial-gradient(circle at ${lx}% ${ly}%, rgba(255,244,210,0.16) 0%, transparent 62%)`
  );

  const handleMove = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (reducedMotion) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / Math.max(1, r.width);
    const py = (e.clientY - r.top) / Math.max(1, r.height);
    ry.set((px - 0.5) * 14);
    rx.set((0.5 - py) * 12);
    gx.set(Math.round(px * 100));
    gy.set(Math.round(py * 100));
  };

  const handleLeave = () => {
    rx.set(0);
    ry.set(0);
    gx.set(50);
    gy.set(50);
  };

  return (
    <motion.button
      type="button"
      role={role}
      aria-selected={ariaSelected}
      aria-label={ariaLabel}
      className={`sc-tilt-card ${className}`}
      style={{
        ...style,
        transformPerspective: 900,
        rotateX: reducedMotion ? 0 : srx,
        rotateY: reducedMotion ? 0 : sry
      }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      onClick={onClick}
    >
      {!reducedMotion && (
        <motion.span className="sc-tilt-sheen" aria-hidden="true" style={{ background: sheenBg }} />
      )}
      {children}
    </motion.button>
  );
}

/* ---------------- 3. Interactive Constellation + Cursor Glow Trail Canvas ---------------- */
interface StarNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface TrailPt {
  x: number;
  y: number;
  life: number;
}

export function CinemaConstellationCanvas({
  active,
  soundLevelRef
}: {
  active: boolean;
  soundLevelRef: React.MutableRefObject<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = window.innerWidth || 1280;
    let h = window.innerHeight || 720;
    let isMobile = w < 768;
    let rafId = 0;
    let ptrX = -999;
    let ptrY = -999;
    let fine = false;
    try {
      fine = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;
    } catch {
      fine = false;
    }

    const starCount = isMobile ? 22 : 42;
    let stars: StarNode[] = [];
    const trail: TrailPt[] = [];

    const seed = () => {
      w = window.innerWidth || 1280;
      h = window.innerHeight || 720;
      isMobile = w < 768;
      canvas.width = w;
      canvas.height = h;
      stars = Array.from({ length: starCount }, (_, i) => ({
        x: ((i * 197 + 41) % 1000) / 1000 * w,
        y: ((i * 353 + 83) % 1000) / 1000 * h,
        vx: (((i * 29) % 100) / 100 - 0.5) * 0.28,
        vy: (((i * 47) % 100) / 100 - 0.5) * 0.28,
        r: 1 + (i % 3) * 0.45
      }));
    };

    const onMove = (e: PointerEvent) => {
      if (!fine) return;
      ptrX = e.clientX;
      ptrY = e.clientY;
      trail.push({ x: ptrX, y: ptrY, life: 1 });
      if (trail.length > 18) trail.shift();
    };
    const onLeave = () => {
      ptrX = -999;
      ptrY = -999;
    };

    const tick = () => {
      rafId = 0;
      if (!document.hidden) {
        const audioAmp = soundLevelRef.current; // 0..1 optional sound reactivity
        ctx.clearRect(0, 0, w, h);

        // Constellation nodes & subtle links
        const linkDist = isMobile ? 105 : 138;
        const linkDistSq = linkDist * linkDist;
        const speedMul = 1 + audioAmp * 1.4;

        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          s.x += s.vx * speedMul;
          s.y += s.vy * speedMul;
          if (s.x < 0) s.x = w;
          if (s.x > w) s.x = 0;
          if (s.y < 0) s.y = h;
          if (s.y > h) s.y = 0;

          // Star dot
          const starA = 0.28 + audioAmp * 0.35;
          ctx.fillStyle = `rgba(230,190,106,${starA.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r + audioAmp * 0.9, 0, Math.PI * 2);
          ctx.fill();

          // Links between stars
          for (let j = i + 1; j < stars.length; j++) {
            const b = stars[j];
            const dx = b.x - s.x;
            const dy = b.y - s.y;
            const dSq = dx * dx + dy * dy;
            if (dSq > linkDistSq) continue;
            const op = (1 - Math.sqrt(dSq) / linkDist) * (0.14 + audioAmp * 0.14);
            ctx.strokeStyle = `rgba(242,235,220,${op.toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }

          // Interactive cursor snap lines
          if (fine && ptrX > -500) {
            const cdx = ptrX - s.x;
            const cdy = ptrY - s.y;
            const cdSq = cdx * cdx + cdy * cdy;
            if (cdSq < 180 * 180) {
              const cop = (1 - Math.sqrt(cdSq) / 180) * 0.32;
              ctx.strokeStyle = `rgba(230,190,106,${cop.toFixed(3)})`;
              ctx.lineWidth = 0.9;
              ctx.beginPath();
              ctx.moveTo(s.x, s.y);
              ctx.lineTo(ptrX, ptrY);
              ctx.stroke();
            }
          }
        }

        // Smooth fading cursor glow trail (desktop only)
        if (fine && trail.length > 1) {
          for (let i = trail.length - 1; i >= 0; i--) {
            trail[i].life -= 0.055;
            if (trail[i].life <= 0) trail.splice(i, 1);
          }
          for (let i = 1; i < trail.length; i++) {
            const a = trail[i - 1];
            const b = trail[i];
            ctx.strokeStyle = `rgba(230,190,106,${(b.life * 0.42).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.8, b.life * 3.5);
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    seed();
    rafId = window.requestAnimationFrame(tick);
    window.addEventListener("resize", seed, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", seed);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [active, soundLevelRef]);

  if (!active) return null;
  return <canvas ref={canvasRef} className="sc-constellation" aria-hidden="true" />;
}

/* ---------------- 4. Morphing Geometric Alliance Shape (Diamond -> Circle -> Hexagon) ---------------- */
export function MorphingShapeSvg({
  step,
  color = "#e6be6a",
  size = 120
}: {
  step: number; // 0 = diamond (FAP), 1 = circle-ish octo (SIN), 2 = hexagon (KTM)
  color?: string;
  size?: number;
}) {
  const paths = [
    // Diamond (FAP)
    "M50,6 L94,50 L94,50 L50,94 L6,50 L6,50 Z",
    // Octagon / near-circle (SIN)
    "M50,8 L80,20 L92,50 L80,80 L50,92 L20,80 L8,50 L20,20 Z",
    // Hexagon (KTM)
    "M50,8 L88,29 L88,71 L50,92 L12,71 L12,29 Z"
  ];
  const idx = Math.max(0, Math.min(2, Math.round(step)));
  // Normalized 6-point morph paths so CSS/Framer interpolate smoothly with zero jump
  const morphD = [
    "M50,6 L92,50 L72,72 L50,94 L28,72 L8,50 Z",
    "M50,8 L86,26 L86,74 L50,92 L14,74 L14,26 Z",
    "M50,10 L90,34 L76,88 L50,88 L24,88 L10,34 Z"
  ];
  void paths;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="sc-morph-svg">
      <motion.path
        animate={{ d: morphD[idx], stroke: color }}
        transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        fill="rgba(11,10,9,0.55)"
        strokeWidth="2"
      />
      <motion.circle
        cx="50"
        cy="50"
        r="12"
        animate={{ fill: color }}
        transition={{ duration: 0.4 }}
        opacity="0.24"
      />
      <motion.circle
        cx="50"
        cy="50"
        r="4"
        animate={{ fill: color }}
        transition={{ duration: 0.4 }}
      />
    </svg>
  );
}

/* ---------------- 5. Global Click Ripple Overlay ---------------- */
interface RippleItem {
  id: number;
  x: number;
  y: number;
}

export function ClickRippleLayer({ enabled }: { enabled: boolean }) {
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const seqRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const onDown = (e: PointerEvent) => {
      seqRef.current += 1;
      const id = seqRef.current;
      setRipples((prev) => [...prev.slice(-4), { id, x: e.clientX, y: e.clientY }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 650);
    };
    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => window.removeEventListener("pointerdown", onDown);
  }, [enabled]);

  if (!enabled || ripples.length === 0) return null;
  return (
    <div className="sc-ripple-layer" aria-hidden="true">
      {ripples.map((r) => (
        <span key={r.id} className="sc-ripple-ring" style={{ left: r.x, top: r.y }} />
      ))}
    </div>
  );
}

/* ---------------- 6. Optional Web Audio Harmonic Drone + Live Equalizer ---------------- */
export function useSoundPulse(soundLevelRef: React.MutableRefObject<number>) {
  const [on, setOn] = useState(false);
  const [bars, setBars] = useState<number[]>([0.2, 0.3, 0.25, 0.35]);
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const rafRef = useRef(0);

  const stop = useCallback(() => {
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    try {
      ctxRef.current?.close();
    } catch {
      // ignore
    }
    ctxRef.current = null;
    gainRef.current = null;
    soundLevelRef.current = 0;
    setOn(false);
    setBars([0.2, 0.2, 0.2, 0.2]);
  }, [soundLevelRef]);

  const toggle = useCallback(() => {
    if (on) {
      stop();
      return;
    }
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ac = new AC();
      const osc1 = ac.createOscillator();
      const osc2 = ac.createOscillator();
      const gain = ac.createGain();
      const analyser = ac.createAnalyser();
      analyser.fftSize = 32;

      osc1.type = "sine";
      osc1.frequency.value = 110; // warm A2 drone
      osc2.type = "triangle";
      osc2.frequency.value = 164.81; // subtle fifth E3
      gain.gain.value = 0.03;

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(analyser);
      analyser.connect(ac.destination);
      osc1.start();
      osc2.start();

      ctxRef.current = ac;
      gainRef.current = gain;
      setOn(true);

      const data = new Uint8Array(analyser.frequencyBinCount);
      let frame = 0;
      const loop = (t: number) => {
        analyser.getByteTimeDomainData(data);
        const pulse = 0.35 + 0.3 * Math.sin(t * 0.0022) + 0.15 * Math.sin(t * 0.0053);
        soundLevelRef.current = Math.max(0.05, Math.min(1, pulse));
        frame += 1;
        if (frame % 4 === 0) {
          setBars([
            0.25 + 0.65 * Math.abs(Math.sin(t * 0.004)),
            0.3 + 0.65 * Math.abs(Math.sin(t * 0.0055 + 1.1)),
            0.2 + 0.7 * Math.abs(Math.sin(t * 0.0038 + 2.2)),
            0.35 + 0.55 * Math.abs(Math.sin(t * 0.0061 + 0.6))
          ]);
        }
        rafRef.current = window.requestAnimationFrame(loop);
      };
      rafRef.current = window.requestAnimationFrame(loop);
    } catch {
      stop();
    }
  }, [on, soundLevelRef, stop]);

  useEffect(() => stop, [stop]);

  return { on, bars, toggle };
}

/* ---------------- 7. Full-Document 10-Chapter Progress Rail + Velocity + CMD ---------------- */
export const STORY_CHAPTERS = [
  { id: "frame-2", code: "01", label: "OPENING" },
  { id: "frame-3", code: "02", label: "MANIFESTO" },
  { id: "orbit", code: "03", label: "IT'S WEIRD" },
  { id: "frame-4", code: "04", label: "PLAYBOOK" },
  { id: "sc-deck", code: "05", label: "RECORD" },
  { id: "sc-oath", code: "06", label: "OATH" },
  { id: "frame-6", code: "07", label: "SVS" },
  { id: "frame-7", code: "08", label: "INFERNO" },
  { id: "frame-9", code: "09", label: "GLASS" },
  { id: "frame-10", code: "10", label: "FINALE" }
] as const;

export function ChapterProgressRail({
  pct,
  activeIdx,
  velocity,
  soundOn,
  soundBars,
  onToggleSound,
  onOpenCmd
}: {
  pct: number;
  activeIdx: number;
  velocity: number;
  soundOn: boolean;
  soundBars: number[];
  onToggleSound: () => void;
  onOpenCmd: () => void;
}) {
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <aside className="sc-chap-rail" aria-label="Story chapters">
      <div className="sc-gauge" title={`${Math.round(pct * 100)}%`}>
        <svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">
          <circle cx="17" cy="17" r={r} fill="none" stroke="rgba(242,235,220,.16)" strokeWidth="2" />
          <circle
            cx="17"
            cy="17"
            r={r}
            fill="none"
            stroke="#e6be6a"
            strokeWidth="2"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
            transform="rotate(-90 17 17)"
          />
        </svg>
        <span className="sc-gauge-pct">{Math.round(pct * 100)}</span>
      </div>

      <span className="sc-vel-badge" aria-hidden="true">
        {velocity.toFixed(1)}
      </span>

      <nav className="sc-chap-dots">
        {STORY_CHAPTERS.map((ch, idx) => (
          <a
            key={ch.id}
            href={`#${ch.id}`}
            className={`sc-chap-dot ${idx === activeIdx ? "is-active" : ""}`}
            aria-label={`Jump to chapter ${ch.code}: ${ch.label}`}
            onClick={(e) => {
              e.preventDefault();
              document.getElementById(ch.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            <span className="sc-dot-label">{ch.label}</span>
            <span className="sc-dot-pip" />
          </a>
        ))}
      </nav>

      <button
        type="button"
        className="sc-cmd-rail-btn"
        onClick={onOpenCmd}
        aria-label="Open command terminal"
        title="Command Terminal (/)"
      >
        /
      </button>

      <button
        type="button"
        className={`sc-sound-btn ${soundOn ? "is-on" : ""}`}
        onClick={onToggleSound}
        aria-pressed={soundOn}
        aria-label={soundOn ? "Disable ambient sound visuals" : "Enable ambient sound visuals"}
        title="Optional ambient sound-reactive mode"
      >
        <span className="sc-eq" aria-hidden="true">
          {soundBars.map((h, i) => (
            <span key={i} style={{ transform: `scaleY(${h.toFixed(2)})` }} />
          ))}
        </span>
      </button>
    </aside>
  );
}

/* ---------------- 8. Live Server / Local Telemetry Clock Badge ---------------- */
export function TelemetryClockBadge({ onScan, onOpenCmd }: { onScan: () => void; onOpenCmd: () => void }) {
  const [clockMode, setClockMode] = useState<ClockMode>("st");
  const [clock, setClock] = useState({ time: "--:--:--", zone: "ST" });

  useEffect(() => {
    setClockMode(readClockMode());
    const onMode = (e: Event) => {
      const m = (e as CustomEvent<ClockMode>).detail;
      if (m === "st" || m === "local") setClockMode(m);
    };
    window.addEventListener(CLOCK_MODE_EVENT, onMode);
    return () => window.removeEventListener(CLOCK_MODE_EVENT, onMode);
  }, []);

  useEffect(() => {
    const update = () => setClock(formatLiveClock(new Date(), clockMode));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [clockMode]);

  return (
    <div className="sc-telemetry-bar" role="region" aria-label="Server 248 live telemetry">
      <span className="sc-tele-pill">
        <span className="sc-tele-dot" aria-hidden="true" />
        LINK ACTIVE
      </span>
      <span className="sc-tele-pill sc-tele-clock" title="00:00 ST = 07:30 AM IST">
        {clock.zone} {clock.time}
      </span>
      <button type="button" className="sc-tele-btn" onClick={onScan}>
        RADAR SCAN
      </button>
      <button type="button" className="sc-tele-btn sc-tele-cmd" onClick={onOpenCmd}>
        CMD <kbd>/</kbd>
      </button>
    </div>
  );
}

/* ---------------- 9. Interactive Tactical Command Palette (/) ---------------- */
export interface CmdEntry {
  cmd: string;
  label: string;
  group: string;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  entries
}: {
  open: boolean;
  onClose: () => void;
  entries: CmdEntry[];
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, open]);

  if (!open) return null;
  const q = query.trim().toLowerCase();
  const filtered = q
    ? entries.filter(
        (e) =>
          e.cmd.toLowerCase().includes(q) ||
          e.label.toLowerCase().includes(q) ||
          e.group.toLowerCase().includes(q)
      )
    : entries;

  return (
    <div
      className="sc-cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Server 248 command terminal"
      onClick={onClose}
    >
      <div className="sc-cmd-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sc-cmd-head">
          <span className="sc-cmd-prompt">&gt;_</span>
          <input
            ref={inputRef}
            type="text"
            className="sc-cmd-input"
            placeholder="Type a command (orbit, fap, svs, scan, fire, eyes...)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filtered[0]) {
                e.preventDefault();
                filtered[0].run();
                onClose();
              }
            }}
          />
          <button type="button" className="sc-cmd-esc" onClick={onClose}>
            ESC
          </button>
        </div>
        <ul className="sc-cmd-list">
          {filtered.map((item) => (
            <li key={item.cmd}>
              <button
                type="button"
                className="sc-cmd-item"
                onClick={() => {
                  item.run();
                  onClose();
                }}
              >
                <span className="sc-cmd-key">/{item.cmd}</span>
                <span className="sc-cmd-label">{item.label}</span>
                <span className="sc-cmd-grp">{item.group}</span>
              </button>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="sc-cmd-empty">No matching command. Try &quot;orbit&quot; or &quot;scan&quot;.</li>
          )}
        </ul>
      </div>
    </div>
  );
}
