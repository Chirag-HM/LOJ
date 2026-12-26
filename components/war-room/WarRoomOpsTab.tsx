"use client";

import { useEffect, useState } from "react";
import { WAR_ROOM_COPY } from "@/content/copy";
import wrData from "@/data/war-room/war-room.json";
import { findNextOp, formatOpCountdown } from "@/lib/war-room/calc";
import type { WarOpRecord } from "@/lib/war-room/types";

interface WarRoomOpsTabProps {
  ops: WarOpRecord[];
  chk: Record<string, boolean>;
  onOpsChange: (next: WarOpRecord[]) => void;
  onChkChange: (next: Record<string, boolean>) => void;
  onToast: (msg: string) => void;
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function WarRoomOpsTab({
  ops,
  chk,
  onOpsChange,
  onChkChange,
  onToast
}: WarRoomOpsTabProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [name, setName] = useState("");
  const [lead, setLead] = useState("");
  const [time, setTime] = useState("");
  const [coords, setCoords] = useState("");
  const [pri, setPri] = useState<string>(wrData.priorities[0]);
  const [note, setNote] = useState("");

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const now = new Date(nowMs);
  const nextOp = findNextOp(ops, nowMs);
  const countdown = nextOp
    ? formatOpCountdown(new Date(nextOp.time).getTime() - nowMs)
    : WAR_ROOM_COPY.ops.noTimer;

  const sortedOps = [...ops].sort((a, b) => String(a.time || "z").localeCompare(String(b.time || "z")));

  const handleAddOp = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      onToast(WAR_ROOM_COPY.toasts.opNameRequired);
      return;
    }
    onOpsChange([
      ...ops,
      {
        id: uid(),
        name: trimmed,
        lead: lead.trim(),
        time,
        coords: coords.trim(),
        pri,
        note: note.trim()
      }
    ]);
    setName("");
    setLead("");
    setCoords("");
    setNote("");
    onToast(WAR_ROOM_COPY.toasts.opAdded);
  };

  const handleCopyAll = async () => {
    if (!ops.length) {
      onToast(WAR_ROOM_COPY.toasts.noOpsToCopy);
      return;
    }
    const lines = ops.map(
      (o) =>
        `• [${o.pri}] ${o.name} | Lead: ${o.lead || "TBD"} | ${
          o.time ? o.time.replace("T", " ") : "TBD"
        }${o.coords ? ` | ${o.coords}` : ""}${o.note ? ` — ${o.note}` : ""}`
    );
    try {
      await navigator.clipboard.writeText(`=== SERVER 248 WAR ORDERS ===\n${lines.join("\n")}`);
      onToast(WAR_ROOM_COPY.toasts.calloutCopied);
    } catch {
      onToast(WAR_ROOM_COPY.toasts.copyUnavailable);
    }
  };

  return (
    <section>
      <div className="wr-clock-strip">
        <div className="wr-clock-box">
          <label style={{ margin: 0 }}>{WAR_ROOM_COPY.ops.utcLabel}</label>
          <div className="cval">{now.toISOString().slice(11, 19)}</div>
          <div className="wr-note">{now.toISOString().slice(0, 10)} UTC</div>
        </div>
        <div className="wr-clock-box">
          <label style={{ margin: 0 }}>{WAR_ROOM_COPY.ops.localLabel}</label>
          <div className="cval">{now.toLocaleTimeString([], { hour12: false })}</div>
          <div className="wr-note">{now.toLocaleDateString()}</div>
        </div>
        <div className="wr-clock-box">
          <label style={{ margin: 0 }}>{WAR_ROOM_COPY.ops.nextOpLabel}</label>
          <div className="cval">{countdown}</div>
          <div className="wr-note">
            {nextOp
              ? `${nextOp.name}${nextOp.lead ? ` · Lead: ${nextOp.lead}` : ""}`
              : WAR_ROOM_COPY.ops.noTimerHint}
          </div>
        </div>
      </div>

      <div className="wr-card glow">
        <h2>{WAR_ROOM_COPY.ops.addHeading}</h2>
        <div className="wr-grid">
          <div>
            <label htmlFor="wrOpName">{WAR_ROOM_COPY.ops.nameLabel}</label>
            <input
              id="wrOpName"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={WAR_ROOM_COPY.ops.namePlaceholder}
            />
          </div>
          <div>
            <label htmlFor="wrOpLead">{WAR_ROOM_COPY.ops.leadLabel}</label>
            <input
              id="wrOpLead"
              type="text"
              value={lead}
              onChange={(e) => setLead(e.target.value)}
              placeholder={WAR_ROOM_COPY.ops.leadPlaceholder}
            />
          </div>
          <div>
            <label htmlFor="wrOpTime">{WAR_ROOM_COPY.ops.timeLabel}</label>
            <input
              id="wrOpTime"
              type="datetime-local"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="wrOpCoords">{WAR_ROOM_COPY.ops.coordsLabel}</label>
            <input
              id="wrOpCoords"
              type="text"
              value={coords}
              onChange={(e) => setCoords(e.target.value)}
              placeholder={WAR_ROOM_COPY.ops.coordsPlaceholder}
            />
          </div>
          <div>
            <label htmlFor="wrOpPri">{WAR_ROOM_COPY.ops.priLabel}</label>
            <select id="wrOpPri" value={pri} onChange={(e) => setPri(e.target.value)}>
              {wrData.priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <label htmlFor="wrOpNote">{WAR_ROOM_COPY.ops.noteLabel}</label>
          <input
            id="wrOpNote"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={WAR_ROOM_COPY.ops.notePlaceholder}
          />
        </div>
        <div className="wr-row" style={{ marginTop: 10 }}>
          <button className="wr-btn" type="button" onClick={handleAddOp}>
            {WAR_ROOM_COPY.ops.addBtn}
          </button>
          <button className="wr-btn alt sm" type="button" onClick={() => void handleCopyAll()}>
            {WAR_ROOM_COPY.ops.copyAllBtn}
          </button>
        </div>
      </div>

      <div className="wr-grid-2">
        <div className="wr-card">
          <h2>{WAR_ROOM_COPY.ops.queueHeading}</h2>
          {sortedOps.length === 0 ? (
            <div className="wr-empty">{WAR_ROOM_COPY.ops.emptyQueue}</div>
          ) : (
            <div className="wr-scroll">
              <table className="wr-table">
                <thead>
                  <tr>
                    <th>Pri</th>
                    <th>Operation</th>
                    <th>Lead</th>
                    <th>Time</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {sortedOps.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <span
                          className={`wr-badge ${
                            o.pri === "High" ? "bad" : o.pri === "Medium" ? "warn" : "info"
                          }`}
                        >
                          {o.pri}
                        </span>
                      </td>
                      <td>
                        <strong>{o.name}</strong>
                        {o.coords && <div className="wr-note">{o.coords}</div>}
                        {o.note && <div className="wr-note">{o.note}</div>}
                      </td>
                      <td>{o.lead || "–"}</td>
                      <td className="mono">{o.time ? o.time.replace("T", " ") : "–"}</td>
                      <td>
                        <button
                          className="wr-btn danger sm"
                          type="button"
                          onClick={() => onOpsChange(ops.filter((x) => x.id !== o.id))}
                        >
                          Del
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="wr-card">
          <div className="wr-row-between">
            <h2>{WAR_ROOM_COPY.ops.checklistHeading}</h2>
            <button className="wr-btn alt sm" type="button" onClick={() => onChkChange({})}>
              {WAR_ROOM_COPY.ops.untickAllBtn}
            </button>
          </div>
          <ul className="wr-checklist">
            {wrData.checklist.map((item, i) => {
              const key = `c${i}`;
              const checked = !!chk[key];
              return (
                <li key={key} className={checked ? "done" : ""}>
                  <input
                    id={`wr-${key}`}
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => onChkChange({ ...chk, [key]: e.target.checked })}
                  />
                  <label htmlFor={`wr-${key}`} className="wr-chk-label">
                    {item}
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
