"use client";

import { useEffect, useState } from "react";
import { REPORTS_COPY } from "@/content/copy";
import {
  computeBattleKpis,
  fmtC,
  fmtN,
  parseAmt,
  parseRawBattleText,
  toCsv
} from "@/lib/reports/calc";
import { deleteReportImage, getReportImageUrl, putReportImage } from "@/lib/reports/idb";
import type { BattleRecord } from "@/lib/reports/types";

interface BattleReportsTabProps {
  battles: BattleRecord[];
  onChange: (next: BattleRecord[]) => void;
  onOpenImage: (imgId: string | null, title: string, caption: string, directUrl?: string) => void;
  onToast: (msg: string) => void;
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const todayIso = () => new Date().toISOString().slice(0, 10);

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BattleReportsTab({
  battles,
  onChange,
  onOpenImage,
  onToast
}: BattleReportsTabProps) {
  const [editId, setEditId] = useState<string | null>(null);
  const [existingImgId, setExistingImgId] = useState<string | null>(null);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingName, setPendingName] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeExisting, setRemoveExisting] = useState(false);

  const [rawText, setRawText] = useState("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => todayIso());
  const [type, setType] = useState("Battle");
  const [outcome, setOutcome] = useState("Win");
  const [opponent, setOpponent] = useState("");
  const [tag, setTag] = useState("");
  const [myPower, setMyPower] = useState("");
  const [enPower, setEnPower] = useState("");
  const [myTroops, setMyTroops] = useState("");
  const [enTroops, setEnTroops] = useState("");
  const [myLoss, setMyLoss] = useState("");
  const [enLoss, setEnLoss] = useState("");
  const [myInj, setMyInj] = useState("");
  const [enInj, setEnInj] = useState("");
  const [notes, setNotes] = useState("");

  const [filterType, setFilterType] = useState("all");
  const [filterOut, setFilterOut] = useState("all");
  const [search, setSearch] = useState("");
  const [cmpIds, setCmpIds] = useState<string[]>([]);
  const [showCmp, setShowCmp] = useState(false);
  const [sort, setSort] = useState<{ col: keyof BattleRecord; dir: 1 | -1 }>({ col: "date", dir: -1 });
  const [imgUrls, setImgUrls] = useState<Record<string, string>>({});
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      for (const b of battles) {
        if (b.imgId) {
          const info = await getReportImageUrl(b.imgId);
          if (info) next[b.imgId] = info.url;
        }
      }
      if (!cancelled) setImgUrls(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [battles]);

  const resetForm = () => {
    setEditId(null);
    setExistingImgId(null);
    setPendingBlob(null);
    setPendingName("");
    setRemoveExisting(false);
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setRawText("");
    setTitle("");
    setDate(todayIso());
    setType("Battle");
    setOutcome("Win");
    setOpponent("");
    setTag("");
    setMyPower("");
    setEnPower("");
    setMyTroops("");
    setEnTroops("");
    setMyLoss("");
    setEnLoss("");
    setMyInj("");
    setEnInj("");
    setNotes("");
  };

  const handleFile = (file?: File) => {
    if (!file || !file.type.startsWith("image/")) {
      onToast("Please select an image file.");
      return;
    }
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setPendingBlob(file);
    setPendingName(file.name || "battle.png");
    setRemoveExisting(false);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleParseRaw = () => {
    if (!rawText.trim()) {
      onToast("Paste report text first.");
      return;
    }
    const p = parseRawBattleText(rawText);
    if (p.outcome) setOutcome(p.outcome);
    if (p.type) setType(p.type);
    if (p.opponent && !opponent) setOpponent(p.opponent);
    if (p.myPower && !myPower) setMyPower(p.myPower);
    if (p.enPower && !enPower) setEnPower(p.enPower);
    if (p.myTroops && !myTroops) setMyTroops(p.myTroops);
    if (p.enTroops && !enTroops) setEnTroops(p.enTroops);
    if (p.myLoss && !myLoss) setMyLoss(p.myLoss);
    if (p.enLoss && !enLoss) setEnLoss(p.enLoss);
    if (p.myInj && !myInj) setMyInj(p.myInj);
    if (p.enInj && !enInj) setEnInj(p.enInj);
    onToast(p.hits ? `Auto-filled ${p.hits} field(s) — verify before saving.` : "No matching numbers found.");
  };

  const handleSave = async () => {
    let imgId = existingImgId;
    if (pendingBlob) {
      const newId = `img-${uid()}`;
      try {
        await putReportImage(newId, pendingBlob, pendingName);
        if (existingImgId) await deleteReportImage(existingImgId);
        imgId = newId;
      } catch {
        onToast("Could not save screenshot to local browser storage.");
      }
    } else if (removeExisting && existingImgId) {
      await deleteReportImage(existingImgId);
      imgId = null;
    }

    const rec: BattleRecord = {
      id: editId || uid(),
      ts: Date.now(),
      title: title.trim() || `${type} ${opponent.trim() ? `vs ${opponent.trim()}` : date}`,
      date: date || todayIso(),
      type,
      outcome,
      opponent: opponent.trim(),
      tag: tag.trim(),
      myPower: parseAmt(myPower),
      enPower: parseAmt(enPower),
      myTroops: parseAmt(myTroops),
      enTroops: parseAmt(enTroops),
      myLoss: parseAmt(myLoss),
      enLoss: parseAmt(enLoss),
      myInj: parseAmt(myInj),
      enInj: parseAmt(enInj),
      notes: notes.trim(),
      imgId
    };

    const next = editId ? battles.map((b) => (b.id === editId ? rec : b)) : [...battles, rec];
    onChange(next);
    onToast(editId ? "Battle report updated" : "Battle report saved");
    resetForm();
  };

  const q = search.trim().toLowerCase();
  const filtered = battles
    .filter((x) => {
      if (filterType !== "all" && x.type !== filterType) return false;
      if (filterOut !== "all" && x.outcome !== filterOut) return false;
      if (q && !`${x.title} ${x.opponent} ${x.tag} ${x.notes}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => {
      const av = a[sort.col] ?? "";
      const bv = b[sort.col] ?? "";
      if (typeof av === "number" || typeof bv === "number") {
        return ((Number(av) || 0) - (Number(bv) || 0)) * sort.dir;
      }
      return String(av).localeCompare(String(bv)) * sort.dir;
    });

  const kpis = computeBattleKpis(filtered);
  const cmpPair = cmpIds.map((id) => battles.find((b) => b.id === id)).filter(Boolean) as BattleRecord[];

  const toggleSort = (col: keyof BattleRecord) => {
    setSort((prev) =>
      prev.col === col ? { col, dir: prev.dir === 1 ? -1 : 1 } : { col, dir: col === "date" || col === "enLoss" || col === "myLoss" ? -1 : 1 }
    );
  };

  return (
    <section>
      <div className="rp-card">
        <div className="rp-row-between">
          <h2>{editId ? "Edit Battle Report" : REPORTS_COPY.analyzer.battleHeading}</h2>
          <button className="rp-btn alt sm" type="button" onClick={resetForm}>
            Reset form
          </button>
        </div>
        <p className="rp-note" style={{ marginTop: 4 }}>{REPORTS_COPY.banners.screenshotLocalOnly}</p>

        <div className="rp-grid-2" style={{ marginTop: 10 }}>
          <div>
            <label
              className="rp-dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFile(e.dataTransfer.files?.[0]);
              }}
            >
              <input type="file" accept="image/*" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
              <strong>Drop report screenshot here</strong>
              <span className="rp-note">PNG / JPG / WebP — stored in this browser only</span>
            </label>
            <div className="rp-preview-box" style={{ marginTop: 10 }}>
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Report screenshot preview"
                  onClick={() => onOpenImage(null, pendingName || "Screenshot", "", previewUrl)}
                />
              ) : (
                <span className="rp-note">No screenshot attached yet</span>
              )}
            </div>
            {previewUrl && (
              <button
                className="rp-btn alt sm"
                type="button"
                style={{ marginTop: 8 }}
                onClick={() => {
                  setPendingBlob(null);
                  setPendingName("");
                  setRemoveExisting(true);
                  setPreviewUrl(null);
                }}
              >
                Remove screenshot
              </button>
            )}
            <div style={{ marginTop: 12 }}>
              <label htmlFor="btRaw">Optional: paste raw report text to auto-fill numbers</label>
              <textarea
                id="btRaw"
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={"Victory vs PlayerX\nYour Power: 42.5M | Enemy Power: 38.1M\nYour Losses: 12,400 | Enemy Losses: 28,900"}
              />
              <button className="rp-btn alt sm" type="button" style={{ marginTop: 6 }} onClick={handleParseRaw}>
                Auto-fill from text
              </button>
            </div>
          </div>

          <div>
            <div className="rp-grid">
              <div><label htmlFor="btTitle">Title</label><input id="btTitle" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Fortress Rally #3" /></div>
              <div><label htmlFor="btDate">Date</label><input id="btDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
              <div>
                <label htmlFor="btType">Report type</label>
                <select id="btType" value={type} onChange={(e) => setType(e.target.value)}>
                  <option>Battle</option><option>Rally</option><option>Defense</option><option>Scout</option><option>Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="btOut">Outcome</label>
                <select id="btOut" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                  <option>Win</option><option>Loss</option><option>Scout / Info</option>
                </select>
              </div>
              <div><label htmlFor="btOpp">Opponent / Target</label><input id="btOpp" value={opponent} onChange={(e) => setOpponent(e.target.value)} placeholder="In-game name" /></div>
              <div><label htmlFor="btTag">Tag (optional)</label><input id="btTag" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="e.g. SvS" /></div>
              <div><label htmlFor="btMyP">Your power</label><input id="btMyP" inputMode="decimal" value={myPower} onChange={(e) => setMyPower(e.target.value)} placeholder="42.5M" /></div>
              <div><label htmlFor="btEnP">Enemy power</label><input id="btEnP" inputMode="decimal" value={enPower} onChange={(e) => setEnPower(e.target.value)} placeholder="38.1M" /></div>
              <div><label htmlFor="btMyT">Your troops</label><input id="btMyT" inputMode="decimal" value={myTroops} onChange={(e) => setMyTroops(e.target.value)} placeholder="0" /></div>
              <div><label htmlFor="btEnT">Enemy troops</label><input id="btEnT" inputMode="decimal" value={enTroops} onChange={(e) => setEnTroops(e.target.value)} placeholder="0" /></div>
              <div><label htmlFor="btMyL">Your losses (dead)</label><input id="btMyL" inputMode="decimal" value={myLoss} onChange={(e) => setMyLoss(e.target.value)} placeholder="0" /></div>
              <div><label htmlFor="btEnL">Enemy losses (kills)</label><input id="btEnL" inputMode="decimal" value={enLoss} onChange={(e) => setEnLoss(e.target.value)} placeholder="0" /></div>
              <div><label htmlFor="btMyI">Your injured</label><input id="btMyI" inputMode="decimal" value={myInj} onChange={(e) => setMyInj(e.target.value)} placeholder="0" /></div>
              <div><label htmlFor="btEnI">Enemy injured</label><input id="btEnI" inputMode="decimal" value={enInj} onChange={(e) => setEnInj(e.target.value)} placeholder="0" /></div>
            </div>
            <div style={{ marginTop: 10 }}>
              <label htmlFor="btNotes">Notes</label>
              <textarea id="btNotes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Hero lineup, buffs, formations…" style={{ minHeight: 64 }} />
            </div>
            <div className="rp-row" style={{ marginTop: 12 }}>
              <button className="rp-btn" type="button" onClick={() => void handleSave()}>
                {editId ? "Update report" : "Save battle report"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="rp-kpis">
        <div className="rp-kpi"><div className="lbl">Shown Reports</div><div className="val">{kpis.count}</div><div className="hint">{kpis.wins}W · {kpis.losses}L · {kpis.info} Info</div></div>
        <div className="rp-kpi ok"><div className="lbl">Win Rate</div><div className="val">{kpis.winRate}</div><div className="hint">Decided battles only</div></div>
        <div className="rp-kpi blue"><div className="lbl">K/D Trade Ratio</div><div className="val">{kpis.kd}</div><div className="hint">Enemy dead ÷ Your dead</div></div>
        <div className="rp-kpi"><div className="lbl">Enemy Losses</div><div className="val">{fmtC(kpis.enLoss)}</div><div className="hint">Your losses: {fmtC(kpis.myLoss)}</div></div>
        <div className="rp-kpi bad"><div className="lbl">Your Injured</div><div className="val">{fmtC(kpis.myInj)}</div><div className="hint">Avg/report: {fmtC(kpis.avgInj)}</div></div>
      </div>

      {showCmp && cmpPair.length === 2 && (
        <div className="rp-card">
          <div className="rp-row-between">
            <h2>Side-by-side comparison</h2>
            <button className="rp-btn alt sm" type="button" onClick={() => setShowCmp(false)}>Close comparison</button>
          </div>
          <div className="rp-cmp-grid">
            {cmpPair.map((x) => (
              <div className="rp-cmp-slot" key={x.id}>
                <strong>{x.title}</strong> <span className="rp-note">({x.date})</span>
                <div style={{ marginTop: 8 }}>
                  {x.imgId && imgUrls[x.imgId] ? (
                    <img src={imgUrls[x.imgId]} alt={x.title} />
                  ) : (
                    <div className="rp-empty">No screenshot attached</div>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="rp-scroll" style={{ marginTop: 12 }}>
            <table className="rp-table">
              <thead>
                <tr>
                  <th className="l">Metric</th>
                  <th>{cmpPair[0].title}</th>
                  <th>{cmpPair[1].title}</th>
                  <th>Diff (B − A)</th>
                </tr>
              </thead>
              <tbody>
                <tr><td className="l">Type</td><td>{cmpPair[0].type}</td><td>{cmpPair[1].type}</td><td>–</td></tr>
                <tr><td className="l">Outcome</td><td>{cmpPair[0].outcome}</td><td>{cmpPair[1].outcome}</td><td>–</td></tr>
                <tr><td className="l">Your Power</td><td>{fmtN(cmpPair[0].myPower)}</td><td>{fmtN(cmpPair[1].myPower)}</td><td>{fmtN(cmpPair[1].myPower - cmpPair[0].myPower)}</td></tr>
                <tr><td className="l">Enemy Power</td><td>{fmtN(cmpPair[0].enPower)}</td><td>{fmtN(cmpPair[1].enPower)}</td><td>{fmtN(cmpPair[1].enPower - cmpPair[0].enPower)}</td></tr>
                <tr><td className="l">Your Losses</td><td>{fmtN(cmpPair[0].myLoss)}</td><td>{fmtN(cmpPair[1].myLoss)}</td><td>{fmtN(cmpPair[1].myLoss - cmpPair[0].myLoss)}</td></tr>
                <tr><td className="l">Enemy Losses</td><td>{fmtN(cmpPair[0].enLoss)}</td><td>{fmtN(cmpPair[1].enLoss)}</td><td>{fmtN(cmpPair[1].enLoss - cmpPair[0].enLoss)}</td></tr>
                <tr><td className="l">K/D Ratio</td><td>{cmpPair[0].myLoss ? `${(cmpPair[0].enLoss / cmpPair[0].myLoss).toFixed(2)}x` : "–"}</td><td>{cmpPair[1].myLoss ? `${(cmpPair[1].enLoss / cmpPair[1].myLoss).toFixed(2)}x` : "–"}</td><td>–</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="rp-card">
        <div className="rp-row-between" style={{ marginBottom: 10 }}>
          <h2>Saved battle reports</h2>
          <div className="rp-row">
            <select value={filterType} onChange={(e) => setFilterType(e.target.value)} style={{ width: "auto" }}>
              <option value="all">All types</option><option>Battle</option><option>Rally</option><option>Defense</option><option>Scout</option><option>Other</option>
            </select>
            <select value={filterOut} onChange={(e) => setFilterOut(e.target.value)} style={{ width: "auto" }}>
              <option value="all">All outcomes</option><option>Win</option><option>Loss</option><option>Scout / Info</option>
            </select>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, tag…" style={{ width: 170 }} />
            <button className="rp-btn alt sm" type="button" disabled={cmpPair.length !== 2} onClick={() => setShowCmp(true)}>
              Compare ({cmpPair.length}/2)
            </button>
            <button
              className="rp-btn alt sm"
              type="button"
              onClick={() => {
                const rows = filtered.map((x) => [
                  x.date, x.title, x.type, x.outcome, x.opponent, x.tag, x.myPower, x.enPower,
                  x.myTroops, x.enTroops, x.myLoss, x.enLoss, x.myInj, x.enInj,
                  x.myLoss ? (x.enLoss / x.myLoss).toFixed(2) : "", x.notes
                ]);
                downloadCsv(
                  `loj-battle-reports-${todayIso()}.csv`,
                  toCsv(
                    ["Date", "Title", "Type", "Outcome", "Opponent", "Tag", "MyPower", "EnemyPower", "MyTroops", "EnemyTroops", "MyLosses", "EnemyLosses", "MyInjured", "EnemyInjured", "KD", "Notes"],
                    rows
                  )
                );
                onToast("Battle reports exported as CSV");
              }}
            >
              Export CSV
            </button>
          </div>
        </div>

        <div className="rp-scroll">
          {filtered.length === 0 ? (
            <div className="rp-empty">No battle reports match. Add one above!</div>
          ) : (
            <table className="rp-table">
              <thead>
                <tr>
                  <th className="l">Cmp</th>
                  <th className="l">Shot</th>
                  <th className="l sortable" onClick={() => toggleSort("date")}>Date</th>
                  <th className="l sortable" onClick={() => toggleSort("title")}>Title / Opponent</th>
                  <th className="l">Type</th>
                  <th className="l">Result</th>
                  <th className="sortable" onClick={() => toggleSort("enLoss")}>Kills</th>
                  <th className="sortable" onClick={() => toggleSort("myLoss")}>Lost</th>
                  <th>K/D</th>
                  <th className="l">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((x) => {
                  const kd = x.myLoss > 0 ? `${(x.enLoss / x.myLoss).toFixed(2)}x` : x.enLoss > 0 ? "∞" : "–";
                  const bc = x.outcome === "Win" ? "win" : x.outcome === "Loss" ? "loss" : "info";
                  return (
                    <tr key={x.id}>
                      <td className="l">
                        <input
                          type="checkbox"
                          checked={cmpIds.includes(x.id)}
                          aria-label={`Select ${x.title} to compare`}
                          style={{ width: 22, height: 22, minHeight: 22 }}
                          onChange={(e) => {
                            if (e.target.checked) {
                              if (cmpIds.length >= 2) {
                                onToast("Select up to 2 reports to compare.");
                                return;
                              }
                              setCmpIds([...cmpIds, x.id]);
                            } else {
                              setCmpIds(cmpIds.filter((id) => id !== x.id));
                            }
                          }}
                        />
                      </td>
                      <td className="l">
                        {x.imgId && imgUrls[x.imgId] ? (
                          <img
                            className="rp-thumb"
                            src={imgUrls[x.imgId]}
                            alt={x.title}
                            onClick={() => onOpenImage(x.imgId, x.title, `${x.date} · ${x.type} · ${x.outcome}`)}
                          />
                        ) : (
                          <span className="rp-note">–</span>
                        )}
                      </td>
                      <td className="l">{x.date}</td>
                      <td className="l">
                        <strong>{x.title}</strong>
                        {(x.opponent || x.tag) && (
                          <div className="rp-note">
                            {x.opponent ? `vs ${x.opponent}` : ""}
                            {x.opponent && x.tag ? " · " : ""}
                            {x.tag}
                          </div>
                        )}
                      </td>
                      <td className="l"><span className="rp-badge cat">{x.type}</span></td>
                      <td className="l"><span className={`rp-badge ${bc}`}>{x.outcome}</span></td>
                      <td>{fmtC(x.enLoss)}</td>
                      <td>{fmtC(x.myLoss)}</td>
                      <td>{kd}</td>
                      <td className="l">
                        <div className="rp-row" style={{ flexWrap: "nowrap" }}>
                          <button
                            className="rp-btn alt sm"
                            type="button"
                            onClick={async () => {
                              setEditId(x.id);
                              setExistingImgId(x.imgId);
                              setPendingBlob(null);
                              setRemoveExisting(false);
                              setTitle(x.title);
                              setDate(x.date);
                              setType(x.type);
                              setOutcome(x.outcome);
                              setOpponent(x.opponent);
                              setTag(x.tag);
                              setMyPower(x.myPower ? String(x.myPower) : "");
                              setEnPower(x.enPower ? String(x.enPower) : "");
                              setMyTroops(x.myTroops ? String(x.myTroops) : "");
                              setEnTroops(x.enTroops ? String(x.enTroops) : "");
                              setMyLoss(x.myLoss ? String(x.myLoss) : "");
                              setEnLoss(x.enLoss ? String(x.enLoss) : "");
                              setMyInj(x.myInj ? String(x.myInj) : "");
                              setEnInj(x.enInj ? String(x.enInj) : "");
                              setNotes(x.notes);
                              if (x.imgId) {
                                const info = await getReportImageUrl(x.imgId);
                                setPreviewUrl(info?.url || null);
                              } else {
                                setPreviewUrl(null);
                              }
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                          >
                            Edit
                          </button>
                          {confirmDelId === x.id ? (
                            <button
                              className="rp-btn danger sm"
                              type="button"
                              onClick={async () => {
                                setConfirmDelId(null);
                                if (x.imgId) await deleteReportImage(x.imgId);
                                onChange(battles.filter((b) => b.id !== x.id));
                                setCmpIds(cmpIds.filter((id) => id !== x.id));
                                onToast("Battle report deleted");
                              }}
                            >
                              Confirm
                            </button>
                          ) : (
                            <button className="rp-btn danger sm" type="button" onClick={() => setConfirmDelId(x.id)}>
                              Del
                            </button>
                          )}
                        </div>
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
