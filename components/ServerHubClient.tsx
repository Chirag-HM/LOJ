"use client";

import { useEffect, useState } from "react";
import { SERVER_HUB_COPY } from "@/content/copy";
import { formatUtcSlot, getLocalTimeZone } from "@/lib/guides/time";
import {
  HUB_BUILDINGS,
  HUB_DEFAULT_ALLIANCES,
  HUB_DEFAULT_RECRUITS,
  HUB_DEFAULT_TOWN,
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

type HubTab = "events" | "server" | "recruiting" | "town";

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

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function ServerHubClient() {
  const [tab, setTab] = useState<HubTab>("events");
  const [store, setStore] = useState<HubStore>(DEFAULT_HUB);
  const [extras, setExtras] = useState<HubExtrasStore>(DEFAULT_EXTRAS);
  const [profile, setProfile] = useState<ProfileData>(DEFAULT_PROFILE);
  const [localTz, setLocalTz] = useState("UTC");
  const [nowMs, setNowMs] = useState(0);
  const [kpiCounts, setKpiCounts] = useState({ reports: 0, battles: 0, formations: 0 });
  const [toast, setToast] = useState("");

  // Events form
  const [evName, setEvName] = useState("");
  const [evType, setEvType] = useState("SvS / War");
  const [evDate, setEvDate] = useState("");
  const [evSave, setEvSave] = useState("");
  const [evNote, setEvNote] = useState("");

  // Alliance inline editor
  const [alTagDraft, setAlTagDraft] = useState(HUB_DEFAULT_ALLIANCES[0].tag);
  const [alNameDraft, setAlNameDraft] = useState(HUB_DEFAULT_ALLIANCES[0].name);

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

  // Town builder
  const [selBuild, setSelBuild] = useState("warden");

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2100);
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
      // Preserve saved tz and SvS history while migrating old 6-sample alliances to data/alliances.json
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
      if (h === "events" || h === "server" || h === "recruiting" || h === "town") setTab(h);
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

  // Alliance Wheel SVG geometry (dynamic slice count from data/alliances.json)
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

  // Town building counts
  const townCounts: Record<string, number> = {};
  Object.values(store.town).forEach((k) => {
    const b = HUB_BUILDINGS.find((x) => x.k === k && x.k !== "empty");
    if (b) townCounts[b.n] = (townCounts[b.n] || 0) + 1;
  });

  const sortedEvents = [...store.events].sort((a, b) =>
    String(a.date || "z").localeCompare(String(b.date || "z"))
  );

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

  return (
    <main className="sh-wrap">
      <header className="sh-head">
        <h1>{SERVER_HUB_COPY.heading}</h1>
        <div className="sh-local-banner" role="note">
          {SERVER_HUB_COPY.localOnlyBanner}
        </div>
        <div className="sh-tabs" role="tablist" aria-label="Server Hub sections">
          {(["events", "server", "recruiting", "town"] as HubTab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => switchTab(t)}
            >
              {SERVER_HUB_COPY.tabs[t]}
            </button>
          ))}
        </div>
      </header>

      {/* EVENTS CALENDAR */}
      {tab === "events" && (
        <section>
          <div className="sh-card glow">
            <h2>{SERVER_HUB_COPY.events.addHeading}</h2>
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
            <div className="sh-row" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="sh-btn"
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
                {SERVER_HUB_COPY.events.addBtn}
              </button>
              <button
                type="button"
                className="sh-btn alt"
                onClick={() => {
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
                }}
              >
                {SERVER_HUB_COPY.events.sampleBtn}
              </button>
            </div>
          </div>

          <div className="sh-grid-2">
            {sortedEvents.length ? (
              sortedEvents.map((e) => {
                const ms = e.date && nowMs ? new Date(e.date).getTime() - nowMs : NaN;
                const soon = !Number.isNaN(ms) && ms > 0 && ms < 48 * 3600000;
                return (
                  <article key={e.id} className={`sh-ev-card ${soon ? "soon" : ""}`}>
                    <div className="sh-row-between">
                      <h3>{e.name}</h3>
                      <span className={`sh-badge ${soon ? "warn" : "info"}`}>{e.type}</span>
                    </div>
                    <div className="sh-ev-cd">
                      {Number.isNaN(ms) ? SERVER_HUB_COPY.events.noDate : formatCountdownMs(ms)}
                    </div>
                    <div className="sh-note">
                      {e.date ? e.date.replace("T", " ") : SERVER_HUB_COPY.events.setDateHint}
                    </div>
                    {e.save && (
                      <div style={{ marginTop: 8, fontSize: ".86rem" }}>
                        <strong>{SERVER_HUB_COPY.events.holdPrefix}</strong> {e.save}
                      </div>
                    )}
                    {e.note && (
                      <div className="sh-note" style={{ marginTop: 4 }}>
                        {e.note}
                      </div>
                    )}
                    <div className="sh-row" style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="sh-btn danger"
                        onClick={() =>
                          persistStore({
                            ...store,
                            events: store.events.filter((x) => x.id !== e.id)
                          })
                        }
                      >
                        {SERVER_HUB_COPY.events.delBtn}
                      </button>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="sh-card sh-empty" style={{ gridColumn: "1 / -1" }}>
                {SERVER_HUB_COPY.events.empty}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SERVER 248 OVERVIEW */}
      {tab === "server" && (
        <section>
          <div className="sh-kpis">
            <div className="sh-kpi">
              <div className="lbl">{SERVER_HUB_COPY.kpis.server}</div>
              <div className="val">S248</div>
              <div className="hint">{SERVER_HUB_COPY.kpis.serverHint}</div>
            </div>
            <div className="sh-kpi acc">
              <div className="lbl">{SERVER_HUB_COPY.kpis.reports}</div>
              <div className="val">{kpiCounts.reports}</div>
              <div className="hint">{kpiCounts.battles} battle records</div>
            </div>
            <div className="sh-kpi ok">
              <div className="lbl">{SERVER_HUB_COPY.kpis.alliances}</div>
              <div className="val">{store.recruits.length}</div>
              <div className="hint">{SERVER_HUB_COPY.kpis.alliancesHint}</div>
            </div>
            <div className="sh-kpi violet">
              <div className="lbl">{SERVER_HUB_COPY.kpis.formations}</div>
              <div className="val">{kpiCounts.formations}</div>
              <div className="hint">{SERVER_HUB_COPY.kpis.formationsHint}</div>
            </div>
          </div>

          {/* Alliance Wheel */}
          <div className="sh-nap-hero">
            <div className="sh-wheel-wrap">
              <svg viewBox="0 0 240 240" aria-label="Server 248 alliance wheel">
                {wheelSlices.map((sl) => (
                  <g
                    key={sl.i}
                    className="sh-nap-slice"
                    role="button"
                    tabIndex={0}
                    aria-label={`${sl.al.tag} ${sl.al.name}`}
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
                  </g>
                ))}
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
                <div key={r.num} className="sh-nap-rule">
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
                  <button
                    type="button"
                    className="sh-btn"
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
                    {SERVER_HUB_COPY.wheel.saveBtn}
                  </button>
                  <span className="sh-note">{SERVER_HUB_COPY.wheel.localNote}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Recurring Schedule (UTC via shared Guides helper) */}
          <div className="sh-wpw-card">
            <div className="sh-wpw-head">
              <h2>{SERVER_HUB_COPY.schedule.heading}</h2>
              <div className="sh-tz-pills">
                <button
                  type="button"
                  className={extras.tz === "utc" ? "active" : ""}
                  onClick={() => persistExtras({ ...extras, tz: "utc" })}
                >
                  {SERVER_HUB_COPY.schedule.tzUtc}
                </button>
                <button
                  type="button"
                  className={extras.tz === "local" ? "active" : ""}
                  onClick={() => persistExtras({ ...extras, tz: "local" })}
                >
                  {SERVER_HUB_COPY.schedule.tzLocal} ({localTz})
                </button>
              </div>
            </div>

            <div className="sh-wpw-tags">
              {extras.alliances.map((a, i) => (
                <button
                  key={`${a.tag}-${i}`}
                  type="button"
                  className={extras.selTag === i ? "active" : ""}
                  onClick={() => selectAlliance(i)}
                >
                  {a.tag}
                </button>
              ))}
            </div>

            <div className="sh-wpw-next">
              <div>
                <div className="sh-kicker" style={{ margin: 0 }}>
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
                <div
                  key={ev.id}
                  className="sh-wpw-ev"
                  style={{ borderTopColor: ev.color }}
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
                </div>
              ))}
            </div>
            <p className="sh-note" style={{ marginTop: 12, marginBottom: 0 }}>
              {HUB_GBK_MENTION}
            </p>
          </div>

          {/* SvS Matchup Radar */}
          <div className="sh-radar-card">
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
                <circle
                  cx={410}
                  cy={165}
                  r={115}
                  fill="none"
                  stroke="rgba(243,196,107,.14)"
                  strokeDasharray="3 6"
                />
                <circle cx={410} cy={165} r={158} fill="none" stroke="rgba(243,196,107,.08)" />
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
                      <g
                        className="sh-radar-node"
                        role="button"
                        tabIndex={0}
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
                      </g>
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
                <button type="button" className="sh-btn" onClick={() => openSvsFormFor(null)}>
                  {SERVER_HUB_COPY.radar.logBtn}
                </button>
                <button
                  type="button"
                  className="sh-btn alt"
                  onClick={() => {
                    persistExtras({ ...extras, svs: HUB_SAMPLE_SVS });
                    showToast(SERVER_HUB_COPY.toasts.sampleRadarLoaded);
                  }}
                >
                  {SERVER_HUB_COPY.radar.sampleBtn}
                </button>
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

            {svsFormOpen && (
              <div className="sh-inline-edit" style={{ marginTop: 12 }}>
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
              </div>
            )}
          </div>

          <div className="sh-grid-2">
            <div className="sh-card glow">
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
                <button
                  type="button"
                  className="sh-btn"
                  onClick={() => {
                    persistStore({ ...store, rules: rulesDraft });
                    showToast(SERVER_HUB_COPY.toasts.rulesSaved);
                  }}
                >
                  {SERVER_HUB_COPY.charter.saveBtn}
                </button>
                <button
                  type="button"
                  className="sh-btn alt"
                  onClick={() => {
                    if (navigator.clipboard?.writeText) {
                      navigator.clipboard
                        .writeText(`=== SERVER 248 RULES ===\n${rulesDraft}`)
                        .then(
                          () => showToast(SERVER_HUB_COPY.toasts.copied),
                          () => showToast(SERVER_HUB_COPY.toasts.copyFailed)
                        );
                    }
                  }}
                >
                  {SERVER_HUB_COPY.charter.copyBtn}
                </button>
              </div>
            </div>

            <div className="sh-card">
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
              <button
                type="button"
                className="sh-btn"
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
                {SERVER_HUB_COPY.milestones.addBtn}
              </button>

              <div style={{ marginTop: 12 }}>
                {store.milestones.length ? (
                  store.milestones.map((m) => (
                    <div key={m.id} className="sh-ms-row">
                      <span>
                        <strong>{m.title}</strong> <span className="sh-note">· {m.date}</span>
                      </span>
                      <button
                        type="button"
                        className="sh-btn danger"
                        aria-label={`Delete milestone ${m.title}`}
                        onClick={() =>
                          persistStore({
                            ...store,
                            milestones: store.milestones.filter((x) => x.id !== m.id)
                          })
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="sh-note">{SERVER_HUB_COPY.milestones.empty}</p>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* RECRUITING */}
      {tab === "recruiting" && (
        <section>
          <div className="sh-card glow">
            <h2>{SERVER_HUB_COPY.recruiting.heading}</h2>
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
            <div className="sh-row" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="sh-btn"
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
                {SERVER_HUB_COPY.recruiting.saveBtn}
              </button>
              <button
                type="button"
                className="sh-btn alt"
                onClick={() => {
                  persistStore({ ...store, recruits: HUB_DEFAULT_RECRUITS });
                  showToast("Loaded FAP / SIN / KTM defaults (this browser only)");
                }}
              >
                Reset to FAP / SIN / KTM Defaults
              </button>
            </div>
            <p className="sh-note" style={{ marginTop: 10, marginBottom: 0 }}>
              Active alliances: FAP, SIN, KTM · {HUB_GBK_MENTION}
            </p>
          </div>

          <div className="sh-grid-2">
            {store.recruits.length ? (
              store.recruits.map((a) => (
                <article key={a.id} className="sh-card" style={{ margin: 0 }}>
                  <div className="sh-row-between">
                    <h3>
                      [{a.tag}] {a.name}
                    </h3>
                    <span className="sh-badge ok">{SERVER_HUB_COPY.recruiting.badge}</span>
                  </div>
                  <div className="sh-row" style={{ margin: "6px 0 8px" }}>
                    <span className="sh-badge info">Power: {a.minPow}</span>
                    <span className="sh-badge violet">{a.tz}</span>
                    <span className="sh-badge warn">{a.lang}</span>
                  </div>
                  {a.pitch && <p style={{ margin: "0 0 8px", fontSize: ".9rem" }}>{a.pitch}</p>}
                  <div className="sh-note" style={{ marginBottom: 10 }}>
                    Contact: <strong>{a.contact}</strong>
                  </div>
                  <div className="sh-row">
                    <button
                      type="button"
                      className="sh-btn alt"
                      onClick={() => {
                        const ad = `[${a.tag}] ${a.name} — Server 248\n• Min Power: ${a.minPow} | Timezone: ${a.tz} | Lang: ${a.lang}\n${
                          a.pitch ? `• ${a.pitch}\n` : ""
                        }• DM ${a.contact} to join`;
                        if (navigator.clipboard?.writeText) {
                          navigator.clipboard.writeText(ad).then(
                            () => showToast(SERVER_HUB_COPY.toasts.copied),
                            () => showToast(SERVER_HUB_COPY.toasts.copyFailed)
                          );
                        }
                      }}
                    >
                      {SERVER_HUB_COPY.recruiting.copyAdBtn}
                    </button>
                    <button
                      type="button"
                      className="sh-btn danger"
                      onClick={() =>
                        persistStore({
                          ...store,
                          recruits: store.recruits.filter((x) => x.id !== a.id)
                        })
                      }
                    >
                      {SERVER_HUB_COPY.recruiting.delBtn}
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <div className="sh-card sh-empty" style={{ gridColumn: "1 / -1" }}>
                {SERVER_HUB_COPY.recruiting.empty}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TOWN / PRISON LAYOUT */}
      {tab === "town" && (
        <section className="sh-card glow">
          <div className="sh-row-between" style={{ marginBottom: 10 }}>
            <div>
              <h2>{SERVER_HUB_COPY.town.heading}</h2>
              <p className="sh-note" style={{ margin: 0 }}>
                {SERVER_HUB_COPY.town.sub}
              </p>
            </div>
            <div className="sh-row">
              <button
                type="button"
                className="sh-btn alt"
                onClick={() => {
                  persistStore({ ...store, town: { ...HUB_DEFAULT_TOWN } });
                  showToast(SERVER_HUB_COPY.toasts.defaultLayoutLoaded);
                }}
              >
                {SERVER_HUB_COPY.town.presetBtn}
              </button>
              <button
                type="button"
                className="sh-btn danger"
                onClick={() => persistStore({ ...store, town: {} })}
              >
                {SERVER_HUB_COPY.town.clearBtn}
              </button>
            </div>
          </div>

          <div className="sh-palette">
            {HUB_BUILDINGS.map((b) => (
              <button
                key={b.k}
                type="button"
                className={`sh-pal-btn ${selBuild === b.k ? "active" : ""}`}
                onClick={() => setSelBuild(b.k)}
              >
                <span>{b.i}</span> {b.n}
              </button>
            ))}
          </div>

          <div className="sh-town-scroll">
            <div className="sh-town-grid">
              {Array.from({ length: 30 }, (_, i) => {
                const key = String(i);
                const placed = HUB_BUILDINGS.find((b) => b.k === store.town[key]);
                return (
                  <button
                    key={i}
                    type="button"
                    className={`sh-town-cell ${placed ? "filled" : ""} ${placed?.core ? "core" : ""}`}
                    onClick={() => {
                      const nextTown = { ...store.town };
                      if (selBuild === "empty") delete nextTown[key];
                      else nextTown[key] = selBuild;
                      persistStore({ ...store, town: nextTown });
                    }}
                  >
                    {placed ? (
                      <>
                        <span className="tc-ico">{placed.i}</span>
                        <span className="tc-nm">{placed.n}</span>
                      </>
                    ) : (
                      <span className="sh-note">{i + 1}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sh-row" style={{ marginTop: 12 }}>
            {Object.keys(townCounts).length ? (
              Object.entries(townCounts).map(([name, qty]) => (
                <span key={name} className="sh-badge info">
                  {name}: {qty}
                </span>
              ))
            ) : (
              <span className="sh-note">{SERVER_HUB_COPY.town.emptyCounts}</span>
            )}
          </div>
        </section>
      )}

      <p className="sh-disclaimer">{SERVER_HUB_COPY.disclaimer}</p>
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
