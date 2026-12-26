"use client";

import { useState } from "react";
import { WAR_ROOM_COPY } from "@/content/copy";
import wrData from "@/data/war-room/war-room.json";
import { normalizeRatio } from "@/lib/war-room/calc";
import type { FormationRecord } from "@/lib/war-room/types";

interface FormationsTabProps {
  formations: FormationRecord[];
  authorLabel: string;
  onChange: (next: FormationRecord[]) => void;
  onToast: (msg: string) => void;
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function FormationsTab({ formations, authorLabel, onChange, onToast }: FormationsTabProps) {
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<string>(wrData.roles[0]);
  const [h1, setH1] = useState("");
  const [h2, setH2] = useState("");
  const [h3, setH3] = useState("");
  const [sh, setSh] = useState(50);
  const [bo, setBo] = useState(20);
  const [st, setSt] = useState(30);
  const [notes, setNotes] = useState("");
  const [filterRole, setFilterRole] = useState("all");
  const [search, setSearch] = useState("");
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);

  const ratio = normalizeRatio(sh, bo, st);

  const resetForm = () => {
    setEditId(null);
    setName("");
    setRole(wrData.roles[0]);
    setH1("");
    setH2("");
    setH3("");
    setSh(50);
    setBo(20);
    setSt(30);
    setNotes("");
  };

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      onToast(WAR_ROOM_COPY.toasts.formationNameRequired);
      return;
    }
    const rec: FormationRecord = {
      id: editId || uid(),
      name: trimmed,
      role,
      h1: h1.trim(),
      h2: h2.trim(),
      h3: h3.trim(),
      sh: ratio.ps,
      bo: ratio.pb,
      st: ratio.pt,
      notes: notes.trim(),
      author: authorLabel
    };
    const next = editId
      ? formations.map((f) => (f.id === editId ? rec : f))
      : [rec, ...formations];
    onChange(next);
    resetForm();
    onToast(WAR_ROOM_COPY.toasts.formationSaved);
  };

  const q = search.trim().toLowerCase();
  const visible = formations.filter(
    (f) =>
      (filterRole === "all" || f.role === filterRole) &&
      (!q || `${f.name} ${f.h1} ${f.h2} ${f.h3} ${f.notes}`.toLowerCase().includes(q))
  );

  return (
    <section>
      <div className="wr-card glow">
        <div className="wr-row-between">
          <h2>
            {editId ? WAR_ROOM_COPY.formations.editHeading : WAR_ROOM_COPY.formations.createHeading}
          </h2>
          <div className="wr-row">
            {wrData.presets.map((p) => (
              <button
                key={p.id}
                className="wr-btn alt sm"
                type="button"
                onClick={() => {
                  setRole(p.role);
                  setSh(p.sh);
                  setBo(p.bo);
                  setSt(p.st);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="wr-grid" style={{ marginTop: 12 }}>
          <div>
            <label htmlFor="fmName">{WAR_ROOM_COPY.formations.nameLabel}</label>
            <input
              id="fmName"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={WAR_ROOM_COPY.formations.namePlaceholder}
            />
          </div>
          <div>
            <label htmlFor="fmRole">{WAR_ROOM_COPY.formations.roleLabel}</label>
            <select id="fmRole" value={role} onChange={(e) => setRole(e.target.value)}>
              {wrData.roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fmH1">{WAR_ROOM_COPY.formations.hero1Label}</label>
            <input
              id="fmH1"
              type="text"
              value={h1}
              onChange={(e) => setH1(e.target.value)}
              placeholder="Hero name + stars"
            />
          </div>
          <div>
            <label htmlFor="fmH2">{WAR_ROOM_COPY.formations.hero2Label}</label>
            <input
              id="fmH2"
              type="text"
              value={h2}
              onChange={(e) => setH2(e.target.value)}
              placeholder="Hero name + stars"
            />
          </div>
          <div>
            <label htmlFor="fmH3">{WAR_ROOM_COPY.formations.hero3Label}</label>
            <input
              id="fmH3"
              type="text"
              value={h3}
              onChange={(e) => setH3(e.target.value)}
              placeholder="Hero name + stars"
            />
          </div>
        </div>

        <div className="wr-grid" style={{ marginTop: 12 }}>
          <div>
            <label htmlFor="fmSh">Shield % ({sh}%)</label>
            <input
              id="fmSh"
              type="range"
              min={0}
              max={100}
              value={sh}
              onChange={(e) => setSh(Number(e.target.value))}
            />
          </div>
          <div>
            <label htmlFor="fmBo">Bomber % ({bo}%)</label>
            <input
              id="fmBo"
              type="range"
              min={0}
              max={100}
              value={bo}
              onChange={(e) => setBo(Number(e.target.value))}
            />
          </div>
          <div>
            <label htmlFor="fmSt">Shooter % ({st}%)</label>
            <input
              id="fmSt"
              type="range"
              min={0}
              max={100}
              value={st}
              onChange={(e) => setSt(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="wr-ratio-bar">
          <div className="r-sh" style={{ width: `${ratio.ps}%` }} />
          <div className="r-bo" style={{ width: `${ratio.pb}%` }} />
          <div className="r-st" style={{ width: `${ratio.pt}%` }} />
        </div>
        <div className="wr-ratio-leg">
          <span>
            <i className="dot" style={{ background: "var(--cyan)" }} />
            Shield: <b>{ratio.ps}%</b>
          </span>
          <span>
            <i className="dot" style={{ background: "var(--acc)" }} />
            Bomber: <b>{ratio.pb}%</b>
          </span>
          <span>
            <i className="dot" style={{ background: "var(--ok)" }} />
            Shooter: <b>{ratio.pt}%</b>
          </span>
          <span className="wr-note">{ratio.label}</span>
        </div>

        <div style={{ marginTop: 10 }}>
          <label htmlFor="fmNotes">{WAR_ROOM_COPY.formations.notesLabel}</label>
          <textarea
            id="fmNotes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={WAR_ROOM_COPY.formations.notesPlaceholder}
          />
        </div>

        <div className="wr-row" style={{ marginTop: 12 }}>
          <button className="wr-btn" type="button" onClick={handleSave}>
            {editId ? WAR_ROOM_COPY.formations.updateBtn : WAR_ROOM_COPY.formations.saveBtn}
          </button>
          <button className="wr-btn alt sm" type="button" onClick={resetForm}>
            {WAR_ROOM_COPY.formations.resetBtn}
          </button>
        </div>
      </div>

      <div className="wr-card">
        <div className="wr-row-between" style={{ marginBottom: 10 }}>
          <h2>{WAR_ROOM_COPY.formations.savedHeading}</h2>
          <div className="wr-row">
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              style={{ width: "auto" }}
            >
              <option value="all">{WAR_ROOM_COPY.formations.filterAll}</option>
              {wrData.roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={WAR_ROOM_COPY.formations.searchPlaceholder}
              style={{ width: 190 }}
            />
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="wr-empty">{WAR_ROOM_COPY.formations.empty}</div>
        ) : (
          <div className="wr-grid-2">
            {visible.map((f) => (
              <div key={f.id} className="wr-card" style={{ margin: 0, background: "var(--panel2)" }}>
                <div className="wr-row-between">
                  <h3>{f.name}</h3>
                  <span className="wr-badge info">{f.role}</span>
                </div>
                <div className="wr-note" style={{ marginBottom: 8 }}>
                  {[f.h1, f.h2, f.h3].filter(Boolean).join(" · ") || "Custom hero slots"}
                </div>
                <div className="wr-ratio-bar">
                  <div className="r-sh" style={{ width: `${f.sh}%` }} />
                  <div className="r-bo" style={{ width: `${f.bo}%` }} />
                  <div className="r-st" style={{ width: `${f.st}%` }} />
                </div>
                <div className="wr-ratio-leg" style={{ marginBottom: 8 }}>
                  <span>Shield {f.sh}%</span>
                  <span>Bomber {f.bo}%</span>
                  <span>Shooter {f.st}%</span>
                </div>
                {f.notes && (
                  <p className="wr-note" style={{ margin: "0 0 10px" }}>
                    {f.notes}
                  </p>
                )}
                <div className="wr-row">
                  <button
                    className="wr-btn alt sm"
                    type="button"
                    onClick={async () => {
                      const txt = `[${f.role}] ${f.name} | Heroes: ${
                        [f.h1, f.h2, f.h3].filter(Boolean).join(", ") || "TBD"
                      } | Ratio: ${f.sh}/${f.bo}/${f.st} (Shield/Bomber/Shooter)${
                        f.notes ? ` | ${f.notes}` : ""
                      }`;
                      try {
                        await navigator.clipboard.writeText(txt);
                        onToast("Formation copied!");
                      } catch {
                        onToast(WAR_ROOM_COPY.toasts.copyUnavailable);
                      }
                    }}
                  >
                    {WAR_ROOM_COPY.formations.copyBtn}
                  </button>
                  <button
                    className="wr-btn alt sm"
                    type="button"
                    onClick={() => {
                      setEditId(f.id);
                      setName(f.name);
                      setRole(f.role);
                      setH1(f.h1);
                      setH2(f.h2);
                      setH3(f.h3);
                      setSh(f.sh);
                      setBo(f.bo);
                      setSt(f.st);
                      setNotes(f.notes);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    {WAR_ROOM_COPY.formations.editBtn}
                  </button>
                  {confirmDelId === f.id ? (
                    <>
                      <button
                        className="wr-btn danger sm"
                        type="button"
                        onClick={() => {
                          setConfirmDelId(null);
                          onChange(formations.filter((x) => x.id !== f.id));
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
                    </>
                  ) : (
                    <button
                      className="wr-btn danger sm"
                      type="button"
                      onClick={() => setConfirmDelId(f.id)}
                    >
                      {WAR_ROOM_COPY.formations.delBtn}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
