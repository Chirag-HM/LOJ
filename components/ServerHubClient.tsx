"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import {
  IconCheck,
  IconClock,
  IconPlus,
  IconTrash,
  PressShineButton
} from "@/components/reports/ReportMicros";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import { SERVER_HUB_COPY } from "@/content/copy";
import { formatUtcSlot, getLocalTimeZone } from "@/lib/guides/time";
import {
  HUB_DEFAULT_ALLIANCES,
  HUB_DEFAULT_RECRUITS,
  HUB_GBK_MENTION,
  HUB_SAMPLE_EVENTS,
  HUB_SAMPLE_SVS,
  HUB_SLICE_COLORS,
  formatCountdownMs,
  getNextScheduledRun,
  getScheduleForAlliance,
  type HubExtrasStore,
  type HubStore,
  type HubSvsMatch
} from "@/lib/server-hub";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import { DEFAULT_PROFILE, type ProfileData } from "@/lib/types";

type HubTab = "events" | "server" | "recruiting";

const DEFAULT_HUB: HubStore = {
  events: [],
  rules: "",
  milestones: [],
  recruits: HUB_DEFAULT_RECRUITS,
  town: {}
};

const DEFAULT_EXTRAS: HubExtrasStore = {
  tz: "utc",
  selTag: 0,
  alliances: HUB_DEFAULT_ALLIANCES,
  svs: []
};

const EVENT_CATS = [
  "All",
  "SvS / War",
  "Alliance",
  "Spending / Growth",
  "Combat / Rally",
  "Satellite / Tech"
];

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/* ── Crisp Monochrome SVG Icons ── */

function IconCalendar() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2.5" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}

function IconGlobe() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 0 0 18M12 3a13.5 13.5 0 0 1 0 18" />
    </svg>
  );
}

function IconMegaphone() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1Z" />
      <path d="M16.5 8.5a4.5 4.5 0 0 1 0 7" />
      <path d="M19.5 6a8 8 0 0 1 0 12" />
    </svg>
  );
}

function IconCopy() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </svg>
  );
}

/* ── Copy-to-Check Micro-Interaction Button (Specimen #23) ── */

function CopyMorphButton({
  label,
  className = "sh-btn alt",
  onCopy
}: {
  label: string;
  className?: string;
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
      type="button"
      className={`${className} sh-copy-btn ${copied ? "is-copied" : ""}`}
      whileTap={reduced ? undefined : { scale: 0.94 }}
      onClick={() => void handleClick()}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="ok"
            className="sh-copy-inner"
            initial={reduced ? false : { scale: 0.65, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.65, opacity: 0 }}
            transition={{ type: "spring", stiffness: 520, damping: 24 }}
          >
            <IconCheck />
            <span>Copied</span>
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            className="sh-copy-inner"
            initial={reduced ? false : { scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.85, opacity: 0 }}
            transition={{ duration: 0.14 }}
          >
            <IconCopy />
            <span>{label}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export function ServerHubClient() {
  const reduced = useReducedMotion();
  const [tab, setTab] = useState<HubTab>("events");
  const [store, setStore] = useState<HubStore>(DEFAULT_HUB);
  const [extras, setExtras] = useState<HubExtrasStore>(DEFAULT_EXTRAS);
  const [profile, setProfile] = useState<ProfileData>(DEFAULT_PROFILE);
  const [localTz, setLocalTz] = useState("UTC");
  const [nowMs, setNowMs] = useState(0);
  const [kpiCounts, setKpiCounts] = useState({ reports: 0, battles: 0, formations: 0 });
  const [toast, setToast] = useState("");
  const [evFilter, setEvFilter] = useState("All");

  // Events form
  const [evName, setEvName] = useState("");
  const [evType, setEvType] = useState("SvS / War");
  const [evDate, setEvDate] = useState("");
  const [evSave, setEvSave] = useState("");
  const [evNote, setEvNote] = useState("");

  // Alliance inline editor
  const [alTagDraft, setAlTagDraft] = useState(HUB_DEFAULT_ALLIANCES[0].tag);
  const [alNameDraft, setAlNameDraft] = useState(HUB_DEFAULT_ALLIANCES[0].name);
  const [hoveredSlice, setHoveredSlice] = useState<number | null>(null);

  // SvS match inline editor
  const [svsFormOpen, setSvsFormOpen] = useState(false);
  const [editSvsIdx, setEditSvsIdx] = useState<number | null>(null);
  const [svsSrv, setSvsSrv] = useState("");
  const [svsWar, setSvsWar] = useState<"W" | "L">("W");
  const [svsPrep, setSvsPrep] = useState<"W" | "L">("W");

  // Rules & milestones
  const [rulesDraft, setRulesDraft] = useState("");
  const [msTitle, setMsTitle] = useState("");
  const [msDate, setMsDate] = useState("2026-12-26");

  // Recruiting form
  const [rcTag, setRcTag] = useState("");
  const [rcName, setRcName] = useState("");
  const [rcMinPow, setRcMinPow] = useState("");
  const [rcTz, setRcTz] = useState("");
  const [rcLang, setRcLang] = useState("");
  const [rcContact, setRcContact] = useState("");
  const [rcPitch, setRcPitch] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2200);
  };

  useEffect(() => {
    setLocalTz(getLocalTimeZone());
    setNowMs(Date.now());
    setMsDate(new Date().toISOString().slice(0, 10));

    const prof = readJson<ProfileData | null>(KEYS.PROFILE, null);
    if (prof && prof.name) setProfile({ ...DEFAULT_PROFILE, ...prof });

    const saved = readJson<Partial<HubStore> | null>(KEYS.SERVER_HUB, null);
    if (saved && typeof saved === "object") {
      const next: HubStore = {
        events: Array.isArray(saved.events) ? saved.events : [],
        rules: typeof saved.rules === "string" ? saved.rules : "",
        milestones: Array.isArray(saved.milestones) ? saved.milestones : [],
        recruits:
          Array.isArray(saved.recruits) && saved.recruits.length > 0
            ? saved.recruits
            : HUB_DEFAULT_RECRUITS,
        town: saved.town && typeof saved.town === "object" ? saved.town : {}
      };
      setStore(next);
      setRulesDraft(next.rules);
    }

    const expectedCount = HUB_DEFAULT_ALLIANCES.length;
    const savedEx = readJson<Partial<HubExtrasStore> | null>(KEYS.HUB_EXTRAS, null);
    if (savedEx && Array.isArray(savedEx.alliances) && savedEx.alliances.length === expectedCount) {
      const idx =
        typeof savedEx.selTag === "number" && savedEx.selTag >= 0 && savedEx.selTag < expectedCount
          ? savedEx.selTag
          : 0;
      const nextEx: HubExtrasStore = {
        tz: savedEx.tz === "local" ? "local" : "utc",
        selTag: idx,
        alliances: savedEx.alliances,
        svs: Array.isArray(savedEx.svs) ? savedEx.svs : []
      };
      setExtras(nextEx);
      setAlTagDraft(nextEx.alliances[idx].tag);
      setAlNameDraft(nextEx.alliances[idx].name);
    } else if (savedEx && typeof savedEx === "object") {
      const migrated: HubExtrasStore = {
        tz: savedEx.tz === "local" ? "local" : "utc",
        selTag: 0,
        alliances: HUB_DEFAULT_ALLIANCES,
        svs: Array.isArray(savedEx.svs) ? savedEx.svs : []
      };
      setExtras(migrated);
      setAlTagDraft(HUB_DEFAULT_ALLIANCES[0].tag);
      setAlNameDraft(HUB_DEFAULT_ALLIANCES[0].name);
    }

    const rep = readJson<{ battles?: unknown[]; feed?: unknown[]; vault?: unknown[] } | null>(
      KEYS.REPORTS,
      null
    );
    const wr = readJson<{ formations?: unknown[] } | null>(KEYS.WAR_ROOM, null);
    const bt = Array.isArray(rep?.battles) ? rep.battles.length : 0;
    const totalRep =
      bt +
      (Array.isArray(rep?.feed) ? rep.feed.length : 0) +
      (Array.isArray(rep?.vault) ? rep.vault.length : 0);
    setKpiCounts({
      reports: totalRep,
      battles: bt,
      formations: Array.isArray(wr?.formations) ? wr.formations.length : 0
    });

    const syncHash = () => {
      const h = window.location.hash.replace(/^#/, "") as HubTab;
      if (h === "events" || h === "server" || h === "recruiting") setTab(h);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const persistStore = (next: HubStore) => {
    setStore(next);
    writeJson(KEYS.SERVER_HUB, next);
  };

  const persistExtras = (next: HubExtrasStore) => {
    setExtras(next);
    writeJson(KEYS.HUB_EXTRAS, next);
  };

  const selectAlliance = (idx: number) => {
    const target = extras.alliances[idx] || extras.alliances[0];
    setAlTagDraft(target.tag);
    setAlNameDraft(target.name);
    persistExtras({ ...extras, selTag: idx });
  };

  const switchTab = (next: HubTab) => {
    setTab(next);
    if (typeof window !== "undefined") window.history.replaceState(null, "", `#${next}`);
  };

  const copyText = async (text: string): Promise<boolean> => {
    if (!navigator.clipboard?.writeText) {
      showToast(SERVER_HUB_COPY.toasts.copyFailed);
      return false;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast(SERVER_HUB_COPY.toasts.copied);
      return true;
    } catch {
      showToast(SERVER_HUB_COPY.toasts.copyFailed);
      return false;
    }
  };

  const profLabel = profile.tag ? `[${profile.tag}] ${profile.name}` : profile.name;

  // Derived schedule countdown & display (sourced from data/alliances.json)
  const activeTag = extras.alliances[extras.selTag]?.tag || HUB_DEFAULT_ALLIANCES[0].tag;
  const activeSchedule = getScheduleForAlliance(activeTag);
  const nextRun = nowMs ? getNextScheduledRun(activeSchedule, new Date(nowMs)) : null;
  const formatTime = (utcTime: string) =>
    formatUtcSlot(utcTime, {
      mode: extras.tz === "local" ? "local" : "st",
      timeZone: localTz,
      showZone: false
    });

  // Alliance Wheel SVG geometry
  const sliceCount = Math.max(1, extras.alliances.length);
  const sliceDeg = 360 / sliceCount;
  const wheelSlices = extras.alliances.map((al, i) => {
    const cx = 120;
    const cy = 120;
    const rOut = 108;
    const rIn = 50;
    const a0 = ((i * sliceDeg - 90 - sliceDeg / 2) * Math.PI) / 180;
    const a1 = (((i + 1) * sliceDeg - 90 - sliceDeg / 2) * Math.PI) / 180;
    const x0 = cx + rOut * Math.cos(a0);
    const y0 = cy + rOut * Math.sin(a0);
    const x1 = cx + rOut * Math.cos(a1);
    const y1 = cy + rOut * Math.sin(a1);
    const ix1 = cx + rIn * Math.cos(a1);
    const iy1 = cy + rIn * Math.sin(a1);
    const ix0 = cx + rIn * Math.cos(a0);
    const iy0 = cy + rIn * Math.sin(a0);
    const am = (a0 + a1) / 2;
    const tx = cx + 79 * Math.cos(am);
    const ty = cy + 79 * Math.sin(am);
    const largeArc = sliceDeg > 180 ? 1 : 0;
    return {
      i,
      al,
      d: `M${x0},${y0} A${rOut},${rOut} 0 ${largeArc} 1 ${x1},${y1} L${ix1},${iy1} A${rIn},${rIn} 0 ${largeArc} 0 ${ix0},${iy0} Z`,
      tx,
      ty,
      fill: HUB_SLICE_COLORS[i] || "#3a6fa8",
      selected: extras.selTag === i
    };
  });

  // SvS Radar summary & layout
  const wWar = extras.svs.filter((x) => x.war === "W").length;
  const lWar = extras.svs.filter((x) => x.war === "L").length;
  const wPrep = extras.svs.filter((x) => x.prep === "W").length;
  const lPrep = extras.svs.filter((x) => x.prep === "L").length;
  const radarSlots: [number, number][] = [
    [410, 56],
    [225, 95],
    [595, 95],
    [155, 215],
    [665, 215],
    [290, 278],
    [530, 278],
    [410, 285]
  ];

  const sortedEvents = useMemo(() => {
    const filtered =
      evFilter === "All"
        ? store.events
        : store.events.filter((e) => e.type === evFilter);
    return [...filtered].sort((a, b) =>
      String(a.date || "z").localeCompare(String(b.date || "z"))
    );
  }, [store.events, evFilter]);

  const loadSampleCycle = () => {
    const base = Date.now();
    const added = HUB_SAMPLE_EVENTS.map((s) => ({
      id: uid(),
      name: s.name,
      type: s.type,
      date: new Date(base + s.daysAhead * 86400000).toISOString().slice(0, 16),
      save: s.save,
      note: s.note
    }));
    persistStore({ ...store, events: [...store.events, ...added] });
    showToast(SERVER_HUB_COPY.toasts.sampleEventsAdded);
  };

  const openSvsFormFor = (idx: number | null) => {
    setEditSvsIdx(idx);
    if (idx !== null && extras.svs[idx]) {
      setSvsSrv(extras.svs[idx].srv);
      setSvsWar(extras.svs[idx].war);
      setSvsPrep(extras.svs[idx].prep);
    } else {
      setSvsSrv("");
      setSvsWar("W");
      setSvsPrep("W");
    }
    setSvsFormOpen(true);
  };

  const saveSvsMatch = () => {
    const clean = svsSrv.replace(/[^0-9A-Za-z]/g, "").slice(0, 5);
    if (!clean) return;
    const match: HubSvsMatch = { srv: clean, war: svsWar, prep: svsPrep };
    const nextList =
      editSvsIdx !== null
        ? extras.svs.map((x, i) => (i === editSvsIdx ? match : x))
        : [...extras.svs, match];
    persistExtras({ ...extras, svs: nextList });
    setSvsFormOpen(false);
    setEditSvsIdx(null);
    showToast(editSvsIdx !== null ? SERVER_HUB_COPY.toasts.matchUpdated : SERVER_HUB_COPY.toasts.matchLogged);
  };

  const tabMeta: { id: HubTab; icon: React.ReactNode; badge?: number }[] = [
    { id: "events", icon: <IconCalendar />, badge: store.events.length || undefined },
    { id: "server", icon: <IconGlobe /> },
    { id: "recruiting", icon: <IconMegaphone />, badge: store.recruits.length || undefined }
  ];

  return (
    <main className="sh-wrap">
      <motion.header
        className="sh-head"
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="sh-head-row">
          <div>
            <div className="sh-eyebrow">
              <i className="rp-live-dot" aria-hidden="true" />
              COMMAND CENTER · {activeTag} ACTIVE
            </div>
            <h1>{SERVER_HUB_COPY.heading}</h1>
          </div>
          <div className="sh-local-pill" role="note" title={SERVER_HUB_COPY.localOnlyBanner}>
            <span>{SERVER_HUB_COPY.localOnlyBanner}</span>
          </div>
        </div>

        {/* Sleek Gliding Segmented Hub Dock (Town Layout removed) */}
        <div className="sh-dock" role="tablist" aria-label="Server Hub sections">
          {tabMeta.map(({ id, icon, badge }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                className={`sh-dock-tab ${active ? "is-active" : ""}`}
                aria-selected={active}
                onClick={() => switchTab(id)}
              >
                {active && (
                  <motion.span
                    layoutId="sh-tab-glide"
                    className="sh-dock-glide"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    aria-hidden="true"
                  />
                )}
                <span className="sh-dock-lbl">
                  {icon}
                  <span>{SERVER_HUB_COPY.tabs[id]}</span>
                  {badge !== undefined && <span className="sh-dock-count">{badge}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </motion.header>

      <AnimatePresence mode="wait">
        {/* ── EVENTS CALENDAR ── */}
        {tab === "events" && (
          <motion.section
            key="events"
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="sh-card sh-panel-glass glow">
              <div className="sh-panel-head">
                <div>
                  <span className="sh-kicker">REMINDER SCHEDULER</span>
                  <h2>{SERVER_HUB_COPY.events.addHeading}</h2>
                </div>
                <span className="sh-mini-chip">
                  <IconClock />
                  {store.events.length} tracked
                </span>
              </div>

              <div className="sh-grid">
                <div>
                  <label htmlFor="sh-ev-name">{SERVER_HUB_COPY.events.nameLabel}</label>
                  <input
                    id="sh-ev-name"
                    type="text"
                    placeholder={SERVER_HUB_COPY.events.namePlaceholder}
                    value={evName}
                    onChange={(e) => setEvName(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="sh-ev-type">{SERVER_HUB_COPY.events.typeLabel}</label>
                  <select id="sh-ev-type" value={evType} onChange={(e) => setEvType(e.target.value)}>
                    <option>SvS / War</option>
                    <option>Alliance</option>
                    <option>Spending / Growth</option>
                    <option>Combat / Rally</option>
                    <option>Satellite / Tech</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="sh-ev-date">{SERVER_HUB_COPY.events.dateLabel}</label>
                  <input
                    id="sh-ev-date"
                    type="datetime-local"
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="sh-ev-save">{SERVER_HUB_COPY.events.saveLabel}</label>
                  <input
                    id="sh-ev-save"
                    type="text"
                    placeholder={SERVER_HUB_COPY.events.savePlaceholder}
                    value={evSave}
                    onChange={(e) => setEvSave(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <label htmlFor="sh-ev-note">{SERVER_HUB_COPY.events.noteLabel}</label>
                <input
                  id="sh-ev-note"
                  type="text"
                  placeholder={SERVER_HUB_COPY.events.notePlaceholder}
                  value={evNote}
                  onChange={(e) => setEvNote(e.target.value)}
                />
              </div>
              <div className="sh-row" style={{ marginTop: 14 }}>
                <PressShineButton
                  type="button"
                  onClick={() => {
                    const name = evName.trim();
                    if (!name) {
                      showToast(SERVER_HUB_COPY.toasts.eventNameRequired);
                      return;
                    }
                    persistStore({
                      ...store,
                      events: [
                        ...store.events,
                        {
                          id: uid(),
                          name,
                          type: evType,
                          date: evDate,
                          save: evSave.trim(),
                          note: evNote.trim()
                        }
                      ]
                    });
                    setEvName("");
                    setEvSave("");
                    setEvNote("");
                    showToast(SERVER_HUB_COPY.toasts.eventAdded);
                  }}
                >
                  <IconPlus />
                  <span>{SERVER_HUB_COPY.events.addBtn}</span>
                </PressShineButton>

                <MagneticButton type="button" strength={0.14} className="sh-btn alt" onClick={loadSampleCycle}>
                  {SERVER_HUB_COPY.events.sampleBtn}
                </MagneticButton>
              </div>
            </div>

            {store.events.length > 0 && (
              <div className="sh-filter-row" role="tablist" aria-label="Filter event reminders">
                {EVENT_CATS.map((cat) => {
                  const active = evFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`sh-filter-pill ${active ? "is-active" : ""}`}
                      onClick={() => setEvFilter(cat)}
                    >
                      {active && (
                        <motion.span
                          layoutId="sh-ev-filter"
                          className="sh-filter-glide"
                          transition={{ type: "spring", stiffness: 450, damping: 34 }}
                          aria-hidden="true"
                        />
                      )}
                      <span className="sh-dock-lbl">{cat}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="sh-grid-2">
              <AnimatePresence mode="popLayout">
                {sortedEvents.length ? (
                  sortedEvents.map((e, i) => {
                    const ms = e.date && nowMs ? new Date(e.date).getTime() - nowMs : NaN;
                    const soon = !Number.isNaN(ms) && ms > 0 && ms < 48 * 3600000;
                    return (
                      <motion.article
                        key={e.id}
                        layout
                        className={`sh-ev-card sh-ev-layered ${soon ? "soon" : ""}`}
                        initial={reduced ? false : { opacity: 0, y: 14, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={reduced ? undefined : { opacity: 0, scale: 0.94, y: -8 }}
                        transition={{ delay: reduced ? 0 : Math.min(i * 0.04, 0.2), type: "spring", stiffness: 360, damping: 28 }}
                        whileHover={reduced ? undefined : { y: -3 }}
                      >
                        <div className="sh-row-between">
                          <h3>{e.name}</h3>
                          <span className={`sh-badge ${soon ? "warn" : "info"}`}>
                            {soon && <i className="sh-soon-dot" aria-hidden="true" />}
                            {e.type}
                          </span>
                        </div>
                        <div className="sh-ev-cd">
                          {Number.isNaN(ms) ? SERVER_HUB_COPY.events.noDate : formatCountdownMs(ms)}
                        </div>
                        <div className="sh-note">
                          {e.date ? e.date.replace("T", " ") : SERVER_HUB_COPY.events.setDateHint}
                        </div>
                        {e.save && (
                          <div className="sh-hold-chip">
                            <strong>{SERVER_HUB_COPY.events.holdPrefix}</strong> {e.save}
                          </div>
                        )}
                        {e.note && (
                          <div className="sh-note" style={{ marginTop: 6 }}>
                            {e.note}
                          </div>
                        )}
                        <div className="sh-row" style={{ marginTop: 12 }}>
                          <CopyMorphButton
                            label="Copy"
                            className="sh-btn alt sh-btn-xs"
                            onCopy={() =>
                              copyText(
                                `[Server 248] ${e.name} (${e.type})${e.date ? ` · ${e.date.replace("T", " ")}` : ""}${e.save ? ` · Hold: ${e.save}` : ""}`
                              )
                            }
                          />
                          <motion.button
                            type="button"
                            className="sh-btn danger sh-btn-xs"
                            whileTap={reduced ? undefined : { scale: 0.93 }}
                            onClick={() =>
                              persistStore({
                                ...store,
                                events: store.events.filter((x) => x.id !== e.id)
                              })
                            }
                          >
                            <IconTrash />
                            <span>{SERVER_HUB_COPY.events.delBtn}</span>
                          </motion.button>
                        </div>
                      </motion.article>
                    );
                  })
                ) : (
                  <motion.div
                    key="empty"
                    className="sh-card sh-empty-rich"
                    style={{ gridColumn: "1 / -1" }}
                    initial={reduced ? false : { opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                  >
                    <div className="sh-empty-ico" aria-hidden="true">
                      <IconCalendar />
                    </div>
                    <strong>
                      {store.events.length === 0
                        ? SERVER_HUB_COPY.events.empty
                        : `No "${evFilter}" reminders yet.`}
                    </strong>
                    {store.events.length === 0 && (
                      <button type="button" className="sh-btn alt" onClick={loadSampleCycle}>
                        {SERVER_HUB_COPY.events.sampleBtn}
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        )}

        {/* ── SERVER 248 OVERVIEW ── */}
        {tab === "server" && (
          <motion.section
            key="server"
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="sh-kpis">
              {[
                { cls: "", lbl: SERVER_HUB_COPY.kpis.server, val: "S248", hint: SERVER_HUB_COPY.kpis.serverHint },
                { cls: "acc", lbl: SERVER_HUB_COPY.kpis.reports, val: String(kpiCounts.reports), hint: `${kpiCounts.battles} battle records` },
                { cls: "ok", lbl: SERVER_HUB_COPY.kpis.alliances, val: String(store.recruits.length), hint: SERVER_HUB_COPY.kpis.alliancesHint },
                { cls: "violet", lbl: SERVER_HUB_COPY.kpis.formations, val: String(kpiCounts.formations), hint: SERVER_HUB_COPY.kpis.formationsHint }
              ].map((k, idx) => (
                <motion.div
                  key={k.lbl}
                  className={`sh-kpi sh-kpi-layered ${k.cls}`}
                  initial={reduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: reduced ? 0 : idx * 0.04, duration: 0.24 }}
                  whileHover={reduced ? undefined : { y: -3 }}
                >
                  <div className="lbl">{k.lbl}</div>
                  <div className="val">{k.val}</div>
                  <div className="hint">{k.hint}</div>
                </motion.div>
              ))}
            </div>

            {/* Alliance Wheel */}
            <div className="sh-nap-hero sh-panel-glass">
              <div className="sh-wheel-wrap">
                <svg viewBox="0 0 240 240" aria-label="Server 248 alliance wheel">
                  <circle cx={120} cy={120} r={114} fill="none" stroke="rgba(230,190,106,.18)" strokeWidth={1.5} strokeDasharray="4 6" />
                  {wheelSlices.map((sl) => {
                    const isHov = hoveredSlice === sl.i;
                    return (
                      <motion.g
                        key={sl.i}
                        className="sh-nap-slice"
                        role="button"
                        tabIndex={0}
                        aria-label={`${sl.al.tag} ${sl.al.name}`}
                        style={{ transformOrigin: "120px 120px" }}
                        animate={
                          reduced
                            ? undefined
                            : { scale: sl.selected ? 1.045 : isHov ? 1.03 : 1 }
                        }
                        transition={{ type: "spring", stiffness: 380, damping: 24 }}
                        onMouseEnter={() => setHoveredSlice(sl.i)}
                        onMouseLeave={() => setHoveredSlice(null)}
                        onClick={() => selectAlliance(sl.i)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            selectAlliance(sl.i);
                          }
                        }}
                      >
                        <path
                          d={sl.d}
                          fill={sl.fill}
                          fillOpacity={sl.selected ? 1 : isHov ? 0.92 : 0.78}
                          stroke={sl.selected ? "#f3c46b" : "#0b0d12"}
                          strokeWidth={sl.selected ? 3.5 : 2}
                        />
                        <text
                          x={sl.tx}
                          y={sl.ty + 4}
                          textAnchor="middle"
                          fontFamily="JetBrains Mono, monospace"
                          fontSize="11"
                          fontWeight="800"
                          fill="#fff"
                        >
                          {sl.al.tag}
                        </text>
                      </motion.g>
                    );
                  })}
                  <circle cx={120} cy={120} r={48} fill="#0c0f15" stroke="#f3c46b" strokeWidth={2.5} />
                  <text
                    x={120}
                    y={131}
                    textAnchor="middle"
                    fontFamily="Big Shoulders Display, sans-serif"
                    fontSize="34"
                    fontWeight="900"
                    fill="#f3c46b"
                  >
                    248
                  </text>
                </svg>
              </div>

              <div>
                <div className="sh-kicker">{SERVER_HUB_COPY.wheel.kicker}</div>
                <h2 className="sh-nap-h">{SERVER_HUB_COPY.wheel.heading}</h2>
                {SERVER_HUB_COPY.wheel.rules.map((r) => (
                  <div key={r.num} className="sh-nap-rule sh-rule-hover">
                    <span className="num">{r.num}</span>
                    <span>
                      <strong>{r.title}</strong>
                      <small>{r.note}</small>
                    </span>
                  </div>
                ))}
                {/* Merged alliance shown strictly as plain text, never clickable */}
                <p className="sh-note" style={{ marginTop: 10 }}>
                  Merged alliance: {HUB_GBK_MENTION}
                </p>

                <div className="sh-inline-edit">
                  <div className="sh-edit-lbl">{SERVER_HUB_COPY.wheel.editTitle}</div>
                  <div className="sh-grid">
                    <div>
                      <label htmlFor="sh-al-tag">{SERVER_HUB_COPY.wheel.tagLabel}</label>
                      <input
                        id="sh-al-tag"
                        type="text"
                        maxLength={6}
                        value={alTagDraft}
                        onChange={(e) => setAlTagDraft(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="sh-al-name">{SERVER_HUB_COPY.wheel.nameLabel}</label>
                      <input
                        id="sh-al-name"
                        type="text"
                        value={alNameDraft}
                        onChange={(e) => setAlNameDraft(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="sh-row" style={{ marginTop: 8 }}>
                    <PressShineButton
                      type="button"
                      onClick={() => {
                        const nextTag = alTagDraft.trim().toUpperCase().slice(0, 6) || extras.alliances[extras.selTag].tag;
                        const nextName = alNameDraft.trim() || extras.alliances[extras.selTag].name;
                        const nextAlliances = extras.alliances.map((a, i) =>
                          i === extras.selTag ? { tag: nextTag, name: nextName } : a
                        );
                        setAlTagDraft(nextTag);
                        setAlNameDraft(nextName);
                        persistExtras({ ...extras, alliances: nextAlliances });
                        showToast(SERVER_HUB_COPY.toasts.allianceUpdated);
                      }}
                    >
                      <span>{SERVER_HUB_COPY.wheel.saveBtn}</span>
                    </PressShineButton>
                    <span className="sh-note">{SERVER_HUB_COPY.wheel.localNote}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Recurring Schedule */}
            <div className="sh-wpw-card sh-panel-glass">
              <div className="sh-wpw-head">
                <h2>{SERVER_HUB_COPY.schedule.heading}</h2>
                <div className="sh-tz-seg" role="group" aria-label="Timezone display">
                  {(["utc", "local"] as const).map((tzVal) => {
                    const active = extras.tz === tzVal;
                    return (
                      <button
                        key={tzVal}
                        type="button"
                        className={active ? "active" : ""}
                        onClick={() => persistExtras({ ...extras, tz: tzVal })}
                      >
                        {active && (
                          <motion.span
                            layoutId="sh-tz-glide"
                            className="sh-tz-glide"
                            transition={{ type: "spring", stiffness: 460, damping: 34 }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="sh-dock-lbl">
                          {tzVal === "utc"
                            ? SERVER_HUB_COPY.schedule.tzUtc
                            : `${SERVER_HUB_COPY.schedule.tzLocal} (${localTz})`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sh-wpw-tags">
                {extras.alliances.map((a, i) => {
                  const active = extras.selTag === i;
                  return (
                    <button
                      key={`${a.tag}-${i}`}
                      type="button"
                      className={`sh-tag-pill ${active ? "active" : ""}`}
                      onClick={() => selectAlliance(i)}
                    >
                      {active && (
                        <motion.span
                          layoutId="sh-tag-glide"
                          className="sh-tag-glide"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          aria-hidden="true"
                        />
                      )}
                      <span className="sh-dock-lbl">{a.tag}</span>
                    </button>
                  );
                })}
              </div>

              <div className="sh-wpw-next sh-next-glow">
                <div>
                  <div className="sh-kicker" style={{ margin: 0, display: "flex", alignItems: "center", gap: 6 }}>
                    <i className="rp-live-dot" aria-hidden="true" />
                    {SERVER_HUB_COPY.schedule.nextUp} · [{activeTag}] ·{" "}
                    {nextRun ? `${formatTime(nextRun.utcTime)} ${extras.tz === "utc" ? "ST" : localTz}` : "—"}
                  </div>
                  <strong>
                    {nextRun
                      ? `${nextRun.item.name} · ${SERVER_HUB_COPY.schedule.runPrefix} ${nextRun.runIndex + 1}`
                      : "—"}
                  </strong>
                </div>
                <div className="sh-cd">{nextRun ? nextRun.countdown : "--:--:--"}</div>
              </div>

              <div className="sh-wpw-grid">
                {activeSchedule.map((ev) => (
                  <motion.div
                    key={ev.id}
                    className="sh-wpw-ev sh-ev-tile"
                    style={{ borderTopColor: ev.color }}
                    whileHover={reduced ? undefined : { y: -3 }}
                    transition={{ type: "spring", stiffness: 360, damping: 26 }}
                  >
                    <strong className="en">{ev.name}</strong>
                    <div className="times">
                      {ev.utcTimes.map((t) => (
                        <span key={t}>{formatTime(t)}</span>
                      ))}
                    </div>
                    <small>
                      {ev.freq} · {extras.tz === "utc" ? "ST" : localTz}
                    </small>
                  </motion.div>
                ))}
              </div>
              <p className="sh-note" style={{ marginTop: 12, marginBottom: 0 }}>
                {HUB_GBK_MENTION}
              </p>
            </div>

            {/* SvS Matchup Radar */}
            <div className="sh-radar-card sh-panel-glass">
              <div className="sh-radar-top">
                <div>
                  <div className="sh-kicker">{SERVER_HUB_COPY.radar.kicker}</div>
                  <h2>{SERVER_HUB_COPY.radar.heading}</h2>
                </div>
                <div className="sh-radar-rec">
                  <div>
                    <small>{SERVER_HUB_COPY.radar.statFought}</small>
                    <strong>{extras.svs.length}</strong>
                  </div>
                  <div>
                    <small>{SERVER_HUB_COPY.radar.statWar}</small>
                    <strong className="r">
                      {wWar}–{lWar}
                    </strong>
                  </div>
                  <div>
                    <small>{SERVER_HUB_COPY.radar.statPrep}</small>
                    <strong>
                      {wPrep}–{lPrep}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="sh-radar-svg">
                <svg viewBox="0 0 820 330" aria-label="Server 248 SvS opponent radar">
                  <defs>
                    <radialGradient id="shRadarGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="rgba(243,196,107,0.16)" />
                      <stop offset="100%" stopColor="rgba(243,196,107,0)" />
                    </radialGradient>
                  </defs>
                  <circle cx={410} cy={165} r={158} fill="url(#shRadarGlow)" />
                  <circle
                    cx={410}
                    cy={165}
                    r={115}
                    fill="none"
                    stroke="rgba(243,196,107,.16)"
                    strokeDasharray="3 6"
                  />
                  <circle cx={410} cy={165} r={158} fill="none" stroke="rgba(243,196,107,.09)" />
                  {!reduced && (
                    <g className="sh-radar-sweep" style={{ transformOrigin: "410px 165px" }}>
                      <path
                        d="M410,165 L410,7 A158,158 0 0,1 545,82 Z"
                        fill="rgba(56,217,232,0.08)"
                      />
                    </g>
                  )}
                  {extras.svs.slice(0, 8).map((m, i) => {
                    const [x, y] = radarSlots[i % radarSlots.length];
                    const col = m.war === "W" ? "#51cf66" : "#ff5252";
                    return (
                      <g key={`${m.srv}-${i}`}>
                        <line
                          x1={410}
                          y1={165}
                          x2={x}
                          y2={y}
                          stroke={col}
                          strokeOpacity={0.45}
                          strokeWidth={2}
                          strokeDasharray="4 4"
                        />
                        <motion.g
                          className="sh-radar-node"
                          role="button"
                          tabIndex={0}
                          style={{ transformOrigin: `${x}px ${y}px` }}
                          whileHover={reduced ? undefined : { scale: 1.12 }}
                          whileTap={reduced ? undefined : { scale: 0.94 }}
                          aria-label={`Server ${m.srv} War ${m.war} Prep ${m.prep}`}
                          onClick={() => openSvsFormFor(i)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openSvsFormFor(i);
                            }
                          }}
                        >
                          <circle cx={x} cy={y} r={30} fill="#13161e" stroke={col} strokeWidth={2.5} />
                          <text
                            x={x}
                            y={y - 2}
                            textAnchor="middle"
                            fontFamily="JetBrains Mono, monospace"
                            fontSize="8"
                            fill="#9fb0c8"
                          >
                            SERVER
                          </text>
                          <text
                            x={x}
                            y={y + 12}
                            textAnchor="middle"
                            fontFamily="Big Shoulders Display, sans-serif"
                            fontSize="18"
                            fontWeight="900"
                            fill={col}
                          >
                            #{m.srv}
                          </text>
                        </motion.g>
                      </g>
                    );
                  })}
                  <circle cx={410} cy={165} r={48} fill="#0d1016" stroke="#f3c46b" strokeWidth={3} />
                  <text
                    x={410}
                    y={179}
                    textAnchor="middle"
                    fontFamily="Big Shoulders Display, sans-serif"
                    fontSize="42"
                    fontWeight="900"
                    fill="#f3c46b"
                  >
                    248
                  </text>
                  {!extras.svs.length && (
                    <text
                      x={410}
                      y={260}
                      textAnchor="middle"
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="11"
                      fill="#8f98ab"
                    >
                      {SERVER_HUB_COPY.radar.emptySvg}
                    </text>
                  )}
                </svg>
              </div>

              <div className="sh-row-between" style={{ marginTop: 10 }}>
                <div className="sh-row">
                  <PressShineButton type="button" onClick={() => openSvsFormFor(null)}>
                    <IconPlus />
                    <span>{SERVER_HUB_COPY.radar.logBtn}</span>
                  </PressShineButton>
                  <MagneticButton
                    type="button"
                    strength={0.14}
                    className="sh-btn alt"
                    onClick={() => {
                      persistExtras({ ...extras, svs: HUB_SAMPLE_SVS });
                      showToast(SERVER_HUB_COPY.toasts.sampleRadarLoaded);
                    }}
                  >
                    {SERVER_HUB_COPY.radar.sampleBtn}
                  </MagneticButton>
                  <button
                    type="button"
                    className="sh-btn danger"
                    onClick={() => {
                      if (!window.confirm("Clear matchup history in this browser?")) return;
                      persistExtras({ ...extras, svs: [] });
                    }}
                  >
                    {SERVER_HUB_COPY.radar.clearBtn}
                  </button>
                </div>
                <span className="sh-note">{SERVER_HUB_COPY.radar.hint}</span>
              </div>

              <AnimatePresence>
                {svsFormOpen && (
                  <motion.div
                    className="sh-inline-edit"
                    style={{ marginTop: 12 }}
                    initial={reduced ? false : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    <div className="sh-grid">
                      <div>
                        <label htmlFor="sh-svs-srv">{SERVER_HUB_COPY.radar.serverLabel}</label>
                        <input
                          id="sh-svs-srv"
                          type="text"
                          maxLength={5}
                          placeholder="251"
                          value={svsSrv}
                          onChange={(e) => setSvsSrv(e.target.value)}
                        />
                      </div>
                      <div>
                        <label htmlFor="sh-svs-war">{SERVER_HUB_COPY.radar.warLabel}</label>
                        <select
                          id="sh-svs-war"
                          value={svsWar}
                          onChange={(e) => setSvsWar(e.target.value === "L" ? "L" : "W")}
                        >
                          <option value="W">Win (W)</option>
                          <option value="L">Loss (L)</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="sh-svs-prep">{SERVER_HUB_COPY.radar.prepLabel}</label>
                        <select
                          id="sh-svs-prep"
                          value={svsPrep}
                          onChange={(e) => setSvsPrep(e.target.value === "L" ? "L" : "W")}
                        >
                          <option value="W">Win (W)</option>
                          <option value="L">Loss (L)</option>
                        </select>
                      </div>
                    </div>
                    <div className="sh-row" style={{ marginTop: 8 }}>
                      <button type="button" className="sh-btn" onClick={saveSvsMatch}>
                        {SERVER_HUB_COPY.radar.saveMatchBtn}
                      </button>
                      {editSvsIdx !== null && (
                        <button
                          type="button"
                          className="sh-btn danger"
                          onClick={() => {
                            persistExtras({
                              ...extras,
                              svs: extras.svs.filter((_, i) => i !== editSvsIdx)
                            });
                            setSvsFormOpen(false);
                            setEditSvsIdx(null);
                            showToast(SERVER_HUB_COPY.toasts.matchRemoved);
                          }}
                        >
                          {SERVER_HUB_COPY.radar.deleteBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        className="sh-btn alt"
                        onClick={() => setSvsFormOpen(false)}
                      >
                        {SERVER_HUB_COPY.radar.cancelBtn}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Charter & Milestones */}
            <div className="sh-grid-2">
              <div className="sh-card sh-panel-glass glow">
                <h2>{SERVER_HUB_COPY.charter.heading}</h2>
                <p className="sh-note" style={{ marginTop: 0 }}>
                  {SERVER_HUB_COPY.charter.sub}
                </p>
                <textarea
                  style={{ minHeight: 180 }}
                  placeholder={SERVER_HUB_COPY.charter.placeholder}
                  value={rulesDraft}
                  onChange={(e) => setRulesDraft(e.target.value)}
                />
                <div className="sh-row" style={{ marginTop: 10 }}>
                  <PressShineButton
                    type="button"
                    onClick={() => {
                      persistStore({ ...store, rules: rulesDraft });
                      showToast(SERVER_HUB_COPY.toasts.rulesSaved);
                    }}
                  >
                    <span>{SERVER_HUB_COPY.charter.saveBtn}</span>
                  </PressShineButton>
                  <CopyMorphButton
                    label={SERVER_HUB_COPY.charter.copyBtn}
                    onCopy={() => copyText(`=== SERVER 248 RULES ===\n${rulesDraft}`)}
                  />
                </div>
              </div>

              <div className="sh-card sh-panel-glass">
                <h2>{SERVER_HUB_COPY.milestones.heading}</h2>
                <p className="sh-note" style={{ marginTop: 0 }}>
                  {SERVER_HUB_COPY.milestones.localNote}
                </p>
                <div className="sh-grid" style={{ marginBottom: 10 }}>
                  <div>
                    <label htmlFor="sh-ms-title">{SERVER_HUB_COPY.milestones.titleLabel}</label>
                    <input
                      id="sh-ms-title"
                      type="text"
                      placeholder={SERVER_HUB_COPY.milestones.titlePlaceholder}
                      value={msTitle}
                      onChange={(e) => setMsTitle(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="sh-ms-date">{SERVER_HUB_COPY.milestones.dateLabel}</label>
                    <input
                      id="sh-ms-date"
                      type="date"
                      value={msDate}
                      onChange={(e) => setMsDate(e.target.value)}
                    />
                  </div>
                </div>
                <PressShineButton
                  type="button"
                  onClick={() => {
                    const t = msTitle.trim();
                    if (!t) return;
                    persistStore({
                      ...store,
                      milestones: [{ id: uid(), title: t, date: msDate }, ...store.milestones]
                    });
                    setMsTitle("");
                    showToast(SERVER_HUB_COPY.toasts.milestoneAdded);
                  }}
                >
                  <IconPlus />
                  <span>{SERVER_HUB_COPY.milestones.addBtn}</span>
                </PressShineButton>

                <div style={{ marginTop: 12 }}>
                  <AnimatePresence mode="popLayout">
                    {store.milestones.length ? (
                      store.milestones.map((m) => (
                        <motion.div
                          key={m.id}
                          layout
                          className="sh-ms-row"
                          initial={reduced ? false : { opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={reduced ? undefined : { opacity: 0, x: 12 }}
                          transition={{ type: "spring", stiffness: 400, damping: 30 }}
                        >
                          <span>
                            <strong>{m.title}</strong> <span className="sh-note">· {m.date}</span>
                          </span>
                          <motion.button
                            type="button"
                            className="sh-btn danger sh-btn-xs"
                            aria-label={`Delete milestone ${m.title}`}
                            whileTap={reduced ? undefined : { scale: 0.9 }}
                            onClick={() =>
                              persistStore({
                                ...store,
                                milestones: store.milestones.filter((x) => x.id !== m.id)
                              })
                            }
                          >
                            ×
                          </motion.button>
                        </motion.div>
                      ))
                    ) : (
                      <p key="ms-empty" className="sh-note">{SERVER_HUB_COPY.milestones.empty}</p>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </motion.section>
        )}

        {/* ── RECRUITING ── */}
        {tab === "recruiting" && (
          <motion.section
            key="recruiting"
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="sh-card sh-panel-glass glow">
              <div className="sh-panel-head">
                <div>
                  <span className="sh-kicker">ALLIANCE DIRECTORY</span>
                  <h2>{SERVER_HUB_COPY.recruiting.heading}</h2>
                </div>
                <span className="sh-mini-chip">
                  <i className="rp-live-dot" aria-hidden="true" />
                  {store.recruits.length} open
                </span>
              </div>
              <p className="sh-note" style={{ marginTop: 0 }}>
                {SERVER_HUB_COPY.recruiting.sub}
              </p>
              <div className="sh-grid">
                <div>
                  <label htmlFor="sh-rc-tag">{SERVER_HUB_COPY.recruiting.tagLabel}</label>
                  <input id="sh-rc-tag" type="text" maxLength={6} value={rcTag} onChange={(e) => setRcTag(e.target.value)} placeholder="S248" />
                </div>
                <div>
                  <label htmlFor="sh-rc-name">{SERVER_HUB_COPY.recruiting.nameLabel}</label>
                  <input id="sh-rc-name" type="text" value={rcName} onChange={(e) => setRcName(e.target.value)} placeholder="Alliance Name" />
                </div>
                <div>
                  <label htmlFor="sh-rc-pow">{SERVER_HUB_COPY.recruiting.minPowLabel}</label>
                  <input id="sh-rc-pow" type="text" value={rcMinPow} onChange={(e) => setRcMinPow(e.target.value)} placeholder="25M+" />
                </div>
                <div>
                  <label htmlFor="sh-rc-tz">{SERVER_HUB_COPY.recruiting.tzLabel}</label>
                  <input id="sh-rc-tz" type="text" value={rcTz} onChange={(e) => setRcTz(e.target.value)} placeholder="18:00 UTC" />
                </div>
                <div>
                  <label htmlFor="sh-rc-lang">{SERVER_HUB_COPY.recruiting.langLabel}</label>
                  <input id="sh-rc-lang" type="text" value={rcLang} onChange={(e) => setRcLang(e.target.value)} placeholder="EN / Global" />
                </div>
                <div>
                  <label htmlFor="sh-rc-contact">{SERVER_HUB_COPY.recruiting.contactLabel}</label>
                  <input id="sh-rc-contact" type="text" value={rcContact} onChange={(e) => setRcContact(e.target.value)} placeholder="@Lead" />
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <label htmlFor="sh-rc-pitch">{SERVER_HUB_COPY.recruiting.pitchLabel}</label>
                <textarea
                  id="sh-rc-pitch"
                  value={rcPitch}
                  onChange={(e) => setRcPitch(e.target.value)}
                  placeholder={SERVER_HUB_COPY.recruiting.pitchPlaceholder}
                />
              </div>
              <div className="sh-row" style={{ marginTop: 12 }}>
                <PressShineButton
                  type="button"
                  onClick={() => {
                    const name = rcName.trim();
                    if (!name) {
                      showToast(SERVER_HUB_COPY.toasts.recruitNameRequired);
                      return;
                    }
                    persistStore({
                      ...store,
                      recruits: [
                        {
                          id: uid(),
                          tag: rcTag.trim().toUpperCase().slice(0, 6) || "FAP",
                          name,
                          minPow: rcMinPow.trim() || "Open",
                          tz: rcTz.trim() || "Flexible",
                          lang: rcLang.trim() || "EN",
                          contact: rcContact.trim() || profLabel,
                          pitch: rcPitch.trim()
                        },
                        ...store.recruits
                      ]
                    });
                    setRcTag("");
                    setRcName("");
                    setRcMinPow("");
                    setRcTz("");
                    setRcLang("");
                    setRcContact("");
                    setRcPitch("");
                    showToast(SERVER_HUB_COPY.toasts.recruitSaved);
                  }}
                >
                  <IconPlus />
                  <span>{SERVER_HUB_COPY.recruiting.saveBtn}</span>
                </PressShineButton>
                <MagneticButton
                  type="button"
                  strength={0.14}
                  className="sh-btn alt"
                  onClick={() => {
                    persistStore({ ...store, recruits: HUB_DEFAULT_RECRUITS });
                    showToast("Loaded FAP / SIN / KTM defaults (this browser only)");
                  }}
                >
                  Reset to FAP / SIN / KTM Defaults
                </MagneticButton>
              </div>
              <p className="sh-note" style={{ marginTop: 10, marginBottom: 0 }}>
                Active alliances: FAP, SIN, KTM · {HUB_GBK_MENTION}
              </p>
            </div>

            <div className="sh-grid-2">
              <AnimatePresence mode="popLayout">
                {store.recruits.length ? (
                  store.recruits.map((a, i) => (
                    <motion.article
                      key={a.id}
                      layout
                      className="sh-card sh-rc-card"
                      style={{ margin: 0 }}
                      initial={reduced ? false : { opacity: 0, y: 14, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduced ? undefined : { opacity: 0, scale: 0.94, y: -8 }}
                      transition={{ delay: reduced ? 0 : Math.min(i * 0.04, 0.2), type: "spring", stiffness: 360, damping: 28 }}
                      whileHover={reduced ? undefined : { y: -3 }}
                    >
                      <div className="sh-row-between">
                        <h3>
                          <span className="sh-rc-tag">[{a.tag}]</span> {a.name}
                        </h3>
                        <span className="sh-badge ok sh-badge-live">
                          <i className="rp-live-dot" aria-hidden="true" />
                          {SERVER_HUB_COPY.recruiting.badge}
                        </span>
                      </div>
                      <div className="sh-row" style={{ margin: "8px 0 10px" }}>
                        <span className="sh-badge info">Power: {a.minPow}</span>
                        <span className="sh-badge violet">{a.tz}</span>
                        <span className="sh-badge warn">{a.lang}</span>
                      </div>
                      {a.pitch && <p style={{ margin: "0 0 10px", fontSize: ".9rem", lineHeight: 1.5 }}>{a.pitch}</p>}
                      <div className="sh-note" style={{ marginBottom: 12 }}>
                        Contact: <strong>{a.contact}</strong>
                      </div>
                      <div className="sh-row">
                        <CopyMorphButton
                          label={SERVER_HUB_COPY.recruiting.copyAdBtn}
                          className="sh-btn alt sh-btn-xs"
                          onCopy={() => {
                            const ad = `[${a.tag}] ${a.name} — Server 248\n• Min Power: ${a.minPow} | Timezone: ${a.tz} | Lang: ${a.lang}\n${
                              a.pitch ? `• ${a.pitch}\n` : ""
                            }• DM ${a.contact} to join`;
                            return copyText(ad);
                          }}
                        />
                        <motion.button
                          type="button"
                          className="sh-btn danger sh-btn-xs"
                          whileTap={reduced ? undefined : { scale: 0.93 }}
                          onClick={() =>
                            persistStore({
                              ...store,
                              recruits: store.recruits.filter((x) => x.id !== a.id)
                            })
                          }
                        >
                          <IconTrash />
                          <span>{SERVER_HUB_COPY.recruiting.delBtn}</span>
                        </motion.button>
                      </div>
                    </motion.article>
                  ))
                ) : (
                  <div key="rc-empty" className="sh-card sh-empty" style={{ gridColumn: "1 / -1" }}>
                    {SERVER_HUB_COPY.recruiting.empty}
                  </div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <p className="sh-disclaimer">{SERVER_HUB_COPY.disclaimer}</p>

      <AnimatePresence>
        {toast && (
          <motion.div
            className="rp-toast"
            role="status"
            aria-live="polite"
            initial={reduced ? false : { opacity: 0, y: 18, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, y: 12, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 460, damping: 30 }}
          >
            <IconCheck />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
