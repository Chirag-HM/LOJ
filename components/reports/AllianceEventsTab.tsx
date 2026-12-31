"use client";

import { useState } from "react";
import { REPORTS_COPY } from "@/content/copy";
import {
  compareAllianceEvents,
  computeAllianceStats,
  fmtC,
  fmtN,
  parseAmt,
  parseTableInput,
  toCsv
} from "@/lib/reports/calc";
import type { AllianceEventRecord, AllianceRow } from "@/lib/reports/types";

interface AllianceEventsTabProps {
  events: AllianceEventRecord[];
  onChange: (next: AllianceEventRecord[]) => void;
  onToast: (msg: string) => void;
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const todayIso = () => new Date().toISOString().slice(0, 10);

function pickCol(headers: string[], patterns: RegExp[], fallback: number): number {
  for (const pat of patterns) {
    const idx = headers.findIndex((h) => pat.test(h));
    if (idx >= 0) return idx;
  }
  return fallback;
}

export function AllianceEventsTab({ events, onChange, onToast }: AllianceEventsTabProps) {
  const [name, setName] = useState("");
  const [date, setDate] = useState(() => todayIso());
  const [target, setTarget] = useState("");
  const [delim, setDelim] = useState("auto");
  const [hasHeader, setHasHeader] = useState(true);
  const [rawText, setRawText] = useState("");
  const [parsed, setParsed] = useState<{ headers: string[]; rows: string[][] } | null>(null);
  const [colMap, setColMap] = useState({ name: 0, score: 0, kills: -1, power: -1, rank: -1, note: -1 });

  const [activeId, setActiveId] = useState<string>("");
  const [compareId, setCompareId] = useState<string>("");
  const [showCompare, setShowCompare] = useState(false);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ col: keyof AllianceRow; dir: 1 | -1 }>({ col: "score", dir: -1 });
  const [confirmDel, setConfirmDel] = useState(false);

  const handleParse = () => {
    const res = parseTableInput(rawText, delim, hasHeader);
    if (!res || !res.rows.length) {
      onToast("Could not find any rows to parse.");
      return;
    }
    setParsed(res);
    setColMap({
      name: pickCol(res.headers, [/player|name|member|nick|user/i], 0),
      score: pickCol(res.headers, [/score|point|contrib|damage|total|amount/i], Math.min(1, res.headers.length - 1)),
      kills: pickCol(res.headers, [/kill|merit|dmg|damage/i], -1),
      power: pickCol(res.headers, [/power|might|bp/i], -1),
      rank: pickCol(res.headers, [/rank|pos|#/i], -1),
      note: pickCol(res.headers, [/note|status|remark|comment|tier/i], -1)
    });
  };

  const handleSave = () => {
    if (!parsed) return;
    const rows: AllianceRow[] = parsed.rows.map((r, i) => ({
      player: String(r[colMap.name] || "").trim() || `Row ${i + 1}`,
      score: parseAmt(r[colMap.score]),
      kills: colMap.kills >= 0 ? parseAmt(r[colMap.kills]) : 0,
      power: colMap.power >= 0 ? parseAmt(r[colMap.power]) : 0,
      rank: colMap.rank >= 0 ? parseInt(String(r[colMap.rank]).replace(/\D/g, ""), 10) || 0 : 0,
      note: colMap.note >= 0 ? String(r[colMap.note] || "").trim() : ""
    }));
    const ev: AllianceEventRecord = {
      id: uid(),
      ts: Date.now(),
      name: name.trim() || `Event ${date || todayIso()}`,
      date: date || todayIso(),
      target: parseAmt(target),
      rows
    };
    onChange([...events, ev]);
    setActiveId(ev.id);
    setParsed(null);
    setRawText("");
    onToast(`Saved "${ev.name}" (${rows.length} players)`);
  };

  const current = events.find((e) => e.id === activeId) || events[events.length - 1] || null;
  const others = current ? events.filter((e) => e.id !== current.id) : [];
  const compareTarget = others.find((e) => e.id === compareId) || others[0] || null;

  const stats = current ? computeAllianceStats(current) : null;
  const top10 = current ? [...current.rows].sort((a, b) => b.score - a.score).slice(0, 10) : [];
  const maxScore = top10.length ? Math.max(1, top10[0].score) : 1;

  const q = search.trim().toLowerCase();
  const visibleRows = current
    ? current.rows
        .filter((r) => !q || r.player.toLowerCase().includes(q) || r.note.toLowerCase().includes(q))
        .sort((a, b) => {
          const av = a[sort.col] ?? "";
          const bv = b[sort.col] ?? "";
          if (typeof av === "number" || typeof bv === "number") {
            return ((Number(av) || 0) - (Number(bv) || 0)) * sort.dir;
          }
          return String(av).localeCompare(String(bv)) * sort.dir;
        })
    : [];

  const diffs = showCompare && current && compareTarget ? compareAllianceEvents(compareTarget, current) : [];

  return (
    <section>
      <div className="rp-card">
        <h2>{REPORTS_COPY.analyzer.allianceHeading}</h2>
        <p className="rp-note" style={{ marginTop: 0 }}>
          Drop or paste CSV, TSV, TXT, or JSON rows copied from Excel, Sheets, or Discord. Everything
          stays local in this browser.
        </p>

        <div className="rp-grid" style={{ marginBottom: 10 }}>
          <div><label htmlFor="alName">Event name</label><input id="alName" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Alliance Mobilization" /></div>
          <div><label htmlFor="alDate">Event date</label><input id="alDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><label htmlFor="alTarget">Min target score</label><input id="alTarget" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="e.g. 50K" /></div>
          <div>
            <label htmlFor="alDelim">Delimiter</label>
            <select id="alDelim" value={delim} onChange={(e) => setDelim(e.target.value)}>
              <option value="auto">Auto-detect</option>
              <option value=",">Comma (,)</option>
              <option value="\t">Tab</option>
              <option value="|">Pipe (|)</option>
              <option value=";">Semicolon (;)</option>
            </select>
          </div>
        </div>

        <label className="rp-dropzone" style={{ marginBottom: 10 }}>
          <input
            type="file"
            accept=".csv,.tsv,.txt,.json,.log"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setRawText(await f.text());
              if (!name) setName(f.name.replace(/\.[^.]+$/, ""));
              onToast(`Loaded ${f.name} — tap Parse & preview.`);
              e.target.value = "";
            }}
          />
          <strong>Drop CSV / TSV / TXT / JSON report here</strong>
          <span className="rp-note">or tap to choose a file</span>
        </label>

        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={"Player, Score, Kills, Power, Rank\nWardenAlex, 125400, 42000, 48.2M, 1"}
        />

        <div className="rp-row" style={{ marginTop: 10 }}>
          <button className="rp-btn" type="button" onClick={handleParse}>Parse &amp; preview</button>
          <button
            className="rp-btn alt sm"
            type="button"
            onClick={() => {
              setName("Alliance Mobilization (Sample)");
              setTarget("50K");
              setRawText(
                [
                  "Player, Score, Kills, Power, Rank",
                  "WardenAlex, 125400, 42000, 48.2M, 1",
                  "ShadowFox, 98200, 31500, 41.0M, 2",
                  "BrickBreaker, 76500, 28100, 39.8M, 3",
                  "NightOwl, 61000, 19400, 35.1M, 4",
                  "CopperKey, 52300, 15200, 33.0M, 5",
                  "IronGuard, 28400, 9100, 29.4M, 6",
                  "DustDevil, 0, 0, 24.5M, 7"
                ].join("\n")
              );
              onToast("Sample data loaded — tap Parse & preview.");
            }}
          >
            Load sample data
          </button>
          <label className="rp-check-inline" style={{ marginLeft: "auto" }}>
            <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} />
            First row is headers
          </label>
        </div>

        {parsed && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
            <h3>Confirm columns ({parsed.rows.length} rows)</h3>
            <div className="rp-grid">
              {(
                [
                  ["name", "Player / Name", false],
                  ["score", "Score / Contribution", false],
                  ["kills", "Kills (optional)", true],
                  ["power", "Power (optional)", true],
                  ["rank", "Rank (optional)", true],
                  ["note", "Notes (optional)", true]
                ] as const
              ).map(([k, lbl, allowNone]) => (
                <div key={k}>
                  <label>{lbl}</label>
                  <select
                    value={colMap[k]}
                    onChange={(e) => setColMap({ ...colMap, [k]: Number(e.target.value) })}
                  >
                    {allowNone && <option value={-1}>(None)</option>}
                    {parsed.headers.map((h, i) => (
                      <option key={i} value={i}>{h}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="rp-row" style={{ marginTop: 10 }}>
              <button className="rp-btn" type="button" onClick={handleSave}>Save &amp; analyze event</button>
              <button className="rp-btn alt sm" type="button" onClick={() => setParsed(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>

      {current && stats && (
        <div className="rp-card">
          <div className="rp-row-between" style={{ marginBottom: 10 }}>
            <div className="rp-row">
              <select value={current.id} onChange={(e) => { setActiveId(e.target.value); setShowCompare(false); }} style={{ width: "auto", minWidth: 200 }}>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} ({e.date})</option>
                ))}
              </select>
              <button
                className="rp-btn alt sm"
                type="button"
                onClick={() => {
                  const csv = toCsv(
                    ["Player", "Score", "Kills", "Power", "Rank", "Notes"],
                    current.rows.map((r) => [r.player, r.score, r.kills, r.power, r.rank, r.note])
                  );
                  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${current.name.replace(/[^\w-]+/g, "_")}.csv`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                  onToast("Event exported as CSV");
                }}
              >
                Export CSV
              </button>
              {confirmDel ? (
                <button
                  className="rp-btn danger sm"
                  type="button"
                  onClick={() => {
                    setConfirmDel(false);
                    onChange(events.filter((e) => e.id !== current.id));
                    setActiveId("");
                    onToast("Event deleted");
                  }}
                >
                  Confirm Delete
                </button>
              ) : (
                <button className="rp-btn danger sm" type="button" onClick={() => setConfirmDel(true)}>
                  Delete event
                </button>
              )}
            </div>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter players…" style={{ width: 180 }} />
          </div>

          <div className="rp-kpis">
            <div className="rp-kpi"><div className="lbl">Members</div><div className="val">{stats.members}</div><div className="hint">{stats.zero} at zero</div></div>
            <div className="rp-kpi blue"><div className="lbl">Total Score</div><div className="val">{fmtC(stats.total)}</div><div className="hint">Avg {fmtC(stats.avg)} · Med {fmtC(stats.median)}</div></div>
            <div className="rp-kpi ok"><div className="lbl">Top Contributor</div><div className="val">{stats.top?.player || "–"}</div><div className="hint">{stats.top ? fmtN(stats.top.score) : ""}</div></div>
            <div className="rp-kpi"><div className="lbl">{current.target > 0 ? `Hit Target (${fmtC(current.target)})` : "Active (> 0)"}</div><div className="val">{stats.hit}/{stats.members}</div><div className="hint">{stats.participation} participation</div></div>
          </div>

          <div className="rp-grid-2">
            <div className="rp-card" style={{ margin: 0, background: "var(--panel2)" }}>
              <h3>Top 10 contributors</h3>
              {top10.map((r) => (
                <div className="rp-bar-row" key={r.player}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.player}</span>
                  <div className="rp-bar-track">
                    <div className="rp-bar-fill" style={{ width: `${((r.score / maxScore) * 100).toFixed(1)}%` }} />
                  </div>
                  <span>{fmtC(r.score)}</span>
                </div>
              ))}
            </div>
            <div className="rp-card" style={{ margin: 0, background: "var(--panel2)" }}>
              <h3>Compare with another event</h3>
              <div className="rp-row" style={{ marginBottom: 8 }}>
                <select
                  value={compareTarget?.id || ""}
                  onChange={(e) => setCompareId(e.target.value)}
                  disabled={!others.length}
                  style={{ flex: 1 }}
                >
                  {others.length ? (
                    others.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.date})</option>)
                  ) : (
                    <option value="">No other events</option>
                  )}
                </select>
                <button className="rp-btn alt sm" type="button" disabled={!others.length} onClick={() => setShowCompare(true)}>
                  Compare
                </button>
              </div>
              {showCompare && compareTarget ? (
                <div className="rp-scroll">
                  <table className="rp-table">
                    <thead>
                      <tr><th className="l">Player</th><th>Prev</th><th>Curr</th><th>Delta</th><th className="l">Status</th></tr>
                    </thead>
                    <tbody>
                      {diffs.slice(0, 30).map((d) => (
                        <tr key={d.name}>
                          <td className="l">{d.name}</td>
                          <td>{d.sA === null ? "–" : fmtC(d.sA)}</td>
                          <td>{d.sB === null ? "–" : fmtC(d.sB)}</td>
                          <td className={d.diff > 0 ? "ok-txt" : d.diff < 0 ? "bad-txt" : ""}>{d.diff > 0 ? "+" : ""}{fmtC(d.diff)}</td>
                          <td className="l">{d.tag}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rp-note">Save at least 2 alliance events to compare member deltas.</p>
              )}
            </div>
          </div>

          <div className="rp-scroll" style={{ marginTop: 14 }}>
            <table className="rp-table">
              <thead>
                <tr>
                  <th className="l sortable" onClick={() => setSort((s) => ({ col: "player", dir: s.col === "player" && s.dir === 1 ? -1 : 1 }))}>Player</th>
                  <th className="sortable" onClick={() => setSort((s) => ({ col: "score", dir: s.col === "score" && s.dir === -1 ? 1 : -1 }))}>Score</th>
                  <th>Share</th>
                  <th>Kills</th>
                  <th>Power</th>
                  <th>Rank</th>
                  <th className="l">Status</th>
                  <th className="l">Notes</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r, i) => {
                  const status =
                    r.score <= 0 ? (
                      <span className="rp-badge loss">Zero</span>
                    ) : current.target > 0 ? (
                      r.score >= current.target ? (
                        <span className="rp-badge win">Pass</span>
                      ) : (
                        <span className="rp-badge low">Below</span>
                      )
                    ) : (
                      <span className="rp-badge win">Active</span>
                    );
                  return (
                    <tr key={`${r.player}-${i}`}>
                      <td className="l"><strong>{r.player}</strong></td>
                      <td>{fmtN(r.score)}</td>
                      <td>{stats.total > 0 ? `${((r.score / stats.total) * 100).toFixed(1)}%` : "0%"}</td>
                      <td>{r.kills ? fmtN(r.kills) : "–"}</td>
                      <td>{r.power ? fmtC(r.power) : "–"}</td>
                      <td>{r.rank || "–"}</td>
                      <td className="l">{status}</td>
                      <td className="l">{r.note}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
