"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { SERVER_STORY_COPY } from "@/content/copy";
import { formatUtcSlot, getLocalTimeZone, type TimeDisplayMode } from "@/lib/guides/time";
import { computeClockArcs, describeArcPath, polarToCartesian } from "@/lib/story/calc";
import type { StoryEvent } from "@/lib/story/types";

interface StoryClockClientProps {
  events: StoryEvent[];
}

export function StoryClockClient({ events }: StoryClockClientProps) {
  const [mode, setMode] = useState<TimeDisplayMode>("utc");
  const [now, setNow] = useState<Date | null>(null);
  const [localTz, setLocalTz] = useState("UTC");

  useEffect(() => {
    setLocalTz(getLocalTimeZone());
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // JS getTimezoneOffset() is minutes behind UTC (e.g. IST +5:30 => -330), so negate it
  const offsetMinutes = mode === "local" && now ? -now.getTimezoneOffset() : 0;
  const arcs = useMemo(() => computeClockArcs(events, offsetMinutes), [events, offsetMinutes]);

  const handMinutes = !now
    ? 0
    : mode === "utc"
      ? now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60
      : now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const handDeg = (handMinutes / 1440) * 360;
  const handTip = polarToCartesian(180, 180, 128, handDeg);

  const liveReadout = !now
    ? "--:--:-- UTC"
    : mode === "utc"
      ? `${now.toISOString().slice(11, 19)} UTC`
      : `${now.toLocaleTimeString([], { hour12: false })} ${localTz}`;

  return (
    <div className="st-clock-wrap">
      <div className="st-clock-panel">
        <div className="st-toggle-row" role="group" aria-label="Clock timezone mode">
          <button
            type="button"
            className={`st-toggle-btn ${mode === "utc" ? "active" : ""}`}
            aria-pressed={mode === "utc"}
            onClick={() => setMode("utc")}
          >
            {SERVER_STORY_COPY.detail.clockUtcBtn}
          </button>
          <button
            type="button"
            className={`st-toggle-btn ${mode === "local" ? "active" : ""}`}
            aria-pressed={mode === "local"}
            onClick={() => setMode("local")}
          >
            {SERVER_STORY_COPY.detail.clockLocalBtn}
          </button>
        </div>

        <div className="st-clock-readout mono">{liveReadout}</div>

        <svg
          viewBox="0 0 360 360"
          className="st-clock-svg"
          role="img"
          aria-label={`24-hour event ring showing ${events.length} events in ${mode === "utc" ? "UTC" : "local"} time`}
        >
          <circle cx="180" cy="180" r="142" fill="#0d111a" stroke="#283042" strokeWidth="2" />
          <circle cx="180" cy="180" r="118" fill="none" stroke="#212839" strokeWidth="1" strokeDasharray="4 6" />

          {[0, 3, 6, 9, 12, 15, 18, 21].map((hr) => {
            const deg = (hr / 24) * 360;
            const p = polarToCartesian(180, 180, 160, deg);
            const t1 = polarToCartesian(180, 180, 136, deg);
            const t2 = polarToCartesian(180, 180, 146, deg);
            return (
              <g key={hr}>
                <line x1={t1.x} y1={t1.y} x2={t2.x} y2={t2.y} stroke="#8e95a6" strokeWidth="1.5" />
                <text
                  x={p.x}
                  y={p.y + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#a3abb9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {String(hr).padStart(2, "0")}
                </text>
              </g>
            );
          })}

          {arcs.map((seg, i) => {
            const radius = 104 + (events.findIndex((e) => e.slug === seg.slug) % 3) * 11;
            const d = describeArcPath(180, 180, radius, seg.startDeg, seg.endDeg);
            return (
              <path
                key={`${seg.slug}-${i}`}
                d={d}
                fill="none"
                stroke={seg.color}
                strokeWidth="7"
                strokeLinecap="round"
                opacity="0.9"
              >
                <title>
                  {seg.name}: {formatUtcSlot(seg.startUtc, { mode, showZone: true })} –{" "}
                  {formatUtcSlot(seg.endUtc, { mode, showZone: true })}
                </title>
              </path>
            );
          })}

          <line
            x1="180"
            y1="180"
            x2={handTip.x}
            y2={handTip.y}
            stroke="#f0c26b"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="180" cy="180" r="6" fill="#f0c26b" />
        </svg>

        <p className="st-note">{SERVER_STORY_COPY.detail.clockMidnightNote}</p>
      </div>

      <div className="st-clock-list">
        {events.map((ev) => {
          const wraps = ev.endUtc < ev.startUtc;
          return (
            <Link key={ev.slug} href={`/server-248/events/${ev.slug}`} className="st-clock-item">
              <span className="st-dot" style={{ background: ev.color }} aria-hidden="true" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{ev.name}</strong>
                <div className="st-note">
                  {formatUtcSlot(ev.startUtc, { mode, showZone: true })} –{" "}
                  {formatUtcSlot(ev.endUtc, { mode, showZone: true })}
                  {wraps ? " · crosses midnight" : ""}
                </div>
              </div>
              <span className="st-cadence">{ev.cadence}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
