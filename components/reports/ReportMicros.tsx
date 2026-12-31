"use client";

import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring
} from "framer-motion";
import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent as ReactMouseEvent,
  type ReactNode
} from "react";

/* ── Crisp Monochrome SVG Icons (replaces emoji clutter) ── */

export function IconFeed() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="3" width="12" height="18" rx="3" />
      <path d="M9.5 16h5M9.5 12h5" />
    </svg>
  );
}

export function IconChart() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h16" />
      <path d="M7 16v-5M12 16V7M17 16v-8" />
    </svg>
  );
}

export function IconGrid() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
    </svg>
  );
}

export function IconFlame() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3s5 4.2 5 9a5 5 0 0 1-10 0c0-2.5 1.3-4.5 2.5-5.8-.2 2 .9 3.1 2 3.1 1.2 0 1.4-1.5.5-6.3Z" />
    </svg>
  );
}

export function IconClock() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  );
}

export function IconSearch() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function IconHeart({ filled = false }: { filled?: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 7.8 3.9 4.5 7.4 4.5c2 0 3.5 1.1 4.6 2.6 1.1-1.5 2.6-2.6 4.6-2.6 3.5 0 5.8 3.3 4.6 6.8-1.7 4.5-9.2 9.2-9.2 9.2Z" />
    </svg>
  );
}

export function IconComment() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.8A8 8 0 1 1 21 12Z" />
    </svg>
  );
}

export function IconBookmark({ filled = false }: { filled?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5v16l-6-3.8-6 3.8v-16Z" />
    </svg>
  );
}

export function IconShare() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7Z" />
    </svg>
  );
}

export function IconCheck() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <motion.path
        d="m5 12.5 4.8 4.8L19.5 7"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

export function IconFlag() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 21V4" />
      <path d="M5 4h11l-2.5 4.5L16 13H5" />
    </svg>
  );
}

export function IconTrash() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16" />
      <path d="M10 11v6M14 11v6" />
      <path d="M6 7l1 13h10l1-13" />
      <path d="M9 7V4h6v3" />
    </svg>
  );
}

export function IconShield() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 5 6v6c0 5 3.5 8 7 9 3.5-1 7-4 7-9V6l-7-3Z" />
    </svg>
  );
}

export function IconLock() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 1 1 8 0v3" />
    </svg>
  );
}

export function IconPlus() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/* ── Specimen #13: Vertical Rolling Number Counter ── */

export function RollingCount({ value }: { value: number }) {
  const reduced = useReducedMotion();
  if (reduced) return <span>{value}</span>;
  return (
    <span className="rp-roll-wrap" aria-live="polite">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          className="rp-roll-num"
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -10, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* ── Specimen #25: Like Burst Button (heart pop + echo ring + radial spark burst) ── */

const BURST_ANGLES = [0, 36, 72, 108, 144, 180, 216, 252, 288, 324];

export function LikeBurstButton({
  liked,
  count,
  onToggle
}: {
  liked: boolean;
  count: number;
  onToggle: () => void;
}) {
  const reduced = useReducedMotion();
  const [burstId, setBurstId] = useState(0);

  const handleClick = () => {
    if (!liked && !reduced) {
      setBurstId((n) => n + 1);
    }
    onToggle();
  };

  return (
    <motion.button
      className={`rp-tk-act rp-like-btn ${liked ? "liked" : ""}`}
      type="button"
      onClick={handleClick}
      aria-label={liked ? "Unlike report" : "Like report"}
      aria-pressed={liked}
      whileTap={reduced ? undefined : { scale: 0.84 }}
    >
      <span className="ico rp-like-ico">
        <AnimatePresence>
          {burstId > 0 && !reduced && (
            <motion.span
              key={`ring-${burstId}`}
              className="rp-echo-ring"
              initial={{ scale: 0.65, opacity: 0.9 }}
              animate={{ scale: 1.9, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              aria-hidden="true"
            />
          )}
        </AnimatePresence>

        {burstId > 0 && !reduced && (
          <span key={`sparks-${burstId}`} className="rp-burst-layer" aria-hidden="true">
            {BURST_ANGLES.map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const dist = idx % 2 === 0 ? 32 : 24;
              const tx = Math.cos(rad) * dist;
              const ty = Math.sin(rad) * dist;
              return (
                <motion.span
                  key={deg}
                  className={`rp-burst-dot ${idx % 2 === 0 ? "gold" : "rose"}`}
                  initial={{ x: 0, y: 0, scale: 0.2, opacity: 1 }}
                  animate={{ x: tx, y: ty, scale: [1.15, 0.7, 0], opacity: [1, 0.95, 0] }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                />
              );
            })}
          </span>
        )}

        <motion.span
          key={liked ? "on" : "off"}
          initial={reduced ? false : { scale: liked ? 0.5 : 0.9 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 560, damping: 18 }}
          style={{ display: "inline-flex" }}
        >
          <IconHeart filled={liked} />
        </motion.span>
      </span>
      <RollingCount value={count} />
    </motion.button>
  );
}

/* ── Specimen #23: Copy / Share Button (Load-to-Check morph) ── */

export function CopyShareButton({
  onCopy
}: {
  onCopy: () => Promise<boolean>;
}) {
  const reduced = useReducedMotion();
  const [copied, setCopied] = useState(false);

  const handleClick = async () => {
    const ok = await onCopy();
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <motion.button
      className={`rp-tk-act ${copied ? "copied" : ""}`}
      type="button"
      onClick={() => void handleClick()}
      aria-label="Share summary"
      whileTap={reduced ? undefined : { scale: 0.86 }}
    >
      <span className="ico">
        <AnimatePresence mode="wait" initial={false}>
          {copied ? (
            <motion.span
              key="ok"
              initial={reduced ? false : { scale: 0.5, rotate: -20, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 22 }}
              style={{ display: "inline-flex" }}
            >
              <IconCheck />
            </motion.span>
          ) : (
            <motion.span
              key="share"
              initial={reduced ? false : { scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ duration: 0.14 }}
              style={{ display: "inline-flex" }}
            >
              <IconShare />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span>{copied ? "Copied" : "Share"}</span>
    </motion.button>
  );
}

/* ── Specimen #17 + spring: Bookmark Save Button with subtle pop ── */

export function SaveBookmarkButton({
  saved,
  onToggle
}: {
  saved: boolean;
  onToggle: () => void;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.button
      className={`rp-tk-act ${saved ? "saved" : ""}`}
      type="button"
      onClick={onToggle}
      aria-label={saved ? "Remove bookmark" : "Save report"}
      aria-pressed={saved}
      whileTap={reduced ? undefined : { scale: 0.85 }}
    >
      <span className="ico">
        <motion.span
          key={saved ? "saved" : "unsaved"}
          initial={reduced ? false : { y: saved ? -5 : 2, scale: saved ? 0.78 : 0.95 }}
          animate={{ y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 520, damping: 18 }}
          style={{ display: "inline-flex" }}
        >
          <IconBookmark filled={saved} />
        </motion.span>
      </span>
      <span>{saved ? "Saved" : "Save"}</span>
    </motion.button>
  );
}

/* ── Specimen #35: Search Expand Pill ── */

export function SearchExpand({
  value,
  onChange,
  placeholder
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(Boolean(value));
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !open) {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        e.preventDefault();
        setOpen(true);
        window.setTimeout(() => inputRef.current?.focus(), 40);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const expanded = open || value.length > 0;

  return (
    <motion.div
      className={`rp-sexp ${expanded ? "is-open" : ""}`}
      initial={false}
      animate={{ width: expanded ? "min(290px, 100%)" : 44 }}
      transition={
        reduced
          ? { duration: 0.01 }
          : { type: "spring", stiffness: 360, damping: 30, mass: 0.7 }
      }
    >
      <button
        type="button"
        className="rp-sexp-btn"
        aria-label={expanded ? "Focus search" : "Search reports"}
        aria-expanded={expanded}
        onClick={() => {
          if (!expanded) {
            setOpen(true);
            window.setTimeout(() => inputRef.current?.focus(), 50);
          } else {
            inputRef.current?.focus();
          }
        }}
      >
        <IconSearch />
      </button>
      <input
        ref={inputRef}
        className="rp-sexp-input"
        type="text"
        value={value}
        tabIndex={expanded ? 0 : -1}
        aria-label="Search player, title, or tag"
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (!value.trim()) setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            onChange("");
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
      />
      <AnimatePresence>
        {value.length > 0 && (
          <motion.button
            type="button"
            className="rp-sexp-clear"
            aria-label="Clear search"
            initial={reduced ? false : { scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.4, opacity: 0 }}
            transition={{ duration: 0.14 }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
          >
            ×
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* ── Specimen #01 + #04 + #09: Magnetic 3D Press + Shine Button ── */

interface PressShineButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    "onAnimationStart" | "onDrag" | "onDragStart" | "onDragEnd"
  > {
  children: ReactNode;
}

export function PressShineButton({
  className = "",
  children,
  onMouseMove,
  onMouseLeave,
  ...rest
}: PressShineButtonProps) {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 360, damping: 22, mass: 0.45 });
  const sy = useSpring(y, { stiffness: 360, damping: 22, mass: 0.45 });

  const handleMove = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (!reduced) {
      const r = e.currentTarget.getBoundingClientRect();
      x.set((e.clientX - (r.left + r.width / 2)) * 0.16);
      y.set((e.clientY - (r.top + r.height / 2)) * 0.18);
    }
    onMouseMove?.(e);
  };

  const handleLeave = (e: ReactMouseEvent<HTMLButtonElement>) => {
    x.set(0);
    y.set(0);
    onMouseLeave?.(e);
  };

  return (
    <motion.button
      className={`rp-cta-press ${className}`}
      style={reduced ? undefined : { x: sx, y: sy }}
      whileTap={reduced ? undefined : { scale: 0.96, y: 2 }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      {...rest}
    >
      <span className="rp-cta-shine" aria-hidden="true" />
      <span className="rp-cta-inner">{children}</span>
    </motion.button>
  );
}

/* ── Specimen #05 + Multi-Layer Parallax Spotlight Card Wrapper ── */

export function LayeredReportSurface({
  className = "",
  children,
  onDoubleClick,
  onPointerDown,
  onPointerMove,
  onPointerUp
}: {
  className?: string;
  children: ReactNode;
  onDoubleClick?: () => void;
  onPointerDown?: React.PointerEventHandler<HTMLElement>;
  onPointerMove?: React.PointerEventHandler<HTMLElement>;
  onPointerUp?: React.PointerEventHandler<HTMLElement>;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement | null>(null);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const mx = useMotionValue(50);
  const my = useMotionValue(35);
  const smx = useSpring(mx, { stiffness: 180, damping: 26 });
  const smy = useSpring(my, { stiffness: 180, damping: 26 });
  const srx = useSpring(rx, { stiffness: 220, damping: 24, mass: 0.7 });
  const sry = useSpring(ry, { stiffness: 220, damping: 24, mass: 0.7 });
  const spotBg = useMotionTemplate`radial-gradient(360px circle at ${smx}% ${smy}%, rgba(240,194,107,0.14), rgba(56,217,232,0.04) 38%, transparent 66%)`;

  const handleMouseMove = (e: ReactMouseEvent<HTMLElement>) => {
    if (reduced || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / Math.max(1, r.width);
    const py = (e.clientY - r.top) / Math.max(1, r.height);
    mx.set(px * 100);
    my.set(py * 100);
    ry.set((px - 0.5) * 6);
    rx.set((0.5 - py) * 5);
  };

  const handleMouseLeave = () => {
    rx.set(0);
    ry.set(0);
    mx.set(50);
    my.set(35);
  };

  return (
    <motion.article
      ref={ref}
      className={className}
      style={
        reduced
          ? undefined
          : {
              rotateX: srx,
              rotateY: sry,
              transformPerspective: 1100
            }
      }
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onDoubleClick={onDoubleClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      {!reduced && (
        <motion.div
          className="rp-layer-spot"
          aria-hidden="true"
          style={{ background: spotBg }}
        />
      )}
      {children}
    </motion.article>
  );
}

/* ── Double-Tap Center Heart Burst Overlay (Instagram Reels style) ── */

export function DoubleTapBurst({ trigger }: { trigger: number }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <AnimatePresence>
      {trigger > 0 && (
        <motion.div
          key={trigger}
          className="rp-dtap-burst"
          initial={{ opacity: 0, scale: 0.35, rotate: -10 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.35, 1.25, 1.05, 1.4], rotate: [-10, 4, -2, 0] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden="true"
        >
          <svg width="88" height="88" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 7.8 3.9 4.5 7.4 4.5c2 0 3.5 1.1 4.6 2.6 1.1-1.5 2.6-2.6 4.6-2.6 3.5 0 5.8 3.3 4.6 6.8-1.7 4.5-9.2 9.2-9.2 9.2Z" />
          </svg>
          <span className="rp-dtap-ring" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
