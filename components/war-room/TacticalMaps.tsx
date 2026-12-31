"use client";

import { useEffect, useRef, useState } from "react";
import { WAR_ROOM_COPY } from "@/content/copy";
import supremePrisonData from "@/data/war-room/supreme-prison.json";
import crystalClashData from "@/data/war-room/crystal-clash.json";
import sandseaRoutesData from "@/data/war-room/sandsea-routes.json";
import {
  formatCrystalCopyText,
  formatPrisonCopyText,
  formatRoutesCopyText,
  spAllRules
} from "@/lib/war-room/calc";
import { encodePlanHash } from "@/lib/war-room/share";
import type {
  CrystalNodeDef,
  CrystalSquadDef,
  MapsState,
  MapSubTab,
  RouteNodeDef
} from "@/lib/war-room/types";

const CC_SQ = crystalClashData.squads as CrystalSquadDef[];
const CC_RESERVES = crystalClashData.reserves as CrystalSquadDef;
const CC_SQMAP = Object.fromEntries(CC_SQ.map((s) => [s.id, s]));
const CC_NODES = crystalClashData.nodes as CrystalNodeDef[];
const SR_NODES = sandseaRoutesData.nodes as RouteNodeDef[];
const SR_NMAP = Object.fromEntries(SR_NODES.map((n) => [n.id, n]));
const SR_EDGES = sandseaRoutesData.edges as Array<[string, string]>;
const SQ_COLS = sandseaRoutesData.squadColors;
const SQ_IDS = sandseaRoutesData.squadIds;
const SP_TURRETS = supremePrisonData.turrets as Array<[number, number]>;
const DEF_RULES = supremePrisonData.defaultRules;

interface TacticalMapsProps {
  maps: MapsState;
  onChange: (next: MapsState) => void;
  onToast: (msg: string) => void;
}

export function TacticalMaps({ maps, onChange, onToast }: TacticalMapsProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ccInput, setCcInput] = useState("");
  const [confirmClearRoster, setConfirmClearRoster] = useState(false);
  const [confirmClearRoutes, setConfirmClearRoutes] = useState(false);
  const [shareMeta, setShareMeta] = useState<string | null>(null);

  const setSub = (sub: MapSubTab) => onChange({ ...maps, sub });

  // Draw Supreme Prison Split canvas whenever its settings change
  useEffect(() => {
    if (maps.sub !== "prison") return;
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const w = cv.width;
    const h = cv.height;
    const sp = maps.sp;

    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#4f5a33");
    bg.addColorStop(0.5, "#5e643a");
    bg.addColorStop(1, "#3f4a2b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(0,0,0,.14)";
    ctx.lineWidth = 1;
    for (let i = -h; i < w + h; i += 42) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h * 0.9, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i, h);
      ctx.lineTo(i + h * 0.9, 0);
      ctx.stroke();
    }

    const cx = w / 2;
    const cy = h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, -255);
    ctx.lineTo(355, 0);
    ctx.lineTo(0, 255);
    ctx.lineTo(-355, 0);
    ctx.closePath();
    ctx.fillStyle = "#43474d";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = sp.noAtk ? "rgba(255,90,90,.55)" : "#2d3138";
    ctx.stroke();

    if (sp.noAtk) {
      const dome = ctx.createRadialGradient(0, 0, 40, 0, 0, 175);
      dome.addColorStop(0, "rgba(229,57,53,.16)");
      dome.addColorStop(0.8, "rgba(229,57,53,.28)");
      dome.addColorStop(1, "rgba(229,57,53,.55)");
      ctx.beginPath();
      ctx.ellipse(0, 0, 176, 142, 0, 0, Math.PI * 2);
      ctx.fillStyle = dome;
      ctx.fill();
      ctx.strokeStyle = "#ff5252";
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    for (const [tx, ty] of SP_TURRETS) {
      if (sp.noAtk) {
        ctx.beginPath();
        ctx.ellipse(tx, ty, 44, 35, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(229,57,53,.22)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,82,82,.7)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = "#1f242c";
      ctx.strokeStyle = "#a8b0bd";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 22);
      ctx.lineTo(tx + 24, ty);
      ctx.lineTo(tx, ty + 22);
      ctx.lineTo(tx - 24, ty);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#e53935";
      ctx.fillRect(tx - 8, ty - 14, 16, 18);
      ctx.fillStyle = "#ffd43b";
      ctx.beginPath();
      ctx.arc(tx, ty - 15, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "#1c2028";
    ctx.strokeStyle = "#d6dbe3";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.lineTo(106, 0);
    ctx.lineTo(0, 82);
    ctx.lineTo(-106, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#2a303c";
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.lineTo(68, 0);
    ctx.lineTo(0, 54);
    ctx.lineTo(-68, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ff6b6b";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#d32f2f";
    ctx.fillRect(-16, -44, 32, 56);
    ctx.fillStyle = "#f3c46b";
    ctx.beginPath();
    ctx.moveTo(0, -66);
    ctx.lineTo(12, -46);
    ctx.lineTo(-12, -46);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(8,10,14,.86)";
    ctx.fillRect(-62, 8, 124, 22);
    ctx.fillStyle = "#f6f0e4";
    ctx.font = '700 12px "IBM Plex Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("SUPREME PRISON", 0, 23);
    ctx.restore();

    ctx.save();
    ctx.setLineDash([16, 10]);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = "#ffffff";
    ctx.shadowColor = "rgba(0,0,0,.85)";
    ctx.shadowBlur = 6;
    ctx.beginPath();
    if (sp.axis === "h") {
      ctx.moveTo(22, cy);
      ctx.lineTo(w - 22, cy);
    } else {
      ctx.moveTo(cx, 22);
      ctx.lineTo(cx, h - 22);
    }
    ctx.stroke();
    ctx.restore();

    const ours = "S" + (sp.ours || "248");
    const them = "S" + (sp.them || "280");
    const tA = sp.side === "a" ? ours : them;
    const tB = sp.side === "a" ? them : ours;
    const drawSrv = (txt: string, x: number, y: number, col: string) => {
      ctx.save();
      ctx.font = '900 54px "Big Shoulders Display", "Arial Narrow", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 8;
      ctx.strokeStyle = "rgba(0,0,0,.9)";
      ctx.strokeText(txt, x, y);
      ctx.fillStyle = col;
      ctx.fillText(txt, x, y);
      ctx.restore();
    };
    if (sp.axis === "h") {
      drawSrv(tA, cx - 140, cy - 125, sp.side === "a" ? "#f3c46b" : "#f6f0e4");
      drawSrv(tB, cx + 140, cy + 125, sp.side === "b" ? "#f3c46b" : "#f6f0e4");
    } else {
      drawSrv(tA, cx - 175, cy - 110, sp.side === "a" ? "#f3c46b" : "#f6f0e4");
      drawSrv(tB, cx + 175, cy + 110, sp.side === "b" ? "#f3c46b" : "#f6f0e4");
    }

    ctx.save();
    ctx.textAlign = "left";
    ctx.font = '900 32px "Big Shoulders Display", sans-serif';
    ctx.strokeStyle = "rgba(0,0,0,.85)";
    ctx.lineWidth = 5;
    ctx.strokeText("SUPREME PRISON", 24, 42);
    ctx.fillStyle = "#f3c46b";
    ctx.fillText("SUPREME PRISON", 24, 42);
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillStyle = "#d8d2c7";
    ctx.fillText(`${ours} VS ${them} · ${sp.noAtk ? "NO-ATTACK ZONE ON" : "OPEN FIGHT"}`, 24, 62);
    ctx.restore();
  }, [maps.sub, maps.sp]);

  const copyText = async (txt: string, okMsg: string) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("unavailable");
      await navigator.clipboard.writeText(txt);
      onToast(okMsg);
    } catch {
      onToast(WAR_ROOM_COPY.toasts.copyUnavailable);
    }
  };

  const handleCopyActivePlan = () => {
    if (maps.sub === "prison") {
      void copyText(formatPrisonCopyText(maps.sp), WAR_ROOM_COPY.toasts.planCopied);
    } else if (maps.sub === "crystal") {
      void copyText(
        formatCrystalCopyText(maps.cc, [...CC_SQ, CC_RESERVES], CC_NODES),
        WAR_ROOM_COPY.toasts.planCopied
      );
    } else {
      void copyText(formatRoutesCopyText(maps.sr), WAR_ROOM_COPY.toasts.planCopied);
    }
  };

  const handleShareLink = async () => {
    const res = await encodePlanHash(maps);
    if (!res.ok) {
      onToast(WAR_ROOM_COPY.toasts.shareTooLong(res.length));
      setShareMeta(`${res.length} chars (over 2,000 limit)`);
      return;
    }
    const base = window.location.href.split("#")[0];
    const url = `${base}${res.hash}`;
    window.history.replaceState(null, "", res.hash);
    setShareMeta(`${res.length} / 2,000 chars${res.compressed ? " (compressed)" : ""}`);
    void copyText(url, WAR_ROOM_COPY.toasts.shareCopied);
  };

  const handleExportPng = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    const a = document.createElement("a");
    a.download = `s${maps.sp.ours || "248"}-vs-s${maps.sp.them || "280"}-supreme-prison.png`;
    a.href = cv.toDataURL("image/png");
    a.click();
    onToast(WAR_ROOM_COPY.toasts.pngExported);
  };

  // Crystal Clash helpers
  const cc = maps.cc;
  const assignedAll = new Set(Object.values(cc.squads).flat());
  const unassigned = (cc.players || []).filter((p) => !assignedAll.has(p));
  const activeSqMeta = CC_SQMAP[cc.active] || CC_SQ[0];

  const handleAddCcPlayers = () => {
    const raw = ccInput.trim();
    if (!raw) return;
    const names = raw
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const existing = new Set(cc.players);
    const nextPlayers = [...cc.players];
    names.forEach((n) => {
      if (!existing.has(n)) {
        nextPlayers.push(n);
        existing.add(n);
      }
    });
    setCcInput("");
    onChange({ ...maps, cc: { ...cc, players: nextPlayers } });
    onToast(WAR_ROOM_COPY.toasts.addedPlayers(names.length));
  };

  const handleAutoFill = () => {
    if (!unassigned.length) {
      onToast(WAR_ROOM_COPY.toasts.noUnassigned);
      return;
    }
    const order = ["1", "2", "3", "4", "E"];
    const nextSquads: Record<string, string[]> = { ...cc.squads };
    order.forEach((k) => {
      nextSquads[k] = [...(nextSquads[k] || [])];
    });
    unassigned.forEach((p, i) => {
      const sid = order[i % order.length];
      nextSquads[sid].push(p);
    });
    onChange({ ...maps, cc: { ...cc, squads: nextSquads } });
    onToast(WAR_ROOM_COPY.toasts.autoFilled(unassigned.length));
  };

  const handleToggleCcNode = (nid: string) => {
    const node = CC_NODES.find((x) => x.id === nid);
    if (node?.lock && cc.phase === "early") {
      onToast(WAR_ROOM_COPY.toasts.centerLocked);
      return;
    }
    const current = cc.assign[nid] || [];
    const nextArr = current.includes(cc.active)
      ? current.filter((x) => x !== cc.active)
      : [...current, cc.active];
    onChange({ ...maps, cc: { ...cc, assign: { ...cc.assign, [nid]: nextArr } } });
  };

  // Sandsea Routes helpers
  const sr = maps.sr;
  const activeRouteIdx = sr.active >= sr.squads.length ? 0 : sr.active;
  const activeRouteSq = sr.squads[activeRouteIdx];

  const handleToggleRouteNode = (nid: string) => {
    if (!activeRouteSq) return;
    if (activeRouteSq.nodes[activeRouteSq.nodes.length - 1] === nid) return;
    const nextSquads = sr.squads.map((sq, i) =>
      i === activeRouteIdx ? { ...sq, nodes: [...sq.nodes, nid] } : sq
    );
    onChange({ ...maps, sr: { ...sr, squads: nextSquads } });
  };

  const leftIsUs = cc.side === "left";

  return (
    <section>
      <div className="wr-sharebar">
        <div className="wr-mp-subtabs" role="tablist" aria-label="Tactical maps">
          <button
            className={`wr-mp-tab ${maps.sub === "prison" ? "active" : ""}`}
            type="button"
            role="tab"
            aria-selected={maps.sub === "prison"}
            onClick={() => setSub("prison")}
          >
            {WAR_ROOM_COPY.maps.subtabs.prison}
          </button>
          <button
            className={`wr-mp-tab ${maps.sub === "crystal" ? "active" : ""}`}
            type="button"
            role="tab"
            aria-selected={maps.sub === "crystal"}
            onClick={() => setSub("crystal")}
          >
            {WAR_ROOM_COPY.maps.subtabs.crystal}
          </button>
          <button
            className={`wr-mp-tab ${maps.sub === "routes" ? "active" : ""}`}
            type="button"
            role="tab"
            aria-selected={maps.sub === "routes"}
            onClick={() => setSub("routes")}
          >
            {WAR_ROOM_COPY.maps.subtabs.routes}
          </button>
        </div>

        <div className="wr-row">
          <button className="wr-btn alt sm" type="button" onClick={handleCopyActivePlan}>
            {WAR_ROOM_COPY.maps.copyPlanBtn}
          </button>
          <button className="wr-btn sm" type="button" onClick={() => void handleShareLink()}>
            {WAR_ROOM_COPY.maps.shareLinkBtn}
          </button>
          {shareMeta ? <span className="wr-note mono">{shareMeta}</span> : null}
        </div>
      </div>

      <p className="wr-note wr-pinch-hint">{WAR_ROOM_COPY.maps.pinchHint}</p>

      {/* Supreme Prison Split */}
      {maps.sub === "prison" && (
        <div>
          <div className="wr-mp-grid">
            <div className="wr-map-zoom wr-sp-canvas-wrap">
              <canvas ref={canvasRef} width={860} height={560} />
            </div>

            <div className="wr-mp-panel">
              <div>
                <span className="wr-mp-lbl">{WAR_ROOM_COPY.maps.prison.orientationLabel}</span>
                <div className="wr-mp-seg">
                  <button
                    type="button"
                    className={`wr-mp-btn ${maps.sp.axis === "v" ? "active" : ""}`}
                    onClick={() => onChange({ ...maps, sp: { ...maps.sp, axis: "v" } })}
                  >
                    {WAR_ROOM_COPY.maps.prison.axisVertical}
                  </button>
                  <button
                    type="button"
                    className={`wr-mp-btn ${maps.sp.axis === "h" ? "active" : ""}`}
                    onClick={() => onChange({ ...maps, sp: { ...maps.sp, axis: "h" } })}
                  >
                    {WAR_ROOM_COPY.maps.prison.axisHorizontal}
                  </button>
                </div>
              </div>

              <div>
                <span className="wr-mp-lbl">{WAR_ROOM_COPY.maps.prison.sideLabel}</span>
                <div className="wr-mp-seg">
                  <button
                    type="button"
                    className={`wr-mp-btn ${maps.sp.side === "a" ? "active" : ""}`}
                    onClick={() => onChange({ ...maps, sp: { ...maps.sp, side: "a" } })}
                  >
                    {maps.sp.axis === "h" ? "Top" : "Left"}
                  </button>
                  <button
                    type="button"
                    className={`wr-mp-btn ${maps.sp.side === "b" ? "active" : ""}`}
                    onClick={() => onChange({ ...maps, sp: { ...maps.sp, side: "b" } })}
                  >
                    {maps.sp.axis === "h" ? "Bottom" : "Right"}
                  </button>
                </div>
              </div>

              <div className="wr-mp-seg">
                <div>
                  <label className="wr-mp-lbl" htmlFor="spOurs">
                    {WAR_ROOM_COPY.maps.prison.oursLabel}
                  </label>
                  <input
                    id="spOurs"
                    type="text"
                    value={maps.sp.ours}
                    onChange={(e) =>
                      onChange({
                        ...maps,
                        sp: {
                          ...maps.sp,
                          ours: e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 6)
                        }
                      })
                    }
                  />
                </div>
                <div>
                  <label className="wr-mp-lbl" htmlFor="spThem">
                    {WAR_ROOM_COPY.maps.prison.themLabel}
                  </label>
                  <input
                    id="spThem"
                    type="text"
                    value={maps.sp.them}
                    onChange={(e) =>
                      onChange({
                        ...maps,
                        sp: {
                          ...maps.sp,
                          them: e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 6)
                        }
                      })
                    }
                  />
                </div>
              </div>

              <div>
                <span className="wr-mp-lbl">{WAR_ROOM_COPY.maps.prison.noAtkLabel}</span>
                <div className="wr-mp-seg">
                  <button
                    type="button"
                    className={`wr-mp-btn ${maps.sp.noAtk ? "active" : ""}`}
                    onClick={() => onChange({ ...maps, sp: { ...maps.sp, noAtk: true } })}
                  >
                    {WAR_ROOM_COPY.maps.prison.on}
                  </button>
                  <button
                    type="button"
                    className={`wr-mp-btn ${!maps.sp.noAtk ? "active" : ""}`}
                    onClick={() => onChange({ ...maps, sp: { ...maps.sp, noAtk: false } })}
                  >
                    {WAR_ROOM_COPY.maps.prison.off}
                  </button>
                </div>
              </div>

              <div>
                <span className="wr-mp-lbl">{WAR_ROOM_COPY.maps.prison.rulesLabel}</span>
                {maps.sp.rules.map((r, i) => (
                  <div className="wr-mp-rule" key={i}>
                    <span className="rn">{i + 2}</span>
                    <textarea
                      value={r}
                      onChange={(e) => {
                        const next = [...maps.sp.rules];
                        next[i] = e.target.value;
                        onChange({ ...maps, sp: { ...maps.sp, rules: next } });
                      }}
                    />
                    <button
                      type="button"
                      aria-label={`Remove rule ${i + 2}`}
                      onClick={() => {
                        const next = maps.sp.rules.filter((_, idx) => idx !== i);
                        onChange({ ...maps, sp: { ...maps.sp, rules: next } });
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
                <div className="wr-row" style={{ marginTop: 6 }}>
                  <button
                    className="wr-btn alt sm"
                    type="button"
                    onClick={() =>
                      onChange({
                        ...maps,
                        sp: { ...maps.sp, rules: [...maps.sp.rules, "New agreement rule..."] }
                      })
                    }
                  >
                    {WAR_ROOM_COPY.maps.prison.addRuleBtn}
                  </button>
                  <button
                    className="wr-btn alt sm"
                    type="button"
                    onClick={() =>
                      onChange({ ...maps, sp: { ...maps.sp, rules: [...DEF_RULES] } })
                    }
                  >
                    {WAR_ROOM_COPY.maps.prison.resetBtn}
                  </button>
                </div>
              </div>

              <div className="wr-row" style={{ marginTop: 4 }}>
                <button
                  className="wr-btn"
                  type="button"
                  style={{ flex: 1 }}
                  onClick={() =>
                    void copyText(formatPrisonCopyText(maps.sp), WAR_ROOM_COPY.toasts.rulesCopied)
                  }
                >
                  {WAR_ROOM_COPY.maps.prison.copyRulesBtn}
                </button>
                <button
                  className="wr-btn alt"
                  type="button"
                  style={{ flex: 1 }}
                  onClick={handleExportPng}
                >
                  {WAR_ROOM_COPY.maps.prison.exportPngBtn}
                </button>
              </div>
            </div>
          </div>

          <div className="wr-card" style={{ marginTop: 14 }}>
            <div className="wr-preview-hdr">
              {WAR_ROOM_COPY.maps.prison.previewPrefix} · S{maps.sp.ours || "248"} vs S
              {maps.sp.them || "280"}
            </div>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: "0.9rem", lineHeight: 1.6 }}>
              {spAllRules(maps.sp).map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* Crystal Clash */}
      {maps.sub === "crystal" && (
        <div>
          <div className="wr-cc-topstrip">
            <div className="wr-row">
              <button
                type="button"
                className={`wr-mp-btn ${cc.legion === "1" ? "active" : ""}`}
                onClick={() => onChange({ ...maps, cc: { ...cc, legion: "1" } })}
              >
                {WAR_ROOM_COPY.maps.crystal.legion1}
              </button>
              <button
                type="button"
                className={`wr-mp-btn ${cc.legion === "2" ? "active" : ""}`}
                onClick={() => onChange({ ...maps, cc: { ...cc, legion: "2" } })}
              >
                {WAR_ROOM_COPY.maps.crystal.legion2}
              </button>
              <button
                type="button"
                className={`wr-mp-btn ${cc.side === "left" ? "active" : ""}`}
                onClick={() => onChange({ ...maps, cc: { ...cc, side: "left" } })}
              >
                {WAR_ROOM_COPY.maps.crystal.leftBase}
              </button>
              <button
                type="button"
                className={`wr-mp-btn ${cc.side === "right" ? "active" : ""}`}
                onClick={() => onChange({ ...maps, cc: { ...cc, side: "right" } })}
              >
                {WAR_ROOM_COPY.maps.crystal.rightBase}
              </button>
              <button
                type="button"
                className={`wr-mp-btn ${cc.phase === "early" ? "active" : ""}`}
                onClick={() => onChange({ ...maps, cc: { ...cc, phase: "early" } })}
              >
                {WAR_ROOM_COPY.maps.crystal.earlyPhase}
              </button>
              <button
                type="button"
                className={`wr-mp-btn ${cc.phase === "late" ? "active" : ""}`}
                onClick={() => onChange({ ...maps, cc: { ...cc, phase: "late" } })}
              >
                {WAR_ROOM_COPY.maps.crystal.latePhase}
              </button>
            </div>
            <button
              className="wr-btn alt sm"
              type="button"
              onClick={() => {
                onChange({ ...maps, cc: { ...cc, assign: {} } });
                onToast(WAR_ROOM_COPY.toasts.marksCleared);
              }}
            >
              {WAR_ROOM_COPY.maps.crystal.clearMarksBtn}
            </button>
          </div>

          <div className="wr-cc-sqbar">
            {CC_SQ.map((s) => {
              const cnt = (cc.squads[s.id] || []).length;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`wr-cc-sqbtn ${cc.active === s.id ? "active" : ""}`}
                  style={{ ["--sc" as string]: s.col }}
                  onClick={() => onChange({ ...maps, cc: { ...cc, active: s.id } })}
                >
                  <span className="wr-cc-sqnum">{s.id}</span>
                  <span>
                    <strong>{s.name}</strong>
                    <small>{cnt ? `${cnt} player${cnt === 1 ? "" : "s"}` : s.sub}</small>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="wr-map-zoom wr-cc-arena">
            <svg viewBox="0 0 920 500" role="img" aria-label="Crystal Clash diamond map">
              <polygon
                points="460,34 780,250 460,466 140,250"
                fill="#5b5954"
                fillOpacity=".35"
                stroke="#c7ccd6"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              <line x1="128" y1="250" x2="140" y2="250" stroke="#74c0fc" strokeWidth="2" strokeDasharray="3 3" />
              <line x1="780" y1="250" x2="792" y2="250" stroke="#ff8787" strokeWidth="2" strokeDasharray="3 3" />

              {[
                { x: 16, isUs: leftIsUs },
                { x: 792, isUs: !leftIsUs }
              ].map((bp) => (
                <g key={bp.x}>
                  <rect
                    x={bp.x}
                    y="170"
                    width="112"
                    height="160"
                    rx="12"
                    fill={bp.isUs ? "rgba(32,78,130,.38)" : "rgba(130,32,42,.38)"}
                    stroke={bp.isUs ? "#4dabf7" : "#ff6b6b"}
                    strokeWidth="2"
                  />
                  <text x={bp.x + 56} y="222" textAnchor="middle" fontSize="30">
                    {bp.isUs ? "🛡" : "⚔"}
                  </text>
                  <text
                    x={bp.x + 56}
                    y="255"
                    textAnchor="middle"
                    fontFamily="Big Shoulders Display, sans-serif"
                    fontSize="20"
                    fontWeight="900"
                    fill={bp.isUs ? "#74c0fc" : "#ff8787"}
                  >
                    {bp.isUs ? "OUR BASE" : "ENEMY BASE"}
                  </text>
                  <text x={bp.x + 56} y="274" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="#c9d0dc">
                    prisons here
                  </text>
                  <text x={bp.x + 56} y="286" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="#c9d0dc">
                    safe zone
                  </text>
                </g>
              ))}

              <text x="16" y="28" fill="#f3c46b" fontFamily="Big Shoulders Display, sans-serif" fontSize="24" fontWeight="900">
                CRYSTAL CLASH · LEGION {cc.legion}
              </text>
              <text x="16" y="45" fill="#9fb0c8" fontFamily="JetBrains Mono, monospace" fontSize="10">
                ASSIGNING {activeSqMeta.name.toUpperCase()} ·{" "}
                {cc.phase === "early" ? "CENTER UNLOCKS AT 45:00" : "ALL OBJECTIVES UNLOCKED"}
              </text>

              {CC_NODES.map((n) => {
                const locked = n.lock && cc.phase === "early";
                const assigned = cc.assign[n.id] || [];
                const hasActive = assigned.includes(cc.active);
                return (
                  <g
                    key={n.id}
                    className="wr-cc-node"
                    style={{ opacity: locked ? 0.72 : 1, cursor: locked ? "not-allowed" : "pointer" }}
                    onClick={() => handleToggleCcNode(n.id)}
                  >
                    {hasActive && (
                      <ellipse
                        cx={n.x}
                        cy={n.y}
                        rx="42"
                        ry="34"
                        fill="none"
                        stroke={activeSqMeta.col}
                        strokeWidth="2.5"
                        strokeDasharray="8 6"
                      />
                    )}
                    <circle
                      className="cc-ring"
                      cx={n.x}
                      cy={n.y}
                      r={n.lock ? 27 : 25}
                      fill={locked ? "#221c14" : "#1b222c"}
                      stroke={locked ? "#f3c46b" : "#8391a8"}
                      strokeWidth="2"
                    />
                    <text x={n.x} y={n.y + 6} textAnchor="middle" fontSize="18">
                      {locked ? "🔒" : n.ico}
                    </text>
                    {locked && (
                      <g>
                        <rect x={n.x - 22} y={n.y + 12} width="44" height="14" rx="3" fill="#14110b" stroke="#f3c46b" />
                        <text
                          x={n.x}
                          y={n.y + 22.5}
                          textAnchor="middle"
                          fontFamily="JetBrains Mono, monospace"
                          fontSize="9"
                          fontWeight="800"
                          fill="#f3c46b"
                        >
                          45:00
                        </text>
                      </g>
                    )}
                    <text
                      x={n.x}
                      y={n.y + (locked ? 38 : 45)}
                      textAnchor="middle"
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="9.5"
                      fontWeight="800"
                      fill="#f2eee6"
                      stroke="#090b10"
                      strokeWidth="3"
                      paintOrder="stroke"
                    >
                      {n.short}
                    </text>
                    {!locked &&
                      assigned.map((sid, i) => {
                        const sq = CC_SQMAP[sid] || { col: "#f3c46b" };
                        const px = n.x - (assigned.length - 1) * 11 + i * 22;
                        return (
                          <g key={sid}>
                            <circle cx={px} cy={n.y + 28} r="9.5" fill={sq.col} stroke="#090b10" strokeWidth="1.8" />
                            <text
                              x={px}
                              y={n.y + 31.5}
                              textAnchor="middle"
                              fontFamily="JetBrains Mono, monospace"
                              fontSize="9.5"
                              fontWeight="900"
                              fill="#090b10"
                            >
                              {sid}
                            </text>
                          </g>
                        );
                      })}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="wr-cc-roster">
            <div className="wr-row-between" style={{ marginBottom: 8 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "1.3rem" }}>
                  {WAR_ROOM_COPY.maps.crystal.rosterHeading}
                </h2>
                <div className="wr-note">
                  Legion {cc.legion}: {assignedAll.size} assigned · {unassigned.length} unassigned ·
                  tap a name to send to {activeSqMeta.name}
                </div>
              </div>
              <div className="wr-row">
                <button className="wr-btn sm" type="button" onClick={handleAutoFill}>
                  {WAR_ROOM_COPY.maps.crystal.autoFillBtn}
                </button>
                {confirmClearRoster ? (
                  <>
                    <button
                      className="wr-btn danger sm"
                      type="button"
                      onClick={() => {
                        setConfirmClearRoster(false);
                        onChange({
                          ...maps,
                          cc: {
                            ...cc,
                            players: [],
                            squads: { "1": [], "2": [], "3": [], "4": [], E: [], R: [] }
                          }
                        });
                      }}
                    >
                      Confirm Clear
                    </button>
                    <button
                      className="wr-btn alt sm"
                      type="button"
                      onClick={() => setConfirmClearRoster(false)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    className="wr-btn alt sm"
                    type="button"
                    onClick={() => setConfirmClearRoster(true)}
                  >
                    {WAR_ROOM_COPY.maps.crystal.clearRosterBtn}
                  </button>
                )}
              </div>
            </div>

            <div className="wr-row" style={{ marginBottom: 8 }}>
              <input
                type="text"
                value={ccInput}
                onChange={(e) => setCcInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddCcPlayers();
                }}
                placeholder={WAR_ROOM_COPY.maps.crystal.addPlayersPlaceholder}
                style={{ flex: 1, minWidth: 200 }}
              />
              <button className="wr-btn alt sm" type="button" onClick={handleAddCcPlayers}>
                {WAR_ROOM_COPY.maps.crystal.addPlayersBtn}
              </button>
            </div>

            {unassigned.length > 0 && (
              <div style={{ marginBottom: 10 }}>
                <span className="wr-mp-lbl">
                  {WAR_ROOM_COPY.maps.crystal.unassignedLabel} → {activeSqMeta.name}
                </span>
                <div className="wr-cc-pool">
                  {unassigned.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...maps,
                          cc: {
                            ...cc,
                            squads: {
                              ...cc.squads,
                              [cc.active]: [...(cc.squads[cc.active] || []), p]
                            }
                          }
                        })
                      }
                    >
                      + {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="wr-cc-rgrid">
              {[...CC_SQ, CC_RESERVES].map((s) => {
                const plist = cc.squads[s.id] || [];
                const objs = CC_NODES.filter((n) => (cc.assign[n.id] || []).includes(s.id)).map(
                  (n) => n.short
                );
                return (
                  <div key={s.id} className="wr-cc-rcard" style={{ ["--sc" as string]: s.col }}>
                    <div className="wr-cc-rcard-h">
                      <strong>
                        {s.id} · {s.name}
                      </strong>
                      <span>{plist.length}</span>
                    </div>
                    {objs.length > 0 && <small className="objs">→ {objs.join(", ")}</small>}
                    <div>
                      {plist.length > 0 ? (
                        plist.map((p) => (
                          <span key={p} className="wr-cc-pchip">
                            {p}
                            <button
                              type="button"
                              aria-label={`Remove ${p}`}
                              onClick={() =>
                                onChange({
                                  ...maps,
                                  cc: {
                                    ...cc,
                                    squads: {
                                      ...cc.squads,
                                      [s.id]: (cc.squads[s.id] || []).filter((x) => x !== p)
                                    }
                                  }
                                })
                              }
                            >
                              ×
                            </button>
                          </span>
                        ))
                      ) : (
                        <span className="wr-note" style={{ fontSize: "0.75rem" }}>
                          {WAR_ROOM_COPY.maps.crystal.emptySlot}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Sandsea Route Planner */}
      {maps.sub === "routes" && (
        <div className="wr-mp-grid">
          <div className="wr-map-zoom wr-sc-map-wrap">
            <svg viewBox="0 0 820 520" role="img" aria-label="Sandsea Conquest tactical route map">
              <defs>
                {SQ_COLS.map((c, i) => (
                  <marker
                    key={c}
                    id={`arr${i}`}
                    markerWidth="8"
                    markerHeight="8"
                    refX="7"
                    refY="4"
                    orient="auto"
                  >
                    <path d="M0,0 L8,4 L0,8 Z" fill={c} />
                  </marker>
                ))}
              </defs>
              <text x="18" y="28" fill="#f3c46b" fontFamily="Big Shoulders Display, sans-serif" fontSize="24" fontWeight="900">
                SANDSEA CONQUEST · SIDE {sr.side}
              </text>
              <text x="18" y="45" fill="#c7b59a" fontFamily="JetBrains Mono, monospace" fontSize="10">
                TAP NODES TO PLOT SQUAD {activeRouteSq ? activeRouteSq.id : "A"}
              </text>

              {SR_EDGES.map(([u, v]) => {
                const a = SR_NMAP[u];
                const b = SR_NMAP[v];
                if (!a || !b) return null;
                return (
                  <line
                    key={`${u}-${v}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="rgba(243,196,107,.24)"
                    strokeWidth="2.5"
                  />
                );
              })}

              {sr.squads.map((sq, si) => {
                const c = sq.color || SQ_COLS[si % SQ_COLS.length];
                const mi = SQ_COLS.indexOf(c) >= 0 ? SQ_COLS.indexOf(c) : 0;
                const off = (si - 1.5) * 3;
                const segments: string[] = [];
                for (let i = 0; i < sq.nodes.length - 1; i++) {
                  const a = SR_NMAP[sq.nodes[i]];
                  const b = SR_NMAP[sq.nodes[i + 1]];
                  if (!a || !b) continue;
                  const mx = (a.x + b.x) / 2 + off;
                  const my = (a.y + b.y) / 2 - off;
                  segments.push(
                    `M${a.x + off},${a.y + off} Q${mx},${my} ${b.x + off},${b.y + off}`
                  );
                }
                return segments.map((d, k) => (
                  <path
                    key={`${sq.id}-${k}`}
                    d={d}
                    fill="none"
                    stroke={c}
                    strokeWidth="4"
                    strokeLinecap="round"
                    opacity=".92"
                    markerEnd={`url(#arr${mi})`}
                  />
                ));
              })}

              {SR_NODES.map((n) => {
                const r =
                  n.t === "cit" ? 26 : n.t === "base" ? 22 : n.t === "lh" ? 19 : n.t === "fort" ? 15 : 12;
                const fill =
                  n.t === "cit"
                    ? "#8b1f24"
                    : n.side === "A"
                      ? "#155e8a"
                      : n.side === "B"
                        ? "#8f2432"
                        : n.side === "C"
                          ? "#966817"
                          : n.t === "lh"
                            ? "#1d6352"
                            : n.t === "fort"
                              ? "#42331f"
                              : "#25211b";
                const stroke =
                  n.t === "cit"
                    ? "#ffd43b"
                    : n.side === "A"
                      ? "#38d9e8"
                      : n.side === "B"
                        ? "#ff6b6b"
                        : n.side === "C"
                          ? "#f3c46b"
                          : n.t === "lh"
                            ? "#51cf66"
                            : "#8f7858";
                const lbl = n.t === "cit" ? "S100" : n.t === "lh" ? "LH" : n.id;
                const badges = sr.squads.filter((s) => s.nodes[s.nodes.length - 1] === n.id);
                const isSelected = activeRouteSq?.nodes.includes(n.id);
                return (
                  <g
                    key={n.id}
                    className="wr-sc-node"
                    onClick={() => handleToggleRouteNode(n.id)}
                  >
                    <circle
                      className="nring"
                      cx={n.x}
                      cy={n.y}
                      r={r}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected ? 3.5 : 2}
                    />
                    <text
                      x={n.x}
                      y={n.y + 4}
                      textAnchor="middle"
                      fontSize={n.t === "cit" ? 12 : 10}
                      fontWeight="800"
                      fill="#f6f0e4"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {lbl}
                    </text>
                    {badges.map((s, bi) => (
                      <g key={s.id}>
                        <circle
                          cx={n.x - 10 + bi * 14}
                          cy={n.y - r - 9}
                          r="8"
                          fill={s.color}
                          stroke="#090b10"
                          strokeWidth="1.5"
                        />
                        <text
                          x={n.x - 10 + bi * 14}
                          y={n.y - r - 5.5}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="900"
                          fill="#090b10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {s.id}
                        </text>
                      </g>
                    ))}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="wr-mp-panel">
            <div>
              <span className="wr-mp-lbl">{WAR_ROOM_COPY.maps.routes.sideLabel}</span>
              <div className="wr-mp-seg3">
                {(["A", "B", "C"] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    className={`wr-mp-btn ${sr.side === side ? "active" : ""}`}
                    onClick={() => onChange({ ...maps, sr: { ...sr, side } })}
                  >
                    {side} · {side === "A" ? "Left" : side === "B" ? "Top" : "Right"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="wr-mp-lbl">{WAR_ROOM_COPY.maps.routes.activeSquadLabel}</span>
              {sr.squads.map((sq, i) => (
                <div
                  key={sq.id}
                  className={`wr-sq-card ${i === activeRouteIdx ? "active" : ""}`}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).tagName === "INPUT") return;
                    onChange({ ...maps, sr: { ...sr, active: i } });
                  }}
                >
                  <div className="wr-sq-top">
                    <span className="wr-sq-badge" style={{ background: sq.color }}>
                      {sq.id}
                    </span>
                    <span className="wr-sq-route">
                      {sq.nodes.length ? sq.nodes.join(" → ") : WAR_ROOM_COPY.maps.routes.emptyRoute}
                    </span>
                  </div>
                  <input
                    className="wr-sq-note"
                    value={sq.note}
                    placeholder="Squad note…"
                    onChange={(e) => {
                      const next = sr.squads.map((s, idx) =>
                        idx === i ? { ...s, note: e.target.value } : s
                      );
                      onChange({ ...maps, sr: { ...sr, squads: next } });
                    }}
                  />
                </div>
              ))}
              <div className="wr-row" style={{ marginTop: 6 }}>
                <button
                  className="wr-btn alt sm"
                  type="button"
                  onClick={() => {
                    if (sr.squads.length >= 6) {
                      onToast(WAR_ROOM_COPY.toasts.maxSquads);
                      return;
                    }
                    const idx = sr.squads.length;
                    onChange({
                      ...maps,
                      sr: {
                        ...sr,
                        active: idx,
                        squads: [
                          ...sr.squads,
                          { id: SQ_IDS[idx], color: SQ_COLS[idx], nodes: [`${sr.side}1`], note: "" }
                        ]
                      }
                    });
                  }}
                >
                  {WAR_ROOM_COPY.maps.routes.addSquadBtn}
                </button>
                <button
                  className="wr-btn alt sm"
                  type="button"
                  onClick={() => {
                    if (!activeRouteSq?.nodes.length) return;
                    const next = sr.squads.map((s, i) =>
                      i === activeRouteIdx ? { ...s, nodes: s.nodes.slice(0, -1) } : s
                    );
                    onChange({ ...maps, sr: { ...sr, squads: next } });
                  }}
                >
                  {WAR_ROOM_COPY.maps.routes.undoBtn}
                </button>
                <button
                  className="wr-btn alt sm"
                  type="button"
                  onClick={() => {
                    const next = sr.squads.map((s, i) =>
                      i === activeRouteIdx ? { ...s, nodes: [] } : s
                    );
                    onChange({ ...maps, sr: { ...sr, squads: next } });
                  }}
                >
                  {WAR_ROOM_COPY.maps.routes.clearSquadBtn}
                </button>
              </div>
            </div>

            <div>
              <label className="wr-mp-lbl" htmlFor="srGlobalNote">
                {WAR_ROOM_COPY.maps.routes.globalNoteLabel}
              </label>
              <textarea
                id="srGlobalNote"
                value={sr.note}
                onChange={(e) => onChange({ ...maps, sr: { ...sr, note: e.target.value } })}
                placeholder={WAR_ROOM_COPY.maps.routes.globalNotePlaceholder}
                style={{ minHeight: 54, fontSize: "0.82rem" }}
              />
            </div>

            <div className="wr-row">
              <button
                className="wr-btn"
                type="button"
                style={{ flex: 1 }}
                onClick={() =>
                  void copyText(formatRoutesCopyText(sr), WAR_ROOM_COPY.toasts.routesCopied)
                }
              >
                {WAR_ROOM_COPY.maps.copyPlanBtn}
              </button>
              <button
                className="wr-btn alt"
                type="button"
                onClick={() => {
                  const s = sr.side;
                  onChange({
                    ...maps,
                    sr: {
                      ...sr,
                      active: 0,
                      squads: [
                        { id: "A", color: SQ_COLS[0], nodes: [`${s}1`, `${s}4`, `${s}7`, "S100"], note: "Main Citadel push" },
                        { id: "B", color: SQ_COLS[1], nodes: [`${s}1`, `${s}2`, `${s}5`, "S100"], note: "Lane 2 support" },
                        { id: "C", color: SQ_COLS[2], nodes: [`${s}1`, `${s}6`, "LH"], note: "Lighthouse rush" },
                        { id: "D", color: SQ_COLS[3], nodes: [`${s}1`, `${s}3`, `${s}8`], note: "Flank defend" }
                      ]
                    }
                  });
                  onToast(WAR_ROOM_COPY.toasts.sampleLoaded);
                }}
              >
                {WAR_ROOM_COPY.maps.routes.sampleBtn}
              </button>
              {confirmClearRoutes ? (
                <>
                  <button
                    className="wr-btn danger sm"
                    type="button"
                    onClick={() => {
                      setConfirmClearRoutes(false);
                      onChange({
                        ...maps,
                        sr: { ...sr, squads: sr.squads.map((s) => ({ ...s, nodes: [] })) }
                      });
                    }}
                  >
                    Confirm
                  </button>
                  <button
                    className="wr-btn alt sm"
                    type="button"
                    onClick={() => setConfirmClearRoutes(false)}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  className="wr-btn danger sm"
                  type="button"
                  onClick={() => setConfirmClearRoutes(true)}
                >
                  {WAR_ROOM_COPY.maps.routes.clearAllBtn}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
