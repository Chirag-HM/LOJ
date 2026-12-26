"use client";

import { useEffect, useState } from "react";
import { REPORTS_COPY } from "@/content/copy";
import { deleteReportImage, getReportImageUrl, putReportImage } from "@/lib/reports/idb";
import type { VaultRecord } from "@/lib/reports/types";

interface ScreenshotVaultTabProps {
  items: VaultRecord[];
  onChange: (next: VaultRecord[]) => void;
  onOpenImage: (imgId: string | null, title: string, caption: string) => void;
  onToast: (msg: string) => void;
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const todayIso = () => new Date().toISOString().slice(0, 10);

export function ScreenshotVaultTab({ items, onChange, onOpenImage, onToast }: ScreenshotVaultTabProps) {
  const [cat, setCat] = useState("Battle");
  const [tag, setTag] = useState("");
  const [date, setDate] = useState(() => todayIso());
  const [filterCat, setFilterCat] = useState("all");
  const [search, setSearch] = useState("");
  const [cmpIds, setCmpIds] = useState<string[]>([]);
  const [showCmp, setShowCmp] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [editItem, setEditItem] = useState<VaultRecord | null>(null);
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      for (const it of items) {
        const info = await getReportImageUrl(it.imgId);
        if (info) next[it.imgId] = info.url;
      }
      if (!cancelled) setUrls(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [items]);

  const handleFiles = async (fileList: FileList | File[]) => {
    const imgs = [...fileList].filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) {
      onToast("Please select image files (PNG / JPG / WebP).");
      return;
    }
    const added: VaultRecord[] = [];
    for (const f of imgs) {
      const imgId = `img-${uid()}`;
      try {
        await putReportImage(imgId, f, f.name || "report.png");
        added.push({
          id: uid(),
          ts: Date.now(),
          imgId,
          title: f.name.replace(/\.[^.]+$/, "") || "Screenshot",
          category: cat,
          tag: tag.trim(),
          date: date || todayIso(),
          notes: ""
        });
      } catch {
        onToast(`Could not save ${f.name}`);
      }
    }
    if (added.length) {
      onChange([...added, ...items]);
      onToast(`Saved ${added.length} screenshot(s) locally`);
    }
  };

  const q = search.trim().toLowerCase();
  const visible = items
    .filter((x) => {
      if (filterCat !== "all" && x.category !== filterCat) return false;
      if (q && !`${x.title} ${x.tag} ${x.notes} ${x.category}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);

  const cmpPair = cmpIds.map((id) => items.find((x) => x.id === id)).filter(Boolean) as VaultRecord[];

  return (
    <section>
      <div className="rp-card">
        <h2>{REPORTS_COPY.analyzer.vaultHeading}</h2>
        <p className="rp-note" style={{ marginTop: 0 }}>{REPORTS_COPY.banners.screenshotLocalOnly}</p>
        <div className="rp-grid" style={{ marginBottom: 10 }}>
          <div>
            <label htmlFor="vlCat">Default category</label>
            <select id="vlCat" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option>Battle</option><option>Rally</option><option>Scout</option><option>Alliance Event</option><option>Power Snapshot</option><option>Other</option>
            </select>
          </div>
          <div><label htmlFor="vlTag">Default tag</label><input id="vlTag" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="e.g. SvS" /></div>
          <div><label htmlFor="vlDate">Date</label><input id="vlDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        </div>
        <label
          className="rp-dropzone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files);
          }}
        >
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) void handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <strong>Drop one or more screenshots here</strong>
          <span className="rp-note">PNG / JPG / WebP — stored locally in IndexedDB, never uploaded</span>
        </label>
      </div>

      {editItem && (
        <div className="rp-card">
          <h3>Edit screenshot details</h3>
          <div className="rp-grid">
            <div><label>Title</label><input value={editItem.title} onChange={(e) => setEditItem({ ...editItem, title: e.target.value })} /></div>
            <div><label>Tag</label><input value={editItem.tag} onChange={(e) => setEditItem({ ...editItem, tag: e.target.value })} /></div>
            <div><label>Notes</label><input value={editItem.notes} onChange={(e) => setEditItem({ ...editItem, notes: e.target.value })} /></div>
          </div>
          <div className="rp-row" style={{ marginTop: 10 }}>
            <button
              className="rp-btn sm"
              type="button"
              onClick={() => {
                onChange(items.map((x) => (x.id === editItem.id ? editItem : x)));
                setEditItem(null);
                onToast("Screenshot updated");
              }}
            >
              Save
            </button>
            <button className="rp-btn alt sm" type="button" onClick={() => setEditItem(null)}>Cancel</button>
          </div>
        </div>
      )}

      {showCmp && cmpPair.length === 2 && (
        <div className="rp-card">
          <div className="rp-row-between">
            <h2>Side-by-side comparison</h2>
            <button className="rp-btn alt sm" type="button" onClick={() => setShowCmp(false)}>Close</button>
          </div>
          <div className="rp-cmp-grid">
            {cmpPair.map((x) => (
              <div className="rp-cmp-slot" key={x.id}>
                <strong>{x.title}</strong> <span className="rp-note">({x.category} · {x.date})</span>
                <div style={{ marginTop: 8 }}>
                  {urls[x.imgId] ? <img src={urls[x.imgId]} alt={x.title} /> : <div className="rp-empty">Loading…</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rp-card">
        <div className="rp-row-between" style={{ marginBottom: 12 }}>
          <h2>Saved screenshots</h2>
          <div className="rp-row">
            <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} style={{ width: "auto" }}>
              <option value="all">All categories</option><option>Battle</option><option>Rally</option><option>Scout</option><option>Alliance Event</option><option>Power Snapshot</option><option>Other</option>
            </select>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, tag…" style={{ width: 170 }} />
            <button className="rp-btn alt sm" type="button" disabled={cmpPair.length !== 2} onClick={() => setShowCmp(true)}>
              Compare ({cmpPair.length}/2)
            </button>
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="rp-empty">No screenshots saved locally yet.</div>
        ) : (
          <div className="rp-gallery">
            {visible.map((x) => (
              <div className="rp-gcard" key={x.id}>
                <div
                  className="rp-gimg"
                  onClick={() => onOpenImage(x.imgId, x.title, `${x.category} · ${x.date}${x.tag ? ` · ${x.tag}` : ""}`)}
                >
                  {urls[x.imgId] ? <img src={urls[x.imgId]} alt={x.title} /> : <span className="rp-note">Loading…</span>}
                </div>
                <div className="rp-gbody">
                  <div className="rp-gtitle">{x.title}</div>
                  <div className="rp-note">
                    <span className="rp-badge cat">{x.category}</span> {x.date}
                    {x.tag ? ` · ${x.tag}` : ""}
                  </div>
                  {x.notes && <div className="rp-note">{x.notes}</div>}
                  <div className="rp-row" style={{ marginTop: "auto", paddingTop: 6 }}>
                    <label className="rp-check-inline">
                      <input
                        type="checkbox"
                        checked={cmpIds.includes(x.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            if (cmpIds.length >= 2) {
                              onToast("Select up to 2 screenshots to compare.");
                              return;
                            }
                            setCmpIds([...cmpIds, x.id]);
                          } else {
                            setCmpIds(cmpIds.filter((id) => id !== x.id));
                          }
                        }}
                      />
                      Compare
                    </label>
                    <button className="rp-btn alt sm" type="button" style={{ marginLeft: "auto" }} onClick={() => setEditItem(x)}>
                      Edit
                    </button>
                    {confirmDelId === x.id ? (
                      <button
                        className="rp-btn danger sm"
                        type="button"
                        onClick={async () => {
                          setConfirmDelId(null);
                          await deleteReportImage(x.imgId);
                          onChange(items.filter((v) => v.id !== x.id));
                          setCmpIds(cmpIds.filter((id) => id !== x.id));
                          onToast("Screenshot deleted");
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
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
