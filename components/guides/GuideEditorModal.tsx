"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";
import type { CustomGuideEntry, GuidePillar } from "@/lib/guides/config-schema";

interface GuideEditorModalProps {
  initial: CustomGuideEntry;
  isNew: boolean;
  existingIds: Set<string>;
  busy: boolean;
  onSave: (entry: CustomGuideEntry) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}

const COVER_W = 640;
const COVER_H = 336;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

async function compressCoverToDataUrl(file: File): Promise<{ dataUrl: string; kb: number }> {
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
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    const targetRatio = COVER_W / COVER_H;
    const srcRatio = sw / sh;
    let sx = 0, sy = 0, cw = sw, ch = sh;
    if (srcRatio > targetRatio) {
      cw = sh * targetRatio;
      sx = (sw - cw) / 2;
    } else {
      ch = sw / targetRatio;
      sy = (sh - ch) / 2;
    }
    const canvas = document.createElement("canvas");
    canvas.width = COVER_W;
    canvas.height = COVER_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");
    ctx.drawImage(img, sx, sy, cw, ch, 0, 0, COVER_W, COVER_H);
    let dataUrl = canvas.toDataURL("image/webp", 0.78);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    }
    const kb = Math.round(((dataUrl.length * 3) / 4) / 1024);
    return { dataUrl, kb };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export function GuideEditorModal({
  initial,
  isNew,
  existingIds,
  busy,
  onSave,
  onDelete,
  onClose
}: GuideEditorModalProps) {
  const reduced = useReducedMotion();
  const [pillar, setPillar] = useState<GuidePillar>(initial.pillar);
  const [title, setTitle] = useState(initial.title);
  const [id, setId] = useState(initial.id);
  const [tag, setTag] = useState(initial.tag || "GUIDE");
  const [accent, setAccent] = useState(initial.accent || "#e6be6a");
  const [scheduleNote, setScheduleNote] = useState(initial.scheduleNote || "");
  const [summary, setSummary] = useState(initial.summary || "");
  const [body, setBody] = useState(initial.body || "");
  const [tips, setTips] = useState<string[]>(initial.tips?.length ? [...initial.tips] : [""]);
  const [coverImage, setCoverImage] = useState<string | null | undefined>(initial.coverImage ?? null);
  const [err, setErr] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoInfo, setPhotoInfo] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handlePhoto = async (file: File | null | undefined) => {
    if (!file) return;
    setErr("");
    setPhotoBusy(true);
    setPhotoInfo("");
    try {
      const { dataUrl, kb } = await compressCoverToDataUrl(file);
      setCoverImage(dataUrl);
      setPhotoInfo(`Ready (${COVER_W}×${COVER_H}, ~${kb} KB)`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not process image.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSave = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErr("Enter a guide title.");
      return;
    }
    const cleanId = isNew ? slugify(id || `${pillar}-${cleanTitle}`) : initial.id;
    if (!cleanId) {
      setErr("Enter a valid ID.");
      return;
    }
    if (isNew && existingIds.has(cleanId)) {
      setErr(`A guide with ID "${cleanId}" already exists.`);
      return;
    }
    await onSave({
      id: cleanId,
      pillar,
      title: cleanTitle,
      tag: tag.trim() || "GUIDE",
      summary: summary.trim(),
      body: body.trim(),
      tips: tips.map((t) => t.trim()).filter(Boolean),
      accent: /^#[0-9a-f]{3,8}$/i.test(accent.trim()) ? accent.trim() : "#e6be6a",
      coverImage: coverImage ?? null,
      scheduleNote: scheduleNote.trim() || undefined
    });
  };

  return (
    <motion.div
      className="pmodal"
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? "Add guide" : `Edit ${initial.title}`}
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
              ADMIN · LIVE GUIDE EDITOR
            </span>
            <h2 className="hf-name" style={{ fontSize: "clamp(1.5rem, 4vw, 2rem)" }}>
              {isNew ? "Add Guide Card" : `Edit ${initial.title}`}
            </h2>
          </div>
          <button type="button" className="hf-close" aria-label="Close editor" onClick={onClose}>
            ×
          </button>
        </div>

        <p className="hr-ed-note">
          Publishes live to your shared database so <strong>all players on every device</strong> see the updated guide and cover image.
        </p>

        {err && <div className="hf-incomplete" role="alert">{err}</div>}

        <div className="hr-ed-form">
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
              void handlePhoto(e.dataTransfer.files?.[0]);
            }}
          >
            <div className="gd-ed-cover-prev" style={{ borderColor: accent }}>
              {coverImage ? (
                <img src={coverImage} alt="Guide cover preview" />
              ) : (
                <span style={{ color: accent, font: "700 .7rem var(--font-mono)" }}>NO COVER</span>
              )}
            </div>
            <div className="hr-ed-photo-info">
              <div className="hr-ed-sub">Cover Photo (Drag &amp; Drop)</div>
              <p className="hr-ed-photo-hint">
                Drop any image or upload from phone/PC. Auto-cropped to <strong>640×336 WebP</strong>.
              </p>
              <div className="hr-ed-photo-btns">
                <button
                  type="button"
                  className="hr-act-btn on"
                  disabled={photoBusy}
                  onClick={() => fileRef.current?.click()}
                >
                  {photoBusy ? "Processing…" : coverImage ? "Change Cover" : "Upload Cover"}
                </button>
                {coverImage && (
                  <button
                    type="button"
                    className="hr-act-btn"
                    onClick={() => {
                      setCoverImage(null);
                      setPhotoInfo("Cover removed");
                    }}
                  >
                    Remove
                  </button>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    void handlePhoto(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </div>
              {photoInfo && <span className="hr-ed-photo-ok">{photoInfo}</span>}
            </div>
          </div>

          <div className="hr-ed-grid-3">
            <label>
              Category
              <select value={pillar} onChange={(e) => setPillar(e.target.value as GuidePillar)}>
                <option value="player">Player Guide</option>
                <option value="event">Event Guide</option>
                <option value="special">Special Event Guide</option>
              </select>
            </label>
            <label>
              Tag Label
              <input value={tag} placeholder="SPECIAL EVENT" onChange={(e) => setTag(e.target.value)} />
            </label>
            <label>
              Accent Color
              <input value={accent} placeholder="#e6be6a" onChange={(e) => setAccent(e.target.value)} />
            </label>
          </div>

          <div className="hr-ed-grid-2">
            <label>
              Title *
              <input value={title} placeholder="e.g. Gator Stash" onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label>
              When / Schedule Note
              <input
                value={scheduleNote}
                placeholder="e.g. Every 2 weeks · Thu–Sat"
                onChange={(e) => setScheduleNote(e.target.value)}
              />
            </label>
          </div>

          {isNew && (
            <label>
              ID (auto if blank)
              <input value={id} placeholder={slugify(`${pillar}-${title}`) || "special-event"} onChange={(e) => setId(e.target.value)} />
            </label>
          )}

          <label>
            Short Summary
            <textarea rows={2} value={summary} placeholder="Brief overview shown on the guide card…" onChange={(e) => setSummary(e.target.value)} />
          </label>

          <label>
            Full Guide Content
            <textarea rows={4} value={body} placeholder="Detailed strategy, priorities, milestones, rewards…" onChange={(e) => setBody(e.target.value)} />
          </label>

          <div className="hr-ed-sub-row">
            <span className="hr-ed-sub">Key Tips ({tips.filter((t) => t.trim()).length})</span>
            <button type="button" className="hr-act-btn on" onClick={() => setTips((prev) => [...prev, ""])}>
              + Add Tip
            </button>
          </div>
          {tips.map((tip, idx) => (
            <div key={idx} className="pl-adm-cost-row" style={{ gridTemplateColumns: "1fr 44px" }}>
              <input
                value={tip}
                placeholder={`Tip #${idx + 1}…`}
                onChange={(e) => setTips((prev) => prev.map((x, j) => (j === idx ? e.target.value : x)))}
              />
              <button
                type="button"
                className="gcal-act-btn is-del"
                aria-label="Remove tip"
                onClick={() => setTips((prev) => prev.filter((_, j) => j !== idx))}
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <div className="hr-ed-foot">
          <button type="button" className="cta gold" disabled={busy} onClick={() => void handleSave()}>
            {busy ? "Publishing…" : isNew ? "Publish Guide" : "Save & Publish"}
          </button>
          {!isNew && onDelete && (
            <button
              type="button"
              className="hr-act-btn"
              style={{ color: "var(--bad)", borderColor: "rgba(255,107,107,.4)" }}
              disabled={busy}
              onClick={() => void onDelete(initial.id)}
            >
              Delete Guide
            </button>
          )}
          <button type="button" className="hr-act-btn" style={{ marginLeft: "auto" }} onClick={onClose}>
            Cancel
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
