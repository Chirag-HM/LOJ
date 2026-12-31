"use client";

import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring
} from "framer-motion";
import { useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { IconCheck, IconClock, PressShineButton } from "@/components/reports/ReportMicros";
import { SERVER_HUB_COPY } from "@/content/copy";
import { HUB_GBK_MENTION, type HubAlliance, type HubScheduleItem } from "@/lib/server-hub";

const ALLIANCE_PALETTE = [
  { hex: "#f3c46b", glow: "rgba(243, 196, 107, 0.34)", soft: "rgba(243, 196, 107, 0.12)", name: "Gold Vanguard" },
  { hex: "#38d9e8", glow: "rgba(56, 217, 232, 0.34)", soft: "rgba(56, 217, 232, 0.12)", name: "Cyan Protocol" },
  { hex: "#f27c38", glow: "rgba(242, 124, 56, 0.34)", soft: "rgba(242, 124, 56, 0.12)", name: "Ember Bastion" }
];

function getPalette(index: number) {
  return ALLIANCE_PALETTE[index % ALLIANCE_PALETTE.length];
}

/* ── Spotlight 3D Tilt KPI Card ── */

export function SpotlightKpi({
  label,
  value,
  hint,
  accent,
  onClick,
  delay = 0
}: {
  label: string;
  value: string;
  hint: string;
  accent: string;
  onClick?: () => void;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  const mx = useMotionValue(50);
  const my = useMotionValue(50);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const smx = useSpring(mx, { stiffness: 200, damping: 26 });
  const smy = useSpring(my, { stiffness: 200, damping: 26 });
  const srx = useSpring(rx, { stiffness: 260, damping: 24 });
  const sry = useSpring(ry, { stiffness: 260, damping: 24 });
  const spot = useMotionTemplate`radial-gradient(240px circle at ${smx}% ${smy}%, ${accent}2b, transparent 68%)`;

  const onMove = (e: ReactMouseEvent<HTMLElement>) => {
    if (reduced) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / Math.max(1, r.width);
    const py = (e.clientY - r.top) / Math.max(1, r.height);
    mx.set(px * 100);
    my.set(py * 100);
    ry.set((px - 0.5) * 9);
    rx.set((0.5 - py) * 7);
  };

  const onLeave = () => {
    rx.set(0);
    ry.set(0);
    mx.set(50);
    my.set(50);
  };

  const inner = (
    <>
      {!reduced && <motion.span className="sh-skpi-spot" style={{ background: spot }} aria-hidden="true" />}
      <span className="sh-skpi-bar" style={{ background: accent }} aria-hidden="true" />
      <div className="sh-skpi-lbl">
        <span>{label}</span>
        {onClick && <span className="sh-skpi-arrow" aria-hidden="true">↗</span>}
      </div>
      <div className="sh-skpi-val" style={{ color: accent }}>
        {value}
      </div>
      <div className="sh-skpi-hint">{hint}</div>
    </>
  );

  if (onClick) {
    return (
      <motion.button
        type="button"
        className="sh-skpi is-link"
        style={
          reduced
            ? ({ ["--ka" as string]: accent } as CSSProperties)
            : ({ ["--ka" as string]: accent, rotateX: srx, rotateY: sry, transformPerspective: 900 } as unknown as CSSProperties)
        }
        initial={reduced ? false : { opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ delay: reduced ? 0 : delay, type: "spring", stiffness: 360, damping: 28 }}
        whileTap={reduced ? undefined : { scale: 0.97 }}
        onMouseMove={onMove}
        onMouseLeave={onLeave}
        onClick={onClick}
      >
        {inner}
      </motion.button>
    );
  }

  return (
    <motion.div
      className="sh-skpi"
      style={
        reduced
          ? ({ ["--ka" as string]: accent } as CSSProperties)
          : ({ ["--ka" as string]: accent, rotateX: srx, rotateY: sry, transformPerspective: 900 } as unknown as CSSProperties)
      }
      initial={reduced ? false : { opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: reduced ? 0 : delay, type: "spring", stiffness: 360, damping: 28 }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      {inner}
    </motion.div>
  );
}

/* ── Mind-Blowing Orbital Alliance Command Reactor ── */

interface AllianceCommandDeckProps {
  alliances: HubAlliance[];
  selIdx: number;
  onSelect: (idx: number) => void;
  schedule: HubScheduleItem[];
  nextRun: { item: HubScheduleItem; utcTime: string; countdown: string; runIndex: number } | null;
  formatTime: (utc: string) => string;
  tzLabel: string;
  alTagDraft: string;
  alNameDraft: string;
  onChangeTag: (v: string) => void;
  onChangeName: (v: string) => void;
  onSaveAlliance: () => void;
}

export function AllianceCommandDeck({
  alliances,
  selIdx,
  onSelect,
  schedule,
  nextRun,
  formatTime,
  tzLabel,
  alTagDraft,
  alNameDraft,
  onChangeTag,
  onChangeName,
  onSaveAlliance
}: AllianceCommandDeckProps) {
  const reduced = useReducedMotion();
  const [pulseId, setPulseId] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [openRule, setOpenRule] = useState<string | null>(SERVER_HUB_COPY.wheel.rules[0]?.num ?? null);

  const count = Math.max(1, alliances.length);
  const active = alliances[selIdx] || alliances[0];
  const activePal = getPalette(selIdx);

  // Rotate the entire orbital dial smoothly so the selected node locks to 12 o'clock (-90deg)
  const dialAngle = -(selIdx * (360 / count));

  const triggerCorePulse = () => {
    if (!reduced) setPulseId((n) => n + 1);
    onSelect((selIdx + 1) % count);
  };

  const handleSave = () => {
    onSaveAlliance();
    if (!reduced) setPulseId((n) => n + 1);
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1400);
  };

  const cx = 160;
  const cy = 160;
  const orbitR = 112;

  return (
    <motion.div
      className="sh-reactor-deck"
      style={
        {
          ["--ac" as string]: activePal.hex,
          ["--ac-glow" as string]: activePal.glow,
          ["--ac-soft" as string]: activePal.soft
        } as CSSProperties
      }
      initial={reduced ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      tabIndex={0}
      aria-label="Server 248 orbital alliance selector. Use left and right arrow keys to switch alliances."
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest("input,textarea,select")) return;
        if (e.key === "ArrowRight") {
          e.preventDefault();
          onSelect((selIdx + 1) % count);
          if (!reduced) setPulseId((n) => n + 1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          onSelect((selIdx - 1 + count) % count);
          if (!reduced) setPulseId((n) => n + 1);
        }
      }}
    >
      {/* Ambient shifting radial aura tied to active alliance color */}
      <div className="sh-reactor-aura" aria-hidden="true" />
      <div className="sh-reactor-gridlines" aria-hidden="true" />

      {/* LEFT: ORBITAL COMMAND REACTOR */}
      <div className="sh-reactor-stage">
        <div className="sh-reactor-meta">
          <span className="sh-kicker" style={{ margin: 0, color: activePal.hex }}>
            ORBITAL COMMAND · {active.tag} LOCKED
          </span>
          <span className="sh-reactor-hint">Tap node or 248 core · ← → keys</span>
        </div>

        <div className="sh-reactor-wrap">
          {/* Shockwave Pulse Ring on core click / alliance switch */}
          <AnimatePresence>
            {pulseId > 0 && !reduced && (
              <motion.span
                key={pulseId}
                className="sh-shockwave"
                initial={{ scale: 0.32, opacity: 0.85 }}
                animate={{ scale: 1.32, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.68, ease: [0.16, 1, 0.3, 1] }}
                aria-hidden="true"
              />
            )}
          </AnimatePresence>

          <svg viewBox="0 0 320 320" className="sh-reactor-svg" role="img" aria-label="Interactive orbital alliance ring around Server 248">
            <defs>
              <radialGradient id="shCoreGrad" cx="50%" cy="42%" r="55%">
                <stop offset="0%" stopColor={activePal.hex} stopOpacity="0.28" />
                <stop offset="65%" stopColor="#0d1016" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#07080c" stopOpacity="1" />
              </radialGradient>
              <filter id="shNodeGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Outer counter-rotating telemetry ticks */}
            <g className={reduced ? "" : "sh-ring-slow-ccw"} style={{ transformOrigin: "160px 160px" }}>
              <circle cx={cx} cy={cy} r={146} fill="none" stroke="rgba(242,235,220,0.09)" strokeWidth={1} strokeDasharray="2 8" />
              <circle cx={cx} cy={cy} r={138} fill="none" stroke={activePal.hex} strokeOpacity={0.22} strokeWidth={1.5} strokeDasharray="34 86" />
            </g>

            {/* Main Orbit Track */}
            <circle cx={cx} cy={cy} r={orbitR} fill="none" stroke="rgba(242,235,220,0.14)" strokeWidth={1.5} />
            <g className={reduced ? "" : "sh-ring-slow-cw"} style={{ transformOrigin: "160px 160px" }}>
              <circle cx={cx} cy={cy} r={80} fill="none" stroke={activePal.hex} strokeOpacity={0.24} strokeWidth={1} strokeDasharray="12 18" />
            </g>

            {/* 12 o'clock Lock Reticle */}
            <path d="M153,16 L167,16 L160,26 Z" fill={activePal.hex} opacity={0.9} />

            {/* Rotating Dial holding Beams + Nodes */}
            <motion.g
              style={{ transformOrigin: "160px 160px" }}
              animate={{ rotate: dialAngle }}
              transition={
                reduced
                  ? { duration: 0.01 }
                  : { type: "spring", stiffness: 115, damping: 18, mass: 0.9 }
              }
            >
              {alliances.map((al, i) => {
                const pal = getPalette(i);
                const angleRad = ((i * (360 / count) - 90) * Math.PI) / 180;
                const nx = cx + orbitR * Math.cos(angleRad);
                const ny = cy + orbitR * Math.sin(angleRad);
                const selected = i === selIdx;

                return (
                  <g key={`${al.tag}-${i}`}>
                    {/* Energy Filament connecting node to 248 core */}
                    <line
                      x1={cx}
                      y1={cy}
                      x2={nx}
                      y2={ny}
                      stroke={selected ? pal.hex : "rgba(242,235,220,0.18)"}
                      strokeWidth={selected ? 3 : 1.25}
                      strokeDasharray={selected ? "6 5" : "none"}
                      className={selected && !reduced ? "sh-beam-flow" : ""}
                    />
                    {/* Counter-rotate text/node upright as dial spins */}
                    <g transform={`translate(${nx}, ${ny})`}>
                      <motion.g
                        animate={{ rotate: -dialAngle, scale: selected ? 1.18 : 1 }}
                        transition={
                          reduced
                            ? { duration: 0.01 }
                            : { type: "spring", stiffness: 220, damping: 22 }
                        }
                        className="sh-orbit-node"
                        role="button"
                        tabIndex={0}
                        aria-label={`Select ${al.tag} ${al.name}`}
                        aria-pressed={selected}
                        onClick={() => {
                          onSelect(i);
                          if (!reduced) setPulseId((n) => n + 1);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelect(i);
                            if (!reduced) setPulseId((n) => n + 1);
                          }
                        }}
                      >
                        {selected && (
                          <circle
                            cx={0}
                            cy={0}
                            r={31}
                            fill="none"
                            stroke={pal.hex}
                            strokeWidth={1.5}
                            strokeOpacity={0.65}
                            className={reduced ? "" : "sh-node-pulse"}
                          />
                        )}
                        <circle
                          cx={0}
                          cy={0}
                          r={25}
                          fill={selected ? "#12151e" : "#0b0d13"}
                          stroke={pal.hex}
                          strokeWidth={selected ? 3 : 1.75}
                          filter={selected ? "url(#shNodeGlow)" : undefined}
                        />
                        <text
                          x={0}
                          y={5}
                          textAnchor="middle"
                          fontFamily="Big Shoulders Display, sans-serif"
                          fontSize="16"
                          fontWeight="900"
                          letterSpacing="0.06em"
                          fill={selected ? pal.hex : "#f3ecdf"}
                        >
                          {al.tag}
                        </text>
                      </motion.g>
                    </g>
                  </g>
                );
              })}
            </motion.g>

            {/* Interactive Central 248 Reactor Core */}
            <motion.g
              className="sh-core-btn"
              style={{ transformOrigin: "160px 160px" }}
              whileHover={reduced ? undefined : { scale: 1.07 }}
              whileTap={reduced ? undefined : { scale: 0.93 }}
              role="button"
              tabIndex={0}
              aria-label="Cycle to next alliance"
              onClick={triggerCorePulse}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  triggerCorePulse();
                }
              }}
            >
              <circle cx={cx} cy={cy} r={49} fill="url(#shCoreGrad)" stroke={activePal.hex} strokeWidth={2.5} />
              <circle cx={cx} cy={cy} r={41} fill="none" stroke="rgba(242,235,220,0.14)" strokeWidth={1} />
              <text
                x={cx}
                y={cy - 13}
                textAnchor="middle"
                fontFamily="JetBrains Mono, monospace"
                fontSize="8"
                fontWeight="700"
                letterSpacing="0.2em"
                fill="rgba(242,235,220,0.62)"
              >
                SERVER
              </text>
              <text
                x={cx}
                y={cy + 18}
                textAnchor="middle"
                fontFamily="Big Shoulders Display, sans-serif"
                fontSize="38"
                fontWeight="900"
                fill={activePal.hex}
              >
                248
              </text>
            </motion.g>
          </svg>
        </div>

        {/* Magnetic Quick-Switch Pills underneath reactor */}
        <div className="sh-reactor-pills" role="tablist" aria-label="Active alliances">
          {alliances.map((al, i) => {
            const pal = getPalette(i);
            const selected = i === selIdx;
            return (
              <button
                key={`pill-${al.tag}-${i}`}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`sh-rp-pill ${selected ? "is-active" : ""}`}
                style={{ ["--pc" as string]: pal.hex } as CSSProperties}
                onClick={() => {
                  onSelect(i);
                  if (!reduced) setPulseId((n) => n + 1);
                }}
              >
                {selected && (
                  <motion.span
                    layoutId="sh-reactor-pill-bg"
                    className="sh-rp-pill-bg"
                    style={{ background: pal.hex }}
                    transition={{ type: "spring", stiffness: 460, damping: 32 }}
                    aria-hidden="true"
                  />
                )}
                <span className="sh-dock-lbl">
                  <i className="sh-rp-dot" style={{ background: selected ? "#090b10" : pal.hex }} aria-hidden="true" />
                  {al.tag}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* RIGHT: LIVE HOLOGRAPHIC ALLIANCE DOSSIER */}
      <div className="sh-dossier">
        <AnimatePresence mode="wait">
          <motion.div
            key={`dossier-${selIdx}-${active.tag}`}
            initial={reduced ? false : { opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduced ? undefined : { opacity: 0, x: -10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="sh-dossier-inner"
          >
            <div className="sh-dossier-head">
              <div>
                <div className="sh-kicker" style={{ color: activePal.hex, margin: "0 0 4px" }}>
                  {SERVER_HUB_COPY.wheel.kicker}
                </div>
                <div className="sh-dossier-title-row">
                  <h2 className="sh-dossier-tag" style={{ color: activePal.hex }}>
                    {active.tag}
                  </h2>
                  <div>
                    <div className="sh-dossier-name">{active.name}</div>
                    <div className="sh-dossier-sub">Active Alliance · Server 248</div>
                  </div>
                </div>
              </div>

              <motion.button
                type="button"
                className={`sh-edit-toggle ${editOpen ? "is-open" : ""}`}
                whileTap={reduced ? undefined : { scale: 0.94 }}
                aria-expanded={editOpen}
                onClick={() => setEditOpen((v) => !v)}
              >
                <span>{editOpen ? "Close" : "✎ Edit"}</span>
              </motion.button>
            </div>

            {/* Live Next Event Ticker for Selected Alliance */}
            {nextRun && (
              <div className="sh-dossier-next">
                <div className="sh-dossier-next-l">
                  <span className="sh-dn-ico"><IconClock /></span>
                  <div>
                    <small>NEXT FOR [{active.tag}]</small>
                    <strong>
                      {nextRun.item.name} · {formatTime(nextRun.utcTime)} {tzLabel}
                    </strong>
                  </div>
                </div>
                <span className="sh-dn-cd">{nextRun.countdown}</span>
              </div>
            )}

            {/* Quick 4-Event Time Strip */}
            <div className="sh-dossier-slots">
              {schedule.map((ev) => (
                <div key={ev.id} className="sh-ds-chip" style={{ borderLeftColor: ev.color }}>
                  <span>{ev.name}</span>
                  <strong>{ev.utcTimes.map((t) => formatTime(t)).join(" · ")}</strong>
                </div>
              ))}
            </div>

            {/* Interactive Expandable Guidelines */}
            <div className="sh-rules-acc">
              {SERVER_HUB_COPY.wheel.rules.map((r) => {
                const isOpen = openRule === r.num;
                return (
                  <button
                    key={r.num}
                    type="button"
                    className={`sh-racc-item ${isOpen ? "is-open" : ""}`}
                    aria-expanded={isOpen}
                    onClick={() => setOpenRule(isOpen ? null : r.num)}
                  >
                    <div className="sh-racc-top">
                      <span className="sh-racc-num">{r.num}</span>
                      <strong>{r.title}</strong>
                      <span className="sh-racc-chev" aria-hidden="true">{isOpen ? "−" : "+"}</span>
                    </div>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.p
                          className="sh-racc-body"
                          initial={reduced ? false : { height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={reduced ? undefined : { height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        >
                          {r.note}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </button>
                );
              })}
            </div>

            {/* Collapsible Inline Editor */}
            <AnimatePresence initial={false}>
              {editOpen && (
                <motion.div
                  className="sh-dossier-editor"
                  initial={reduced ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reduced ? undefined : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="sh-edit-lbl">{SERVER_HUB_COPY.wheel.editTitle}</div>
                  <div className="sh-grid">
                    <div>
                      <label htmlFor="sh-al-tag">{SERVER_HUB_COPY.wheel.tagLabel}</label>
                      <input
                        id="sh-al-tag"
                        type="text"
                        maxLength={6}
                        value={alTagDraft}
                        onChange={(e) => onChangeTag(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="sh-al-name">{SERVER_HUB_COPY.wheel.nameLabel}</label>
                      <input
                        id="sh-al-name"
                        type="text"
                        value={alNameDraft}
                        onChange={(e) => onChangeName(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="sh-row" style={{ marginTop: 10 }}>
                    <PressShineButton type="button" onClick={handleSave}>
                      {savedFlash ? (
                        <>
                          <IconCheck />
                          <span>Saved</span>
                        </>
                      ) : (
                        <span>{SERVER_HUB_COPY.wheel.saveBtn}</span>
                      )}
                    </PressShineButton>
                    <span className="sh-note">{SERVER_HUB_COPY.wheel.localNote}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Merged alliance strictly plain text, never clickable */}
            <div className="sh-gbk-strip">
              <span className="sh-gbk-tag">MERGED</span>
              <span>{HUB_GBK_MENTION}</span>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
