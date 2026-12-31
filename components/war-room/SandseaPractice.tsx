"use client";

import { useState } from "react";
import { WAR_ROOM_COPY } from "@/content/copy";
import academyData from "@/data/war-room/sandsea-academy.json";
import { academyTotalStars, scoreDrill, ssRates } from "@/lib/war-room/calc";
import type {
  AcademyState,
  DrillDef,
  SandseaBoardState,
  TileMeta
} from "@/lib/war-room/types";

const DRILLS = academyData.drills as DrillDef[];
const TILE_META = academyData.tileMeta as Record<string, TileMeta>;
const BOARD_LAYOUT = academyData.boardLayout as Array<[string, "blue" | "red" | "neutral", number]>;
const DEFAULTS = academyData.boardDefaults;

function createInitialBoard(): SandseaBoardState {
  return {
    turn: 1,
    maxTurn: DEFAULTS.maxTurn,
    ap: DEFAULTS.ap,
    bluePts: 0,
    redPts: 0,
    tiles: BOARD_LAYOUT.map((t, idx) => ({
      id: idx,
      kind: t[0],
      owner: t[1],
      gar: t[2],
      ...TILE_META[t[0]]
    })),
    log: [
      "Practice match initialized. Capture Forts (5 pts) and the Citadel (10 pts) to outscore Red!"
    ]
  };
}

interface SandseaPracticeProps {
  academy: AcademyState;
  onAcademyChange: (next: AcademyState) => void;
  onToast: (msg: string) => void;
}

export function SandseaPractice({ academy, onAcademyChange, onToast }: SandseaPracticeProps) {
  const [board, setBoard] = useState<SandseaBoardState>(() => createInitialBoard());
  const [selectedId, setSelectedId] = useState<number>(DEFAULTS.defaultSelected);
  const [picksMap, setPicksMap] = useState<Record<number, string[]>>({});
  const [lastResult, setLastResult] = useState<{ s: 1 | 2 | 3; cls: string } | null>(null);

  const activeIdx = Math.min(Math.max(0, academy.active || 0), DRILLS.length - 1);
  const activeDrill = DRILLS[activeIdx];
  const currentPicks =
    picksMap[activeDrill.id] || [
      activeDrill.opts[0],
      activeDrill.opts[Math.min(1, activeDrill.opts.length - 1)],
      activeDrill.opts[Math.min(2, activeDrill.opts.length - 1)]
    ];
  const totalStars = academyTotalStars(DRILLS, academy.stars);

  const rates = ssRates(board.tiles);
  const tile = board.tiles[selectedId];

  const handleRunDrill = () => {
    const res = scoreDrill(activeDrill, currentPicks);
    const bestPrev = academy.stars[activeDrill.id] || 0;
    onAcademyChange({
      ...academy,
      stars: { ...academy.stars, [activeDrill.id]: Math.max(bestPrev, res.stars) }
    });
    setLastResult({
      s: res.stars,
      cls: res.stars === 3 ? "ok" : res.stars === 2 ? "mid" : "bad"
    });
  };

  const handleRally = () => {
    if (!tile || board.ap < DEFAULTS.rallyApCost) return;
    const atk = 28 + Math.floor(Math.random() * 18);
    const nextTiles = board.tiles.map((t) => ({ ...t }));
    const target = nextTiles[tile.id];
    const nextLog = [...board.log];
    if (atk >= target.gar) {
      const old = target.owner;
      target.owner = "blue";
      target.gar = Math.max(8, atk - target.gar + 10);
      nextLog.unshift(
        `T${board.turn}: S248 captured ${target.n} #${target.id + 1} (${atk} vs ${
          old === "red" ? "Red" : "Neutral"
        }!).`
      );
      onToast(WAR_ROOM_COPY.toasts.captured(target.n));
    } else {
      target.gar = Math.max(1, target.gar - Math.floor(atk * 0.65));
      nextLog.unshift(
        `T${board.turn}: Rally weakened ${target.n} #${target.id + 1} (remaining garrison ${target.gar}).`
      );
      onToast(WAR_ROOM_COPY.toasts.weakened);
    }
    setBoard({ ...board, ap: board.ap - DEFAULTS.rallyApCost, tiles: nextTiles, log: nextLog });
  };

  const handleReinforce = () => {
    if (!tile || board.ap < DEFAULTS.reinforceApCost) return;
    const nextTiles = board.tiles.map((t) =>
      t.id === tile.id ? { ...t, gar: t.gar + DEFAULTS.reinforceGain } : t
    );
    setBoard({
      ...board,
      ap: board.ap - DEFAULTS.reinforceApCost,
      tiles: nextTiles,
      log: [
        `T${board.turn}: Reinforced ${tile.n} #${tile.id + 1} (+${DEFAULTS.reinforceGain} garrison).`,
        ...board.log
      ]
    });
  };

  const handleNextTurn = () => {
    if (board.turn >= board.maxTurn) {
      onToast(WAR_ROOM_COPY.toasts.matchDone);
      return;
    }
    const rt = ssRates(board.tiles);
    const nextTiles = board.tiles.map((t) => ({ ...t }));
    const nextLog = [...board.log];
    const nextTurn = board.turn + 1;
    const cands = nextTiles.filter((t) => t.owner !== "red");
    if (cands.length) {
      cands.sort((a, b) => b.p * 2 - b.gar / 10 - (a.p * 2 - a.gar / 10));
      const pick = cands[Math.floor(Math.random() * Math.min(3, cands.length))];
      if (Math.random() < 0.65 && pick.gar <= 24) {
        pick.owner = "red";
        pick.gar = 16 + Math.floor(Math.random() * 12);
        nextLog.unshift(`T${nextTurn}: Rival Red seized ${pick.n} #${pick.id + 1}!`);
      }
    }
    nextLog.unshift(
      `T${nextTurn}: Tick awarded (+${rt.b} Blue / +${rt.r} Red). +${DEFAULTS.turnApGain} AP.`
    );
    const bluePts = board.bluePts + rt.b;
    const redPts = board.redPts + rt.r;
    if (nextTurn === board.maxTurn) {
      const res =
        bluePts > redPts ? "S248 VICTORY!" : bluePts < redPts ? "Rival Red Wins" : "DRAW!";
      nextLog.unshift(`MATCH END: ${res} (${bluePts}–${redPts})`);
      onToast(res);
    }
    setBoard({
      ...board,
      turn: nextTurn,
      ap: Math.min(DEFAULTS.maxAp, board.ap + DEFAULTS.turnApGain),
      bluePts,
      redPts,
      tiles: nextTiles,
      log: nextLog
    });
  };

  return (
    <section>
      <div className="wr-acad-box">
        <div className="wr-acad-top">
          <div>
            <div className="wr-acad-kicker">{WAR_ROOM_COPY.sandsea.academyKicker}</div>
            <h2>{WAR_ROOM_COPY.sandsea.academyHeading}</h2>
          </div>
          <div className="wr-acad-stars">
            {totalStars} / {DRILLS.length * 3} ★
          </div>
        </div>

        <div className="wr-acad-grid">
          {DRILLS.map((d, i) => {
            const st = academy.stars[d.id] || 0;
            return (
              <button
                key={d.id}
                type="button"
                className={`wr-ac-card ${activeIdx === i ? "active" : ""}`}
                onClick={() => {
                  setLastResult(null);
                  onAcademyChange({ ...academy, active: i });
                }}
              >
                <span className="ac-n">
                  {WAR_ROOM_COPY.sandsea.lessonPrefix} {d.id}
                </span>
                <strong>{d.title}</strong>
                <small>{d.sub}</small>
                <span className="ac-st">
                  <b>{"★".repeat(st)}</b>
                  {"☆".repeat(3 - st)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="wr-acad-play">
          <div className="wr-ac-title">
            {WAR_ROOM_COPY.sandsea.lessonPrefix} {activeDrill.id} · {activeDrill.title}
          </div>
          <p className="wr-ac-sit">{activeDrill.sit}</p>
          <div className="wr-ac-mgrid">
            {WAR_ROOM_COPY.sandsea.roles.map((rl, mi) => (
              <div className="wr-ac-mslot" key={rl}>
                <label htmlFor={`acSel${mi}`}>{rl}</label>
                <select
                  id={`acSel${mi}`}
                  value={currentPicks[mi]}
                  onChange={(e) => {
                    const nextPicks = [...currentPicks];
                    nextPicks[mi] = e.target.value;
                    setPicksMap({ ...picksMap, [activeDrill.id]: nextPicks });
                  }}
                >
                  {activeDrill.opts.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="wr-row">
            <button className="wr-btn sm" type="button" onClick={handleRunDrill}>
              {WAR_ROOM_COPY.sandsea.runDrillBtn}
            </button>
            <button
              className="wr-btn alt sm"
              type="button"
              onClick={() => {
                setLastResult(null);
                onAcademyChange({ ...academy, active: (activeIdx + 1) % DRILLS.length });
              }}
            >
              {WAR_ROOM_COPY.sandsea.nextLessonBtn}
            </button>
            <span className="wr-note mono">{WAR_ROOM_COPY.sandsea.drillHint}</span>
          </div>

          {lastResult && (
            <div className={`wr-ac-res ${lastResult.cls}`}>
              <strong>
                {"★".repeat(lastResult.s)}
                {"☆".repeat(3 - lastResult.s)} ·{" "}
                {lastResult.s === 3
                  ? "PERFECT CALL!"
                  : lastResult.s === 2
                    ? "SOLID PLAY"
                    : "RETRY FOR 3 ★"}
              </strong>
              <div style={{ marginTop: 4 }}>{activeDrill.why}</div>
              <div className="wr-note" style={{ marginTop: 4, color: "inherit", opacity: 0.85 }}>
                {WAR_ROOM_COPY.sandsea.recommendedPrefix}{" "}
                {activeDrill.best.map((x, i) => `M${i + 1} → ${x}`).join(" · ")}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="wr-kpis">
        <div className="wr-kpi cyan">
          <div className="lbl">{WAR_ROOM_COPY.sandsea.kpiBlue}</div>
          <div className="val">{board.bluePts}</div>
          <div className="hint">+{rates.b} pts / tick</div>
        </div>
        <div className="wr-kpi bad">
          <div className="lbl">{WAR_ROOM_COPY.sandsea.kpiRed}</div>
          <div className="val">{board.redPts}</div>
          <div className="hint">+{rates.r} pts / tick</div>
        </div>
        <div className="wr-kpi">
          <div className="lbl">{WAR_ROOM_COPY.sandsea.kpiAp}</div>
          <div className="val">{board.ap}</div>
          <div className="hint">Costs 2 AP per rally/capture</div>
        </div>
        <div className="wr-kpi ok">
          <div className="lbl">{WAR_ROOM_COPY.sandsea.kpiTurn}</div>
          <div className="val">
            {board.turn} / {board.maxTurn}
          </div>
          <div className="hint">Practice simulation</div>
        </div>
      </div>

      <div className="wr-board-layout">
        <div className="wr-card glow">
          <div className="wr-row-between" style={{ marginBottom: 10 }}>
            <div>
              <h2>{WAR_ROOM_COPY.sandsea.boardHeading}</h2>
              <span className="wr-note">{WAR_ROOM_COPY.sandsea.boardSub}</span>
            </div>
            <div className="wr-row">
              <button className="wr-btn alt sm" type="button" onClick={handleNextTurn}>
                {WAR_ROOM_COPY.sandsea.nextTickBtn}
              </button>
              <button
                className="wr-btn alt sm"
                type="button"
                onClick={() => {
                  setBoard(createInitialBoard());
                  setSelectedId(DEFAULTS.defaultSelected);
                }}
              >
                {WAR_ROOM_COPY.sandsea.resetMapBtn}
              </button>
            </div>
          </div>

          <div className="wr-map-zoom wr-ss-board">
            {board.tiles.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`wr-ss-tile ${t.owner} ${t.kind === "citadel" ? "citadel" : ""} ${
                  selectedId === t.id ? "sel" : ""
                }`}
                onClick={() => setSelectedId(t.id)}
              >
                <span className="ticon">{t.i}</span>
                <span className="tname">{t.n}</span>
                <span className="tpts">
                  +{t.p} · 🛡{t.gar}
                </span>
              </button>
            ))}
          </div>

          <div className="wr-row" style={{ marginTop: 10, fontSize: "0.8rem", color: "var(--muted)" }}>
            <span>🟦 S248 Owned</span>
            <span>🟥 Rival Owned</span>
            <span>⬛ Neutral</span>
            <span>🏛 Citadel (10)</span>
            <span>🏰 Fort (5)</span>
            <span>💧 Oasis (3)</span>
            <span>⛺ Outpost (2)</span>
          </div>
        </div>

        <div className="wr-card">
          <h2>{WAR_ROOM_COPY.sandsea.inspectorHeading}</h2>
          {tile && (
            <div>
              <div className="wr-row-between">
                <h3>
                  {tile.i} {tile.n} #{tile.id + 1}
                </h3>
                <span
                  className={`wr-badge ${
                    tile.owner === "blue" ? "info" : tile.owner === "red" ? "bad" : "warn"
                  }`}
                >
                  {tile.owner === "blue"
                    ? "S248 Owned"
                    : tile.owner === "red"
                      ? "Rival Owned"
                      : "Neutral"}
                </span>
              </div>
              <p className="wr-note" style={{ margin: "6px 0 10px" }}>
                Value: <strong>+{tile.p} pts/tick</strong> · Garrison strength:{" "}
                <strong>{tile.gar}</strong>
              </p>
              <div className="wr-row">
                {tile.owner !== "blue" ? (
                  <button
                    className="wr-btn sm"
                    type="button"
                    disabled={board.ap < DEFAULTS.rallyApCost}
                    onClick={handleRally}
                  >
                    {WAR_ROOM_COPY.sandsea.rallyBtn}
                  </button>
                ) : (
                  <button
                    className="wr-btn sm"
                    type="button"
                    disabled={board.ap < DEFAULTS.reinforceApCost}
                    onClick={handleReinforce}
                  >
                    {WAR_ROOM_COPY.sandsea.reinforceBtn}
                  </button>
                )}
              </div>
              <p className="wr-note" style={{ margin: "10px 0 0" }}>
                {tile.kind === "citadel"
                  ? "Control the Citadel for massive lead ticks!"
                  : tile.kind === "fort"
                    ? "Forts anchor lanes around the Citadel."
                    : tile.kind === "oasis"
                      ? "Oases give steady value with lower garrison."
                      : "Low-cost tiles help connect flanking paths."}
              </p>
            </div>
          )}

          <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "14px 0" }} />
          <h3>{WAR_ROOM_COPY.sandsea.logHeading}</h3>
          <div style={{ maxHeight: 210, overflowY: "auto", fontSize: "0.82rem", color: "var(--muted)" }}>
            {board.log.slice(0, 12).map((l, idx) => (
              <div key={idx} style={{ padding: "4px 0", borderBottom: "1px solid var(--line)" }}>
                {l}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
