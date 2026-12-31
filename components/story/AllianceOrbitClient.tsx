"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { SERVER_STORY_COPY } from "@/content/copy";
import { type TimeDisplayMode } from "@/lib/guides/time";
import { formatEventWindow } from "@/lib/story/calc";
import type { StoryAllianceItem } from "@/lib/story/types";

interface AllianceOrbitClientProps {
  alliance: StoryAllianceItem;
  initialEventSlug?: string;
}

function AllianceCrestLg({ tag, color }: { tag: string; color: string }) {
  if (tag === "FAP") {
    return (
      <svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true">
        <polygon points="32,6 56,32 32,58 8,32" fill="none" stroke={color} strokeWidth="2.4" />
        <polygon points="32,16 46,32 32,48 18,32" fill="none" stroke={color} strokeWidth="1.2" opacity="0.65" />
        <circle cx="32" cy="32" r="5" fill={color} />
      </svg>
    );
  }
  if (tag === "SIN") {
    return (
      <svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true">
        <circle cx="32" cy="32" r="23" fill="none" stroke={color} strokeWidth="2.4" />
        <path d="M18,23 L32,12 L46,23 L32,37 Z" fill="none" stroke={color} strokeWidth="2" />
        <circle cx="32" cy="48" r="3" fill={color} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true">
      <polygon points="32,6 54,19 54,45 32,58 10,45 10,19" fill="none" stroke={color} strokeWidth="2.4" />
      <path d="M22,40 L22,26 L32,19 L42,26 L42,40 Z" fill="none" stroke={color} strokeWidth="2" />
      <line x1="19" y1="44" x2="45" y2="44" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Editorial matte-black alliance detail page (/server-248/alliances/fap|sin|ktm).
 * Tinted dynamically to the alliance's accent color with a rotating event orbit,
 * AnimatePresence dossier transitions, UTC/Local toggle, and recruiting info.
 */
export function AllianceOrbitClient({ alliance, initialEventSlug }: AllianceOrbitClientProps) {
  const defaultSlug =
    alliance.events.find((e) => e.slug === initialEventSlug)?.slug || alliance.events[0]?.slug || "";
  const [selectedSlug, setSelectedSlug] = useState(defaultSlug);
  const [timeMode, setTimeMode] = useState<TimeDisplayMode>("st");
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("event");
    if (fromUrl && alliance.events.some((e) => e.slug === fromUrl)) {
      setSelectedSlug(fromUrl);
    }
  }, [alliance.events]);

  const selectEvent = (slug: string) => {
    setSelectedSlug(slug);
    const url = new URL(window.location.href);
    url.searchParams.set("event", slug);
    window.history.replaceState(null, "", `${url.pathname}?${url.searchParams.toString()}`);
  };

  const activeEvent = alliance.events.find((e) => e.slug === selectedSlug) || alliance.events[0];
  const nodeAngles = [-90, 0, 90, 180];

  return (
    <main className="alx-wrap" style={{ ["--ac" as string]: alliance.accent } as React.CSSProperties}>
      <div className="alx-cone" aria-hidden="true" />
      <div className="alx-grain" aria-hidden="true" />

      <div className="alx-inner">
        <nav className="alx-top" aria-label="Alliance navigation">
          <Link href="/server-248#orbit" className="alx-nav-btn">
            {SERVER_STORY_COPY.alliancePage.backToOrbit}
          </Link>
          <Link href="/server-248/alliances" className="alx-nav-btn">
            {SERVER_STORY_COPY.alliancePage.allAlliancesLink}
          </Link>
        </nav>

        <header className="alx-hero">
          <div className="alx-hero-id">
            <div className="alx-crest-box">
              <AllianceCrestLg tag={alliance.tag} color={alliance.accent} />
            </div>
            <div>
              <span className="alx-eyebrow">SERVER 248 · ALLIANCE DOSSIER</span>
              <h1 className="alx-title">{alliance.heading}</h1>
              <p className="alx-tagline">{alliance.tagline}</p>
            </div>
          </div>
        </header>

        <div className="alx-grid">
          {/* Precision Event Orbit (desktop) / stacked selector list (mobile) */}
          <div className="alx-orbit" role="tablist" aria-label={`${alliance.tag} events`}>
            <svg className="alx-orbit-svg" viewBox="0 0 360 360" aria-hidden="true">
              <circle cx="180" cy="180" r="120" fill="none" stroke="rgba(242,235,220,.18)" strokeWidth="1" strokeDasharray="5 6" />
              <circle cx="180" cy="180" r="154" fill="none" stroke={alliance.accent} strokeWidth="0.8" opacity="0.22" strokeDasharray="2 10" />
            </svg>

            <div className="alx-core">
              <span>{alliance.tag}</span>
            </div>

            <div className="alx-nodes">
              {alliance.events.map((ev, idx) => {
                const rad = (nodeAngles[idx % nodeAngles.length] * Math.PI) / 180;
                const xPct = 50 + Math.cos(rad) * 34;
                const yPct = 50 + Math.sin(rad) * 34;
                const active = ev.slug === selectedSlug;
                return (
                  <button
                    key={ev.slug}
                    ref={(el) => {
                      btnRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`alx-node ${active ? "is-active" : ""}`}
                    style={{ left: `${xPct}%`, top: `${yPct}%` }}
                    onClick={() => selectEvent(ev.slug)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                        e.preventDefault();
                        const nextIdx = (idx + 1) % alliance.events.length;
                        btnRefs.current[nextIdx]?.focus();
                        selectEvent(alliance.events[nextIdx].slug);
                      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                        e.preventDefault();
                        const prevIdx = (idx - 1 + alliance.events.length) % alliance.events.length;
                        btnRefs.current[prevIdx]?.focus();
                        selectEvent(alliance.events[prevIdx].slug);
                      }
                    }}
                  >
                    <span className="alx-node-ico" aria-hidden="true">{ev.icon}</span>
                    <span>{ev.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Razor-sharp editorial dossier panel */}
          <section className="alx-panel" role="tabpanel" aria-live="polite">
            <AnimatePresence mode="wait">
              {activeEvent ? (
                <motion.div
                  key={activeEvent.slug}
                  className="alx-panel-body"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.24 }}
                >
                  <div className="alx-ev-head">
                    <span className="alx-ev-ico" aria-hidden="true">{activeEvent.icon}</span>
                    <div>
                      <span className="alx-eyebrow">
                        {SERVER_STORY_COPY.alliancePage.cadenceLabel}: {activeEvent.cadence}
                      </span>
                      <h2>{activeEvent.name}</h2>
                    </div>
                  </div>

                  <div className="alx-tz-row" role="group" aria-label="Time display mode">
                    <button
                      type="button"
                      className={`alx-tz-btn ${timeMode !== "local" ? "is-active" : ""}`}
                      aria-pressed={timeMode !== "local"}
                      title="00:00 ST = 07:30 AM IST (02:00 UTC)"
                      onClick={() => setTimeMode("st")}
                    >
                      {SERVER_STORY_COPY.alliancePage.utcBtn}
                    </button>
                    <button
                      type="button"
                      className={`alx-tz-btn ${timeMode === "local" ? "is-active" : ""}`}
                      aria-pressed={timeMode === "local"}
                      onClick={() => setTimeMode("local")}
                    >
                      {SERVER_STORY_COPY.alliancePage.localBtn}
                    </button>
                  </div>

                  <div className="alx-time-box">
                    <span className="alx-meta-k">{SERVER_STORY_COPY.alliancePage.timeLabel}</span>
                    <strong>
                      {formatEventWindow(activeEvent.startUtc, activeEvent.endUtc, { mode: timeMode })}
                    </strong>
                  </div>

                  <div className="alx-rules">
                    <h3>{SERVER_STORY_COPY.alliancePage.rulesLabel}</h3>
                    <ul>
                      {activeEvent.rules.map((r, i) => (
                        <li key={i}>
                          <span className="alx-rule-num">0{i + 1}</span>
                          <span>{r}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </motion.div>
              ) : (
                <p className="alx-tagline">{SERVER_STORY_COPY.alliancePage.emptyEvent}</p>
              )}
            </AnimatePresence>
          </section>
        </div>

        {/* Clean Alliance Info Strip */}
        <section className="alx-footer-strip" aria-label="Alliance overview">
          <div className="alx-info-cell">
            <span className="alx-meta-k">ACTIVE WINDOW</span>
            <strong>{alliance.recruiting.tz}</strong>
          </div>
          <div className="alx-info-cell">
            <span className="alx-meta-k">LANGUAGE</span>
            <strong>{alliance.recruiting.lang}</strong>
          </div>
          <div className="alx-info-cell">
            <span className="alx-meta-k">CONTACT</span>
            <strong>{alliance.recruiting.contact}</strong>
          </div>
          <div className="alx-info-cell">
            <span className="alx-meta-k">REQUIREMENT</span>
            <strong>{alliance.recruiting.minPow}</strong>
          </div>
        </section>
      </div>
    </main>
  );
}
