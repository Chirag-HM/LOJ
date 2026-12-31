"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";
import type {
  CustomPlannerLevel,
  PlannerConfig,
  ToolOverride
} from "@/lib/calculators/config-schema";
import type { ToolMeta } from "@/lib/calculators/types";
import { ToolIconView } from "@/components/planner/ToolIcons";

type EditorTab = "tools" | "levels" | "json";

interface PlannerAdminModalProps {
  tools: ToolMeta[];
  initialToolId?: string;
  initialConfig: PlannerConfig;
  defaultDatasets: Record<string, unknown>;
  onPublish: (next: PlannerConfig) => Promise<void>;
  onClose: () => void;
}

const ICON_SIZE = 128;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

async function compressIconToDataUrl(file: File): Promise<{ dataUrl: string; kb: number }> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (PNG, JPG, WebP).");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Image is too large (max 10 MB).");
  }
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read that image."));
      el.src = objUrl;
    });
    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - side) / 2;
    const sy = ((img.naturalHeight || img.height) - side) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = ICON_SIZE;
    canvas.height = ICON_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");
    ctx.drawImage(img, sx, sy, side, side, 0, 0, ICON_SIZE, ICON_SIZE);
    let dataUrl = canvas.toDataURL("image/webp", 0.82);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    }
    const kb = Math.round(((dataUrl.length * 3) / 4) / 1024);
    return { dataUrl, kb };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export function PlannerAdminModal({
  tools,
  initialToolId,
  initialConfig,
  defaultDatasets,
  onPublish,
  onClose
}: PlannerAdminModalProps) {
  const reduced = useReducedMotion();
  const [tab, setTab] = useState<EditorTab>("tools");
  const [selTool, setSelTool] = useState<string>(
    initialToolId && initialToolId !== "home" ? initialToolId : tools[0]?.id || "fort"
  );
  const [toolOverrides, setToolOverrides] = useState<Record<string, ToolOverride>>(() => ({
    ...(initialConfig.toolOverrides || {})
  }));
  const [customLevels, setCustomLevels] = useState<Record<string, CustomPlannerLevel[]>>(() =>
    JSON.parse(JSON.stringify(initialConfig.customLevels || {}))
  );
  const [datasets, setDatasets] = useState<Record<string, unknown>>(() =>
    JSON.parse(JSON.stringify(initialConfig.datasets || {}))
  );
  const [selDataset, setSelDataset] = useState<string>(Object.keys(defaultDatasets)[0] || "forticlad");
  const [jsonDraft, setJsonDraft] = useState<string>(() =>
    JSON.stringify(
      initialConfig.datasets?.[Object.keys(defaultDatasets)[0] || "forticlad"] ??
        defaultDatasets[Object.keys(defaultDatasets)[0] || "forticlad"] ??
        {},
      null,
      2
    )
  );
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoInfo, setPhotoInfo] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const curTool = tools.find((t) => t.id === selTool) || tools[0];
  const curOv = toolOverrides[curTool.id] || {};
  const effectiveIcon = curOv.icon === undefined ? curTool.icon : curOv.icon;

  const setToolPatch = (patch: Partial<ToolOverride>) => {
    setToolOverrides((prev) => ({
      ...prev,
      [curTool.id]: { ...(prev[curTool.id] || {}), ...patch }
    }));
  };

  const handlePhotoFile = async (file: File | null | undefined) => {
    if (!file) return;
    setErr("");
    setPhotoBusy(true);
    setPhotoInfo("");
    try {
      const { dataUrl, kb } = await compressIconToDataUrl(file);
      setToolPatch({ icon: dataUrl });
      setPhotoInfo(`Ready (128×128, ~${kb} KB)`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not process image.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const switchDataset = (key: string) => {
    setErr("");
    setSelDataset(key);
    setJsonDraft(JSON.stringify(datasets[key] ?? defaultDatasets[key] ?? {}, null, 2));
  };

  const applyJsonDraft = () => {
    try {
      const parsed = JSON.parse(jsonDraft) as unknown;
      setDatasets((prev) => ({ ...prev, [selDataset]: parsed }));
      setErr("");
      setPhotoInfo(`Staged ${selDataset}.json update — click Publish to All Players to go live.`);
    } catch {
      setErr(`Invalid JSON syntax in ${selDataset}.`);
    }
  };

  const curLevels = customLevels[selTool] || [];
  const addCustomLevel = () => {
    const next: CustomPlannerLevel = {
      id: `lvl-${Date.now().toString(36)}`,
      label: `New Level ${curLevels.length + 1}`,
      costs: [{ resource: "Resource", amount: 0 }],
      note: ""
    };
    setCustomLevels((prev) => ({ ...prev, [selTool]: [...(prev[selTool] || []), next] }));
  };

  const updateLevel = (idx: number, patch: Partial<CustomPlannerLevel>) => {
    setCustomLevels((prev) => ({
      ...prev,
      [selTool]: (prev[selTool] || []).map((l, i) => (i === idx ? { ...l, ...patch } : l))
    }));
  };

  const removeLevel = (idx: number) => {
    setCustomLevels((prev) => ({
      ...prev,
      [selTool]: (prev[selTool] || []).filter((_, i) => i !== idx)
    }));
  };

  const handlePublishClick = async () => {
    setErr("");
    // If on JSON tab, validate & apply current draft automatically before saving
    let nextDatasets = datasets;
    if (tab === "json") {
      try {
        const parsed = JSON.parse(jsonDraft) as unknown;
        nextDatasets = { ...datasets, [selDataset]: parsed };
        setDatasets(nextDatasets);
      } catch {
        setErr(`Fix invalid JSON in "${selDataset}" before publishing.`);
        return;
      }
    }
    setBusy(true);
    try {
      await onPublish({
        toolOverrides,
        customLevels,
        datasets: nextDatasets
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div
      className="pmodal"
      role="dialog"
      aria-modal="true"
      aria-label="Growth Planner Admin Editor"
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduced ? undefined : { opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="hf-box hr-ed-box"
        initial={reduced ? false : { opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
        transition={{ type: "spring", stiffness: 340, damping: 28 }}
      >
        <div className="hf-sticky-top">
          <div>
            <span className="hf-kicker" style={{ margin: 0 }}>
              ADMIN · LIVE PLANNER EDITOR
            </span>
            <h2 className="hf-name" style={{ fontSize: "clamp(1.5rem, 4vw, 2rem)" }}>
              Edit Tools, Photos &amp; Levels
            </h2>
          </div>
          <button type="button" className="hf-close" aria-label="Close editor" onClick={onClose}>
            ×
          </button>
        </div>

        <p className="hr-ed-note">
          Changes publish straight to your shared database so <strong>all players on every device</strong> see the updated icons, labels, custom levels, and data.
        </p>

        <div className="hr-ed-tabs" role="tablist" aria-label="Planner editor tabs">
          {(
            [
              ["tools", "Tools & Photos"],
              ["levels", "Add / Edit Levels"],
              ["json", "Raw Data JSON"]
            ] as Array<[EditorTab, string]>
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={`hr-sp ${tab === k ? "active" : ""}`}
              onClick={() => {
                setErr("");
                setPhotoInfo("");
                setTab(k);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>

        {err && <div className="hf-incomplete" role="alert">{err}</div>}

        {tab === "tools" && (
          <div className="hr-ed-form">
            <label>
              Select Calculator / Tool
              <select
                value={selTool}
                onChange={(e) => {
                  setSelTool(e.target.value);
                  setPhotoInfo("");
                }}
              >
                {tools.map((t) => (
                  <option key={t.id} value={t.id}>
                    {toolOverrides[t.id]?.title || t.title} ({t.id})
                  </option>
                ))}
              </select>
            </label>

            <div
              className={`hr-ed-photo-drop ${dragOver ? "is-drag" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void handlePhotoFile(e.dataTransfer.files?.[0]);
              }}
            >
              <div className="hr-ed-photo-prev">
                <ToolIconView id={curTool.id} icon={effectiveIcon ?? null} size={88} />
              </div>
              <div className="hr-ed-photo-info">
                <div className="hr-ed-sub">Tool Photo (Drag &amp; Drop)</div>
                <p className="hr-ed-photo-hint">
                  Drop an image right here or upload from your phone/PC. Auto-cropped to <strong>128×128 WebP</strong> — no links needed.
                </p>
                <div className="hr-ed-photo-btns">
                  <button
                    type="button"
                    className="hr-act-btn on"
                    disabled={photoBusy}
                    onClick={() => fileRef.current?.click()}
                  >
                    {photoBusy ? "Processing…" : "Upload / Drop Photo"}
                  </button>
                  {curOv.icon !== undefined && (
                    <button
                      type="button"
                      className="hr-act-btn"
                      onClick={() => {
                        const copy = { ...(toolOverrides[curTool.id] || {}) };
                        delete copy.icon;
                        setToolOverrides((prev) => ({ ...prev, [curTool.id]: copy }));
                        setPhotoInfo("Reset to default icon");
                      }}
                    >
                      Reset Icon
                    </button>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      void handlePhotoFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </div>
                {photoInfo && <span className="hr-ed-photo-ok">{photoInfo}</span>}
              </div>
            </div>

            <div className="hr-ed-grid-2">
              <label>
                Card Title
                <input
                  value={curOv.title ?? curTool.title}
                  onChange={(e) => setToolPatch({ title: e.target.value })}
                />
              </label>
              <label>
                Tab Label
                <input
                  value={curOv.tabLabel ?? curTool.tabLabel}
                  onChange={(e) => setToolPatch({ tabLabel: e.target.value })}
                />
              </label>
            </div>

            <div className="hr-ed-grid-2">
              <label>
                Description
                <input
                  value={curOv.desc ?? curTool.desc}
                  onChange={(e) => setToolPatch({ desc: e.target.value })}
                />
              </label>
              <label>
                Accent Color
                <input
                  value={curOv.color ?? curTool.color}
                  placeholder="#ff7a29"
                  onChange={(e) => setToolPatch({ color: e.target.value })}
                />
              </label>
            </div>
          </div>
        )}

        {tab === "levels" && (
          <div className="hr-ed-form">
            <div className="hr-ed-sub-row">
              <label style={{ minWidth: 200, flex: 1 }}>
                Calculator
                <select value={selTool} onChange={(e) => setSelTool(e.target.value)}>
                  {tools.map((t) => (
                    <option key={t.id} value={t.id}>
                      {toolOverrides[t.id]?.title || t.title}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="hr-act-btn on" onClick={addCustomLevel}>
                + Add New Level
              </button>
            </div>

            {!curLevels.length && (
              <p className="sk-eff" style={{ margin: 0 }}>
                No extra admin levels added for <strong>{curTool.title}</strong> yet. Click <strong>+ Add New Level</strong> to append new levels (e.g. FC 11, T12, Lv 210, etc.) — shown live to all players inside this calculator!
              </p>
            )}

            {curLevels.map((lvl, idx) => (
              <div key={lvl.id} className="hr-ed-skill-card">
                <div className="hr-ed-grid-2">
                  <label>
                    Level Name
                    <input
                      value={lvl.label}
                      placeholder="e.g. FC 11 / Lv 101"
                      onChange={(e) => updateLevel(idx, { label: e.target.value })}
                    />
                  </label>
                  <label>
                    Note (optional)
                    <input
                      value={lvl.note || ""}
                      placeholder="e.g. Added in latest update"
                      onChange={(e) => updateLevel(idx, { note: e.target.value })}
                    />
                  </label>
                </div>

                {lvl.costs.map((c, ci) => (
                  <div key={ci} className="pl-adm-cost-row">
                    <input
                      placeholder="Resource (e.g. Cores)"
                      value={c.resource}
                      onChange={(e) => {
                        const nextCosts = lvl.costs.map((x, j) =>
                          j === ci ? { ...x, resource: e.target.value } : x
                        );
                        updateLevel(idx, { costs: nextCosts });
                      }}
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Amount"
                      value={c.amount}
                      onChange={(e) => {
                        const nextCosts = lvl.costs.map((x, j) =>
                          j === ci ? { ...x, amount: Number(e.target.value) || 0 } : x
                        );
                        updateLevel(idx, { costs: nextCosts });
                      }}
                    />
                    <button
                      type="button"
                      className="gcal-act-btn is-del"
                      aria-label="Remove cost row"
                      onClick={() =>
                        updateLevel(idx, { costs: lvl.costs.filter((_, j) => j !== ci) })
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}

                <div style={{ display: "flex", gap: 8, justifyContent: "space-between", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="hr-act-btn"
                    onClick={() =>
                      updateLevel(idx, { costs: [...lvl.costs, { resource: "", amount: 0 }] })
                    }
                  >
                    + Add Resource
                  </button>
                  <button
                    type="button"
                    className="hr-act-btn"
                    style={{ color: "var(--bad)" }}
                    onClick={() => removeLevel(idx)}
                  >
                    × Remove Level
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "json" && (
          <div className="hr-ed-form">
            <label>
              Dataset File
              <select value={selDataset} onChange={(e) => switchDataset(e.target.value)}>
                {Object.keys(defaultDatasets).map((k) => (
                  <option key={k} value={k}>
                    data/calculators/{k}.json{datasets[k] ? " (edited)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <textarea
              rows={14}
              value={jsonDraft}
              spellCheck={false}
              style={{ fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}
              onChange={(e) => setJsonDraft(e.target.value)}
            />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button type="button" className="hr-act-btn on" onClick={applyJsonDraft}>
                Validate &amp; Stage JSON
              </button>
              <button
                type="button"
                className="hr-act-btn"
                onClick={() => {
                  const copy = { ...datasets };
                  delete copy[selDataset];
                  setDatasets(copy);
                  setJsonDraft(JSON.stringify(defaultDatasets[selDataset] ?? {}, null, 2));
                  setPhotoInfo(`Reset ${selDataset} to default.`);
                }}
              >
                Reset Dataset
              </button>
              {photoInfo && <span className="hr-ed-photo-ok">{photoInfo}</span>}
            </div>
          </div>
        )}

        <div className="hr-ed-foot">
          <button type="button" className="cta gold" disabled={busy} onClick={() => void handlePublishClick()}>
            {busy ? "Publishing…" : "Publish to All Players"}
          </button>
          <button type="button" className="hr-act-btn" style={{ marginLeft: "auto" }} onClick={onClose}>
            Cancel
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
