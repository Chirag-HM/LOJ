"use client";

import {
  MotionConfig,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring
} from "framer-motion";
import type { ButtonHTMLAttributes, MouseEvent as ReactMouseEvent, ReactNode } from "react";

/** Global reduced-motion-aware Framer Motion wrapper. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

interface MagneticButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    "onAnimationStart" | "onDrag" | "onDragStart" | "onDragEnd"
  > {
  strength?: number;
  children: ReactNode;
}

/** Button with subtle spring pull toward the mouse cursor (disabled on touch / reduced motion). */
export function MagneticButton({
  strength = 0.22,
  className,
  children,
  onMouseMove,
  onMouseLeave,
  ...rest
}: MagneticButtonProps) {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 320, damping: 20, mass: 0.45 });
  const sy = useSpring(y, { stiffness: 320, damping: 20, mass: 0.45 });

  const handleMove = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (!reduced) {
      const r = e.currentTarget.getBoundingClientRect();
      x.set((e.clientX - (r.left + r.width / 2)) * strength);
      y.set((e.clientY - (r.top + r.height / 2)) * strength);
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
      className={className}
      style={reduced ? undefined : { x: sx, y: sy }}
      whileTap={reduced ? undefined : { scale: 0.96 }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

/** Shimmer skeleton matching the Today dashboard while hydrating local state. */
export function DashboardSkeleton() {
  return (
    <main className="dash sk-wrap" aria-busy="true" aria-label="Loading dashboard">
      <div className="sk-card">
        <div className="sk-row-between">
          <div className="sk-bar" style={{ width: 140, height: 14 }} />
          <div className="sk-bar" style={{ width: 58, height: 22 }} />
        </div>
        <div className="sk-bar" style={{ width: "100%", height: 4, marginTop: 10 }} />
        <div className="sk-grid-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="sk-bar" style={{ height: 40 }} />
          ))}
        </div>
      </div>

      <div className="sk-hero">
        <div className="sk-row-between" style={{ gap: 16 }}>
          <div style={{ display: "flex", gap: 14, alignItems: "center", flex: 1 }}>
            <div className="sk-bar" style={{ width: 52, height: 52, borderRadius: 10 }} />
            <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
              <div className="sk-bar" style={{ width: "35%", height: 11 }} />
              <div className="sk-bar" style={{ width: "62%", height: 34 }} />
              <div className="sk-bar" style={{ width: "44%", height: 16 }} />
            </div>
          </div>
          <div className="sk-bar" style={{ width: 144, height: 64 }} />
        </div>

        <div className="sk-grid-7">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="sk-bar" style={{ height: 52 }} />
          ))}
        </div>

        <div className="sk-grid-2">
          <div className="sk-bar" style={{ height: 146 }} />
          <div className="sk-bar" style={{ height: 146 }} />
        </div>
      </div>
    </main>
  );
}
