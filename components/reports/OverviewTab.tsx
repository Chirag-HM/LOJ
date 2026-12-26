"use client";

import { useState } from "react";
import { REPORTS_COPY } from "@/content/copy";
import { computeBattleKpis, computePowerGrowth, fmtC } from "@/lib/reports/calc";
import type { AnalyzerTab, ReportsStore } from "@/lib/reports/types";

interface OverviewTabProps {
  store: ReportsStore;
  onNavigate: (tab: AnalyzerTab) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onClearAll: () => void;
}

export function OverviewTab({
  store,
  onNavigate,
  onExportBackup,
  onImportBackup,
  onClearAll
}: OverviewTabProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const btKpis = computeBattleKpis(store.battles);
  const totalMembers = store.events.reduce((a, e) => a + e.rows.length, 0);
  const mePower = store.power.filter((x) => x.player === "Me");
  const pwGrowth = computePowerGrowth(mePower.length ? mePower : store.power);
  const mediaCount = store.vault.length + store.battles.filter((x) => x.imgId).length;

  const recent = [
    ...store.battles.map((x) => ({
      date: x.date || "",
      ts: x.ts || 0,
      kind: "Battle",
      tab: "battle" as AnalyzerTab,
      title: x.title || `${x.type} vs ${x.opponent || "?"}`,
      detail: `${x.outcome} · K/D ${x.myLoss > 0 ? `${(x.enLoss / x.myLoss).toFixed(2)}x` : "–"}`
    })),
    ...store.events.map((x) => ({
      date: x.date || "",
      ts: x.ts || 0,
      kind: "Alliance",
      tab: "alliance" as AnalyzerTab,
      title: x.name,
      detail: `${x.rows.length} players · Total ${fmtC(x.rows.reduce((a, r) => a + r.score, 0))}`
    })),
    ...store.power.map((x) => ({
      date: x.date || "",
      ts: x.ts || 0,
      kind: "Power",
      tab: "power" as AnalyzerTab,
      title: `${x.player} snapshot`,
      detail: `${fmtC(x.total)}${x.notes ? ` · ${x.notes}` : ""}`
    })),
    ...store.vault.map((x) => ({
      date: x.date || "",
      ts: x.ts || 0,
      kind: "Vault",
      tab: "vault" as AnalyzerTab,
      title: x.title,
      detail: `${x.category}${x.tag ? ` · ${x.tag}` : ""}`
    }))
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts)
    .slice(0, 12);

  return (
    <section>
      <div className="rp-kpis">
        <div className="rp-kpi">
          <div className="lbl">Battle Reports</div>
          <div className="val">{btKpis.count}</div>
          <div className="hint">
            {btKpis.wins}W / {btKpis.losses}L ({btKpis.winRate})
          </div>
        </div>
        <div className="rp-kpi ok">
          <div className="lbl">Overall K/D Ratio</div>
          <div className="val">{btKpis.kd}</div>
          <div className="hint">
            {fmtC(btKpis.enLoss)} kills · {fmtC(btKpis.myLoss)} lost
          </div>
        </div>
        <div className="rp-kpi blue">
          <div className="lbl">Alliance Events</div>
          <div className="val">{store.events.length}</div>
          <div className="hint">{totalMembers} total member rows</div>
        </div>
        <div className="rp-kpi">
          <div className="lbl">Power Snapshots</div>
          <div className="val">{store.power.length}</div>
          <div className="hint">
            {pwGrowth.latest
              ? `Latest ${fmtC(pwGrowth.latest)} (${pwGrowth.gain >= 0 ? "+" : ""}${fmtC(pwGrowth.gain)})`
              : "No snapshots yet"}
          </div>
        </div>
        <div className="rp-kpi blue">
          <div className="lbl">Local Screenshots</div>
          <div className="val">{mediaCount}</div>
          <div className="hint">{store.vault.length} in vault (browser only)</div>
        </div>
      </div>

      <div className="rp-tiles">
        <button className="rp-tile" type="button" onClick={() => onNavigate("battle")}>
          <strong>Battle &amp; Rally Reports</strong>
          <span>Log stats, calculate K/D &amp; compare side-by-side</span>
        </button>
        <button className="rp-tile" type="button" onClick={() => onNavigate("alliance")}>
          <strong>Alliance Events</strong>
          <span>Import CSV/TSV tables, rank members &amp; compare events</span>
        </button>
        <button className="rp-tile" type="button" onClick={() => onNavigate("power")}>
          <strong>Power Tracker</strong>
          <span>Track power snapshots with growth charts &amp; deltas</span>
        </button>
        <button className="rp-tile" type="button" onClick={() => onNavigate("vault")}>
          <strong>Screenshot Vault</strong>
          <span>Local-only archive with tags &amp; comparison</span>
        </button>
      </div>

      <div className="rp-card">
        <div className="rp-row-between">
          <h2>{REPORTS_COPY.analyzer.overviewRecent}</h2>
          <div className="rp-row">
            <button className="rp-btn alt sm" type="button" onClick={onExportBackup}>
              Export JSON backup
            </button>
            <label className="rp-btn alt sm rp-file-lbl">
              Import backup
              <input
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportBackup(f);
                  e.target.value = "";
                }}
              />
            </label>
            {confirmClear ? (
              <>
                <button
                  className="rp-btn danger sm"
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    onClearAll();
                  }}
                >
                  Confirm Clear All
                </button>
                <button className="rp-btn alt sm" type="button" onClick={() => setConfirmClear(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button className="rp-btn danger sm" type="button" onClick={() => setConfirmClear(true)}>
                Clear local data
              </button>
            )}
          </div>
        </div>

        <div className="rp-scroll" style={{ marginTop: 10 }}>
          {recent.length === 0 ? (
            <div className="rp-empty">
              Nothing logged locally yet. Add a battle report, import an alliance CSV, log a power
              snapshot, or save screenshots in the Vault.
            </div>
          ) : (
            <table className="rp-table">
              <thead>
                <tr>
                  <th className="l">Date</th>
                  <th className="l">Section</th>
                  <th className="l">Item</th>
                  <th className="l">Summary</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {recent.map((f, i) => (
                  <tr key={i}>
                    <td className="l">{f.date || "–"}</td>
                    <td className="l">
                      <span className="rp-badge cat">{f.kind}</span>
                    </td>
                    <td className="l">{f.title}</td>
                    <td className="l">{f.detail}</td>
                    <td>
                      <button className="rp-btn alt sm" type="button" onClick={() => onNavigate(f.tab)}>
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
