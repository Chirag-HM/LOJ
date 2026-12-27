"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SERVER_STORY_COPY } from "@/content/copy";
import { type TimeDisplayMode } from "@/lib/guides/time";
import { formatEventWindow } from "@/lib/story/calc";
import type { StoryAllianceItem } from "@/lib/story/types";

interface AllianceOrbitClientProps {
  alliance: StoryAllianceItem;
  initialEventSlug?: string;
}

export function AllianceOrbitClient({ alliance, initialEventSlug }: AllianceOrbitClientProps) {
  const defaultSlug =
    alliance.events.find((e) => e.slug === initialEventSlug)?.slug || alliance.events[0]?.slug || "";
  const [selectedSlug, setSelectedSlug] = useState(defaultSlug);
  const [timeMode, setTimeMode] = useState<TimeDisplayMode>("utc");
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
    <main className="ss2-al-wrap" style={{ ["--ac" as string]: alliance.accent }}>
      <div className="ss2-al-top">
        <Link href="/server-248#orbit" className="ss2-pill-link">
          {SERVER_STORY_COPY.alliancePage.backToOrbit}
        </Link>
        <Link href="/server-248/alliances" className="ss2-pill-link">
          {SERVER_STORY_COPY.alliancePage.allAlliancesLink}
        </Link>
      </div>

      <header className="ss2-al-head">
        <h1>{alliance.heading}</h1>
        <p className="ss2-note">{alliance.tagline}</p>
      </header>

      <div className="ss2-al-grid">
        {/* Circle with 4 orbiting events on desktop; vertical list on phones */}
        <div className="ss2-al-orbit" role="tablist" aria-label={`${alliance.tag} events`}>
          <div className="ss2-al-ring-line" aria-hidden="true" />
          <div className="ss2-al-center">
            <span>{alliance.tag}</span>
          </div>

          <div className="ss2-al-nodes">
            {alliance.events.map((ev, idx) => {
              const rad = (nodeAngles[idx % nodeAngles.length] * Math.PI) / 180;
              const xPct = 50 + Math.cos(rad) * 33;
              const yPct = 50 + Math.sin(rad) * 33;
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
                  className={`ss2-ev-node ${active ? "active" : ""}`}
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
                  <span className="ico" aria-hidden="true">{ev.icon}</span>
                  <span>{ev.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right-hand spiral-bound dossier panel (matches storyboard sketch) */}
        <section className="ss2-ev-panel nf-dossier" role="tabpanel" aria-live="polite">
          <div className="nf-spiral" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className="nf-spiral-ring" />
            ))}
          </div>
          {activeEvent ? (
            <>
              <div className="ss2-ev-head">
                <span className="ss2-ev-big-ico" aria-hidden="true">{activeEvent.icon}</span>
                <div>
                  <h2>{activeEvent.name}</h2>
                  <span className="ss2-cadence mono">
                    {SERVER_STORY_COPY.alliancePage.cadenceLabel}: {activeEvent.cadence}
                  </span>
                </div>
              </div>

              <div className="ss2-tz-row" role="group" aria-label="Time display mode">
                <button
                  type="button"
                  className={`ss2-tz-btn ${timeMode === "utc" ? "active" : ""}`}
                  aria-pressed={timeMode === "utc"}
                  onClick={() => setTimeMode("utc")}
                >
                  {SERVER_STORY_COPY.alliancePage.utcBtn}
                </button>
                <button
                  type="button"
                  className={`ss2-tz-btn ${timeMode === "local" ? "active" : ""}`}
                  aria-pressed={timeMode === "local"}
                  onClick={() => setTimeMode("local")}
                >
                  {SERVER_STORY_COPY.alliancePage.localBtn}
                </button>
              </div>

              <div className="ss2-kv">
                <span>{SERVER_STORY_COPY.alliancePage.timeLabel}</span>
                <strong className="mono">
                  {formatEventWindow(activeEvent.startUtc, activeEvent.endUtc, { mode: timeMode })}
                </strong>
              </div>

              <div className="ss2-rules-box">
                <h3>{SERVER_STORY_COPY.alliancePage.rulesLabel}</h3>
                <ul>
                  {activeEvent.rules.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <p className="ss2-note">{SERVER_STORY_COPY.alliancePage.emptyEvent}</p>
          )}
        </section>
      </div>
    </main>
  );
}
