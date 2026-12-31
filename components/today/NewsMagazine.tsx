"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { IconCheck } from "@/components/reports/ReportMicros";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import {
  DEFAULT_NEWS_ARTICLES,
  NEWS_CATEGORY_META,
  sanitizeNewsConfig,
  type NewsArticle,
  type NewsCategory,
  type NewsConfig,
  type NewsHistoryEntry
} from "@/lib/news/config-schema";

const NewsEditorModal = dynamic(
  () => import("@/components/today/NewsEditorModal").then((m) => m.NewsEditorModal),
  { ssr: false }
);

function makeBlankArticle(): NewsArticle {
  return {
    id: "",
    title: "",
    badge: "7-DAY BRIEF",
    category: "dos-donts",
    accent: "#f3c46b",
    dateLabel: "Upcoming · 7 Days · Reset 00:00 ST",
    pinned: false,
    summary: "",
    body: "",
    dos: [""],
    donts: [""],
    ctaLabel: "",
    ctaHref: "",
    coverImage: null
  };
}

function buildCopySummary(a: NewsArticle): string {
  const lines = [`[${a.badge}] ${a.title}`];
  if (a.dateLabel) lines.push(a.dateLabel);
  if (a.summary) lines.push("", a.summary);
  if (a.dos.length) {
    lines.push("", "DO'S:");
    a.dos.forEach((d) => lines.push(`✓ ${d}`));
  }
  if (a.donts.length) {
    lines.push("", "DON'TS:");
    a.donts.forEach((d) => lines.push(`✗ ${d}`));
  }
  return lines.join("\n");
}

export function NewsMagazine({ onToast }: { onToast: (msg: string) => void }) {
  const reduced = useReducedMotion();
  const [liveConfig, setLiveConfig] = useState<NewsConfig>({});
  const [configSource, setConfigSource] = useState<"default" | "db">("default");
  const [configConfigured, setConfigConfigured] = useState<boolean | null>(null);
  const [filter, setFilter] = useState<"all" | NewsCategory>("all");
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Memory-only ADMIN_SECRET (cleared immediately on tab hide or pagehide)
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminSecret, setAdminSecret] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [historyList, setHistoryList] = useState<NewsHistoryEntry[]>([]);
  const [editorArticle, setEditorArticle] = useState<NewsArticle | null>(null);
  const [editorIsNew, setEditorIsNew] = useState(false);

  const lockAdmin = (msg?: string) => {
    setAdminUnlocked(false);
    setAdminSecret("");
    setEditorArticle(null);
    setHistoryList([]);
    if (msg) onToast(msg);
  };

  useEffect(() => {
    fetch("/api/news/config")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad status"))))
      .then((data: { config?: unknown; source?: "db" | "default"; configured?: boolean }) => {
        if (typeof data?.configured === "boolean") setConfigConfigured(data.configured);
        if (data?.source === "db") {
          const checked = sanitizeNewsConfig(data.config);
          if (checked.valid) {
            setLiveConfig(checked.config);
            setConfigSource("db");
            return;
          }
        }
        setLiveConfig({});
        setConfigSource("default");
      })
      .catch(() => {
        setLiveConfig({});
        setConfigSource("default");
      });
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) lockAdmin();
    };
    const onHide = () => lockAdmin();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditorArticle(null);
        setActiveArticle(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const allArticles = useMemo(() => {
    const deleted = new Set(liveConfig.deletedIds || []);
    const updated = liveConfig.updated || {};
    const added = liveConfig.added || [];
    const base = DEFAULT_NEWS_ARTICLES.filter((a) => !deleted.has(a.id)).map((a) =>
      updated[a.id] ? updated[a.id] : a
    );
    const seen = new Set(base.map((a) => a.id));
    for (const a of added) {
      if (a?.id && !deleted.has(a.id) && !seen.has(a.id)) {
        seen.add(a.id);
        base.unshift(updated[a.id] ? updated[a.id] : a);
      }
    }
    return [...base].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [liveConfig]);

  const existingIds = useMemo(() => new Set(allArticles.map((a) => a.id)), [allArticles]);

  const filtered = useMemo(
    () => (filter === "all" ? allArticles : allArticles.filter((a) => a.category === filter)),
    [allArticles, filter]
  );

  const lead = filtered[0] ?? null;
  const sideIssues = filtered.slice(1);

  const handleToggleAdmin = async () => {
    if (adminUnlocked) {
      lockAdmin("Dispatch locked (read-only)");
      return;
    }
    const entered = window.prompt(
      "Enter your server ADMIN_SECRET to publish News & Announcements to ALL players (kept in memory only):"
    );
    if (!entered?.trim()) return;
    const sec = entered.trim();
    setAdminBusy(true);
    try {
      const res = await fetch("/api/news/config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sec}`
        },
        body: JSON.stringify({ action: "history" })
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        configured?: boolean;
        history?: NewsHistoryEntry[];
      };
      if (!res.ok) {
        onToast(data.error || "Invalid ADMIN_SECRET");
        return;
      }
      setAdminSecret(sec);
      setAdminUnlocked(true);
      if (typeof data.configured === "boolean") setConfigConfigured(data.configured);
      if (Array.isArray(data.history)) setHistoryList(data.history);
      onToast("Dispatch unlocked · Edits publish live to all players!");
    } catch {
      onToast("Could not verify ADMIN_SECRET right now.");
    } finally {
      setAdminBusy(false);
    }
  };

  const publishConfig = async (next: NewsConfig, msg: string) => {
    if (!adminSecret) {
      onToast("Unlock Dispatch Admin first.");
      return;
    }
    setAdminBusy(true);
    try {
      const res = await fetch("/api/news/config", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminSecret}`
        },
        body: JSON.stringify(next)
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        config?: unknown;
        history?: NewsHistoryEntry[];
      };
      if (!res.ok) {
        if (res.status === 401) lockAdmin();
        onToast(data.error || "Could not publish bulletin.");
        return;
      }
      const checked = sanitizeNewsConfig(data.config ?? next);
      if (checked.valid) {
        setLiveConfig(checked.config);
        setConfigSource("db");
      }
      if (Array.isArray(data.history)) setHistoryList(data.history);
      setEditorArticle(null);
      onToast(`${msg} — live for all players!`);
    } catch {
      onToast("Network error — could not publish.");
    } finally {
      setAdminBusy(false);
    }
  };

  const handleSave = async (article: NewsArticle) => {
    const isStarter = DEFAULT_NEWS_ARTICLES.some((a) => a.id === article.id);
    const next: NewsConfig = {
      added: [...(liveConfig.added || [])],
      updated: { ...(liveConfig.updated || {}) },
      deletedIds: (liveConfig.deletedIds || []).filter((x) => x !== article.id)
    };
    if (isStarter) {
      next.updated![article.id] = article;
    } else {
      const idx = next.added!.findIndex((a) => a.id === article.id);
      if (idx >= 0) next.added![idx] = article;
      else next.added!.push(article);
    }
    if (activeArticle?.id === article.id) setActiveArticle(article);
    await publishConfig(next, `Published "${article.title}"`);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this bulletin for ALL players?")) return;
    const isStarter = DEFAULT_NEWS_ARTICLES.some((a) => a.id === id);
    const next: NewsConfig = {
      added: (liveConfig.added || []).filter((a) => a.id !== id),
      updated: { ...(liveConfig.updated || {}) },
      deletedIds: [...(liveConfig.deletedIds || [])]
    };
    delete next.updated![id];
    if (isStarter && !next.deletedIds!.includes(id)) next.deletedIds!.push(id);
    if (activeArticle?.id === id) setActiveArticle(null);
    await publishConfig(next, "Bulletin deleted");
  };

  const handleRestorePrevious = async () => {
    if (!adminSecret) return;
    if (!window.confirm("Restore the previous Dispatch version for ALL players?")) return;
    setAdminBusy(true);
    try {
      const res = await fetch("/api/news/config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminSecret}`
        },
        body: JSON.stringify({ action: "restore" })
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        config?: unknown;
        history?: NewsHistoryEntry[];
      };
      if (!res.ok) {
        if (res.status === 401) lockAdmin();
        onToast(data.error || "No previous version found.");
        return;
      }
      const checked = sanitizeNewsConfig(data.config ?? {});
      setLiveConfig(checked.valid ? checked.config : {});
      setConfigSource(checked.valid && Object.keys(checked.config).length > 0 ? "db" : "default");
      if (Array.isArray(data.history)) setHistoryList(data.history);
      onToast("Restored previous Dispatch version!");
    } catch {
      onToast("Network error.");
    } finally {
      setAdminBusy(false);
    }
  };

  const handleCopyArticle = async (a: NewsArticle) => {
    if (!navigator.clipboard?.writeText) {
      onToast("Copy unavailable on this browser.");
      return;
    }
    try {
      await navigator.clipboard.writeText(buildCopySummary(a));
      setCopiedId(a.id);
      onToast("Brief copied for alliance chat!");
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      onToast("Copy unavailable.");
    }
  };

  return (
    <section className="news-mag" aria-label="Server 248 Dispatch news and announcements">
      {/* Editorial Masthead */}
      <div className="news-masthead">
        <div className="news-mast-left">
          <div className="news-eyebrow">
            <i className="rp-live-dot" aria-hidden="true" />
            <span>SERVER 248 · BRIEFING MAGAZINE</span>
          </div>
          <h2 className="news-brand">S248 DISPATCH</h2>
        </div>

        <div className="news-mast-right">
          <div className="news-cats" role="tablist" aria-label="Filter announcements">
            {(
              [
                ["all", "All"],
                ["dos-donts", "Do's & Don'ts"],
                ["event", "Events"],
                ["alert", "Alerts"],
                ["guide", "Guides"]
              ] as const
            ).map(([id, lbl]) => {
              const active = filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`news-cat-btn ${active ? "is-active" : ""}`}
                  onClick={() => setFilter(id)}
                >
                  {active && (
                    <motion.span
                      layoutId="news-cat-glide"
                      className="news-cat-glide"
                      transition={{ type: "spring", stiffness: 450, damping: 32 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="news-cat-lbl">{lbl}</span>
                </button>
              );
            })}
          </div>

          <MagneticButton
            type="button"
            strength={0.16}
            disabled={adminBusy}
            className={`lock-btn ${adminUnlocked ? "unlocked" : ""}`}
            onClick={() => void handleToggleAdmin()}
          >
            {adminUnlocked ? "🔓 Lock News" : "🔒 Admin"}
          </MagneticButton>
        </div>
      </div>

      {/* Admin Publish Strip */}
      <AnimatePresence>
        {adminUnlocked && (
          <motion.div
            className="admin-strip"
            style={{ marginBottom: 14, borderRadius: 10 }}
            initial={reduced ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <button
              type="button"
              className="sm-link"
              onClick={() => {
                setEditorIsNew(true);
                setEditorArticle(makeBlankArticle());
              }}
            >
              + Post New Bulletin
            </button>
            {historyList.length > 0 && (
              <button
                type="button"
                className="sm-link"
                disabled={adminBusy}
                onClick={() => void handleRestorePrevious()}
              >
                ↺ Restore previous ({historyList.length})
              </button>
            )}
            {configSource === "db" && (
              <button
                type="button"
                className="sm-link"
                disabled={adminBusy}
                onClick={() => {
                  if (!window.confirm("Reset all Dispatch issues back to starter templates?")) return;
                  void publishConfig({}, "Dispatch reset");
                }}
              >
                Reset Defaults
              </button>
            )}
            <span className="hr-admin-hint">
              {configConfigured === false
                ? "Add DATABASE_URL in Vercel & run npm run db:migrate."
                : "LIVE · Secret stays in memory only (cleared when tab hides)."}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Editorial Grid: Featured Lead Cover + Stacked Issue Rail */}
      {lead ? (
        <div className={`news-grid ${sideIssues.length === 0 && !adminUnlocked ? "is-single" : ""}`}>
          <motion.article
            layout
            className="news-lead"
            style={{ ["--na" as string]: lead.accent } as CSSProperties}
            whileHover={reduced ? undefined : { y: -4 }}
            whileTap={reduced ? undefined : { scale: 0.99 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            role="button"
            tabIndex={0}
            onClick={() => setActiveArticle(lead)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setActiveArticle(lead);
              }
            }}
          >
            {lead.coverImage ? (
              <img src={lead.coverImage} alt="" className="news-lead-cover" />
            ) : (
              <div
                className="news-lead-art"
                style={{
                  background: `radial-gradient(ellipse 85% 75% at 88% 14%, ${lead.accent}3d, #0b0d12 72%)`
                }}
                aria-hidden="true"
              />
            )}
            <div className="news-lead-scrim" aria-hidden="true" />
            <div className="news-lead-body">
              <div className="news-lead-top">
                <div className="news-badges">
                  {lead.pinned && <span className="news-pin-pill">★ PINNED</span>}
                  <span className="news-badge">{lead.badge}</span>
                </div>
                {adminUnlocked && (
                  <button
                    type="button"
                    className="gcal-act-btn"
                    aria-label={`Edit ${lead.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditorIsNew(false);
                      setEditorArticle(lead);
                    }}
                  >
                    ✎
                  </button>
                )}
              </div>

              <div className="news-lead-copy">
                {lead.dateLabel && <div className="news-date">{lead.dateLabel}</div>}
                <h3>{lead.title}</h3>
                {lead.summary && <p>{lead.summary}</p>}
              </div>

              <div className="news-lead-foot">
                <div className="news-counts">
                  {lead.dos.length > 0 && (
                    <span className="news-count-do">✓ {lead.dos.length} Do&apos;s</span>
                  )}
                  {lead.donts.length > 0 && (
                    <span className="news-count-dont">✗ {lead.donts.length} Don&apos;ts</span>
                  )}
                </div>
                <span className="news-read-cta">
                  Read Full Brief <span className="news-arrow" aria-hidden="true">→</span>
                </span>
              </div>
            </div>
          </motion.article>

          <div className="news-rail">
            {sideIssues.map((a, idx) => (
              <motion.article
                key={a.id}
                layout
                className="news-card"
                style={{ ["--na" as string]: a.accent } as CSSProperties}
                initial={reduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: reduced ? 0 : idx * 0.04, duration: 0.22 }}
                whileHover={reduced ? undefined : { y: -3 }}
                whileTap={reduced ? undefined : { scale: 0.985 }}
                role="button"
                tabIndex={0}
                onClick={() => setActiveArticle(a)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveArticle(a);
                  }
                }}
              >
                {a.coverImage && <img src={a.coverImage} alt="" className="news-card-thumb" />}
                <div className="news-card-body">
                  <div className="news-lead-top">
                    <span className="news-badge">{a.badge}</span>
                    {adminUnlocked && (
                      <button
                        type="button"
                        className="gcal-act-btn"
                        aria-label={`Edit ${a.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditorIsNew(false);
                          setEditorArticle(a);
                        }}
                      >
                        ✎
                      </button>
                    )}
                  </div>
                  <h3>{a.title}</h3>
                  {a.summary && <p>{a.summary}</p>}
                  <div className="news-card-foot">
                    <span>{a.dateLabel || NEWS_CATEGORY_META[a.category].label}</span>
                    <span className="news-arrow" aria-hidden="true">→</span>
                  </div>
                </div>
              </motion.article>
            ))}

            {adminUnlocked && (
              <button
                type="button"
                className="news-add-card"
                onClick={() => {
                  setEditorIsNew(true);
                  setEditorArticle(makeBlankArticle());
                }}
              >
                <span>+</span>
                <strong>New Bulletin</strong>
                <small>Events, Do&apos;s &amp; Don&apos;ts, alerts…</small>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="news-empty">
          No bulletins in this category yet.
          {adminUnlocked && (
            <button
              type="button"
              className="sm-link"
              style={{ marginLeft: 10 }}
              onClick={() => {
                setEditorIsNew(true);
                setEditorArticle(makeBlankArticle());
              }}
            >
              + Post One
            </button>
          )}
        </div>
      )}

      {/* Magazine Reader Modal */}
      <AnimatePresence>
        {activeArticle && (
          <motion.div
            className="pmodal"
            role="dialog"
            aria-modal="true"
            aria-label={activeArticle.title}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveArticle(null);
            }}
          >
            <motion.div
              className="hf-box news-reader-box"
              style={{ borderColor: activeArticle.accent }}
              initial={reduced ? false : { opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: "spring", stiffness: 350, damping: 28 }}
            >
              <div className="hf-sticky-top">
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  {activeArticle.pinned && <span className="news-pin-pill">★ PINNED</span>}
                  <span
                    className="news-badge"
                    style={{ borderColor: activeArticle.accent, color: activeArticle.accent }}
                  >
                    {activeArticle.badge}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {adminUnlocked && (
                    <button
                      type="button"
                      className="hr-act-btn on"
                      style={{ minHeight: 38, padding: "0 12px" }}
                      onClick={() => {
                        setEditorIsNew(false);
                        setEditorArticle(activeArticle);
                      }}
                    >
                      ✎ Edit
                    </button>
                  )}
                  <button
                    type="button"
                    className="hf-close"
                    aria-label="Close bulletin"
                    onClick={() => setActiveArticle(null)}
                  >
                    ×
                  </button>
                </div>
              </div>

              {activeArticle.coverImage && (
                <img src={activeArticle.coverImage} alt="" className="news-reader-cover" />
              )}

              {activeArticle.dateLabel && (
                <div className="news-date" style={{ color: activeArticle.accent, marginBottom: 6 }}>
                  {activeArticle.dateLabel}
                </div>
              )}
              <h2 className="hf-name" style={{ marginBottom: 10 }}>{activeArticle.title}</h2>
              {activeArticle.summary && <p className="news-reader-lead">{activeArticle.summary}</p>}
              {activeArticle.body && <p className="news-reader-body">{activeArticle.body}</p>}

              {(activeArticle.dos.length > 0 || activeArticle.donts.length > 0) && (
                <div className="news-dd-read">
                  {activeArticle.dos.length > 0 && (
                    <div className="news-dd-panel is-do">
                      <h4>✓ DO&apos;S</h4>
                      <ul>
                        {activeArticle.dos.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {activeArticle.donts.length > 0 && (
                    <div className="news-dd-panel is-dont">
                      <h4>✗ DON&apos;TS</h4>
                      <ul>
                        {activeArticle.donts.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="news-reader-foot">
                <button
                  type="button"
                  className={`rp-btn alt sm news-copy-btn ${copiedId === activeArticle.id ? "is-ok" : ""}`}
                  onClick={() => void handleCopyArticle(activeArticle)}
                >
                  {copiedId === activeArticle.id ? (
                    <>
                      <IconCheck />
                      <span>Copied for Chat</span>
                    </>
                  ) : (
                    <span>Copy Brief for Alliance Chat</span>
                  )}
                </button>
                {activeArticle.ctaHref && activeArticle.ctaLabel && (
                  <Link
                    href={activeArticle.ctaHref}
                    className="cta"
                    onClick={() => setActiveArticle(null)}
                  >
                    {activeArticle.ctaLabel} →
                  </Link>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lazy-loaded Admin Editor */}
      <AnimatePresence>
        {editorArticle && adminUnlocked && (
          <NewsEditorModal
            key={editorIsNew ? "new-news" : editorArticle.id}
            initial={editorArticle}
            isNew={editorIsNew}
            existingIds={existingIds}
            busy={adminBusy}
            onSave={handleSave}
            onDelete={handleDelete}
            onClose={() => setEditorArticle(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
