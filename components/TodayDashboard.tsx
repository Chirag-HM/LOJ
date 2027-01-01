"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { KEYS, readJson, readString, writeJson, writeString } from "@/lib/storage";
import type { CalEvent, ScheduleData } from "@/lib/types";
import { Modal } from "@/components/Modal";
import { NewsMagazine } from "@/components/today/NewsMagazine";
import { DashboardSkeleton, MagneticButton } from "@/components/ui/MotionPrimitives";
import {
  sanitizeCalendarConfig,
  type CalendarHistoryEntry
} from "@/lib/calendar/config-schema";
import {
  CLOCK_MODE_EVENT,
  getLocalTimeZone,
  getNextServerResetCountdown,
  getResetTimeLabel,
  readClockMode,
  type ClockMode
} from "@/lib/guides/time";

const DEFAULT_SECTIONS = ["Gator Stash", "Special Offers", "Regular Events"];

function getScheduleSections(cal: ScheduleData): string[] {
  const base = Array.isArray(cal.sections) && cal.sections.length > 0
    ? cal.sections.map((s) => String(s).trim()).filter(Boolean)
    : [...DEFAULT_SECTIONS];
  const seen = new Set(base);
  for (const ev of cal.events) {
    const g = String(ev.group || "").trim();
    if (g && !seen.has(g)) {
      seen.add(g);
      base.push(g);
    }
  }
  return base.length > 0 ? base : [...DEFAULT_SECTIONS];
}

const TodayArcade = dynamic(
  () => import("@/components/TodayArcade").then((m) => m.TodayArcade),
  { ssr: false }
);

const pad5 = (n: number) => String(Math.max(0, Math.floor(n))).padStart(5, "0");

const TOOLS_RAIL = [
  { href: "/bag-scan", title: "Inventory", sub: "Scan your bag", color: "#51cf66" },
  { href: "/planner", title: "Upgrades", sub: "15 Calculators", color: "#ff7a29" },
  { href: "/points", title: "Event Points", sub: "Stock & Scores", color: "#f3c46b" },
  { href: "/reports", title: "Report Feed", sub: "Feed & Grid", color: "#ff4da6" },
  { href: "/heroes", title: "Heroes", sub: "46 Skills & Stats", color: "#f0c26b" },
  { href: "/teams", title: "Hero Teams", sub: "5 Mode Lineups", color: "#38d9e8" },
  { href: "/guides", title: "Guides", sub: "10 Events + 3 Tiers", color: "#f0c26b" },
  { href: "/war-room", title: "War Room", sub: "Maps & Drills", color: "#ff6b6b" },
  { href: "/server-hub", title: "Server Hub", sub: "Wheel & SvS Radar", color: "#b17bff" },
  { href: "/server-248", title: "Our story", sub: "Alliances & Orbit", color: "#f0c26b" }
];

const activeOnDay = (ev: CalEvent, idx: number) => {
  const s = Math.max(0, Number(ev.start) || 0);
  const sp = Math.max(1, Number(ev.span) || 1);
  return idx >= s && idx < s + sp;
};

export function TodayDashboard({ defaultSchedule }: { defaultSchedule: ScheduleData }) {
  const [mode, setMode] = useState<"hub" | "arcade" | "checking">("checking");
  const [autoStartGame, setAutoStartGame] = useState(false);
  const [hiScore, setHiScore] = useState(0);
  const [gcal, setGcal] = useState<ScheduleData>(defaultSchedule);
  const [selDayIdx, setSelDayIdx] = useState<number | null>(null);
  const [clockMode, setClockMode] = useState<ClockMode>("st");
  const [localTz, setLocalTz] = useState("UTC");
  const [timer, setTimer] = useState("--:--:--");
  const [setupHidden, setSetupHidden] = useState(false);
  const [setupDone, setSetupDone] = useState({ hero: false, bag: false, plan: false, rep: false });
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminSecret, setAdminSecret] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [calSource, setCalSource] = useState<"default" | "db">("default");
  const [calConfigured, setCalConfigured] = useState<boolean | null>(null);
  const [calHistory, setCalHistory] = useState<CalendarHistoryEntry[]>([]);
  const [editEv, setEditEv] = useState<CalEvent | null>(null);
  const [evModalOpen, setEvModalOpen] = useState(false);
  const [secModalOpen, setSecModalOpen] = useState(false);
  const [newSecName, setNewSecName] = useState("");
  const [renamingSec, setRenamingSec] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [toast, setToast] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2400);
  };

  const lockCalAdmin = (msg?: string) => {
    setAdminUnlocked(false);
    setAdminSecret("");
    setCalHistory([]);
    if (msg) showToast(msg);
  };

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) lockCalAdmin();
    };
    const onHide = () => lockCalAdmin();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setHiScore(parseInt(readString(KEYS.ARCADE_HI, "0"), 10) || 0);
    setSetupHidden(readString(KEYS.SETUP_HIDE, "") === "1");

    // Show Warden Defender intro on first visit only unless reduced motion is preferred
    const seen = readString(KEYS.ARCADE_SEEN, "") === "1";
    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!seen && !reduceMotion) {
      setMode("arcade");
    } else {
      setMode("hub");
    }

    const savedCal = readJson<ScheduleData | null>(KEYS.OFFICIAL_CAL, null);
    if (savedCal && savedCal.startDate && Array.isArray(savedCal.events)) {
      setGcal(savedCal);
    }

    // Fetch live shared calendar from Neon (updates every phone/device automatically)
    fetch("/api/calendar/config")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad status"))))
      .then((data: { calendar?: unknown; source?: "db" | "default"; configured?: boolean }) => {
        if (typeof data?.configured === "boolean") setCalConfigured(data.configured);
        if (data?.source === "db" && data.calendar) {
          const checked = sanitizeCalendarConfig(data.calendar);
          if (checked.valid && checked.config) {
            setGcal(checked.config);
            setCalSource("db");
            writeJson(KEYS.OFFICIAL_CAL, checked.config);
            return;
          }
        }
        setCalSource("default");
      })
      .catch(() => {
        setCalSource("default");
      });

    const h = readJson<string[]>(KEYS.OWNED_HEROES, []);
    const b = readJson<{ inv?: Record<string, number> } | null>(KEYS.BAG, null);
    const p = readJson<unknown[]>(KEYS.PLAN, []);
    const r = readJson<{ battles?: unknown[]; power?: unknown[] } | null>(KEYS.REPORTS, null);
    setSetupDone({
      hero: Array.isArray(h) && h.length > 0,
      bag: !!(b?.inv && Object.values(b.inv).some((v) => v > 0)),
      plan: Array.isArray(p) && p.length > 0,
      rep: !!((r?.battles?.length || 0) > 0 || (r?.power?.length || 0) > 0)
    });

    setClockMode(readClockMode());
    setLocalTz(getLocalTimeZone());
    const onClockMode = (e: Event) => {
      const m = (e as CustomEvent<ClockMode>).detail;
      if (m === "st" || m === "local") setClockMode(m);
    };
    window.addEventListener(CLOCK_MODE_EVENT, onClockMode);

    const tick = () => setTimer(getNextServerResetCountdown(new Date()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(CLOCK_MODE_EVENT, onClockMode);
    };
  }, []);

  const days = useMemo(() => {
    const [y, m, d] = gcal.startDate.split("-").map(Number);
    const wds = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const todayIso = new Date().toISOString().slice(0, 10);
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(Date.UTC(y, m - 1, d + i));
      const iso = dt.toISOString().slice(0, 10);
      return { iso, md: `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}`, wd: wds[dt.getUTCDay()], isToday: iso === todayIso };
    });
  }, [gcal.startDate]);

  const realTd = days.findIndex((d) => d.isToday);
  const activeIdx = selDayIdx !== null && selDayIdx >= 0 && selDayIdx <= 6 ? selDayIdx : realTd >= 0 ? realTd : 0;
  const curDay = days[activeIdx];
  const activeEvents = gcal.events.filter((e) => activeOnDay(e, activeIdx));
  const endingToday = activeEvents.filter((e) => e.start + e.span - 1 === activeIdx);
  const hasTomorrow = activeIdx < 6;
  const tmDay = hasTomorrow ? days[activeIdx + 1] : null;
  const tmEvents = hasTomorrow ? gcal.events.filter((e) => activeOnDay(e, activeIdx + 1)) : [];
  const tmNew = hasTomorrow ? tmEvents.filter((e) => e.start === activeIdx + 1) : [];

  const headlineEv =
    activeEvents.find(
      (e) =>
        e.group === "Regular Events" &&
        ["Crystal Clash", "Gorilla Legion", "Alliance Duel", "Prestige Warden", "Alliance Brawl", "Migration Operation"].includes(e.name)
    ) ||
    activeEvents.find((e) => e.group === "Regular Events") ||
    activeEvents[0];

  const futureStarts = gcal.events.filter((e) => e.start > Math.max(0, realTd)).sort((a, b) => a.start - b.start);
  const pick1 = futureStarts[0];
  const pick2 = futureStarts.find((e) => pick1 && e.id !== pick1.id && e.group === "Regular Events") || futureStarts[1];

  const sections = useMemo(() => getScheduleSections(gcal), [gcal]);

  const publishCalLive = async (next: ScheduleData, secretOverride?: string) => {
    const sec = secretOverride ?? adminSecret;
    if (!sec) return false;
    setAdminBusy(true);
    try {
      const payload = {
        startDate: next.startDate,
        sections: Array.isArray(next.sections) && next.sections.length ? next.sections : sections,
        events: next.events.map((e) => ({
          id: e.id,
          group: e.group,
          name: e.name,
          start: Math.max(0, Math.min(6, Math.round(Number(e.start) || 0))),
          span: Math.max(1, Math.min(7, Math.round(Number(e.span) || 1))),
          color: e.color || "gold",
          ...(e.guide && e.guide.startsWith("/") && !e.guide.startsWith("//") ? { guide: e.guide } : {})
        }))
      };
      const res = await fetch("/api/calendar/config", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sec}`
        },
        body: JSON.stringify(payload)
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        calendar?: unknown;
        history?: CalendarHistoryEntry[];
      };
      if (!res.ok) {
        if (res.status === 401) lockCalAdmin();
        showToast(data.error || "Saved locally (could not publish live).");
        return false;
      }
      const checked = sanitizeCalendarConfig(data.calendar ?? payload);
      if (checked.valid && checked.config) {
        setGcal(checked.config);
        setCalSource("db");
        writeJson(KEYS.OFFICIAL_CAL, checked.config);
      }
      if (Array.isArray(data.history)) setCalHistory(data.history);
      return true;
    } catch {
      showToast("Saved locally (network error publishing live).");
      return false;
    } finally {
      setAdminBusy(false);
    }
  };

  const saveCal = (next: ScheduleData) => {
    setGcal(next);
    writeJson(KEYS.OFFICIAL_CAL, next);
    if (adminUnlocked && adminSecret) {
      void publishCalLive(next).then((ok) => {
        if (ok) showToast("Calendar published live to all players!");
      });
    }
  };

  const handleRestoreCalendar = async () => {
    if (!adminSecret) return;
    if (!window.confirm("Restore the previous published calendar for ALL players?")) return;
    setAdminBusy(true);
    try {
      const res = await fetch("/api/calendar/config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminSecret}`
        },
        body: JSON.stringify({ action: "restore" })
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        calendar?: unknown;
        history?: CalendarHistoryEntry[];
      };
      if (!res.ok) {
        if (res.status === 401) lockCalAdmin();
        showToast(data.error || "No previous calendar found.");
        return;
      }
      if (data.calendar) {
        const checked = sanitizeCalendarConfig(data.calendar);
        if (checked.valid && checked.config) {
          setGcal(checked.config);
          setCalSource("db");
          writeJson(KEYS.OFFICIAL_CAL, checked.config);
        }
      } else {
        setGcal(defaultSchedule);
        setCalSource("default");
        writeJson(KEYS.OFFICIAL_CAL, defaultSchedule);
      }
      if (Array.isArray(data.history)) setCalHistory(data.history);
      showToast("Restored previous calendar live!");
    } catch {
      showToast("Network error restoring calendar.");
    } finally {
      setAdminBusy(false);
    }
  };

  const addSection = (rawName: string) => {
    const name = rawName.trim().slice(0, 32);
    if (!name) {
      showToast("Enter a section name");
      return;
    }
    if (sections.some((s) => s.toLowerCase() === name.toLowerCase())) {
      showToast(`"${name}" already exists`);
      return;
    }
    saveCal({ ...gcal, sections: [...sections, name] });
    setNewSecName("");
    showToast(`Section "${name}" added`);
  };

  const renameSection = (oldName: string, rawNext: string) => {
    const nextName = rawNext.trim().slice(0, 32);
    if (!nextName || nextName === oldName) {
      setRenamingSec(null);
      return;
    }
    if (sections.some((s) => s !== oldName && s.toLowerCase() === nextName.toLowerCase())) {
      showToast(`"${nextName}" already exists`);
      return;
    }
    const nextSections = sections.map((s) => (s === oldName ? nextName : s));
    const nextEvents = gcal.events.map((e) => (e.group === oldName ? { ...e, group: nextName } : e));
    saveCal({ ...gcal, sections: nextSections, events: nextEvents });
    setRenamingSec(null);
    setRenameDraft("");
    showToast(`Renamed "${oldName}" → "${nextName}"`);
  };

  const moveSection = (name: string, dir: -1 | 1) => {
    const idx = sections.indexOf(name);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= sections.length) return;
    const nextSections = [...sections];
    const tmp = nextSections[idx];
    nextSections[idx] = nextSections[target];
    nextSections[target] = tmp;
    saveCal({ ...gcal, sections: nextSections });
  };

  const deleteSection = (name: string) => {
    if (sections.length <= 1) {
      showToast("Keep at least one section");
      return;
    }
    const count = gcal.events.filter((e) => e.group === name).length;
    const fallback = sections.find((s) => s !== name) || "Regular Events";
    const msg = count
      ? `Delete section "${name}"? Its ${count} event${count === 1 ? "" : "s"} will move to "${fallback}".`
      : `Delete empty section "${name}"?`;
    if (!window.confirm(msg)) return;
    const nextSections = sections.filter((s) => s !== name);
    const nextEvents = gcal.events.map((e) => (e.group === name ? { ...e, group: fallback } : e));
    saveCal({ ...gcal, sections: nextSections, events: nextEvents });
    showToast(`Deleted "${name}"`);
  };

  const handleToggleLock = async () => {
    if (adminUnlocked) {
      lockCalAdmin("Calendar locked (read-only)");
      return;
    }
    const entered = window.prompt(
      "Enter your server ADMIN_SECRET to update the calendar for ALL players (kept in memory only):"
    );
    if (!entered?.trim()) return;
    const sec = entered.trim();
    setAdminBusy(true);
    try {
      const res = await fetch("/api/calendar/config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sec}`
        },
        body: JSON.stringify({ action: "history" })
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        configured?: boolean;
        history?: CalendarHistoryEntry[];
      };
      if (!res.ok) {
        showToast(data.error || "Invalid ADMIN_SECRET — calendar stays locked.");
        return;
      }
      setAdminSecret(sec);
      setAdminUnlocked(true);
      setDetailsOpen(true);
      if (typeof data.configured === "boolean") setCalConfigured(data.configured);
      if (Array.isArray(data.history)) setCalHistory(data.history);
      showToast("Admin unlocked · Calendar edits now publish live to all phones!");
    } catch {
      showToast("Could not verify ADMIN_SECRET right now.");
    } finally {
      setAdminBusy(false);
    }
  };

  const openEvModal = (ev: CalEvent | null, presetGroup?: string) => {
    setEditEv(
      ev
        ? { ...ev }
        : {
            id: "ev-" + Date.now().toString(36),
            group: presetGroup || sections[0] || "Regular Events",
            name: "",
            start: 0,
            span: 2,
            color: "gold",
            guide: ""
          }
    );
    setEvModalOpen(true);
  };

  const handleEventClick = (ev: CalEvent) => {
    if (adminUnlocked) {
      openEvModal(ev);
      return;
    }
    if (ev.guide) {
      window.location.href = ev.guide;
      return;
    }
    const end = Math.min(6, ev.start + ev.span - 1);
    showToast(`${ev.name} · ${days[ev.start].md} → ${days[end].md}`);
  };

  const renderPills = (list: CalEvent[], dayIdx: number, modeTag: "cur" | "tm") => {
    if (!list.length) return <p style={{ fontSize: ".84rem", color: "var(--muted)", margin: "6px 0" }}>No events listed for this day.</p>;
    return sections.map((grp) => {
      const sub = list.filter((e) => e.group === grp);
      if (!sub.length) return null;
      return (
        <div key={grp}>
          <div className="ev-grp-lbl">◆ {grp}</div>
          <div className="ev-pills">
            {sub.map((e) => {
              const end = e.start + e.span - 1;
              const left = end - dayIdx;
              const tag =
                modeTag === "cur"
                  ? left === 0
                    ? <small className="end">ENDS TODAY</small>
                    : <small>{left}d left</small>
                  : e.start === dayIdx
                    ? <small className="new">NEW</small>
                    : <small>Day {dayIdx - e.start + 1}/{e.span}</small>;
              return (
                <motion.button
                  key={e.id}
                  type="button"
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 420, damping: 24 }}
                  className={`epill ${e.color || "gold"} ${modeTag === "cur" && left === 0 ? "is-ending" : modeTag === "tm" && e.start === dayIdx ? "is-new" : ""}`}
                  onClick={() => handleEventClick(e)}
                >
                  <span className="edot" />
                  {e.name} {tag}
                </motion.button>
              );
            })}
          </div>
        </div>
      );
    });
  };

  if (mode === "checking") {
    return <DashboardSkeleton />;
  }

  if (mode === "arcade") {
    return (
      <TodayArcade
        autoStart={autoStartGame}
        hiScore={hiScore}
        onHighScore={setHiScore}
        onSkipToHub={() => {
          writeString(KEYS.ARCADE_SEEN, "1");
          setAutoStartGame(false);
          setMode("hub");
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  const setupSteps = [
    { lbl: "HEROES PICKED", ok: setupDone.hero, cta: "PICK →", href: "/heroes" },
    { lbl: "BAG SCANNED", ok: setupDone.bag, cta: "SCAN →", href: "/bag-scan" },
    { lbl: "PLAN ADDED", ok: setupDone.plan, cta: "PLAN →", href: "/planner" },
    { lbl: "FIRST REPORT", ok: setupDone.rep, cta: "LOG →", href: "/reports" }
  ];
  const doneCount = setupSteps.filter((s) => s.ok).length;

  return (
    <main className="dash">
      {!setupHidden && (
        <section className="setup-card">
          <div className="setup-head">
            <div>
              <b>GET SET UP</b> <span>{doneCount} OF {setupSteps.length} DONE</span>
            </div>
            <button
              className="hide-btn"
              type="button"
              onClick={() => {
                writeString(KEYS.SETUP_HIDE, "1");
                setSetupHidden(true);
              }}
            >
              HIDE ×
            </button>
          </div>
          <div className="setup-prog">
            <div style={{ width: `${(doneCount / setupSteps.length) * 100}%` }} />
          </div>
          <div className="setup-grid">
            {setupSteps.map((s) => (
              <Link key={s.lbl} className={`step-box ${s.ok ? "done" : ""}`} href={s.href}>
                <span>
                  {s.ok ? "✓" : "○"} {s.lbl}
                </span>
                <em>{s.ok ? "DONE" : s.cta}</em>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="event-hero" aria-label="Today's events and 7-day calendar">
        <div className="eh-top">
          <div className="eh-left">
            <div className="eh-emblem">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
                <path d="M8 14h3M13 14h3M8 18h6" />
              </svg>
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="eh-kicker">
                {curDay.isToday ? "TODAY'S SCHEDULE" : `${curDay.wd.toUpperCase()} ${curDay.md}`} ·{" "}
                {clockMode === "st" ? "SERVER TIME (ST)" : `LOCAL (${localTz})`}
              </div>
              <AnimatePresence mode="wait">
                <motion.h1
                  key={headlineEv ? `${curDay.iso}-${headlineEv.id}` : `${curDay.iso}-none`}
                  className="eh-title"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                >
                  {headlineEv ? headlineEv.name.toUpperCase() : "NO EVENTS"}
                </motion.h1>
              </AnimatePresence>
              <div className="eh-sub">
                <span className="day-pill">
                  {curDay.md} {curDay.wd.slice(0, 3).toUpperCase()}
                </span>
                <span className="eh-theme">
                  {activeEvents.length} ACTIVE EVENT{activeEvents.length === 1 ? "" : "S"}
                  {endingToday.length ? ` · ${endingToday.length} ENDING` : ""}
                </span>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
            <div className="timer-box" title="00:00 ST = 07:30 AM IST (02:00 UTC)">
              <label>
                DAY ENDS IN ({getResetTimeLabel(clockMode, { timeZone: localTz })})
              </label>
              <div className="tval">{timer}</div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {calSource === "db" && (
                <span className="tm-vtile-badge" style={{ color: "var(--ok)", borderColor: "rgba(81,207,102,.45)" }}>
                  ● LIVE
                </span>
              )}
              <span className="mono" style={{ fontSize: ".62rem", color: "var(--muted)" }}>
                {adminUnlocked ? "UNLOCKED" : "READ-ONLY"}
              </span>
              <MagneticButton
                className={`lock-btn ${adminUnlocked ? "unlocked" : ""}`}
                type="button"
                disabled={adminBusy}
                strength={0.18}
                onClick={() => void handleToggleLock()}
              >
                {adminUnlocked ? "🔓 Lock Calendar" : "🔒 Admin Update"}
              </MagneticButton>
            </div>
          </div>
        </div>

        <div className="week-strip" role="tablist" aria-label="Select day">
          {days.map((d, i) => {
            const isAct = i === activeIdx;
            return (
              <button
                key={d.iso}
                type="button"
                role="tab"
                aria-selected={isAct}
                className={`day-btn ${d.isToday ? "today" : ""} ${isAct ? "active" : ""}`}
                onClick={() => setSelDayIdx(i)}
              >
                {isAct && (
                  <motion.span
                    layoutId="day-active-pill"
                    className="day-glide-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    aria-hidden="true"
                  />
                )}
                <b>{d.md}</b>
                <span>
                  {d.wd.slice(0, 3)}
                  {d.isToday ? " ★" : ""}
                </span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={curDay.iso}
            className="strat-grid"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            <div className="strat-box">
              <label>
                <span>
                  CURRENT EVENTS · <b style={{ color: "var(--gold)" }}>{curDay.md} {curDay.wd.slice(0, 3).toUpperCase()}</b>
                </span>
                <span>{activeEvents.length} ACTIVE</span>
              </label>
              <div className="ev-list">{renderPills(activeEvents, activeIdx, "cur")}</div>
            </div>
            <div className="strat-box">
              <label>
                <span>
                  TOMORROW · <b style={{ color: "var(--gold)" }}>{tmDay ? `${tmDay.md} ${tmDay.wd.slice(0, 3).toUpperCase()}` : "NEXT WEEK"}</b>
                </span>
                <span>{tmDay ? `${tmNew.length ? tmNew.length + " NEW · " : ""}${tmEvents.length} TOTAL` : "UPDATE NEEDED"}</span>
              </label>
              <div className="ev-list">
                {hasTomorrow ? (
                  renderPills(tmEvents, activeIdx + 1, "tm")
                ) : (
                  <p style={{ fontSize: ".84rem", color: "var(--muted)", margin: "6px 0" }}>
                    End of the uploaded 7-day calendar ({days[6].md}). Unlock <strong>Admin Update</strong> to click{" "}
                    <strong>Next Week (+7 Days)</strong> or import next week&apos;s JSON.
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        <details
          className="gcal-details"
          open={detailsOpen}
          onToggle={(e) => setDetailsOpen((e.target as HTMLDetailsElement).open)}
        >
          <summary>
            <span>
              ▸ FULL 7-DAY SCHEDULE GRID ({days[0].iso} → {days[6].iso})
            </span>
            <span style={{ color: "var(--muted)", fontWeight: 500 }}>Click to expand</span>
          </summary>
          <div className="gcal-scroll">
            <div className="gcal">
              <div className="gcal-dates">
                {days.map((d) => (
                  <div key={d.iso} className={`gcal-day ${d.isToday ? "today" : ""}`}>
                    {d.md}
                    <b>{d.wd}</b>
                  </div>
                ))}
              </div>
              {sections.map((grp, grpIdx) => {
                const evs = gcal.events.filter((e) => e.group === grp);
                if (!evs.length && !adminUnlocked) return null;
                return (
                  <div key={grp}>
                    <div className="gcal-grp gcal-grp-row">
                      <span>◆ {grp}</span>
                      {adminUnlocked && (
                        <div className="gcal-grp-acts">
                          <button
                            type="button"
                            className="gcal-act-btn"
                            title={`Move ${grp} up`}
                            aria-label={`Move ${grp} up`}
                            disabled={grpIdx === 0}
                            onClick={() => moveSection(grp, -1)}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="gcal-act-btn"
                            title={`Move ${grp} down`}
                            aria-label={`Move ${grp} down`}
                            disabled={grpIdx === sections.length - 1}
                            onClick={() => moveSection(grp, 1)}
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className="gcal-act-btn"
                            title={`Rename ${grp}`}
                            aria-label={`Rename ${grp}`}
                            onClick={() => {
                              setRenamingSec(grp);
                              setRenameDraft(grp);
                              setSecModalOpen(true);
                            }}
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            className="gcal-act-btn"
                            title={`Add event in ${grp}`}
                            aria-label={`Add event in ${grp}`}
                            onClick={() => openEvModal(null, grp)}
                          >
                            +
                          </button>
                          <button
                            type="button"
                            className="gcal-act-btn is-del"
                            title={`Delete ${grp}`}
                            aria-label={`Delete ${grp}`}
                            disabled={sections.length <= 1}
                            onClick={() => deleteSection(grp)}
                          >
                            ×
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="gcal-body">
                      {realTd >= 0 && (
                        <div className="gcal-today-col" style={{ left: `${(realTd / 7) * 100}%`, width: `${100 / 7}%` }} />
                      )}
                      {evs.map((ev, evIdx) => {
                        const s = Math.max(0, Math.min(6, Number(ev.start) || 0));
                        const sp = Math.max(1, Math.min(7 - s, Number(ev.span) || 1));
                        return (
                          <div className="gcal-row" key={ev.id}>
                            <motion.button
                              type="button"
                              className={`gcal-bar ${ev.color || "gold"}`}
                              style={{ gridColumn: `${s + 1} / span ${sp}` }}
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: Math.min(0.28, evIdx * 0.03), duration: 0.22 }}
                              whileHover={{ y: -2, scale: 1.008 }}
                              whileTap={{ scale: 0.99 }}
                              onClick={() => handleEventClick(ev)}
                            >
                              <span className="gdot" />
                              {ev.name}
                            </motion.button>
                          </div>
                        );
                      })}
                      {!evs.length && adminUnlocked && (
                        <div style={{ padding: "8px 12px", fontSize: ".76rem", color: "var(--muted)" }}>
                          No events yet — click <strong>+</strong> above to add one.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          {adminUnlocked && (
            <div className="admin-strip">
              <button
                className="sm-link"
                type="button"
                disabled={adminBusy}
                style={{ borderColor: "var(--gold)", color: "var(--gold)" }}
                onClick={() => {
                  void publishCalLive(gcal).then((ok) => {
                    if (ok) showToast("Current calendar published live to all players!");
                  });
                }}
              >
                {adminBusy ? "Publishing…" : "↑ Publish Current Calendar Live"}
              </button>
              <button className="sm-link" type="button" onClick={() => openEvModal(null)}>
                + Add Event
              </button>
              <button
                className="sm-link"
                type="button"
                onClick={() => {
                  setRenamingSec(null);
                  setSecModalOpen(true);
                }}
              >
                ▤ Manage Sections
              </button>
              <button
                className="sm-link"
                type="button"
                onClick={() => {
                  const [y, m, d] = gcal.startDate.split("-").map(Number);
                  const dt = new Date(Date.UTC(y, m - 1, d + 7));
                  const startDate = dt.toISOString().slice(0, 10);
                  saveCal({ ...gcal, startDate });
                  setSelDayIdx(null);
                  showToast(`Shifted schedule to ${startDate}`);
                }}
              >
                Next Week (+7 Days)
              </button>
              <button
                className="sm-link"
                type="button"
                onClick={() => {
                  const b = new Blob([JSON.stringify(gcal, null, 2)], { type: "application/json" });
                  const u = URL.createObjectURL(b);
                  const a = document.createElement("a");
                  a.href = u;
                  a.download = `s248-events-${gcal.startDate}.json`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(u), 1000);
                }}
              >
                Export JSON
              </button>
              <label className="sm-link" style={{ margin: 0, cursor: "pointer" }}>
                Import JSON
                <input
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const j = JSON.parse(await f.text()) as ScheduleData;
                      if (!j.startDate || !Array.isArray(j.events)) throw new Error("bad");
                      saveCal(j);
                      setSelDayIdx(null);
                      showToast("Weekly schedule imported!");
                    } catch {
                      showToast("Invalid calendar JSON");
                    }
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                className="sm-link"
                type="button"
                onClick={() => {
                  if (!window.confirm("Reset calendar to the Dec 17–23 screenshot schedule?")) return;
                  saveCal(defaultSchedule);
                  setSelDayIdx(null);
                  showToast("Schedule reset");
                }}
              >
                Reset Dec 17–23
              </button>
              {calHistory.length > 0 && (
                <button
                  className="sm-link"
                  type="button"
                  disabled={adminBusy}
                  onClick={() => void handleRestoreCalendar()}
                >
                  ↺ Restore previous ({calHistory.length})
                </button>
              )}
              <span className="hr-admin-hint">
                {calConfigured === false
                  ? "Add DATABASE_URL in Vercel & run npm run db:migrate."
                  : "LIVE · Secret stays in memory only (cleared when tab hides)."}
              </span>
            </div>
          )}
        </details>
      </section>

      <NewsMagazine onToast={showToast} />

      <div className="up-grid">
        {[
          { ev: pick1, fk: "NEXT UP", ft: "ALL CURRENT LIVE", fp: "Upload next week's 7-day calendar via Admin Update." },
          { ev: pick2, fk: "AFTER THAT", ft: "WEEKLY ROTATION", fp: "More events appear automatically once next week is loaded." }
        ].map((item, i) => {
          const td = Math.max(0, realTd);
          const diff = item.ev ? item.ev.start - td : 0;
          return (
            <div className="up-card" key={i}>
              <div>
                <div className="up-kicker">
                  {item.ev ? `${item.ev.group} · ${days[item.ev.start].md} ${days[item.ev.start].wd.slice(0, 3).toUpperCase()}` : item.fk}
                </div>
                <h3>{item.ev ? (diff === 1 ? "TOMORROW" : `IN ${diff} DAYS`) : item.ft}</h3>
                <p>{item.ev ? `${item.ev.name} (${item.ev.span} day${item.ev.span > 1 ? "s" : ""})` : item.fp}</p>
              </div>
              <div className="up-ico" aria-hidden="true">
                {i === 0 ? "📅" : "👑"}
              </div>
            </div>
          );
        })}
      </div>

      <div>
        <div className="rail-lbl">ALL TOOLS · SERVER 248 SUITE</div>
        <div className="tools-rail">
          {TOOLS_RAIL.map((t) => (
            <Link key={t.href} className="t-pill" href={t.href}>
              <span className="ti" style={{ color: t.color }}>
                ▸
              </span>
              <span>
                <b>{t.title}</b>
                <small>{t.sub}</small>
              </span>
            </Link>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, paddingTop: 6 }}>
        <MagneticButton
          className="hide-btn"
          type="button"
          strength={0.2}
          style={{ color: "var(--gold)" }}
          onClick={() => {
            setAutoStartGame(true);
            setMode("arcade");
            window.scrollTo(0, 0);
          }}
        >
          🕹 PLAY MINI-GAME
        </MagneticButton>
        <span className="mono" style={{ fontSize: ".72rem", color: "var(--muted)" }}>
          ARCADE BEST: <b style={{ color: "var(--gold)" }}>{pad5(hiScore)}</b>
        </span>
      </div>

      <Modal open={evModalOpen} onClose={() => setEvModalOpen(false)} title={editEv?.name ? "Edit Event Bar" : "Add Event Bar"}>
        {editEv && (
          <>
            <label htmlFor="eeName">Event Name</label>
            <input id="eeName" value={editEv.name} onChange={(e) => setEditEv({ ...editEv, name: e.target.value })} />
            <label htmlFor="eeGroup">Section</label>
            <select id="eeGroup" value={editEv.group} onChange={(e) => setEditEv({ ...editEv, group: e.target.value })}>
              {sections.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label htmlFor="eeStart">Start Day (1–7)</label>
                <select id="eeStart" value={editEv.start} onChange={(e) => setEditEv({ ...editEv, start: Number(e.target.value) })}>
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      Day {d + 1}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="eeSpan">Duration (Days)</label>
                <select id="eeSpan" value={editEv.span} onChange={(e) => setEditEv({ ...editEv, span: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {d} day{d > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label htmlFor="eeColor">Color</label>
                <select id="eeColor" value={editEv.color} onChange={(e) => setEditEv({ ...editEv, color: e.target.value })}>
                  <option value="gold">Gold / Amber</option>
                  <option value="red">Red / Crimson</option>
                  <option value="blue">Blue</option>
                  <option value="green">Green</option>
                </select>
              </div>
              <div>
                <label htmlFor="eeGuide">Guide Link (optional)</label>
                <input id="eeGuide" value={editEv.guide || ""} onChange={(e) => setEditEv({ ...editEv, guide: e.target.value })} />
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              <button
                className="cta gold"
                type="button"
                onClick={() => {
                  if (!editEv.name.trim()) {
                    showToast("Enter event name");
                    return;
                  }
                  const exists = gcal.events.some((x) => x.id === editEv.id);
                  const events = exists
                    ? gcal.events.map((x) => (x.id === editEv.id ? editEv : x))
                    : [...gcal.events, editEv];
                  saveCal({ ...gcal, events });
                  setEvModalOpen(false);
                  showToast("Event saved!");
                }}
              >
                Save Event
              </button>
              {gcal.events.some((x) => x.id === editEv.id) && (
                <button
                  className="cta ghost"
                  type="button"
                  style={{ color: "var(--bad)" }}
                  onClick={() => {
                    saveCal({ ...gcal, events: gcal.events.filter((x) => x.id !== editEv.id) });
                    setEvModalOpen(false);
                    showToast("Event deleted");
                  }}
                >
                  Delete
                </button>
              )}
              <button className="cta ghost" type="button" onClick={() => setEvModalOpen(false)}>
                Close
              </button>
            </div>
          </>
        )}
      </Modal>

      <Modal
        open={secModalOpen}
        onClose={() => {
          setSecModalOpen(false);
          setRenamingSec(null);
        }}
        title="Manage Event Sections"
      >
        <p style={{ margin: "0 0 12px", fontSize: ".82rem", color: "var(--muted)" }}>
          Rename, reorder, add, or delete schedule sections (like Gator Stash, Special Offers, Regular Events). Changes publish live to every player&apos;s device.
        </p>
        <div className="sec-mgr-list">
          {sections.map((sec, idx) => {
            const count = gcal.events.filter((e) => e.group === sec).length;
            const isEditing = renamingSec === sec;
            return (
              <div className="sec-mgr-row" key={sec}>
                {isEditing ? (
                  <div className="sec-mgr-edit">
                    <input
                      value={renameDraft}
                      maxLength={32}
                      autoFocus
                      aria-label={`New name for ${sec}`}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") renameSection(sec, renameDraft);
                        if (e.key === "Escape") setRenamingSec(null);
                      }}
                    />
                    <button className="cta gold" type="button" onClick={() => renameSection(sec, renameDraft)}>
                      Save
                    </button>
                  </div>
                ) : (
                  <>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <b style={{ display: "block", color: "var(--ink)" }}>{sec}</b>
                      <small style={{ color: "var(--muted)" }}>
                        {count} event{count === 1 ? "" : "s"}
                      </small>
                    </div>
                    <div className="sec-mgr-acts">
                      <button
                        type="button"
                        className="gcal-act-btn"
                        aria-label={`Move ${sec} up`}
                        disabled={idx === 0}
                        onClick={() => moveSection(sec, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="gcal-act-btn"
                        aria-label={`Move ${sec} down`}
                        disabled={idx === sections.length - 1}
                        onClick={() => moveSection(sec, 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="gcal-act-btn"
                        aria-label={`Rename ${sec}`}
                        onClick={() => {
                          setRenamingSec(sec);
                          setRenameDraft(sec);
                        }}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="gcal-act-btn is-del"
                        aria-label={`Delete ${sec}`}
                        disabled={sections.length <= 1}
                        onClick={() => deleteSection(sec)}
                      >
                        ×
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
        <div className="sec-mgr-add">
          <input
            type="text"
            maxLength={32}
            placeholder="New section name (e.g. SvS Prep)"
            aria-label="New section name"
            value={newSecName}
            onChange={(e) => setNewSecName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addSection(newSecName);
            }}
          />
          <button className="cta gold" type="button" onClick={() => addSection(newSecName)}>
            + Add
          </button>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
          <button
            className="cta ghost"
            type="button"
            onClick={() => {
              setSecModalOpen(false);
              setRenamingSec(null);
            }}
          >
            Done
          </button>
        </div>
      </Modal>

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
