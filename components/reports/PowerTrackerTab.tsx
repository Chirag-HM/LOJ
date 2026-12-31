"use client";

import { useState } from "react";
import { REPORTS_COPY } from "@/content/copy";
import { computePowerGrowth, fmtC, fmtN, fmtPct, parseAmt, parseTableInput, toCsv } from "@/lib/reports/calc";
import type { PowerSnapshotRecord } from "@/lib/reports/types";

interface PowerTrackerTabProps {
  snapshots: PowerSnapshotRecord[];
  defaultPlayer: string;
  onChange: (next: PowerSnapshotRecord[]) => void;
  onToast: (msg: string) => void;
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const todayIso = () => new Date().toISOString().slice(0, 10);

type MetricKey = "total" | "troop" | "hero" | "tech" | "build" | "kills";

export function PowerTrackerTab({ snapshots, defaultPlayer, onChange, onToast }: PowerTrackerTabProps) {
  const [date, setDate] = useState(() => todayIso());
  const [player, setPlayer] = useState(defaultPlayer || "Me");
  const [total, setTotal] = useState("");
  const [troop, setTroop] = useState("");
  const [hero, setHero] = useState("");
  const [tech, setTech] = useState("");
  const [build, setBuild] = useState("");
  const [kills, setKills] = useState("");
  const [notes, setNotes] = useState("");

  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [filterPlayer, setFilterPlayer] = useState("");
  const [metric, setMetric] = useState<MetricKey>("total");

  const players = [...new Set(snapshots.map((x) => x.player))].sort();
  const activePlayer = players.includes(filterPlayer) ? filterPlayer : players[0] || "Me";
  const list = snapshots
    .filter((x) => x.player === activePlayer)
    .sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);
  const growth = computePowerGrowth(list);

  const handleSave = () => {
    const tVal = parseAmt(total);
    if (!tVal) {
      onToast("Enter a Total Power value.");
      return;
    }
    onChange([
      ...snapshots,
      {
        id: uid(),
        ts: Date.now(),
        date: date || todayIso(),
        player: player.trim() || "Me",
        total: tVal,
        troop: parseAmt(troop),
        hero: parseAmt(hero),
        tech: parseAmt(tech),
        build: parseAmt(build),
        kills: parseAmt(kills),
        notes: notes.trim()
      }
    ]);
    setTotal("");
    setTroop("");
    setHero("");
    setTech("");
    setBuild("");
    setKills("");
    setNotes("");
    onToast("Power snapshot saved");
  };

  const handleBulkImport = () => {
    const parsed = parseTableInput(bulkText, "auto", true);
    if (!parsed || !parsed.rows.length) {
      onToast("No rows found to import.");
      return;
    }
    const h = parsed.headers;
    const findCol = (pat: RegExp) => h.findIndex((x) => pat.test(x));
    const cDate = findCol(/date|day|time/i);
    const cPlayer = findCol(/player|name|member/i);
    const cTotal = findCol(/total|power|might/i);
    const cTroop = findCol(/troop/i);
    const cHero = findCol(/hero/i);
    const cTech = findCol(/tech|research/i);
    const cBuild = findCol(/build/i);
    const cKills = findCol(/kill/i);
    const cNotes = findCol(/note|remark/i);
    const added: PowerSnapshotRecord[] = [];
    for (const r of parsed.rows) {
      const tVal = parseAmt(r[cTotal >= 0 ? cTotal : 2]);
      if (!tVal) continue;
      added.push({
        id: uid(),
        ts: Date.now(),
        date: cDate >= 0 && r[cDate] ? r[cDate].trim() : todayIso(),
        player: cPlayer >= 0 && r[cPlayer] ? r[cPlayer].trim() : "Me",
        total: tVal,
        troop: cTroop >= 0 ? parseAmt(r[cTroop]) : 0,
        hero: cHero >= 0 ? parseAmt(r[cHero]) : 0,
        tech: cTech >= 0 ? parseAmt(r[cTech]) : 0,
        build: cBuild >= 0 ? parseAmt(r[cBuild]) : 0,
        kills: cKills >= 0 ? parseAmt(r[cKills]) : 0,
        notes: cNotes >= 0 ? r[cNotes].trim() : ""
      });
    }
    if (added.length) {
      onChange([...snapshots, ...added]);
      setBulkText("");
      onToast(`Imported ${added.length} snapshots`);
    } else {
      onToast("No valid rows found (check Total Power column).");
    }
  };

  // SVG line chart geometry
  const chartPts = list
    .map((x) => ({ date: x.date, val: x[metric] || 0 }))
    .filter((p) => metric === "total" || p.val > 0);
  const W = 780;
  const H = 220;
  const padL = 62;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  let minV = chartPts.length ? Math.min(...chartPts.map((p) => p.val)) : 0;
  let maxV = chartPts.length ? Math.max(...chartPts.map((p) => p.val)) : 1;
  if (minV === maxV) {
    minV *= 0.9;
    maxV = maxV * 1.1 || 1;
  }
  const pad = (maxV - minV) * 0.12;
  minV = Math.max(0, minV - pad);
  maxV += pad;
  const xAt = (i: number) => padL + (i / Math.max(1, chartPts.length - 1)) * (W - padL - padR);
  const yAt = (v: number) => padT + (1 - (v - minV) / (maxV - minV)) * (H - padT - padB);
  const lineD = chartPts.map((p, i) => `${i ? "L" : "M"}${xAt(i).toFixed(1)},${yAt(p.val).toFixed(1)}`).join(" ");
  const areaD = chartPts.length ? `${lineD} L${xAt(chartPts.length - 1).toFixed(1)},${H - padB} L${xAt(0).toFixed(1)},${H - padB} Z` : "";

  return (
    <section>
      <div className="rp-card">
        <h2>{REPORTS_COPY.analyzer.powerHeading}</h2>
        <div className="rp-grid">
          <div><label htmlFor="pwDate">Date</label><input id="pwDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><label htmlFor="pwPlayer">Player name</label><input id="pwPlayer" value={player} onChange={(e) => setPlayer(e.target.value)} placeholder="In-game name" /></div>
          <div><label htmlFor="pwTotal">Total power</label><input id="pwTotal" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="52.4M" /></div>
          <div><label htmlFor="pwTroop">Troop power</label><input id="pwTroop" inputMode="decimal" value={troop} onChange={(e) => setTroop(e.target.value)} placeholder="optional" /></div>
          <div><label htmlFor="pwHero">Hero power</label><input id="pwHero" inputMode="decimal" value={hero} onChange={(e) => setHero(e.target.value)} placeholder="optional" /></div>
          <div><label htmlFor="pwTech">Tech power</label><input id="pwTech" inputMode="decimal" value={tech} onChange={(e) => setTech(e.target.value)} placeholder="optional" /></div>
          <div><label htmlFor="pwBuild">Building power</label><input id="pwBuild" inputMode="decimal" value={build} onChange={(e) => setBuild(e.target.value)} placeholder="optional" /></div>
          <div><label htmlFor="pwKills">Total kills</label><input id="pwKills" inputMode="decimal" value={kills} onChange={(e) => setKills(e.target.value)} placeholder="optional" /></div>
        </div>
        <div style={{ marginTop: 10 }}>
          <label htmlFor="pwNotes">Notes (optional)</label>
          <input id="pwNotes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Unlocked T11, upgraded FC 6" />
        </div>
        <div className="rp-row" style={{ marginTop: 12 }}>
          <button className="rp-btn" type="button" onClick={handleSave}>Save snapshot</button>
          <button className="rp-btn alt sm" type="button" onClick={() => setShowBulk(!showBulk)}>Bulk import CSV / text</button>
        </div>

        {showBulk && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
            <textarea
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"Date, Player, Total Power, Troop Power, Kills, Notes\n2026-12-01, Me, 48.2M, 26.1M, 12.4M, Before event"}
            />
            <div className="rp-row" style={{ marginTop: 8 }}>
              <button className="rp-btn sm" type="button" onClick={handleBulkImport}>Import rows</button>
              <label className="rp-btn alt sm rp-file-lbl">
                Upload CSV
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setBulkText(await f.text());
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>
        )}
      </div>

      <div className="rp-card">
        <div className="rp-row-between" style={{ marginBottom: 10 }}>
          <h2>Power growth analysis</h2>
          <div className="rp-row">
            <select value={activePlayer} onChange={(e) => setFilterPlayer(e.target.value)} style={{ width: "auto" }}>
              {players.length ? players.map((p) => <option key={p} value={p}>{p}</option>) : <option value="Me">Me</option>}
            </select>
            <select value={metric} onChange={(e) => setMetric(e.target.value as MetricKey)} style={{ width: "auto" }}>
              <option value="total">Total Power</option>
              <option value="troop">Troop Power</option>
              <option value="hero">Hero Power</option>
              <option value="tech">Tech Power</option>
              <option value="build">Building Power</option>
              <option value="kills">Kills</option>
            </select>
            <button
              className="rp-btn alt sm"
              type="button"
              onClick={() => {
                const csv = toCsv(
                  ["Date", "Player", "TotalPower", "TroopPower", "HeroPower", "TechPower", "BuildingPower", "Kills", "Notes"],
                  snapshots.map((x) => [x.date, x.player, x.total, x.troop, x.hero, x.tech, x.build, x.kills, x.notes])
                );
                const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `loj-power-snapshots-${todayIso()}.csv`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                onToast("Power snapshots exported as CSV");
              }}
            >
              Export CSV
            </button>
          </div>
        </div>

        <div className="rp-kpis">
          <div className="rp-kpi"><div className="lbl">Latest Power</div><div className="val">{fmtC(growth.latest)}</div><div className="hint">{list.length ? list[list.length - 1].date : "No snapshots"}</div></div>
          <div className={`rp-kpi ${growth.gain >= 0 ? "ok" : "bad"}`}><div className="lbl">Total Gain</div><div className="val">{growth.gain >= 0 ? "+" : ""}{fmtC(growth.gain)}</div><div className="hint">{growth.gain >= 0 ? "+" : ""}{fmtPct(growth.pct)} over {Math.round(growth.days)}d</div></div>
          <div className="rp-kpi blue"><div className="lbl">Avg Gain / Day</div><div className="val">{growth.perDay >= 0 ? "+" : ""}{fmtC(growth.perDay)}</div><div className="hint">{list.length} snapshots</div></div>
          <div className="rp-kpi"><div className="lbl">Latest Kills</div><div className="val">{fmtC(growth.latestKills)}</div><div className="hint">{growth.killsGain ? `${growth.killsGain >= 0 ? "+" : ""}${fmtC(growth.killsGain)} since start` : "Optional"}</div></div>
        </div>

        {chartPts.length < 2 ? (
          <div className="rp-empty">Add at least 2 snapshots to see the growth chart.</div>
        ) : (
          <div className="rp-scroll">
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W, display: "block" }} role="img" aria-label="Power growth chart">
              {[0, 1, 2, 3, 4].map((i) => {
                const v = minV + (i / 4) * (maxV - minV);
                const y = yAt(v);
                return (
                  <g key={i}>
                    <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--line)" strokeDasharray="3 3" />
                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{fmtC(v)}</text>
                  </g>
                );
              })}
              <path d={areaD} fill="var(--acc)" fillOpacity="0.12" />
              <path d={lineD} fill="none" stroke="var(--acc)" strokeWidth="2.5" strokeLinejoin="round" />
              {chartPts.map((p, i) => (
                <circle key={i} cx={xAt(i)} cy={yAt(p.val)} r="4.5" fill="var(--acc)" stroke="var(--panel)" strokeWidth="2">
                  <title>{`${p.date}: ${fmtN(p.val)}`}</title>
                </circle>
              ))}
              {chartPts.map((p, i) => {
                const step = Math.max(1, Math.ceil(chartPts.length / 8));
                if (i !== 0 && i !== chartPts.length - 1 && i % step !== 0) return null;
                return (
                  <text key={i} x={xAt(i)} y={H - 12} textAnchor="middle" fontSize="11" fill="var(--muted)">
                    {p.date}
                  </text>
                );
              })}
            </svg>
          </div>
        )}

        <div className="rp-scroll" style={{ marginTop: 12 }}>
          {list.length === 0 ? (
            <div className="rp-empty">No power snapshots yet.</div>
          ) : (
            <table className="rp-table">
              <thead>
                <tr>
                  <th className="l">Date</th><th>Total Power</th><th>Change</th><th>Per Day</th><th>Troops</th><th>Hero</th><th>Tech</th><th>Kills</th><th className="l">Notes</th><th />
                </tr>
              </thead>
              <tbody>
                {[...list].reverse().map((x, revIdx) => {
                  const i = list.length - 1 - revIdx;
                  const prev = i > 0 ? list[i - 1] : null;
                  const d = prev ? x.total - prev.total : 0;
                  const dd = prev ? Math.max(0, (new Date(x.date).getTime() - new Date(prev.date).getTime()) / 86400000) : 0;
                  const pd = prev && dd > 0 ? d / dd : 0;
                  const cls = d > 0 ? "ok-txt" : d < 0 ? "bad-txt" : "";
                  return (
                    <tr key={x.id}>
                      <td className="l">{x.date}</td>
                      <td><strong>{fmtN(x.total)}</strong></td>
                      <td className={cls}>{prev ? `${d >= 0 ? "+" : ""}${fmtC(d)}` : "–"}</td>
                      <td className={cls}>{prev && dd > 0 ? `${pd >= 0 ? "+" : ""}${fmtC(pd)}` : "–"}</td>
                      <td>{x.troop ? fmtC(x.troop) : "–"}</td>
                      <td>{x.hero ? fmtC(x.hero) : "–"}</td>
                      <td>{x.tech ? fmtC(x.tech) : "–"}</td>
                      <td>{x.kills ? fmtC(x.kills) : "–"}</td>
                      <td className="l">{x.notes}</td>
                      <td>
                        <button
                          className="rp-btn danger sm"
                          type="button"
                          onClick={() => {
                            onChange(snapshots.filter((s) => s.id !== x.id));
                            onToast("Snapshot deleted");
                          }}
                        >
                          Del
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
