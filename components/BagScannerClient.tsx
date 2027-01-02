"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ALL_BAG_KEYS,
  BAG_GROUPS,
  fmtC,
  fmtN,
  normalizeImportedBag,
  parseAmt,
  shrinkImageForOcr,
  type BagStore,
  type PlanItem
} from "@/lib/bag";
import {
  detectTopPillScreen,
  DIGIT_WHITELIST_WITH_PLUS,
  extractBagMatchesWithConfidence,
  getTopPillTitleRect,
  getTopPillValueRect,
  isLowConfidence,
  LOW_CONF_THRESHOLD,
  parseCountDetail,
  sanityCheckValue,
  type OcrFieldReading
} from "@/lib/bag-ocr";
import { KEYS, readJson, writeJson } from "@/lib/storage";

type TabId = "scan" | "gaps" | "history";

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function invToInputs(inv: Record<string, number>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ALL_BAG_KEYS) {
    out[k] = inv[k] > 0 ? String(inv[k]) : "";
  }
  return out;
}

export function BagScannerClient() {
  const [tab, setTab] = useState<TabId>("scan");
  const [store, setStore] = useState<BagStore>({ inv: {}, snaps: [] });
  const [inputs, setInputs] = useState<Record<string, string>>(() => invToInputs({}));
  const [plan, setPlan] = useState<PlanItem[]>([]);
  const [diffIdx, setDiffIdx] = useState<number | null>(null);
  const [toast, setToast] = useState("");

  // Screenshot & lazy OCR state
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState("");
  const [ocrText, setOcrText] = useState("");
  const [ocrDraft, setOcrDraft] = useState<Record<string, string>>({});
  const [ocrMeta, setOcrMeta] = useState<Record<string, OcrFieldReading>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2100);
  };

  useEffect(() => {
    const raw = readJson<Partial<BagStore> | null>(KEYS.BAG, null);
    if (raw && typeof raw === "object") {
      const next: BagStore = {
        inv: raw.inv && typeof raw.inv === "object" ? raw.inv : {},
        snaps: Array.isArray(raw.snaps) ? raw.snaps : []
      };
      setStore(next);
      setInputs(invToInputs(next.inv));
    }
    const savedPlan = readJson<PlanItem[]>(KEYS.PLAN, []);
    if (Array.isArray(savedPlan)) setPlan(savedPlan);

    const onHash = () => {
      const h = window.location.hash.replace(/^#/, "") as TabId;
      if (h === "scan" || h === "gaps" || h === "history") setTab(h);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const persistStore = (next: BagStore) => {
    setStore(next);
    writeJson(KEYS.BAG, next);
  };

  const handleFieldChange = (key: string, rawVal: string) => {
    setInputs((prev) => ({ ...prev, [key]: rawVal }));
    const nextInv = { ...store.inv, [key]: parseAmt(rawVal) };
    persistStore({ ...store, inv: nextInv });
  };

  const handleClearValues = () => {
    if (!window.confirm("Clear all bag values?")) return;
    const next: BagStore = { ...store, inv: {} };
    persistStore(next);
    setInputs(invToInputs({}));
    showToast("Bag cleared");
  };

  const switchTab = (next: TabId) => {
    setTab(next);
    if (next === "gaps") {
      const savedPlan = readJson<PlanItem[]>(KEYS.PLAN, []);
      if (Array.isArray(savedPlan)) setPlan(savedPlan);
    }
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${next}`);
    }
  };

  const handleLoadImage = (f: File) => {
    if (!f.type.startsWith("image/")) {
      showToast("Choose an image file.");
      return;
    }
    setFile(f);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(f);
    });
    setOcrOpen(false);
    setOcrText("");
    setOcrDraft({});
    setOcrMeta({});
    setOcrProgress(0);
    setOcrStatus("");
    showToast("Screenshot loaded — enter values or tap Run OCR Scan");
  };

  const applyMatchesToState = (matches: Record<string, OcrFieldReading>) => {
    const draft: Record<string, string> = {};
    const meta: Record<string, OcrFieldReading> = {};
    for (const [k, reading] of Object.entries(matches)) {
      const sanity = sanityCheckValue(k, reading.value, store.inv[k]);
      draft[k] = String(reading.value);
      meta[k] = { ...reading, warning: reading.warning ?? (sanity.ok ? undefined : sanity.warning) };
    }
    setOcrDraft(draft);
    setOcrMeta(meta);
    return { count: Object.keys(draft).length, meta };
  };

  const cropRectFromFile = async (
    srcFile: File,
    rectFn: (w: number, h: number) => { left: number; top: number; width: number; height: number },
    scale = 1,
    filter = "grayscale(1) contrast(1.45)"
  ): Promise<Blob | null> => {
    if (typeof document === "undefined") return null;
    return new Promise((resolve) => {
      const url = URL.createObjectURL(srcFile);
      const img = new window.Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) return resolve(null);
        const r = rectFn(w, h);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(r.width * scale));
        canvas.height = Math.max(1, Math.round(r.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.filter = filter;
        ctx.drawImage(img, r.left, r.top, r.width, r.height, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((b) => resolve(b), "image/png", 0.92);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  };

  const cropBottomDrawer = async (srcFile: File): Promise<Blob | null> =>
    cropRectFromFile(srcFile, (w, h) => ({
      left: 0,
      top: Math.round(h * 0.8),
      width: w,
      height: h - Math.round(h * 0.8)
    }));

  const handleRunOcr = async () => {
    if (!file || ocrRunning) return;
    setOcrOpen(true);
    setOcrRunning(true);
    setOcrProgress(0);
    setOcrStatus("Preparing screenshot locally…");

    let worker: {
      recognize: (img: Blob) => Promise<{ data: { text: string; confidence?: number } }>;
      setParameters?: (params: Record<string, string>) => Promise<unknown>;
      terminate: () => Promise<unknown>;
    } | null = null;
    try {
      const titleBlob = await cropRectFromFile(file, getTopPillTitleRect, 2, "grayscale(1) contrast(1.5)");
      const drawerBlob = await cropBottomDrawer(file);
      const shrunk = await shrinkImageForOcr(file, 1600);
      setOcrStatus("Loading local OCR engine (tesseract.js)…");
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker("eng", 1, {
        workerPath: "/tesseract/worker.min.js",
        corePath: "/tesseract",
        langPath: "/tesseract",
        gzip: true,
        workerBlobURL: false,
        logger: (m: { status?: string; progress?: number }) => {
          if (typeof m.progress === "number") {
            setOcrProgress(Math.round(m.progress * 100));
          }
          if (m.status) {
            setOcrStatus(m.status);
          }
        }
      });

      let text = "";
      let conf = 0;
      let matches: Record<string, OcrFieldReading> = {};

      // Check non-inventory top-pill screens first (Satellite List -> Data Disks, Power Armor Hangar -> Lightning Card)
      if (titleBlob) {
        const tRes = await worker.recognize(titleBlob);
        const tText = tRes.data.text || "";
        const pillKey = detectTopPillScreen(tText);
        if (pillKey) {
          setOcrStatus(`Reading ${pillKey} balance…`);
          const pillBlob = await cropRectFromFile(file, getTopPillValueRect, 3, "grayscale(1) contrast(1.8) invert(1)");
          if (pillBlob) {
            await worker.setParameters?.({
              tessedit_char_whitelist: DIGIT_WHITELIST_WITH_PLUS,
              tessedit_pageseg_mode: "7"
            });
            const pRes = await worker.recognize(pillBlob);
            const pText = (pRes.data.text || "").trim();
            const parsed = parseCountDetail(pText);
            text = `${tText.trim()} | ${pText}`;
            conf = Math.round(pRes.data.confidence || 0);
            if (parsed.value !== null) {
              matches[pillKey] = {
                value: parsed.value,
                confidence: conf,
                source: "drawer",
                warning: parsed.capped ? "Capped display (999,999+) — actual total is higher." : undefined
              };
            }
          }
        }
      }

      // Fast, high-accuracy pass on the bottom detail drawer
      if (!Object.keys(matches).length && drawerBlob) {
        await worker.setParameters?.({ tessedit_char_whitelist: "", tessedit_pageseg_mode: "3" });
        setOcrStatus("Reading item detail panel…");
        const dRes = await worker.recognize(drawerBlob);
        text = dRes.data.text || "";
        conf = Math.round(dRes.data.confidence || 0);
        matches = extractBagMatchesWithConfidence(text, conf);
      }

      // Fall back to full screenshot text only if drawer had no match
      if (!Object.keys(matches).length) {
        await worker.setParameters?.({ tessedit_char_whitelist: "", tessedit_pageseg_mode: "3" });
        setOcrStatus("Checking full screenshot…");
        const res = await worker.recognize(shrunk);
        text = res.data.text || text;
        conf = Math.round(res.data.confidence || 0);
        matches = extractBagMatchesWithConfidence(text, conf);
      }

      setOcrText(text);
      const { count, meta } = applyMatchesToState(matches);
      const flagged = Object.values(meta).filter((m) => isLowConfidence(m.confidence, m.warning)).length;
      setOcrProgress(100);
      setOcrStatus(
        count
          ? flagged
            ? `Found ${count} item${count === 1 ? "" : "s"} (${flagged} flagged below ${LOW_CONF_THRESHOLD}% or unusual — review before applying).`
            : `Found ${count} item${count === 1 ? "" : "s"}. Review below before applying.`
          : "Could not read any matching bag items from this screenshot — enter values manually below instead of guessing."
      );
    } catch {
      setOcrStatus("OCR could not complete — you can always enter values manually below.");
    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch {
          // ignore cleanup errors
        }
      }
      setOcrRunning(false);
    }
  };

  const handleReparseText = () => {
    const matches = extractBagMatchesWithConfidence(ocrText, 80);
    const { count } = applyMatchesToState(matches);
    showToast(count ? `Matched ${count} label${count === 1 ? "" : "s"} — review before applying` : "No exact labels matched.");
  };

  const handleApplyDraft = (includeLowConfidence: boolean) => {
    const nextInv = { ...store.inv };
    let applied = 0;
    let skipped = 0;
    for (const [k, rawVal] of Object.entries(ocrDraft)) {
      if (!ALL_BAG_KEYS.includes(k)) continue;
      const meta = ocrMeta[k];
      const flagged = meta ? isLowConfidence(meta.confidence, meta.warning) : false;
      if (flagged && !includeLowConfidence) {
        skipped++;
        continue;
      }
      const val = parseAmt(rawVal);
      if (val > 0) {
        nextInv[k] = val;
        applied++;
      }
    }
    if (!applied) {
      showToast(
        skipped
          ? `Skipped ${skipped} low-confidence item${skipped === 1 ? "" : "s"} — review and apply explicitly.`
          : "No positive numbers to apply."
      );
      return;
    }
    persistStore({ ...store, inv: nextInv });
    setInputs(invToInputs(nextInv));
    showToast(
      skipped
        ? `Applied ${applied} verified item${applied === 1 ? "" : "s"} (skipped ${skipped} flagged).`
        : `Applied ${applied} reviewed item${applied === 1 ? "" : "s"} to your bag!`
    );
  };

  const handleSaveSnapshot = () => {
    const nonZero: Record<string, number> = {};
    for (const k of ALL_BAG_KEYS) {
      if ((store.inv[k] || 0) > 0) nonZero[k] = store.inv[k];
    }
    if (!Object.keys(nonZero).length) {
      showToast("Enter at least one bag value first.");
      return;
    }
    const next: BagStore = {
      ...store,
      snaps: [
        { id: uid(), date: new Date().toISOString().slice(0, 16).replace("T", " "), inv: nonZero },
        ...store.snaps
      ]
    };
    persistStore(next);
    showToast("Bag snapshot saved!");
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "loj-s248-bag.json";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Bag exported");
  };

  const handleImport = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text()) as unknown;
      const merged = normalizeImportedBag(parsed, store);
      if (!merged) {
        showToast("Invalid JSON file");
        return;
      }
      persistStore(merged);
      setInputs(invToInputs(merged.inv));
      showToast("Bag imported");
    } catch {
      showToast("Invalid JSON file");
    }
  };

  // Plan gap check totals
  const planNeeds: Record<string, number> = {};
  plan.forEach((p) => {
    (p.items || []).forEach(([name, qty]) => {
      planNeeds[name] = (planNeeds[name] || 0) + qty;
    });
  });
  const planKeys = Object.keys(planNeeds);

  const curSnap = diffIdx !== null ? store.snaps[diffIdx] : null;
  const prevSnap = diffIdx !== null ? store.snaps[diffIdx + 1] : null;
  const diffKeys =
    curSnap && prevSnap
      ? Array.from(new Set([...Object.keys(curSnap.inv), ...Object.keys(prevSnap.inv)]))
      : [];

  return (
    <main className="bs-wrap">
      <header className="bs-head">
        <h1>BAG SCANNER.</h1>
        <div className="bs-privacy" role="note">
          <strong>100% private &amp; local:</strong> Screenshots are never uploaded anywhere.
          Everything stays on your device inside this browser, and OCR loads only when you tap{" "}
          <strong>Run OCR Scan</strong>.
        </div>
        <div className="bs-tabs" role="tablist" aria-label="Bag Scanner views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "scan"}
            onClick={() => switchTab("scan")}
          >
            📷 Scan &amp; Inventory
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "gaps"}
            onClick={() => switchTab("gaps")}
          >
            🎯 My Plan Gap Check
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "history"}
            onClick={() => switchTab("history")}
          >
            📈 Snapshots &amp; Diff
          </button>
        </div>
      </header>

      {tab === "scan" && (
        <section>
          <div className="bs-card glow">
            <div className="bs-row-between" style={{ marginBottom: 10 }}>
              <div>
                <h2>Screenshot bag scanner</h2>
                <p className="bs-note" style={{ margin: 0 }}>
                  Drop a bag screenshot to keep it beside your fields, or run local in-browser OCR
                  and review every number before saving.
                </p>
              </div>
              <div className="bs-row">
                <button
                  type="button"
                  className="bs-btn ok"
                  disabled={!file || ocrRunning}
                  onClick={handleRunOcr}
                >
                  {ocrRunning ? "Scanning…" : "Run OCR Scan"}
                </button>
                <button type="button" className="bs-btn alt" onClick={handleSaveSnapshot}>
                  Save Snapshot
                </button>
                <button type="button" className="bs-btn alt" onClick={handleExport}>
                  Export JSON
                </button>
                <button
                  type="button"
                  className="bs-btn alt"
                  onClick={() => importInputRef.current?.click()}
                >
                  Import JSON
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImport(f);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>

            <div
              className={`bs-dropzone ${drag ? "drag" : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragEnter={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setDrag(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleLoadImage(f);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleLoadImage(f);
                  e.target.value = "";
                }}
              />
              <strong>Drop bag / inventory screenshot here</strong>
              <span className="bs-note">or click to choose PNG / JPG / WebP · never uploaded</span>
            </div>

            {previewUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="Bag screenshot preview" className="bs-preview" />
            )}

            {ocrOpen && (
              <div className="bs-ocr-box">
                <div className="bs-row-between" style={{ marginBottom: 6 }}>
                  <strong className="bs-ocr-title">OCR Scan Progress &amp; Review</strong>
                  <span className="bs-ocr-pct">{ocrProgress}%</span>
                </div>
                <div className="bs-bar" aria-label="OCR progress">
                  <div style={{ width: `${ocrProgress}%` }} />
                </div>
                <p className="bs-note" style={{ margin: "6px 0 10px" }}>
                  {ocrStatus}
                </p>

                <label htmlFor="bs-ocr-text">Detected OCR text (editable)</label>
                <textarea
                  id="bs-ocr-text"
                  value={ocrText}
                  onChange={(e) => setOcrText(e.target.value)}
                />
                <div className="bs-row" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="bs-btn alt"
                    disabled={ocrRunning}
                    onClick={handleReparseText}
                  >
                    Re-detect numbers from text
                  </button>
                </div>

                {Object.keys(ocrDraft).length > 0 && (() => {
                  const entries = Object.entries(ocrDraft);
                  const flaggedCount = entries.filter(([k]) => {
                    const m = ocrMeta[k];
                    return m ? isLowConfidence(m.confidence, m.warning) : false;
                  }).length;
                  const verifiedCount = entries.length - flaggedCount;
                  return (
                    <div className="bs-review-box">
                      <h3>Review &amp; correct detected numbers before saving</h3>
                      <div className="bs-grid">
                        {entries.map(([k, val]) => {
                          const m = ocrMeta[k];
                          const conf = m?.confidence ?? 0;
                          const low = m ? isLowConfidence(conf, m.warning) : true;
                          return (
                            <div key={k} className={`bs-rev-item ${low ? "is-low" : "is-ok"}`}>
                              <div className="bs-rev-head">
                                <label htmlFor={`rev-${k}`} style={{ margin: 0 }}>{k}</label>
                                <span className={`bs-conf-badge ${low ? "is-low" : "is-ok"}`}>
                                  {conf}%
                                </span>
                              </div>
                              <input
                                id={`rev-${k}`}
                                type="text"
                                inputMode="decimal"
                                value={val}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setOcrDraft((prev) => ({ ...prev, [k]: nextVal }));
                                  const parsed = parseAmt(nextVal);
                                  const sanity = sanityCheckValue(k, parsed, store.inv[k]);
                                  setOcrMeta((prev) => ({
                                    ...prev,
                                    [k]: {
                                      value: parsed,
                                      confidence: prev[k]?.confidence ?? 100,
                                      source: prev[k]?.source ?? "text",
                                      warning: sanity.ok ? undefined : sanity.warning
                                    }
                                  }));
                                }}
                              />
                              {m?.warning ? (
                                <small className="bs-rev-warn">{m.warning}</small>
                              ) : conf < LOW_CONF_THRESHOLD ? (
                                <small className="bs-rev-warn">
                                  Low confidence (&lt; {LOW_CONF_THRESHOLD}%) — verify before applying
                                </small>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                      <div className="bs-row" style={{ marginTop: 10 }}>
                        {verifiedCount > 0 && (
                          <button type="button" className="bs-btn ok" onClick={() => handleApplyDraft(false)}>
                            Apply verified ({verifiedCount})
                          </button>
                        )}
                        {flaggedCount > 0 && (
                          <button type="button" className="bs-btn alt" onClick={() => handleApplyDraft(true)}>
                            Apply all after review ({entries.length})
                          </button>
                        )}
                        <button
                          type="button"
                          className="bs-btn alt"
                          onClick={() => {
                            setOcrDraft({});
                            setOcrMeta({});
                          }}
                        >
                          Discard draft
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          <div className="bs-card">
            <div className="bs-row-between" style={{ marginBottom: 10 }}>
              <h2>Your current bag inventory</h2>
              <button type="button" className="bs-btn danger" onClick={handleClearValues}>
                Clear values
              </button>
            </div>
            {BAG_GROUPS.map((g) => (
              <div key={g.title} style={{ marginBottom: 16 }}>
                <h3>{g.title}</h3>
                <div className="bs-grid">
                  {g.items.map((k) => {
                    const id = `bi_${k.replace(/\W+/g, "_")}`;
                    return (
                      <div key={k}>
                        <label htmlFor={id}>{k}</label>
                        <input
                          id={id}
                          type="text"
                          inputMode="decimal"
                          placeholder="0"
                          value={inputs[k] ?? ""}
                          onChange={(e) => handleFieldChange(k, e.target.value)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "gaps" && (
        <section>
          <div className="bs-card glow">
            <div className="bs-row-between">
              <div>
                <h2>Bag vs Growth Planner &ldquo;My Plan&rdquo;</h2>
                <p className="bs-note" style={{ margin: 0 }}>
                  Automatically reads your saved <strong>My Plan</strong> list from Growth Planner
                  and shows what you already cover vs what is still missing.
                </p>
              </div>
              <Link className="bs-btn alt" href="/planner">
                Edit My Plan ↗
              </Link>
            </div>

            <div style={{ marginTop: 14 }}>
              {!planKeys.length ? (
                <div className="bs-empty">
                  Your Growth Planner <strong>My Plan</strong> is empty. Open any calculator, tap{" "}
                  <strong>Add to my plan</strong>, then come back here.
                </div>
              ) : (
                <div className="bs-scroll">
                  <table className="bs-table">
                    <thead>
                      <tr>
                        <th>Resource</th>
                        <th>Needed (Plan)</th>
                        <th>In Bag</th>
                        <th>Still Needed</th>
                        <th>Progress</th>
                      </tr>
                    </thead>
                    <tbody>
                      {planKeys.map((k) => {
                        const need = planNeeds[k];
                        const have = store.inv[k] || 0;
                        const gap = Math.max(0, need - have);
                        const pct = need > 0 ? Math.min(100, (have / need) * 100) : 100;
                        const cls = pct >= 100 ? "" : pct >= 50 ? "low" : "bad";
                        return (
                          <tr key={k}>
                            <td>
                              <strong>{k}</strong>
                            </td>
                            <td>{need >= 1e6 ? fmtC(need) : fmtN(need)}</td>
                            <td>{have >= 1e6 ? fmtC(have) : fmtN(have)}</td>
                            <td className={gap ? "bad" : "ok"}>
                              {gap ? (gap >= 1e6 ? fmtC(gap) : fmtN(gap)) : "Covered ✓"}
                            </td>
                            <td style={{ minWidth: 130 }}>
                              <div className={`bs-bar ${cls}`}>
                                <div style={{ width: `${pct.toFixed(1)}%` }} />
                              </div>
                              <span className="bs-note">{pct.toFixed(0)}%</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {tab === "history" && (
        <section>
          <div className="bs-card glow">
            <div className="bs-row-between" style={{ marginBottom: 10 }}>
              <h2>Saved bag snapshots</h2>
              <button type="button" className="bs-btn ok" onClick={handleSaveSnapshot}>
                + Save Current Bag
              </button>
            </div>
            <div className="bs-scroll">
              {!store.snaps.length ? (
                <div className="bs-empty">No saved snapshots yet.</div>
              ) : (
                <table className="bs-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Items Tracked</th>
                      <th>Top Items</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {store.snaps.map((s, idx) => {
                      const ks = Object.keys(s.inv || {});
                      const preview = ks
                        .slice(0, 3)
                        .map((k) => `${k}: ${fmtC(s.inv[k])}`)
                        .join(" · ");
                      return (
                        <tr key={s.id}>
                          <td>
                            <strong>{s.date}</strong>
                          </td>
                          <td>{ks.length}</td>
                          <td className="bs-note" style={{ textAlign: "left" }}>
                            {preview}
                          </td>
                          <td>
                            <div className="bs-row" style={{ justifyContent: "flex-end" }}>
                              {idx < store.snaps.length - 1 && (
                                <button
                                  type="button"
                                  className="bs-btn alt"
                                  onClick={() => setDiffIdx(idx)}
                                >
                                  Diff vs Prev
                                </button>
                              )}
                              <button
                                type="button"
                                className="bs-btn danger"
                                onClick={() => {
                                  const nextSnaps = store.snaps.filter((x) => x.id !== s.id);
                                  persistStore({ ...store, snaps: nextSnaps });
                                  if (diffIdx === idx) setDiffIdx(null);
                                }}
                              >
                                Del
                              </button>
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

          {curSnap && prevSnap && (
            <div className="bs-card">
              <h2>
                Diff: {prevSnap.date} → {curSnap.date}
              </h2>
              <div className="bs-scroll">
                <table className="bs-table">
                  <thead>
                    <tr>
                      <th>Resource</th>
                      <th>Before</th>
                      <th>After</th>
                      <th>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diffKeys.map((k) => {
                      const a = prevSnap.inv[k] || 0;
                      const b = curSnap.inv[k] || 0;
                      const d = b - a;
                      return (
                        <tr key={k}>
                          <td>
                            <strong>{k}</strong>
                          </td>
                          <td>{fmtC(a)}</td>
                          <td>{fmtC(b)}</td>
                          <td className={d > 0 ? "ok" : d < 0 ? "bad" : ""}>
                            {d > 0 ? "+" : ""}
                            {fmtC(d)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      <p className="bs-disclaimer">
        Bag Scanner · Server 248 · Screenshots stay on your device and are never uploaded to any
        server.
      </p>

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
