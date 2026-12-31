"use client";

import { useState } from "react";
import { WAR_ROOM_COPY } from "@/content/copy";
import { fmtC, graveyardTotals, parseAmt } from "@/lib/war-room/calc";
import type { GraveyardRecord, ReportBattleLite } from "@/lib/war-room/types";

interface GraveyardTabProps {
  entries: GraveyardRecord[];
  reportBattles: ReportBattleLite[];
  defaultPlayer: string;
  onChange: (next: GraveyardRecord[]) => void;
  onToast: (msg: string) => void;
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const todayIso = () => new Date().toISOString().slice(0, 10);

export function GraveyardTab({
  entries,
  reportBattles,
  defaultPlayer,
  onChange,
  onToast
}: GraveyardTabProps) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => todayIso());
  const [player, setPlayer] = useState("");
  const [lost, setLost] = useState("");
  const [kills, setKills] = useState("");
  const [story, setStory] = useState("");
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);

  const totals = graveyardTotals(entries, reportBattles);

  const handleAdd = () => {
    const trimmed = title.trim();
    if (!trimmed) {
      onToast(WAR_ROOM_COPY.toasts.graveyardTitleRequired);
      return;
    }
    onChange([
      {
        id: uid(),
        title: trimmed,
        date: date || todayIso(),
        player: player.trim() || defaultPlayer,
        lost: parseAmt(lost),
        kills: parseAmt(kills),
        story: story.trim()
      },
      ...entries
    ]);
    setTitle("");
    setPlayer("");
    setLost("");
    setKills("");
    setStory("");
    onToast(WAR_ROOM_COPY.toasts.graveyardAdded);
  };

  return (
    <section>
      <div className="wr-privacy-banner" role="note">
        <strong>Local Only:</strong> {WAR_ROOM_COPY.graveyard.privacyBanner}
      </div>

      <div className="wr-kpis">
        <div className="wr-kpi bad">
          <div className="lbl">{WAR_ROOM_COPY.graveyard.kpiLost}</div>
          <div className="val">{fmtC(totals.totalLost)}</div>
          <div className="hint">
            {fmtC(totals.rLost)} from Reports + {fmtC(totals.gLost)} logged
          </div>
        </div>
        <div className="wr-kpi ok">
          <div className="lbl">{WAR_ROOM_COPY.graveyard.kpiKills}</div>
          <div className="val">{fmtC(totals.totalKills)}</div>
          <div className="hint">
            {fmtC(totals.rKills)} from Reports + {fmtC(totals.gKills)} logged
          </div>
        </div>
        <div className="wr-kpi violet">
          <div className="lbl">{WAR_ROOM_COPY.graveyard.kpiCount}</div>
          <div className="val">{entries.length}</div>
          <div className="hint">{reportBattles.length} battle reports synced</div>
        </div>
      </div>

      <div className="wr-card glow">
        <h2>{WAR_ROOM_COPY.graveyard.addHeading}</h2>
        <div className="wr-grid">
          <div>
            <label htmlFor="gvTitle">{WAR_ROOM_COPY.graveyard.titleLabel}</label>
            <input
              id="gvTitle"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={WAR_ROOM_COPY.graveyard.titlePlaceholder}
            />
          </div>
          <div>
            <label htmlFor="gvDate">{WAR_ROOM_COPY.graveyard.dateLabel}</label>
            <input
              id="gvDate"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="gvPlayer">{WAR_ROOM_COPY.graveyard.playerLabel}</label>
            <input
              id="gvPlayer"
              type="text"
              value={player}
              onChange={(e) => setPlayer(e.target.value)}
              placeholder={WAR_ROOM_COPY.graveyard.playerPlaceholder}
            />
          </div>
          <div>
            <label htmlFor="gvLost">{WAR_ROOM_COPY.graveyard.lostLabel}</label>
            <input
              id="gvLost"
              type="text"
              inputMode="decimal"
              value={lost}
              onChange={(e) => setLost(e.target.value)}
              placeholder="e.g. 240K"
            />
          </div>
          <div>
            <label htmlFor="gvKills">{WAR_ROOM_COPY.graveyard.killsLabel}</label>
            <input
              id="gvKills"
              type="text"
              inputMode="decimal"
              value={kills}
              onChange={(e) => setKills(e.target.value)}
              placeholder="e.g. 510K"
            />
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <label htmlFor="gvStory">{WAR_ROOM_COPY.graveyard.storyLabel}</label>
          <textarea
            id="gvStory"
            value={story}
            onChange={(e) => setStory(e.target.value)}
            placeholder={WAR_ROOM_COPY.graveyard.storyPlaceholder}
          />
        </div>
        <div className="wr-row" style={{ marginTop: 10 }}>
          <button className="wr-btn" type="button" onClick={handleAdd}>
            {WAR_ROOM_COPY.graveyard.addBtn}
          </button>
        </div>
      </div>

      <div className="wr-card">
        <h2>{WAR_ROOM_COPY.graveyard.listHeading}</h2>
        {entries.length === 0 ? (
          <div className="wr-empty">{WAR_ROOM_COPY.graveyard.empty}</div>
        ) : (
          entries.map((g) => (
            <div key={g.id} className="wr-memorial">
              <div className="wr-row-between">
                <div>
                  <h3>🪦 {g.title}</h3>
                  <div className="wr-note">
                    {g.date} · {g.player}
                  </div>
                </div>
                {confirmDelId === g.id ? (
                  <div className="wr-row">
                    <button
                      className="wr-btn danger sm"
                      type="button"
                      onClick={() => {
                        setConfirmDelId(null);
                        onChange(entries.filter((x) => x.id !== g.id));
                      }}
                    >
                      Confirm
                    </button>
                    <button
                      className="wr-btn alt sm"
                      type="button"
                      onClick={() => setConfirmDelId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    className="wr-btn danger sm"
                    type="button"
                    onClick={() => setConfirmDelId(g.id)}
                  >
                    Del
                  </button>
                )}
              </div>
              <div className="wr-row" style={{ margin: "8px 0 6px" }}>
                <span className="wr-badge bad">Lost: {fmtC(g.lost)}</span>
                <span className="wr-badge ok">Kills: {fmtC(g.kills)}</span>
              </div>
              {g.story && <p style={{ margin: 0, fontSize: "0.92rem" }}>{g.story}</p>}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
