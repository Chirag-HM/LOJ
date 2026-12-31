"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";
import { NEWS_CATEGORY_META, type NewsArticle, type NewsCategory } from "@/lib/news/config-schema";

const ACCENTS = ["#f3c46b", "#51cf66", "#38d9e8", "#ff6b6b", "#f27c38", "#b197fc"];

function slugifyId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

async function resizeCoverToWebp(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  const bitmap = await createImageBitmap(file);
  const w = 720;
  const h = 405;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable.");

  const srcRatio = bitmap.width / bitmap.height;
  const dstRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = bitmap.width;
  let sh = bitmap.height;
  if (srcRatio > dstRatio) {
    sw = bitmap.height * dstRatio;
    sx = (bitmap.width - sw) / 2;
  } else {
    sh = bitmap.width / dstRatio;
    sy = (bitmap.height - sh) / 2;
  }
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h);
  bitmap.close?.();

  let data = canvas.toDataURL("image/webp", 0.78);
  if (data.length > 130_000) {
    data = canvas.toDataURL("image/webp", 0.6);
  }
  if (data.length > 130_000) {
    data = canvas.toDataURL("image/jpeg", 0.65);
  }
  return data;
}

export function NewsEditorModal({
  initial,
  isNew,
  existingIds,
  busy,
  onSave,
  onDelete,
  onClose
}: {
  initial: NewsArticle;
  isNew: boolean;
  existingIds: Set<string>;
  busy: boolean;
  onSave: (article: NewsArticle) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState(initial.title);
  const [badge, setBadge] = useState(initial.badge);
  const [category, setCategory] = useState<NewsCategory>(initial.category);
  const [accent, setAccent] = useState(initial.accent);
  const [dateLabel, setDateLabel] = useState(initial.dateLabel);
  const [pinned, setPinned] = useState(initial.pinned);
  const [summary, setSummary] = useState(initial.summary);
  const [body, setBody] = useState(initial.body);
  const [dos, setDos] = useState<string[]>(initial.dos.length ? initial.dos : [""]);
  const [donts, setDonts] = useState<string[]>(initial.donts.length ? initial.donts : [""]);
  const [ctaLabel, setCtaLabel] = useState(initial.ctaLabel || "");
  const [ctaHref, setCtaHref] = useState(initial.ctaHref || "");
  const [coverImage, setCoverImage] = useState<string | null | undefined>(initial.coverImage ?? null);
  const [dragOver, setDragOver] = useState(false);
  const [err, setErr] = useState("");

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setErr("");
    try {
      const url = await resizeCoverToWebp(file);
      setCoverImage(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not process image.");
    }
  };

  const handleSubmit = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErr("Add a headline before publishing.");
      return;
    }
    const cleanHref = ctaHref.trim();
    if (cleanHref && (!cleanHref.startsWith("/") || cleanHref.startsWith("//"))) {
      setErr("Action link must start with / (internal route like /points or /guides).");
      return;
    }
    let id = initial.id;
    if (isNew || !id) {
      const base = slugifyId(cleanTitle) || "news-issue";
      id = base;
      let n = 2;
      while (existingIds.has(id)) {
        id = `${base}-${n++}`;
      }
    }
    await onSave({
      id,
      title: cleanTitle.slice(0, 80),
      badge: badge.trim().slice(0, 28) || "BULLETIN",
      category,
      accent,
      dateLabel: dateLabel.trim().slice(0, 64),
      pinned,
      summary: summary.trim().slice(0, 280),
      body: body.trim().slice(0, 4000),
      dos: dos.map((s) => s.trim()).filter(Boolean).slice(0, 15),
      donts: donts.map((s) => s.trim()).filter(Boolean).slice(0, 15),
      ctaLabel: ctaLabel.trim().slice(0, 40) || undefined,
      ctaHref: cleanHref || undefined,
      coverImage: coverImage || null
    });
  };

  return (
    <motion.div
      className="pmodal"
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? "Create news bulletin" : "Edit news bulletin"}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduced ? undefined : { opacity: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="hf-box news-ed-box"
        initial={reduced ? false : { opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
        transition={{ type: "spring", stiffness: 360, damping: 28 }}
      >
        <div className="hf-sticky-top">
          <span className="hf-kicker" style={{ margin: 0, color: accent }}>
            {isNew ? "NEW DISPATCH ISSUE" : "EDIT DISPATCH ISSUE"}
          </span>
          <button type="button" className="hf-close" aria-label="Close editor" onClick={onClose}>
            ×
          </button>
        </div>

        {err && <div className="rp-banner-err">{err}</div>}

        {/* Drag-and-drop cover uploader */}
        <div
          className={`news-drop ${dragOver ? "is-over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void handleFile(e.dataTransfer.files?.[0]);
          }}
        >
          <div className="news-drop-prev">
            {coverImage ? (
              <img src={coverImage} alt="Cover preview" />
            ) : (
              <span>16:9 COVER</span>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <strong>Drag & drop cover image</strong>
            <p className="note" style={{ margin: "4px 0 8px" }}>
              Auto-resized to 720×405 WebP and synced to every player.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="sm-link" onClick={() => fileRef.current?.click()}>
                Upload Image
              </button>
              {coverImage && (
                <button type="button" className="sm-link" onClick={() => setCoverImage(null)}>
                  Remove Cover
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  void handleFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
        </div>

        <div className="news-ed-grid">
          <label className="news-field">
            <span>Headline</span>
            <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Supreme Honor — 7-Day Brief" />
          </label>
          <label className="news-field">
            <span>Badge Label</span>
            <input value={badge} maxLength={28} onChange={(e) => setBadge(e.target.value)} placeholder="7-DAY BRIEF" />
          </label>
          <label className="news-field">
            <span>Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as NewsCategory)}>
              {(Object.keys(NEWS_CATEGORY_META) as NewsCategory[]).map((k) => (
                <option key={k} value={k}>
                  {NEWS_CATEGORY_META[k].label}
                </option>
              ))}
            </select>
          </label>
          <label className="news-field">
            <span>Date / Duration</span>
            <input value={dateLabel} maxLength={64} onChange={(e) => setDateLabel(e.target.value)} placeholder="Runs 7 Days · Reset 00:00 ST" />
          </label>
        </div>

        <div className="news-ed-row">
          <label className="news-pin-toggle">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            <span>Pin as Lead Cover Story</span>
          </label>
          <div className="news-swatches" role="group" aria-label="Accent color">
            {ACCENTS.map((c) => (
              <button
                key={c}
                type="button"
                className={accent.toLowerCase() === c ? "is-active" : ""}
                style={{ background: c }}
                aria-label={`Color ${c}`}
                onClick={() => setAccent(c)}
              />
            ))}
          </div>
        </div>

        <label className="news-field">
          <span>Summary / Deck</span>
          <textarea value={summary} maxLength={280} rows={2} onChange={(e) => setSummary(e.target.value)} placeholder="Short headline teaser shown on the magazine cover…" />
        </label>

        <label className="news-field">
          <span>Full Article Body</span>
          <textarea value={body} maxLength={4000} rows={3} onChange={(e) => setBody(e.target.value)} placeholder="Write the full announcement, schedule breakdown, and notes…" />
        </label>

        {/* Do's and Don'ts dynamic editors */}
        <div className="news-dd-ed">
          <div className="news-dd-col is-do">
            <div className="news-dd-head">
              <strong>✓ DO&apos;S</strong>
              <button type="button" className="sm-link" onClick={() => setDos((p) => [...p, ""])}>+ Add</button>
            </div>
            {dos.map((val, i) => (
              <div key={i} className="news-dd-item">
                <input
                  value={val}
                  maxLength={200}
                  placeholder="Something players should do…"
                  onChange={(e) => setDos((p) => p.map((x, idx) => (idx === i ? e.target.value : x)))}
                />
                <button
                  type="button"
                  aria-label="Remove do"
                  onClick={() => setDos((p) => (p.length > 1 ? p.filter((_, idx) => idx !== i) : [""]))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <div className="news-dd-col is-dont">
            <div className="news-dd-head">
              <strong>✗ DON&apos;TS</strong>
              <button type="button" className="sm-link" onClick={() => setDonts((p) => [...p, ""])}>+ Add</button>
            </div>
            {donts.map((val, i) => (
              <div key={i} className="news-dd-item">
                <input
                  value={val}
                  maxLength={200}
                  placeholder="Mistake players should avoid…"
                  onChange={(e) => setDonts((p) => p.map((x, idx) => (idx === i ? e.target.value : x)))}
                />
                <button
                  type="button"
                  aria-label="Remove don't"
                  onClick={() => setDonts((p) => (p.length > 1 ? p.filter((_, idx) => idx !== i) : [""]))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="news-ed-grid">
          <label className="news-field">
            <span>Action Button Label (optional)</span>
            <input value={ctaLabel} maxLength={40} onChange={(e) => setCtaLabel(e.target.value)} placeholder="e.g. Open Event Points" />
          </label>
          <label className="news-field">
            <span>Action Link (internal /route)</span>
            <input value={ctaHref} maxLength={160} onChange={(e) => setCtaHref(e.target.value)} placeholder="e.g. /points or /guides#events" />
          </label>
        </div>

        <div className="news-ed-foot">
          <button type="button" className="cta" disabled={busy} onClick={() => void handleSubmit()}>
            {busy ? "Publishing…" : "Save & Publish Live"}
          </button>
          {!isNew && (
            <button
              type="button"
              className="rp-btn danger sm"
              disabled={busy}
              onClick={() => void onDelete(initial.id)}
            >
              Delete Issue
            </button>
          )}
          <button type="button" className="sm-link" disabled={busy} onClick={onClose}>
            Cancel
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
