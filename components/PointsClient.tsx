"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { PressShineButton } from "@/components/reports/ReportMicros";
import { POINTS_COPY } from "@/content/copy";
import {
  EP_ITEMS,
  POINT_EVENTS,
  SCORE_MODES,
  type EventPointsState,
  type PointEventId,
  type ScoreModeId,
  type ScoresState
} from "@/lib/points/data";
import {
  calcEventTotals,
  getEventCalStatus,
  mergeBagIntoQty,
  parseItemQty
} from "@/lib/points/events";
import { fmtC, fmtN, parseAmt, todayIso } from "@/lib/points/format";
import {
  buildChartModel,
  calcScoreStats,
  removeScore,
  upsertScore
} from "@/lib/points/scores";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import type { ScheduleData } from "@/lib/types";

type MainTab = "points" | "scores";

const DEFAULT_EP: EventPointsState = {
  ev: "duel",
  qty: {},
  rates: {},
  editRates: false,
  onlyActive: false
};

const DEFAULT_SC: ScoresState = {
  mode: "cage",
  data: { svs: [], gorilla: [], cage: [] },
  mins: { svs: 0, gorilla: 0, cage: 0 }
};

export function PointsClient() {
  const reduced = useReducedMotion();
  const [tab, setTab] = useState<MainTab>("points");
  const [epState, setEpState] = useState<EventPointsState>(DEFAULT_EP);
  const [scState, setScState] = useState<ScoresState>(DEFAULT_SC);
  const [bagInv, setBagInv] = useState<Record<string, number>>({});
  const [cal, setCal] = useState<ScheduleData | null>(null);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [scVal, setScVal] = useState("");
  const [scDate, setScDate] = useState("2026-12-20");
  const [today, setToday] = useState("2026-12-20");
  const [scMinDraft, setScMinDraft] = useState("");
  const [toast, setToast] = useState("");
  const importRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 1800);
  };

  useEffect(() => {
    const localToday = todayIso();
    setToday(localToday);
    setScDate(localToday);

    const savedCal = readJson<ScheduleData | null>(KEYS.OFFICIAL_CAL, null);
    if (savedCal && savedCal.startDate && Array.isArray(savedCal.events)) {
      setCal(savedCal);
    }

    const savedBag = readJson<{ inv?: Record<string, number>; snaps?: unknown[] } | null>(
      KEYS.BAG,
      null
    );
    const inv = savedBag && savedBag.inv && typeof savedBag.inv === "object" ? savedBag.inv : {};
    setBagInv(inv);

    const savedEp = readJson<Partial<EventPointsState> | null>(KEYS.EVENT_POINTS, null);
    let nextEp: EventPointsState = {
      ev: savedEp?.ev && POINT_EVENTS.some((e) => e.id === savedEp.ev) ? savedEp.ev : "duel",
      qty: savedEp?.qty && typeof savedEp.qty === "object" ? savedEp.qty : {},
      rates: savedEp?.rates && typeof savedEp.rates === "object" ? savedEp.rates : {},
      editRates: Boolean(savedEp?.editRates),
      onlyActive: Boolean(savedEp?.onlyActive)
    };
    if (!Object.keys(nextEp.qty).length) {
      const merged = mergeBagIntoQty({}, inv);
      if (merged.syncedCount > 0) {
        nextEp = { ...nextEp, qty: merged.qty };
        writeJson(KEYS.EVENT_POINTS, nextEp);
      }
    }
    setEpState(nextEp);

    const initialDrafts: Record<string, string> = {};
    for (const it of EP_ITEMS) {
      const v = Number(nextEp.qty[it.id]) || 0;
      initialDrafts[it.id] = v > 0 ? String(v) : "";
    }
    setQtyDrafts(initialDrafts);

    const savedSc = readJson<Partial<ScoresState> | null>(KEYS.SCORES, null);
    if (savedSc && savedSc.data) {
      const mode: ScoreModeId =
        savedSc.mode && SCORE_MODES.some((m) => m.id === savedSc.mode) ? savedSc.mode : "cage";
      const nextSc: ScoresState = {
        mode,
        data: {
          svs: Array.isArray(savedSc.data.svs) ? savedSc.data.svs : [],
          gorilla: Array.isArray(savedSc.data.gorilla) ? savedSc.data.gorilla : [],
          cage: Array.isArray(savedSc.data.cage) ? savedSc.data.cage : []
        },
        mins: {
          svs: Number(savedSc.mins?.svs) || 0,
          gorilla: Number(savedSc.mins?.gorilla) || 0,
          cage: Number(savedSc.mins?.cage) || 0
        }
      };
      setScState(nextSc);
      const minVal = nextSc.mins[mode];
      setScMinDraft(minVal ? fmtN(minVal) : "");
    }

    const syncHash = () => {
      const h = window.location.hash.replace(/^#/, "");
      if (h === "scores" || h === "points") setTab(h);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const persistEp = (next: EventPointsState) => {
    setEpState(next);
    writeJson(KEYS.EVENT_POINTS, next);
  };

  const persistSc = (next: ScoresState) => {
    setScState(next);
    writeJson(KEYS.SCORES, next);
  };

  const switchTab = (next: MainTab) => {
    setTab(next);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${next}`);
    }
  };

  const handleSyncBag = () => {
    const savedBag = readJson<{ inv?: Record<string, number> } | null>(KEYS.BAG, null);
    const inv = savedBag?.inv && typeof savedBag.inv === "object" ? savedBag.inv : {};
    setBagInv(inv);
    const { qty, syncedCount } = mergeBagIntoQty(epState.qty, inv);
    const next = { ...epState, qty };
    persistEp(next);
    const drafts: Record<string, string> = {};
    for (const it of EP_ITEMS) {
      const v = Number(qty[it.id]) || 0;
      drafts[it.id] = v > 0 ? String(v) : "";
    }
    setQtyDrafts(drafts);
    showToast(syncedCount ? POINTS_COPY.toasts.syncedCount(syncedCount) : POINTS_COPY.toasts.bagEmpty);
  };

  const handleQtyCommit = (id: string, raw: string) => {
    const it = EP_ITEMS.find((x) => x.id === id);
    if (!it) return;
    const val = parseItemQty(it, raw);
    const nextQty = { ...epState.qty, [id]: val };
    persistEp({ ...epState, qty: nextQty });
    setQtyDrafts((prev) => ({ ...prev, [id]: val > 0 ? String(val) : "" }));

    if (it.bag) {
      const existingBag = readJson<{ inv?: Record<string, number>; snaps?: unknown[] } | null>(
        KEYS.BAG,
        null
      ) || { inv: {}, snaps: [] };
      const nextBagInv = { ...(existingBag.inv || {}), [it.bag]: val };
      writeJson(KEYS.BAG, { ...existingBag, inv: nextBagInv });
      setBagInv(nextBagInv);
    }
  };

  const handleRateChange = (id: string, raw: string) => {
    const nextRates = {
      ...epState.rates,
      [`${epState.ev}:${id}`]: Math.max(0, parseFloat(raw) || 0)
    };
    persistEp({ ...epState, rates: nextRates });
  };

  const epTotals = useMemo(
    () => calcEventTotals(epState.ev, epState.qty, epState.rates),
    [epState.ev, epState.qty, epState.rates]
  );

  const visibleItems = useMemo(
    () => EP_ITEMS.filter((it) => !epState.onlyActive || (Number(epState.qty[it.id]) || 0) > 0),
    [epState.onlyActive, epState.qty]
  );

  const activeEventObj = POINT_EVENTS.find((e) => e.id === epState.ev) || POINT_EVENTS[1];

  // My Scores derived model
  const activeModeObj = SCORE_MODES.find((m) => m.id === scState.mode) || SCORE_MODES[2];
  const minVal = Number(scState.mins[scState.mode]) || 0;
  const stats = useMemo(
    () => calcScoreStats(scState.data[scState.mode] || [], minVal),
    [scState.data, scState.mode, minVal]
  );
  const chart = useMemo(() => buildChartModel(stats.sorted, minVal), [stats.sorted, minVal]);

  const handleSaveScore = () => {
    const pts = parseAmt(scVal);
    const date = scDate || today;
    if (!pts || pts <= 0) {
      showToast(POINTS_COPY.toasts.invalidScore);
      return;
    }
    const nextData = {
      ...scState.data,
      [scState.mode]: upsertScore(scState.data[scState.mode] || [], date, pts)
    };
    persistSc({ ...scState, data: nextData });
    setScVal("");
    showToast(POINTS_COPY.toasts.savedScore(fmtC(pts), date));
  };

  const handleExportScores = () => {
    const blob = new Blob([JSON.stringify(scState, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "loj-s248-scores.json";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportScores = (f: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const p = JSON.parse(String(reader.result || "")) as Partial<ScoresState>;
        if (p && p.data) {
          const mode: ScoreModeId =
            p.mode && SCORE_MODES.some((m) => m.id === p.mode) ? p.mode : "cage";
          const nextSc: ScoresState = {
            mode,
            data: {
              svs: Array.isArray(p.data.svs) ? p.data.svs : [],
              gorilla: Array.isArray(p.data.gorilla) ? p.data.gorilla : [],
              cage: Array.isArray(p.data.cage) ? p.data.cage : []
            },
            mins: {
              svs: Number(p.mins?.svs) || 0,
              gorilla: Number(p.mins?.gorilla) || 0,
              cage: Number(p.mins?.cage) || 0
            }
          };
          persistSc(nextSc);
          setScMinDraft(nextSc.mins[mode] ? fmtN(nextSc.mins[mode]) : "");
          showToast(POINTS_COPY.toasts.restored);
        } else {
          showToast(POINTS_COPY.toasts.invalidBackup);
        }
      } catch {
        showToast(POINTS_COPY.toasts.readError);
      }
    };
    reader.readAsText(f);
  };

  return (
    <main className="pt-wrap">
      <header className="pt-head">
        <div className="pt-kicker">{POINTS_COPY.kicker}</div>
        <h1>
          {POINTS_COPY.headingPrefix}
          <em>{POINTS_COPY.headingAccent}</em>
          {POINTS_COPY.headingSuffix}
        </h1>
        <div className="pt-top-tabs" role="tablist" aria-label="Points sections">
          {(["points", "scores"] as MainTab[]).map((t) => {
            const active = tab === t;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={active}
                className={`pt-ttab pt-glide-tab ${active ? "active" : ""}`}
                onClick={() => switchTab(t)}
              >
                {active && (
                  <motion.span
                    layoutId="pt-tab-glide"
                    className="pt-tab-glide-bg"
                    transition={{ type: "spring", stiffness: 440, damping: 32 }}
                    aria-hidden="true"
                  />
                )}
                <span className="pt-glide-lbl">{POINTS_COPY.tabs[t]}</span>
              </button>
            );
          })}
        </div>
      </header>

      <AnimatePresence mode="wait">
      {tab === "points" && (
        <motion.section
          key="points"
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="pt-big3" role="tablist" aria-label="Events">
            {POINT_EVENTS.map((ev) => {
              const st = getEventCalStatus(ev, cal);
              const active = epState.ev === ev.id;
              return (
                <motion.button
                  key={ev.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`pt-b3 ${active ? "active" : ""}`}
                  whileHover={reduced ? undefined : { y: -3 }}
                  whileTap={reduced ? undefined : { scale: 0.975 }}
                  transition={{ type: "spring", stiffness: 380, damping: 26 }}
                  onClick={() => persistEp({ ...epState, ev: ev.id as PointEventId })}
                >
                  {active && (
                    <motion.span
                      layoutId="pt-ev-glow"
                      className="pt-b3-glow"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="pt-b3-ico" aria-hidden="true">
                    {ev.icon}
                  </span>
                  <strong>{ev.name}</strong>
                  <span className={`pt-b3-sub ${st.live ? "live" : ""}`}>{st.text}</span>
                </motion.button>
              );
            })}
          </div>

          <div className="pt-board">
            <div className="pt-notice">
              <span aria-hidden="true">ⓘ</span>
              <span>
                {POINTS_COPY.noticePrefix}
                <strong>{POINTS_COPY.noticeStrong}</strong>
                {POINTS_COPY.noticeMiddle}
                <Link href="/bag-scan">{POINTS_COPY.noticeLink}</Link>.
              </span>
            </div>

            <div className="pt-tot-bar">
              <div className="pt-tot-main">
                <span className="pt-lbl">
                  {POINTS_COPY.stockBarLabel} {activeEventObj.name}
                </span>
                <strong title={`${fmtN(epTotals.total)} points`}>{fmtC(epTotals.total)}</strong>
                <span className="pt-lbl">{POINTS_COPY.estPointsSuffix}</span>
              </div>
              <div className="pt-btn-row">
                <button type="button" className="pt-pill" onClick={handleSyncBag}>
                  {POINTS_COPY.buttons.syncBag}
                </button>
                <button
                  type="button"
                  className={`pt-pill ${epState.editRates ? "active" : ""}`}
                  onClick={() => persistEp({ ...epState, editRates: !epState.editRates })}
                >
                  {POINTS_COPY.buttons.editRates}
                </button>
                <button
                  type="button"
                  className={`pt-pill ${epState.onlyActive ? "active" : ""}`}
                  onClick={() => persistEp({ ...epState, onlyActive: !epState.onlyActive })}
                >
                  {POINTS_COPY.buttons.showActiveOnly}
                </button>
                <button
                  type="button"
                  className="pt-pill"
                  onClick={() => {
                    if (!window.confirm(POINTS_COPY.confirms.clearStock)) return;
                    persistEp({ ...epState, qty: {} });
                    setQtyDrafts({});
                    showToast(POINTS_COPY.toasts.clearedStock);
                  }}
                >
                  {POINTS_COPY.buttons.clear}
                </button>
              </div>
            </div>

            <div className="pt-sgrid">
              {visibleItems.length ? (
                visibleItems.map((it) => {
                  const res = epTotals.breakdown[it.id];
                  const fromBag = Boolean(it.bag && (bagInv[it.bag] || 0) > 0);
                  return (
                    <div key={it.id} className={`pt-scard ${res.qty > 0 ? "has-val" : ""}`}>
                      <span className="pt-scard-ico">
                        {it.img ? (
                          <Image
                            src={it.img}
                            alt=""
                            width={40}
                            height={40}
                            loading="lazy"
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          />
                        ) : (
                          <span>{it.icon || "📦"}</span>
                        )}
                      </span>
                      <span className="pt-scard-name">{it.name}</span>
                      <input
                        className="pt-qty"
                        type="text"
                        inputMode="decimal"
                        aria-label={it.name}
                        placeholder="0"
                        value={qtyDrafts[it.id] ?? ""}
                        onChange={(e) =>
                          setQtyDrafts((prev) => ({ ...prev, [it.id]: e.target.value }))
                        }
                        onBlur={(e) => handleQtyCommit(it.id, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleQtyCommit(it.id, (e.target as HTMLInputElement).value);
                        }}
                      />
                      {epState.editRates ? (
                        <div className="pt-rate">
                          <input
                            className="pt-rate-in"
                            type="number"
                            min={0}
                            step={1}
                            aria-label={`${it.name} rate`}
                            value={res.rate}
                            onChange={(e) => handleRateChange(it.id, e.target.value)}
                          />{" "}
                          pts{it.unit ? "/m" : ""}
                        </div>
                      ) : (
                        <span className="pt-rate">
                          {fmtN(res.rate)} pts{it.unit ? "/min" : ""}
                        </span>
                      )}
                      <span
                        className="pt-pts-sub"
                        style={res.qty > 0 ? undefined : { color: "transparent" }}
                      >
                        {res.qty > 0 ? `+${fmtC(res.pts)} pts` : "—"}
                      </span>
                      {fromBag && <span className="pt-bag-tag">{POINTS_COPY.bagLinked}</span>}
                    </div>
                  );
                })
              ) : (
                <div className="pt-empty">{POINTS_COPY.emptyStock}</div>
              )}
            </div>

            <p className="pt-mono-note">{POINTS_COPY.speedupHint}</p>
          </div>
        </motion.section>
      )}

      {tab === "scores" && (
        <motion.section
          key="scores"
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="pt-big3" role="tablist" aria-label="Score modes">
            {SCORE_MODES.map((m) => {
              const arr = scState.data[m.id] || [];
              const best = arr.length ? Math.max(...arr.map((x) => x.pts)) : 0;
              const active = scState.mode === m.id;
              return (
                <motion.button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`pt-b3 ${active ? "active" : ""}`}
                  whileHover={reduced ? undefined : { y: -3 }}
                  whileTap={reduced ? undefined : { scale: 0.975 }}
                  transition={{ type: "spring", stiffness: 380, damping: 26 }}
                  onClick={() => {
                    persistSc({ ...scState, mode: m.id });
                    setScMinDraft(scState.mins[m.id] ? fmtN(scState.mins[m.id]) : "");
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId="pt-mode-glow"
                      className="pt-b3-glow"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="pt-b3-ico" aria-hidden="true">
                    {m.icon}
                  </span>
                  <strong>{m.name}</strong>
                  <span className="pt-b3-sub">
                    {arr.length ? `BEST ${fmtC(best)}` : POINTS_COPY.scores.noScoresYet}
                  </span>
                </motion.button>
              );
            })}
          </div>

          <div className="pt-board">
            <div className="pt-sc-top">
              <div className="pt-sc-entry">
                <div className="pt-sc-entry-lbl">
                  <span>
                    {scDate === today ? POINTS_COPY.scores.todayTag : POINTS_COPY.scores.entryTag} ·{" "}
                    {activeModeObj.name.toUpperCase()}
                  </span>
                  <span>{POINTS_COPY.scores.hint}</span>
                </div>
                <div className="pt-sc-input-row">
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={POINTS_COPY.scores.placeholder}
                    value={scVal}
                    onChange={(e) => setScVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveScore();
                    }}
                  />
                  <PressShineButton type="button" className="pt-sc-save-press" onClick={handleSaveScore}>
                    <span>{POINTS_COPY.buttons.save}</span>
                  </PressShineButton>
                </div>
                <div className="pt-sc-meta-row">
                  <span>{POINTS_COPY.scores.tapBarHint}</span>
                  <label className="pt-date-lbl">
                    {POINTS_COPY.scores.dayLabel}{" "}
                    <input
                      type="date"
                      value={scDate}
                      onChange={(e) => setScDate(e.target.value)}
                    />
                  </label>
                </div>
              </div>

              <div className="pt-sc-kpis">
                <div className="pt-kpi best">
                  <span>{POINTS_COPY.scores.kpiBest}</span>
                  <strong>{stats.days ? fmtC(stats.best) : "—"}</strong>
                </div>
                <div className="pt-kpi">
                  <span>{POINTS_COPY.scores.kpiLast}</span>
                  <strong>{stats.days ? fmtC(stats.last) : "—"}</strong>
                </div>
                <div className="pt-kpi">
                  <span>{POINTS_COPY.scores.kpiDays}</span>
                  <strong>{stats.days}</strong>
                </div>
                <div className="pt-kpi">
                  <span>{POINTS_COPY.scores.kpiAvg}</span>
                  <strong>{stats.days ? fmtC(stats.avg) : "—"}</strong>
                </div>
              </div>
            </div>

            <div className="pt-chart-box">
              <div className="pt-chart-head">
                <span>{POINTS_COPY.scores.chartHeading}</span>
                <label className="pt-min-wrap">
                  {POINTS_COPY.scores.allianceMin}
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0"
                    value={scMinDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setScMinDraft(raw);
                      persistSc({
                        ...scState,
                        mins: { ...scState.mins, [scState.mode]: parseAmt(raw) }
                      });
                    }}
                  />
                </label>
              </div>

              {!stats.days ? (
                <div className="pt-empty-msg">{POINTS_COPY.scores.emptyChart}</div>
              ) : (
                <div className="pt-scroll">
                  <div className="pt-bars">
                    {minVal > 0 && (
                      <div className="pt-min-line" style={{ bottom: `${chart.minLineBottomPx}px` }}>
                        <span>MIN {fmtC(minVal)}</span>
                      </div>
                    )}
                    {chart.bars.map((b) => (
                      <button
                        key={b.date}
                        type="button"
                        className="pt-bcol"
                        title={`${b.date}: ${fmtN(b.pts)} pts`}
                        onClick={() => {
                          setScDate(b.date);
                          setScVal(String(b.pts));
                          showToast(POINTS_COPY.toasts.editingDate(b.date));
                        }}
                      >
                        <span className="pt-bval">{fmtC(b.pts)}</span>
                        <span
                          className={`pt-bfill ${b.met ? "ok" : ""}`}
                          style={{ height: `${b.heightPct}%` }}
                        />
                        <span className="pt-blbl">{b.shortDate}</span>
                      </button>
                    ))}
                    {Array.from({ length: chart.pad }, (_, i) => (
                      <div key={`pad-${i}`} className="pt-bcol" style={{ cursor: "default" }}>
                        <span className="pt-bfill empty" />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {stats.days > 0 && (
              <div className="pt-scroll">
                <table className="pt-htbl">
                  <thead>
                    <tr>
                      <th>{POINTS_COPY.scores.colDate}</th>
                      <th className="num">{POINTS_COPY.scores.colPoints}</th>
                      <th className="num">{POINTS_COPY.scores.colVsMin}</th>
                      <th className="num" />
                    </tr>
                  </thead>
                  <tbody>
                    {[...stats.sorted]
                      .reverse()
                      .slice(0, 20)
                      .map((x) => (
                        <tr key={x.date}>
                          <td>{x.date}</td>
                          <td className="num">
                            <strong>{fmtN(x.pts)}</strong>{" "}
                            <span className="pt-muted-sm">({fmtC(x.pts)})</span>
                          </td>
                          <td className="num">
                            {minVal > 0 ? (
                              x.pts >= minVal ? (
                                <span style={{ color: "var(--ok)" }}>{POINTS_COPY.scores.met}</span>
                              ) : (
                                <span style={{ color: "var(--gold)" }}>{POINTS_COPY.scores.below}</span>
                              )
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="num">
                            <button
                              type="button"
                              className="pt-del-x"
                              aria-label={`Delete ${x.date}`}
                              onClick={() => {
                                persistSc({
                                  ...scState,
                                  data: {
                                    ...scState.data,
                                    [scState.mode]: removeScore(
                                      scState.data[scState.mode] || [],
                                      x.date
                                    )
                                  }
                                });
                                showToast(POINTS_COPY.toasts.deletedEntry);
                              }}
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="pt-btn-row" style={{ marginTop: 14 }}>
              <button type="button" className="pt-pill" onClick={handleExportScores}>
                {POINTS_COPY.buttons.exportJson}
              </button>
              <button
                type="button"
                className="pt-pill"
                onClick={() => importRef.current?.click()}
              >
                {POINTS_COPY.buttons.importJson}
              </button>
              <input
                ref={importRef}
                type="file"
                accept=".json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportScores(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                className="pt-pill"
                onClick={() => {
                  if (!window.confirm(POINTS_COPY.confirms.clearMode)) return;
                  persistSc({ ...scState, data: { ...scState.data, [scState.mode]: [] } });
                  showToast(POINTS_COPY.toasts.clearedStock);
                }}
              >
                {POINTS_COPY.buttons.clearMode}
              </button>
            </div>
            <p className="pt-mono-note">{POINTS_COPY.scores.localNote}</p>
          </div>
        </motion.section>
      )}
      </AnimatePresence>

      <p className="pt-disclaimer">{POINTS_COPY.disclaimer}</p>
      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            initial={reduced ? false : { opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 460, damping: 30 }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
