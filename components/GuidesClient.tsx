"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GuideFallbackIcon } from "@/components/guides/GuideIcons";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import { GUIDES_COPY } from "@/content/copy";
import {
  DEFAULT_SPECIAL_GUIDES,
  sanitizeGuidesConfig,
  type CustomGuideEntry,
  type GuidePillar,
  type GuidesConfig,
  type GuidesHistoryEntry
} from "@/lib/guides/config-schema";
import {
  deleteAdminPreviewCover,
  getAdminPreviewCover,
  saveAdminPreviewCover
} from "@/lib/guides/cover-preview";
import {
  GUIDE_CARDS,
  GUIDE_CHECKLISTS,
  GUIDE_COMPARE_ROWS,
  GUIDE_GORILLA_RATIOS,
  GUIDE_PLAYBOOKS,
  SHARED_EVENT_LIST,
  getSharedEvent,
  type GuideCard,
  type GuideDeckMode,
  type GuideMode,
  type GuideNote,
  type GuidesStore
} from "@/lib/guides/events";
import { formatUtcSlot, getLocalTimeZone, type TimeDisplayMode } from "@/lib/guides/time";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import { DEFAULT_PROFILE, type ProfileData } from "@/lib/types";

const GuideEditorModal = dynamic(
  () => import("@/components/guides/GuideEditorModal").then((m) => m.GuideEditorModal),
  { ssr: false }
);

const PLAYER_SUB_MODES: GuideMode[] = ["f2p", "average", "whale", "compare", "matrix", "notes"];

function makeBlankGuide(pillar: GuidePillar): CustomGuideEntry {
  return {
    id: "",
    pillar,
    title: "",
    tag: pillar === "special" ? "SPECIAL EVENT" : pillar === "event" ? "EVENT GUIDE" : "PLAYER GUIDE",
    summary: "",
    body: "",
    tips: [""],
    accent: pillar === "special" ? "#51cf66" : pillar === "event" ? "#ff6b6b" : "#e6be6a",
    coverImage: null,
    scheduleNote: ""
  };
}

const DECK_MODES: GuideDeckMode[] = ["events", "f2p", "average", "whale"];

const BREAKPOINT_ROWS: { sys: string; stage: string; detail: string; badges: { cls: string; txt: string }[] }[] = [
  { sys: "VIP", stage: "VIP 3 / 4 / 6", detail: "VIP 3 unlocks Max Upgrade · VIP 4 gives +12% build speed · VIP 6 adds March Queue +1 and Steel Torrent skin", badges: [{ cls: "f2p", txt: "F2P" }, { cls: "avg", txt: "Avg" }, { cls: "whl", txt: "Whale" }] },
  { sys: "VIP", stage: "VIP 9 / 10 / 12", detail: "VIP 9 (+11% DEF, +22% build) · VIP 10 (+13% ATK) · VIP 12 (+17% Lethality + 5 skins · 9.6M EXP / 19.2M Diamonds)", badges: [{ cls: "avg", txt: "9–10" }, { cls: "whl", txt: "12" }] },
  { sys: "Hero Star", stage: "Recruit → 5★", detail: "1★ 20 · 2★ 40 · 3★ 115 · 4★ 300 · 5★ 600 (1,075 shards per hero)", badges: [{ cls: "f2p", txt: "1 Trio" }, { cls: "avg", txt: "5★ Lead" }, { cls: "whl", txt: "All" }] },
  { sys: "Forticlad", stage: "FC 1–5 vs 6–10", detail: "5 steps per level · Advanced Cores begin at FC 6", badges: [{ cls: "f2p", txt: "FC 5" }, { cls: "avg", txt: "6–8" }, { cls: "whl", txt: "10" }] },
  { sys: "FC Lab", stage: "Lv 2 → Lv 5", detail: "Lv 2: T1/T2 3→4 · Lv 3: T2 7→8 · Lv 4: T3 · Lv 5: T4 (T11 Bastion unlock)", badges: [{ cls: "f2p", txt: "1 Troop" }, { cls: "avg", txt: "1–2" }, { cls: "whl", txt: "All 3" }] },
  { sys: "Hyperalloy", stage: "Daily exchange", detail: "265,000 Gold Cards = 50 Hyperalloy · 2,500 Forticlad Cores = 3,000 Hyperalloy", badges: [{ cls: "f2p", txt: "Careful" }, { cls: "whl", txt: "Active" }] },
  { sys: "Tome Trove", stage: "Lv 3 / 6 / 9 / 12", detail: "6-tome set bonus: Lv 3 (+12%), Lv 6 (+23%), Lv 9 (+34%), Lv 12 (+45%)", badges: [{ cls: "f2p", txt: "3–6" }, { cls: "avg", txt: "6–9" }, { cls: "whl", txt: "12" }] },
  { sys: "Equipment", stage: "Lv 11 → Lv 20", detail: "Gears only 1–10 · Magnets begin at Lv 11+ (shared with Hero Equip 100–200)", badges: [{ cls: "f2p", txt: "10" }, { cls: "avg", txt: "11–15" }, { cls: "whl", txt: "20" }] },
  { sys: "Satellites", stage: "BT10 → BT90", detail: "R (40), SR (60), SSR (90) · Planet Coins needed every 10 levels", badges: [{ cls: "f2p", txt: "R/SR" }, { cls: "avg", txt: "1 SSR" }, { cls: "whl", txt: "SSR 90" }] },
  { sys: "Collection", stage: "Exotic → T4", detail: "Legendary trove coins begin at Exotic (6 pieces total)", badges: [{ cls: "f2p", txt: "Slow" }, { cls: "whl", txt: "Exotic T4" }] }
];

const DEFAULT_STORE: GuidesStore = {
  f2pDone: {},
  avgDone: {},
  whlDone: {},
  notes: [],
  cardNotes: {}
};

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function Accordion({
  title,
  defaultOpen = false,
  children
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`gd-acc ${open ? "open" : ""}`}>
      <button
        type="button"
        className="gd-acc-btn"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{title}</span>
        <span className="gd-pm" aria-hidden="true">
          {open ? "−" : "+"}
        </span>
      </button>
      {open && <div className="gd-acc-body">{children}</div>}
    </div>
  );
}

export function GuidesClient() {
  const reduced = useReducedMotion();
  const [pillar, setPillar] = useState<GuidePillar>("event");
  const [mode, setMode] = useState<GuideMode>("events");
  const [store, setStore] = useState<GuidesStore>(DEFAULT_STORE);
  const [profile, setProfile] = useState<ProfileData>(DEFAULT_PROFILE);
  const [snap, setSnap] = useState({ planCount: 0, bagLabel: "–", kd: "–" });
  const [activeCard, setActiveCard] = useState<GuideCard | null>(null);
  const [activeCustom, setActiveCustom] = useState<CustomGuideEntry | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [timeMode, setTimeMode] = useState<TimeDisplayMode>("st");
  const [localTz, setLocalTz] = useState("UTC");
  const [todayIdx, setTodayIdx] = useState(0);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});
  const [adminMode, setAdminMode] = useState(false);

  // Shared Neon Postgres Admin Config (memory-only ADMIN_SECRET, cleared when tab hides)
  const [liveConfig, setLiveConfig] = useState<GuidesConfig>({});
  const [configSource, setConfigSource] = useState<"default" | "db">("default");
  const [configConfigured, setConfigConfigured] = useState<boolean | null>(null);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminSecret, setAdminSecret] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [historyList, setHistoryList] = useState<GuidesHistoryEntry[]>([]);
  const [editorEntry, setEditorEntry] = useState<CustomGuideEntry | null>(null);
  const [editorIsNew, setEditorIsNew] = useState(false);
  const [toast, setToast] = useState("");

  // Alliance notes form state
  const [editId, setEditId] = useState<string | null>(null);
  const [ntTitle, setNtTitle] = useState("");
  const [ntCat, setNtCat] = useState("General");
  const [ntAuthor, setNtAuthor] = useState("");
  const [ntBody, setNtBody] = useState("");
  const [ntFilter, setNtFilter] = useState("all");
  const [ntSearch, setNtSearch] = useState("");

  const previewInputRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2100);
  };

  useEffect(() => {
    setLocalTz(getLocalTimeZone());
    setTodayIdx((new Date().getDay() + 6) % 7);
    const params = new URLSearchParams(window.location.search);
    if (params.get("admin") === "1") setAdminMode(true);

    const saved = readJson<Partial<GuidesStore> | null>(KEYS.GUIDE, null);
    if (saved && typeof saved === "object") {
      setStore({
        f2pDone: saved.f2pDone && typeof saved.f2pDone === "object" ? saved.f2pDone : {},
        avgDone: saved.avgDone && typeof saved.avgDone === "object" ? saved.avgDone : {},
        whlDone: saved.whlDone && typeof saved.whlDone === "object" ? saved.whlDone : {},
        notes: Array.isArray(saved.notes) ? saved.notes : [],
        cardNotes: saved.cardNotes && typeof saved.cardNotes === "object" ? saved.cardNotes : {}
      });
    }

    const prof = readJson<ProfileData | null>(KEYS.PROFILE, null);
    if (prof && prof.name) {
      setProfile({ ...DEFAULT_PROFILE, ...prof });
      const label = prof.tag ? `[${prof.tag}] ${prof.name}` : prof.name;
      if (prof.name !== "S248 Player") setNtAuthor(label);
    }

    const plan = readJson<{ items?: [string, number][] }[]>(KEYS.PLAN, []);
    const bag = readJson<{ inv?: Record<string, number> } | null>(KEYS.BAG, null);
    const reports = readJson<{ battles?: { myLoss?: number; enLoss?: number }[] } | null>(KEYS.REPORTS, null);
    const need: Record<string, number> = {};
    if (Array.isArray(plan)) {
      plan.forEach((p) => (p.items || []).forEach(([k, v]) => (need[k] = (need[k] || 0) + v)));
    }
    const keys = Object.keys(need);
    const bagInv = bag?.inv || {};
    const cov = keys.filter((k) => (bagInv[k] || 0) >= need[k]).length;
    const battles = reports?.battles || [];
    const ml = battles.reduce((a, x) => a + (x.myLoss || 0), 0);
    const el = battles.reduce((a, x) => a + (x.enLoss || 0), 0);
    const kd = ml > 0 ? `${(el / ml).toFixed(2)}x` : el > 0 ? "∞" : "–";
    setSnap({
      planCount: Array.isArray(plan) ? plan.length : 0,
      bagLabel: keys.length ? `${cov}/${keys.length}` : "–",
      kd
    });

    const syncHash = () => {
      const h = window.location.hash.replace(/^#/, "");
      if (h === "special") {
        setPillar("special");
      } else if (PLAYER_SUB_MODES.includes(h as GuideMode)) {
        setPillar("player");
        setMode(h as GuideMode);
      } else if (h === "events") {
        setPillar("event");
        setMode("events");
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);

    // Fetch live shared guides config (special events, extra/edited guides, covers)
    fetch("/api/guides/config")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad status"))))
      .then((data: { config?: unknown; source?: "db" | "default"; configured?: boolean }) => {
        if (typeof data?.configured === "boolean") setConfigConfigured(data.configured);
        if (data?.source === "db") {
          const checked = sanitizeGuidesConfig(data.config);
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

    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const lockAdmin = (msg?: string) => {
    setAdminUnlocked(false);
    setAdminSecret("");
    setEditorEntry(null);
    setHistoryList([]);
    if (msg) showToast(msg);
  };

  useEffect(() => {
    const clearOnHide = () => {
      if (document.hidden) lockAdmin();
    };
    const clearOnPageHide = () => lockAdmin();
    document.addEventListener("visibilitychange", clearOnHide);
    window.addEventListener("pagehide", clearOnPageHide);
    return () => {
      document.removeEventListener("visibilitychange", clearOnHide);
      window.removeEventListener("pagehide", clearOnPageHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mergedCustomGuides = useMemo(() => {
    const deleted = new Set(liveConfig.deletedIds || []);
    const updated = liveConfig.updated || {};
    const added = liveConfig.added || [];
    const base = DEFAULT_SPECIAL_GUIDES.filter((g) => !deleted.has(g.id)).map((g) =>
      updated[g.id] ? updated[g.id] : g
    );
    const seen = new Set(base.map((g) => g.id));
    for (const g of added) {
      if (g?.id && !deleted.has(g.id) && !seen.has(g.id)) {
        seen.add(g.id);
        base.push(updated[g.id] ? updated[g.id] : g);
      }
    }
    return base;
  }, [liveConfig]);

  const customIds = useMemo(() => new Set(mergedCustomGuides.map((g) => g.id)), [mergedCustomGuides]);
  const extraPlayerGuides = useMemo(
    () => mergedCustomGuides.filter((g) => g.pillar === "player"),
    [mergedCustomGuides]
  );
  const extraEventGuides = useMemo(
    () => mergedCustomGuides.filter((g) => g.pillar === "event"),
    [mergedCustomGuides]
  );
  const specialEventGuides = useMemo(
    () => mergedCustomGuides.filter((g) => g.pillar === "special"),
    [mergedCustomGuides]
  );

  const handleToggleAdmin = async () => {
    if (adminUnlocked) {
      lockAdmin("Guides locked (read-only)");
      return;
    }
    const entered = window.prompt(
      "Enter your server ADMIN_SECRET to edit Guides & Special Events for ALL players (kept in memory only):"
    );
    if (!entered?.trim()) return;
    const sec = entered.trim();
    setAdminBusy(true);
    try {
      const res = await fetch("/api/guides/config", {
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
        history?: GuidesHistoryEntry[];
      };
      if (!res.ok) {
        showToast(data.error || "Invalid ADMIN_SECRET");
        return;
      }
      setAdminSecret(sec);
      setAdminUnlocked(true);
      setAdminMode(true);
      if (typeof data.configured === "boolean") setConfigConfigured(data.configured);
      if (Array.isArray(data.history)) setHistoryList(data.history);
      showToast("Admin unlocked · Edits publish live to all players!");
    } catch {
      showToast("Could not verify ADMIN_SECRET right now");
    } finally {
      setAdminBusy(false);
    }
  };

  const publishGuidesConfig = async (next: GuidesConfig, toastMsg: string) => {
    if (!adminSecret) {
      showToast("Unlock Admin first.");
      return;
    }
    setAdminBusy(true);
    try {
      const res = await fetch("/api/guides/config", {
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
        history?: GuidesHistoryEntry[];
      };
      if (!res.ok) {
        if (res.status === 401) lockAdmin();
        showToast(data.error || "Could not publish guides.");
        return;
      }
      const checked = sanitizeGuidesConfig(data.config ?? next);
      if (checked.valid) {
        setLiveConfig(checked.config);
        setConfigSource("db");
      }
      if (Array.isArray(data.history)) setHistoryList(data.history);
      setEditorEntry(null);
      showToast(`${toastMsg} — live for all players!`);
    } catch {
      showToast("Network error — could not publish.");
    } finally {
      setAdminBusy(false);
    }
  };

  const handleSaveCustomGuide = async (entry: CustomGuideEntry) => {
    const isStarter = DEFAULT_SPECIAL_GUIDES.some((g) => g.id === entry.id);
    const next: GuidesConfig = {
      added: [...(liveConfig.added || [])],
      updated: { ...(liveConfig.updated || {}) },
      deletedIds: (liveConfig.deletedIds || []).filter((x) => x !== entry.id)
    };
    if (isStarter) {
      next.updated![entry.id] = entry;
    } else {
      const idx = next.added!.findIndex((g) => g.id === entry.id);
      if (idx >= 0) next.added![idx] = entry;
      else next.added!.push(entry);
    }
    if (activeCustom?.id === entry.id) setActiveCustom(entry);
    await publishGuidesConfig(next, `Saved "${entry.title}"`);
  };

  const handleDeleteCustomGuide = async (id: string) => {
    if (!window.confirm("Delete this guide card for ALL players?")) return;
    const isStarter = DEFAULT_SPECIAL_GUIDES.some((g) => g.id === id);
    const next: GuidesConfig = {
      added: (liveConfig.added || []).filter((g) => g.id !== id),
      updated: { ...(liveConfig.updated || {}) },
      deletedIds: [...(liveConfig.deletedIds || [])]
    };
    delete next.updated![id];
    if (isStarter && !next.deletedIds!.includes(id)) next.deletedIds!.push(id);
    if (activeCustom?.id === id) setActiveCustom(null);
    await publishGuidesConfig(next, "Guide deleted");
  };

  const handleRestorePrevious = async () => {
    if (!adminSecret) return;
    if (!window.confirm("Restore the previous saved Guides version for ALL players?")) return;
    setAdminBusy(true);
    try {
      const res = await fetch("/api/guides/config", {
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
        history?: GuidesHistoryEntry[];
      };
      if (!res.ok) {
        if (res.status === 401) lockAdmin();
        showToast(data.error || "No previous version found.");
        return;
      }
      const checked = sanitizeGuidesConfig(data.config ?? {});
      setLiveConfig(checked.valid ? checked.config : {});
      setConfigSource(checked.valid && Object.keys(checked.config).length > 0 ? "db" : "default");
      if (Array.isArray(data.history)) setHistoryList(data.history);
      showToast("Restored previous guides version!");
    } catch {
      showToast("Network error.");
    } finally {
      setAdminBusy(false);
    }
  };

  // Load any admin preview covers stored locally in IndexedDB for current deck
  useEffect(() => {
    if (!DECK_MODES.includes(mode as GuideDeckMode)) return;
    const cards = GUIDE_CARDS[mode as GuideDeckMode] || [];
    let cancelled = false;
    (async () => {
      const loaded: Record<string, string> = {};
      for (const c of cards) {
        const u = await getAdminPreviewCover(c.id);
        if (u) loaded[c.id] = u;
      }
      if (!cancelled && Object.keys(loaded).length) {
        setPreviews((prev) => ({ ...prev, ...loaded }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditorEntry(null);
        setActiveCustom(null);
        setActiveCard(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const persistStore = (next: GuidesStore) => {
    setStore(next);
    writeJson(KEYS.GUIDE, next);
  };

  const switchMode = (next: GuideMode, persistStyle = false) => {
    setMode(next);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${next}`);
    }
    if (persistStyle && (next === "f2p" || next === "average" || next === "whale")) {
      const style: ProfileData["style"] =
        next === "whale" ? "Whale" : next === "average" ? "Average Spender" : "F2P";
      const nextProf = { ...profile, style };
      setProfile(nextProf);
      writeJson(KEYS.PROFILE, nextProf);
    }
  };

  const openCard = (card: GuideCard) => {
    setActiveCard(card);
    setNoteDraft(store.cardNotes[card.id] || "");
  };

  const handleUploadPreview = async (f: File) => {
    if (!activeCard) return;
    if (!f.type.startsWith("image/")) {
      showToast(GUIDES_COPY.toasts.invalidImage);
      return;
    }
    try {
      const url = await saveAdminPreviewCover(activeCard.id, f);
      setPreviews((prev) => ({ ...prev, [activeCard.id]: url }));
      showToast(GUIDES_COPY.toasts.previewSaved);
    } catch {
      showToast(GUIDES_COPY.toasts.previewError);
    }
  };

  const handleRemovePreview = async () => {
    if (!activeCard) return;
    await deleteAdminPreviewCover(activeCard.id);
    setPreviews((prev) => {
      const next = { ...prev };
      delete next[activeCard.id];
      return next;
    });
    showToast(GUIDES_COPY.toasts.previewRemoved);
  };

  const isDeck = DECK_MODES.includes(mode as GuideDeckMode);
  const deckCards = isDeck ? GUIDE_CARDS[mode as GuideDeckMode] : [];
  const checklist = mode === "f2p" || mode === "average" || mode === "whale" ? GUIDE_CHECKLISTS[mode] : null;

  const filteredNotes = useMemo(() => {
    const q = ntSearch.trim().toLowerCase();
    return store.notes.filter((n) => {
      if (ntFilter !== "all" && n.cat !== ntFilter) return false;
      if (q && !`${n.title} ${n.body} ${n.author}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [store.notes, ntFilter, ntSearch]);

  const handleSaveNote = () => {
    const title = ntTitle.trim();
    const body = ntBody.trim();
    if (!title || !body) return;
    const rec: GuideNote = {
      id: editId || uid(),
      title,
      body,
      cat: ntCat,
      author: ntAuthor.trim(),
      date: new Date().toISOString().slice(0, 10)
    };
    const nextNotes = editId
      ? store.notes.map((n) => (n.id === editId ? rec : n))
      : [rec, ...store.notes];
    persistStore({ ...store, notes: nextNotes });
    setEditId(null);
    setNtTitle("");
    setNtBody("");
    setNtCat("General");
    showToast(GUIDES_COPY.toasts.noteSaved);
  };

  const handleExportNotes = () => {
    const blob = new Blob([JSON.stringify(store.notes, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "loj-guide-notes.json";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportNotes = async (f: File) => {
    try {
      const arr = JSON.parse(await f.text()) as unknown;
      if (!Array.isArray(arr)) throw new Error("invalid");
      const seen = new Set(store.notes.map((n) => n.id));
      const merged = [...store.notes];
      for (const n of arr as Partial<GuideNote>[]) {
        if (n && n.id && n.title && n.body && !seen.has(n.id)) {
          merged.push({
            id: n.id,
            title: n.title,
            body: n.body,
            cat: n.cat || "General",
            author: n.author || "",
            date: n.date || new Date().toISOString().slice(0, 10)
          });
          seen.add(n.id);
        }
      }
      persistStore({ ...store, notes: merged });
      showToast(GUIDES_COPY.toasts.imported);
    } catch {
      showToast(GUIDES_COPY.toasts.invalidJson);
    }
  };

  const modeCopy = GUIDES_COPY.modes[mode];
  const activePlaybook = activeCard ? GUIDE_PLAYBOOKS[activeCard.id] : undefined;
  const activeSharedEvent = activeCard ? getSharedEvent(activeCard.id) : undefined;
  const activeCoverUrl = activeCard
    ? previews[activeCard.id] ||
      (!failedCovers[activeCard.id] && activeCard.coverImage ? activeCard.coverImage : null)
    : null;

  return (
    <main className="gd-wrap">
      <motion.header
        className="gd-head"
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="pl-head-row" style={{ marginBottom: 8 }}>
          <div>
            <h1 className="gd-title">{pillar === "special" ? "SPECIAL EVENTS." : modeCopy.title}</h1>
            <p className="gd-sub">
              {pillar === "special"
                ? "Limited-time & seasonal playbooks like Gator Stash, Christmas Event, and alliance specials."
                : modeCopy.sub}
            </p>
          </div>
          <MagneticButton
            type="button"
            strength={0.18}
            disabled={adminBusy}
            className={`lock-btn hr-admin-toggle ${adminUnlocked ? "unlocked" : ""}`}
            onClick={() => void handleToggleAdmin()}
          >
            {adminUnlocked ? "🔓 Lock Guides" : "🔒 Admin"}
          </MagneticButton>
        </div>

        <AnimatePresence>
          {adminUnlocked && (
            <motion.section
              className="admin-strip hr-admin-strip"
              aria-label="Guides admin controls"
              initial={reduced ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              <button
                type="button"
                className="sm-link"
                onClick={() => {
                  setEditorIsNew(true);
                  setEditorEntry(makeBlankGuide(pillar));
                }}
              >
                + Add {pillar === "special" ? "Special Event" : pillar === "event" ? "Event" : "Player"} Guide
              </button>
              {historyList.length > 0 && (
                <button type="button" className="sm-link" disabled={adminBusy} onClick={() => void handleRestorePrevious()}>
                  ↺ Restore previous ({historyList.length})
                </button>
              )}
              {configSource === "db" && (
                <button
                  type="button"
                  className="sm-link"
                  disabled={adminBusy}
                  onClick={() => {
                    if (!window.confirm("Reset all custom guides & covers back to defaults?")) return;
                    void publishGuidesConfig({}, "Guides reset");
                  }}
                >
                  Reset All Defaults
                </button>
              )}
              <span className="hr-admin-hint">
                {configConfigured === false
                  ? "Add DATABASE_URL in Vercel & run npm run db:migrate."
                  : "LIVE · Secret stays in memory only (cleared when tab hides)."}
              </span>
            </motion.section>
          )}
        </AnimatePresence>

        {/* INNOVATIVE 3-PILLAR HUB CARDS */}
        <div className="gd-pillars" role="tablist" aria-label="Guide categories">
          {(
            [
              {
                id: "player" as GuidePillar,
                num: "01",
                title: "Player Guides",
                sub: "F2P, Average Spender & Whale paths, Compare All 3 & Breakpoints",
                tags: ["F2P", "AVG", "WHALE"],
                badge: `${3 + extraPlayerGuides.length} PATHS`,
                accent: "#e6be6a"
              },
              {
                id: "event" as GuidePillar,
                num: "02",
                title: "Event Guides",
                sub: "Cage, Turmoil Surge, Crystal Clash, SvS Prep/War, Sandsea & Gorilla",
                tags: ["CAGE", "TURMOIL", "CLASH"],
                badge: `${GUIDE_CARDS.events.length + extraEventGuides.length} EVENTS`,
                accent: "#ff6b6b"
              },
              {
                id: "special" as GuidePillar,
                num: "03",
                title: "Special Event Guides",
                sub: "Gator Stash, Christmas Event, seasonal exchanges & limited specials",
                tags: ["GATOR", "XMAS", "LIMITED"],
                badge: `${specialEventGuides.length} SPECIAL${specialEventGuides.length === 1 ? "" : "S"}`,
                accent: "#51cf66"
              }
            ]
          ).map((p) => {
            const active = pillar === p.id;
            return (
              <motion.button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`gd-pillar-card ${active ? "is-active" : ""}`}
                style={{ ["--pc" as string]: p.accent } as CSSProperties}
                whileHover={reduced ? undefined : { y: -4 }}
                whileTap={reduced ? undefined : { scale: 0.985 }}
                onClick={() => {
                  setPillar(p.id);
                  if (p.id === "event") {
                    switchMode("events", false);
                  } else if (p.id === "player") {
                    if (!PLAYER_SUB_MODES.includes(mode)) switchMode("f2p", false);
                  } else if (typeof window !== "undefined") {
                    window.history.replaceState(null, "", "#special");
                  }
                }}
              >
                {active && (
                  <motion.span
                    layoutId="gd-pillar-glow"
                    className="gd-pillar-glow"
                    transition={{ type: "spring", stiffness: 360, damping: 30 }}
                    aria-hidden="true"
                  />
                )}
                <span className="gd-pillar-num" aria-hidden="true">{p.num}</span>
                <div className="gd-pillar-top">
                  <span className="gd-pillar-badge">{p.badge}</span>
                  <span className="gd-pillar-arrow" aria-hidden="true">→</span>
                </div>
                <strong className="gd-pillar-title">{p.title}</strong>
                <span className="gd-pillar-sub">{p.sub}</span>
                <div className="gd-pillar-tags">
                  {p.tags.map((tg) => (
                    <span key={tg}>{tg}</span>
                  ))}
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Sub-tabs for Player Guides */}
        {pillar === "player" && (
          <div className="gd-deck-bar" role="tablist" aria-label="Player guide sections">
            {PLAYER_SUB_MODES.map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`gd-tab pl-glide-btn ${active ? `active m-${m}` : ""}`}
                  onClick={() => switchMode(m, true)}
                >
                  {active && (
                    <motion.span
                      layoutId="gd-sub-glide"
                      className="gd-sub-bg"
                      transition={{ type: "spring", stiffness: 450, damping: 34 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="pl-glide-lbl">{GUIDES_COPY.modes[m].tab}</span>
                </button>
              );
            })}
          </div>
        )}
      </motion.header>

      {/* Live snapshot bar reading user's browser data */}
      <div className="gd-live-strip">
        <div className="gd-live-items">
          <span>
            {GUIDES_COPY.liveStrip.style}: <b>{profile.style}</b>
          </span>
          <span>
            {GUIDES_COPY.liveStrip.myPlan}: <b>{snap.planCount}</b>
          </span>
          <span>
            {GUIDES_COPY.liveStrip.bagCovered}: <b>{snap.bagLabel}</b>
          </span>
          <span>
            {GUIDES_COPY.liveStrip.battleKd}: <b>{snap.kd}</b>
          </span>
        </div>
        <div className="gd-row">
          <Link className="gd-btn alt" href="/planner">
            {GUIDES_COPY.liveStrip.plannerLink}
          </Link>
          <Link className="gd-btn alt" href="/bag-scan#gaps">
            {GUIDES_COPY.liveStrip.bagGapsLink}
          </Link>
        </div>
      </div>

      {/* SPECIAL EVENT GUIDES PILLAR */}
      {pillar === "special" && (
        <section aria-label="Special event guides">
          <div className="gd-deck">
            {specialEventGuides.map((g, i) => (
              <motion.article
                key={g.id}
                className="gd-card gd-special-card"
                style={{ ["--gc" as string]: g.accent } as CSSProperties}
                initial={reduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: reduced ? 0 : i * 0.04, duration: 0.24 }}
                onClick={() => setActiveCustom(g)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveCustom(g);
                  }
                }}
              >
                {g.coverImage ? (
                  <img src={g.coverImage} alt="" className="gd-special-cover" />
                ) : (
                  <div
                    className="gd-special-grad"
                    style={{
                      background: `radial-gradient(ellipse 80% 70% at 80% 15%, ${g.accent}44, #0c0b09 74%)`
                    }}
                    aria-hidden="true"
                  />
                )}
                <div className="gd-special-inner">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span className="gd-tag" style={{ color: g.accent }}>{g.tag}</span>
                    {adminUnlocked && (
                      <button
                        type="button"
                        className="gcal-act-btn"
                        aria-label={`Edit ${g.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditorIsNew(false);
                          setEditorEntry(g);
                        }}
                      >
                        ✎
                      </button>
                    )}
                  </div>
                  <h3>{g.title}</h3>
                  <p>{g.summary}</p>
                  <div className="gd-special-foot">
                    <span>{g.scheduleNote || "Special event"}</span>
                    <span className="gd-special-arrow" aria-hidden="true">→</span>
                  </div>
                </div>
              </motion.article>
            ))}
            {adminUnlocked && (
              <button
                type="button"
                className="gd-card gd-add-tile"
                onClick={() => {
                  setEditorIsNew(true);
                  setEditorEntry(makeBlankGuide("special"));
                }}
              >
                <span>+</span>
                <strong>Add Special Event</strong>
                <small>Gator, Christmas, Anniversary…</small>
              </button>
            )}
          </div>
        </section>
      )}

      {/* EXTRA ADMIN-ADDED GUIDES inside Player or Event pillars */}
      {pillar === "event" && extraEventGuides.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <div className="rail-lbl">EXTRA EVENT GUIDES</div>
          <div className="gd-deck">
            {extraEventGuides.map((g) => (
              <article
                key={g.id}
                className="gd-card gd-special-card"
                style={{ ["--gc" as string]: g.accent } as CSSProperties}
                onClick={() => setActiveCustom(g)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveCustom(g);
                  }
                }}
              >
                {g.coverImage ? <img src={g.coverImage} alt="" className="gd-special-cover" /> : null}
                <div className="gd-special-inner">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span className="gd-tag" style={{ color: g.accent }}>{g.tag}</span>
                    {adminUnlocked && (
                      <button
                        type="button"
                        className="gcal-act-btn"
                        aria-label={`Edit ${g.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditorIsNew(false);
                          setEditorEntry(g);
                        }}
                      >
                        ✎
                      </button>
                    )}
                  </div>
                  <h3>{g.title}</h3>
                  <p>{g.summary}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {pillar === "player" && extraPlayerGuides.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <div className="rail-lbl">CUSTOM PLAYER GUIDES</div>
          <div className="gd-deck">
            {extraPlayerGuides.map((g) => (
              <article
                key={g.id}
                className="gd-card gd-special-card"
                style={{ ["--gc" as string]: g.accent } as CSSProperties}
                onClick={() => setActiveCustom(g)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveCustom(g);
                  }
                }}
              >
                {g.coverImage ? <img src={g.coverImage} alt="" className="gd-special-cover" /> : null}
                <div className="gd-special-inner">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span className="gd-tag" style={{ color: g.accent }}>{g.tag}</span>
                    {adminUnlocked && (
                      <button
                        type="button"
                        className="gcal-act-btn"
                        aria-label={`Edit ${g.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditorIsNew(false);
                          setEditorEntry(g);
                        }}
                      >
                        ✎
                      </button>
                    )}
                  </div>
                  <h3>{g.title}</h3>
                  <p>{g.summary}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* DECK VIEW */}
      {pillar !== "special" && isDeck && (
        <section>
          <div className="gd-deck">
            {deckCards.map((c) => {
              const sharedEv = getSharedEvent(c.id);
              const title = sharedEv ? sharedEv.name : c.title;
              const covUrl =
                previews[c.id] || (!failedCovers[c.id] && c.coverImage ? c.coverImage : null);
              const style = {
                "--g-bar": c.bar,
                "--g-top": c.top,
                "--g-glow": c.glow
              } as CSSProperties;

              return (
                <button
                  key={c.id}
                  type="button"
                  className="gd-card"
                  style={style}
                  onClick={() => openCard(c)}
                >
                  {covUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={covUrl}
                      alt=""
                      loading="lazy"
                      className="gd-cover"
                      onError={() => setFailedCovers((prev) => ({ ...prev, [c.id]: true }))}
                    />
                  ) : (
                    <span className="gd-fallback-ico" aria-hidden="true">
                      <GuideFallbackIcon name={c.icon} />
                    </span>
                  )}
                  <span className="gd-scrim" aria-hidden="true" />
                  {previews[c.id] && (
                    <span className="gd-preview-pill">Preview</span>
                  )}
                  <div className="gd-foot">
                    <div>
                      <div className="gd-meta">{c.meta}</div>
                      <h3 className="gd-ctitle">{title}</h3>
                    </div>
                    <span className="gd-arrow" aria-hidden="true">
                      →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {checklist && (
            <div className={`gd-panel ${checklist.cls}`}>
              {(() => {
                const map = store[checklist.key];
                const done = checklist.items.filter((_, i) => Boolean(map[`m${i}`])).length;
                const pct = Math.round((done / checklist.items.length) * 100);
                return (
                  <>
                    <div className="gd-row-between">
                      <div>
                        <h2>{checklist.title}</h2>
                        <div className="gd-note">
                          {done} / {checklist.items.length} {GUIDES_COPY.deck.completedSuffix}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="gd-btn alt"
                        onClick={() => persistStore({ ...store, [checklist.key]: {} })}
                      >
                        {GUIDES_COPY.deck.untickAll}
                      </button>
                    </div>
                    <div className={`gd-progress ${checklist.cls}`}>
                      <div style={{ width: `${pct}%` }} />
                    </div>
                    <ul className="gd-checklist">
                      {checklist.items.map((lbl, i) => {
                        const checked = Boolean(map[`m${i}`]);
                        return (
                          <li key={lbl} className={checked ? "done" : ""}>
                            <input
                              type="checkbox"
                              checked={checked}
                              aria-label={lbl}
                              onChange={() =>
                                persistStore({
                                  ...store,
                                  [checklist.key]: { ...map, [`m${i}`]: !checked }
                                })
                              }
                            />
                            <span>{lbl}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                );
              })()}
            </div>
          )}
        </section>
      )}

      {/* COMPARE ALL 3 */}
      {pillar === "player" && mode === "compare" && (
        <section className="gd-panel">
          <h2>{GUIDES_COPY.compare.heading}</h2>
          <div className="gd-scroll">
            <table className="gd-table">
              <thead>
                <tr>
                  <th>{GUIDES_COPY.compare.colSystem}</th>
                  <th>
                    <span className="gd-badge f2p">{GUIDES_COPY.compare.colF2p}</span>
                  </th>
                  <th>
                    <span className="gd-badge avg">{GUIDES_COPY.compare.colAvg}</span>
                  </th>
                  <th>
                    <span className="gd-badge whl">{GUIDES_COPY.compare.colWhl}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {GUIDE_COMPARE_ROWS.map((r) => (
                  <tr key={r[0]}>
                    <td>
                      <strong>{r[0]}</strong>
                    </td>
                    <td>{r[1]}</td>
                    <td>{r[2]}</td>
                    <td>{r[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* BREAKPOINTS */}
      {pillar === "player" && mode === "matrix" && (
        <section className="gd-panel">
          <h2>{GUIDES_COPY.breakpoints.heading}</h2>
          <div className="gd-scroll">
            <table className="gd-table">
              <thead>
                <tr>
                  <th>{GUIDES_COPY.breakpoints.colSystem}</th>
                  <th>{GUIDES_COPY.breakpoints.colBreakpoint}</th>
                  <th>{GUIDES_COPY.breakpoints.colDetails}</th>
                  <th>{GUIDES_COPY.breakpoints.colTarget}</th>
                </tr>
              </thead>
              <tbody>
                {BREAKPOINT_ROWS.map((row) => (
                  <tr key={`${row.sys}-${row.stage}`}>
                    <td>
                      <strong>{row.sys}</strong>
                    </td>
                    <td>{row.stage}</td>
                    <td>{row.detail}</td>
                    <td>
                      <div className="gd-row" style={{ gap: 4 }}>
                        {row.badges.map((b) => (
                          <span key={b.txt} className={`gd-badge ${b.cls}`}>
                            {b.txt}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* NOTES */}
      {pillar === "player" && mode === "notes" && (
        <section>
          <div className="gd-panel">
            <div className="gd-row-between">
              <h2>{GUIDES_COPY.notes.addHeading}</h2>
              <div className="gd-row">
                <button type="button" className="gd-btn alt" onClick={handleExportNotes}>
                  {GUIDES_COPY.notes.exportJson}
                </button>
                <button
                  type="button"
                  className="gd-btn alt"
                  onClick={() => importRef.current?.click()}
                >
                  {GUIDES_COPY.notes.importJson}
                </button>
                <input
                  ref={importRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportNotes(f);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>

            <div className="gd-grid" style={{ marginTop: 10 }}>
              <div>
                <label htmlFor="nt-title">{GUIDES_COPY.notes.titleLabel}</label>
                <input
                  id="nt-title"
                  type="text"
                  placeholder={GUIDES_COPY.notes.titlePlaceholder}
                  value={ntTitle}
                  onChange={(e) => setNtTitle(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="nt-cat">{GUIDES_COPY.notes.catLabel}</label>
                <select id="nt-cat" value={ntCat} onChange={(e) => setNtCat(e.target.value)}>
                  <option>General</option>
                  <option>F2P</option>
                  <option>Average Spender</option>
                  <option>Whale</option>
                  <option>Events</option>
                </select>
              </div>
              <div>
                <label htmlFor="nt-author">{GUIDES_COPY.notes.authorLabel}</label>
                <input
                  id="nt-author"
                  type="text"
                  placeholder={GUIDES_COPY.notes.authorPlaceholder}
                  value={ntAuthor}
                  onChange={(e) => setNtAuthor(e.target.value)}
                />
              </div>
            </div>
            <div style={{ marginTop: 10 }}>
              <label htmlFor="nt-body">{GUIDES_COPY.notes.bodyLabel}</label>
              <textarea
                id="nt-body"
                placeholder={GUIDES_COPY.notes.bodyPlaceholder}
                value={ntBody}
                onChange={(e) => setNtBody(e.target.value)}
              />
            </div>
            <div className="gd-row" style={{ marginTop: 10 }}>
              <button type="button" className="gd-btn" onClick={handleSaveNote}>
                {editId ? GUIDES_COPY.notes.updateBtn : GUIDES_COPY.notes.saveBtn}
              </button>
              {editId && (
                <button
                  type="button"
                  className="gd-btn alt"
                  onClick={() => {
                    setEditId(null);
                    setNtTitle("");
                    setNtBody("");
                    setNtCat("General");
                  }}
                >
                  {GUIDES_COPY.notes.cancelBtn}
                </button>
              )}
            </div>
          </div>

          <div className="gd-panel">
            <div className="gd-row-between" style={{ marginBottom: 10 }}>
              <h2>{GUIDES_COPY.notes.savedHeading}</h2>
              <div className="gd-row">
                <select value={ntFilter} onChange={(e) => setNtFilter(e.target.value)}>
                  <option value="all">{GUIDES_COPY.notes.filterAll}</option>
                  <option>General</option>
                  <option>F2P</option>
                  <option>Average Spender</option>
                  <option>Whale</option>
                  <option>Events</option>
                </select>
                <input
                  type="search"
                  placeholder={GUIDES_COPY.notes.searchPlaceholder}
                  value={ntSearch}
                  onChange={(e) => setNtSearch(e.target.value)}
                />
              </div>
            </div>

            {filteredNotes.length ? (
              filteredNotes.map((n) => {
                const bc =
                  n.cat === "F2P" ? "f2p" : n.cat === "Average Spender" ? "avg" : n.cat === "Whale" ? "whl" : "gen";
                return (
                  <article key={n.id} className="gd-note-card">
                    <div className="gd-row-between">
                      <div>
                        <span className={`gd-badge ${bc}`}>{n.cat}</span>{" "}
                        <strong style={{ marginLeft: 6 }}>{n.title}</strong>
                      </div>
                      <div className="gd-row">
                        <button
                          type="button"
                          className="gd-btn alt"
                          onClick={() => {
                            setEditId(n.id);
                            setNtTitle(n.title);
                            setNtCat(n.cat);
                            setNtAuthor(n.author || "");
                            setNtBody(n.body);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          {GUIDES_COPY.notes.editBtn}
                        </button>
                        <button
                          type="button"
                          className="gd-btn danger"
                          onClick={() => {
                            if (!window.confirm(GUIDES_COPY.notes.confirmDelete)) return;
                            persistStore({ ...store, notes: store.notes.filter((x) => x.id !== n.id) });
                          }}
                        >
                          {GUIDES_COPY.notes.deleteBtn}
                        </button>
                      </div>
                    </div>
                    <div className="gd-note" style={{ margin: "4px 0 6px" }}>
                      {n.date}
                      {n.author ? ` · ${n.author}` : ""}
                    </div>
                    <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{n.body}</p>
                  </article>
                );
              })
            ) : (
              <div className="gd-empty">{GUIDES_COPY.notes.empty}</div>
            )}
          </div>
        </section>
      )}

      {/* GUIDE READER MODAL */}
      {activeCard && (
        <div
          className="gd-modal"
          role="dialog"
          aria-modal="true"
          aria-label={activeCard.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveCard(null);
          }}
        >
          <div className="gd-modal-box">
            <div
              className="gd-mhero"
              style={
                {
                  "--g-bar": activeCard.bar,
                  "--g-top": activeCard.top,
                  "--g-glow": activeCard.glow
                } as CSSProperties
              }
            >
              {activeCoverUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={activeCoverUrl} alt="" className="gd-cover" />
              )}
              <div className="gd-scrim" aria-hidden="true" />
              <button
                type="button"
                className="gd-btn alt gd-mclose"
                onClick={() => setActiveCard(null)}
              >
                {GUIDES_COPY.modal.close}
              </button>
              <div className="gd-mhead">
                <div className="gd-meta" style={{ color: activeCard.bar }}>
                  {activeCard.meta}
                </div>
                <h2>{activeSharedEvent ? activeSharedEvent.name : activeCard.title}</h2>
              </div>
            </div>

            <div className="gd-mbody">
              {/* Action links (Planner per event from shared list + Report Analyzer + Card link) */}
              <div className="gd-row">
                <Link
                  className="gd-btn alt"
                  href={activeSharedEvent?.plannerHref || "/planner"}
                >
                  {activeSharedEvent?.plannerLabel || GUIDES_COPY.modal.openPlanner} →
                </Link>
                <Link
                  className="gd-btn alt"
                  href={activeSharedEvent?.reportHref || "/reports#feed"}
                >
                  {GUIDES_COPY.modal.openReports} →
                </Link>
                {activeCard.link && activeCard.link !== "/planner" && activeCard.link !== "/reports#feed" && (
                  <Link className="gd-btn" href={activeCard.link}>
                    {activeCard.linkTxt || "Open Tool"} →
                  </Link>
                )}
              </div>

              <p style={{ margin: 0, color: "#d8d2c7" }}>{activeCard.summary}</p>

              {/* Playbook Accordions */}
              {activePlaybook ? (
                <>
                  {activePlaybook.marches && (
                    <Accordion title={GUIDES_COPY.playbooks.marches} defaultOpen>
                      <div className="gd-role-grid">
                        {activePlaybook.marches.map((r) => (
                          <div key={r[1]} className="gd-role-card">
                            <div style={{ fontSize: "1.25rem" }}>{r[0]}</div>
                            <strong>{r[1]}</strong>
                            <small>{r[2]}</small>
                          </div>
                        ))}
                      </div>
                    </Accordion>
                  )}

                  {activePlaybook.objectives && (
                    <Accordion title={GUIDES_COPY.playbooks.objectives} defaultOpen>
                      <div className="gd-role-grid">
                        {activePlaybook.objectives.map((r) => (
                          <div key={r[1]} className="gd-role-card gold">
                            <div style={{ fontSize: "1.2rem" }}>{r[0]}</div>
                            <strong>{r[1]}</strong>
                            <small>{r[2]}</small>
                          </div>
                        ))}
                      </div>
                    </Accordion>
                  )}

                  {activePlaybook.roster && (
                    <Accordion title={GUIDES_COPY.playbooks.roster}>
                      <ul className="gd-steps">
                        {activePlaybook.roster.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    </Accordion>
                  )}

                  {activePlaybook.tactician && (
                    <Accordion title={GUIDES_COPY.playbooks.tactician}>
                      <ul className="gd-steps">
                        {activePlaybook.tactician.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    </Accordion>
                  )}

                  {activePlaybook.lead && (
                    <Accordion title={GUIDES_COPY.playbooks.lead}>
                      <ul className="gd-steps">
                        {activePlaybook.lead.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    </Accordion>
                  )}

                  {activePlaybook.join && (
                    <Accordion title={GUIDES_COPY.playbooks.join}>
                      <ul className="gd-steps">
                        {activePlaybook.join.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    </Accordion>
                  )}

                  {activePlaybook.avoid && (
                    <Accordion title={GUIDES_COPY.playbooks.avoid} defaultOpen>
                      <div className="gd-avoid-row">
                        {activePlaybook.avoid.map((h) => (
                          <div key={h.id} className="gd-avoid-chip">
                            <Image src={h.img} alt={h.name} width={52} height={52} loading="lazy" />
                            <span>{h.name}</span>
                          </div>
                        ))}
                      </div>
                    </Accordion>
                  )}

                  {activePlaybook.roles && (
                    <Accordion title={GUIDES_COPY.playbooks.roles} defaultOpen>
                      <div className="gd-role-grid">
                        {activePlaybook.roles.map((r) => (
                          <div key={r[1]} className="gd-role-card">
                            <div style={{ fontSize: "1.25rem" }}>{r[0]}</div>
                            <strong>{r[1]}</strong>
                            <small>{r[2]}</small>
                          </div>
                        ))}
                      </div>
                    </Accordion>
                  )}

                  {activePlaybook.rules && (
                    <Accordion
                      title={
                        activeCard.id === "ev-sandsea"
                          ? GUIDES_COPY.playbooks.rulesSandsea
                          : GUIDES_COPY.playbooks.rulesDefault
                      }
                      defaultOpen
                    >
                      <div className="gd-rule-list">
                        {activePlaybook.rules.map(([kind, text]) => (
                          <div key={text} className={`gd-rule-item ${kind}`}>
                            <b className="gd-rk">{kind === "do" ? "✓" : "✗"}</b>
                            <span>{text}</span>
                          </div>
                        ))}
                      </div>
                    </Accordion>
                  )}

                  {activePlaybook.gorilla && (
                    <Accordion title={GUIDES_COPY.playbooks.gorillaRatios} defaultOpen>
                      {GUIDE_GORILLA_RATIOS.map(([day, b, s], i) => (
                        <div key={day} className="gd-ratio-row">
                          <span className={`gd-day ${i === todayIdx ? "cur" : ""}`}>
                            {day}
                            {i === todayIdx ? " •" : ""}
                          </span>
                          <div className="gd-ratio-bar">
                            {b > 0 && (
                              <i className="b" style={{ width: `${b}%` }}>
                                {b >= 10 ? `${b}% B` : `${b}%`}
                              </i>
                            )}
                            <i className="s" style={{ width: `${s}%` }}>
                              {s}% Shooters
                            </i>
                          </div>
                        </div>
                      ))}
                      <p className="gd-note" style={{ margin: "8px 0 0" }}>
                        {GUIDES_COPY.playbooks.gorillaAdaNote}
                      </p>
                    </Accordion>
                  )}

                  {activePlaybook.sched && (
                    <Accordion title={GUIDES_COPY.playbooks.serverPlayTitle} defaultOpen>
                      <div className="gd-sched-grid">
                        <div className="gd-sched-cell">
                          <small>{GUIDES_COPY.playbooks.schedWhen}</small>
                          <strong>{activePlaybook.sched.when}</strong>
                        </div>
                        {activePlaybook.sched.slots.map((sl) => (
                          <div key={sl.label} className="gd-sched-cell">
                            <small>{sl.label}</small>
                            <strong>
                              {formatUtcSlot(sl.utcTime, {
                                mode: timeMode,
                                timeZone: localTz,
                                showZone: true
                              })}
                            </strong>
                          </div>
                        ))}
                        <div className="gd-sched-cell">
                          <small>{GUIDES_COPY.playbooks.schedNotes}</small>
                          <strong>{activePlaybook.sched.extra}</strong>
                        </div>
                      </div>
                      <div className="gd-tz-toggle">
                        <button
                          type="button"
                          className={timeMode !== "local" ? "active" : ""}
                          onClick={() => setTimeMode("st")}
                          title="00:00 ST = 07:30 AM IST (02:00 UTC)"
                        >
                          {GUIDES_COPY.playbooks.tzServer}
                        </button>
                        <button
                          type="button"
                          className={timeMode === "local" ? "active" : ""}
                          onClick={() => setTimeMode("local")}
                        >
                          {GUIDES_COPY.playbooks.tzLocal} ({localTz})
                        </button>
                      </div>
                      <div className="gd-step-cards">
                        {activePlaybook.sched.steps.map((st, idx) => (
                          <div key={st} className="gd-step-card">
                            <i>{idx + 1}</i>
                            <span>{st}</span>
                          </div>
                        ))}
                      </div>
                    </Accordion>
                  )}

                  <Accordion title={GUIDES_COPY.playbooks.quickTips}>
                    <ul className="gd-steps">
                      {activeCard.tips.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </Accordion>

                  {activePlaybook.cta && (
                    <Link className="gd-cta" href={activePlaybook.cta.href}>
                      <span>{activePlaybook.cta.label}</span>
                      <span>→</span>
                    </Link>
                  )}
                </>
              ) : (
                <Accordion title={GUIDES_COPY.playbooks.quickTips} defaultOpen>
                  <ul className="gd-steps">
                    {activeCard.tips.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </Accordion>
              )}

              {/* Per-card personal notes (loj-guide-v1) */}
              <div className="gd-note-section">
                <label htmlFor="m-card-note">{GUIDES_COPY.modal.cardNoteLabel}</label>
                <textarea
                  id="m-card-note"
                  placeholder={GUIDES_COPY.modal.cardNotePlaceholder}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                />
                <div className="gd-row" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="gd-btn"
                    onClick={() => {
                      persistStore({
                        ...store,
                        cardNotes: { ...store.cardNotes, [activeCard.id]: noteDraft.trim() }
                      });
                      showToast(GUIDES_COPY.toasts.cardNoteSaved);
                    }}
                  >
                    {GUIDES_COPY.modal.saveCardNote}
                  </button>
                </div>
              </div>

              {/* Admin Preview cover uploader (shown only in admin mode) */}
              {adminMode && (
                <div className="gd-admin-preview">
                  <div className="gd-row-between">
                    <strong>{GUIDES_COPY.modal.adminPreviewLabel}</strong>
                    <div className="gd-row">
                      <button
                        type="button"
                        className="gd-btn alt"
                        onClick={() => previewInputRef.current?.click()}
                      >
                        {GUIDES_COPY.modal.uploadPreview}
                      </button>
                      {previews[activeCard.id] && (
                        <button
                          type="button"
                          className="gd-btn danger"
                          onClick={handleRemovePreview}
                        >
                          {GUIDES_COPY.modal.removePreview}
                        </button>
                      )}
                      <input
                        ref={previewInputRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadPreview(f);
                          e.target.value = "";
                        }}
                      />
                    </div>
                  </div>
                  <p className="gd-note" style={{ margin: "6px 0 0" }}>
                    {GUIDES_COPY.modal.adminPreviewHint}
                  </p>
                  {activeSharedEvent && (
                    <p className="gd-note" style={{ margin: "4px 0 0" }}>
                      Cover slot: <strong>{activeSharedEvent.coverFilename}</strong>
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <p className="gd-disclaimer">
        {GUIDES_COPY.disclaimer} ({SHARED_EVENT_LIST.length} events){" "}
        <button
          type="button"
          className="gd-admin-toggle"
          onClick={() => setAdminMode((v) => !v)}
        >
          {adminMode ? GUIDES_COPY.modal.adminToggleOn : GUIDES_COPY.modal.adminToggleOff}
        </button>
      </p>
      {adminMode && <p className="gd-disclaimer">{GUIDES_COPY.adminFooterNote}</p>}
      {/* Custom / Special Guide Reader Modal */}
      <AnimatePresence>
        {activeCustom && (
          <motion.div
            className="pmodal"
            role="dialog"
            aria-modal="true"
            aria-label={activeCustom.title}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveCustom(null);
            }}
          >
            <motion.div
              className="hf-box"
              style={{ borderColor: activeCustom.accent }}
              initial={reduced ? false : { opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: "spring", stiffness: 340, damping: 28 }}
            >
              <div className="hf-sticky-top">
                <span className="hf-kicker" style={{ margin: 0, color: activeCustom.accent }}>
                  {activeCustom.tag}
                </span>
                <div style={{ display: "flex", gap: 8 }}>
                  {adminUnlocked && (
                    <button
                      type="button"
                      className="hr-act-btn on"
                      style={{ minHeight: 40, padding: "6px 12px" }}
                      onClick={() => {
                        setEditorIsNew(false);
                        setEditorEntry(activeCustom);
                      }}
                    >
                      ✎ Edit
                    </button>
                  )}
                  <button
                    type="button"
                    className="hf-close"
                    aria-label="Close guide"
                    onClick={() => setActiveCustom(null)}
                  >
                    ×
                  </button>
                </div>
              </div>
              {activeCustom.coverImage && (
                <img
                  src={activeCustom.coverImage}
                  alt={activeCustom.title}
                  style={{ width: "100%", borderRadius: 8, marginBottom: 14, display: "block", objectFit: "cover", maxHeight: 280 }}
                />
              )}
              <h2 className="hf-name" style={{ marginBottom: 6 }}>{activeCustom.title}</h2>
              {activeCustom.scheduleNote && (
                <p style={{ margin: "0 0 12px", font: "600 .76rem var(--font-mono)", color: activeCustom.accent }}>
                  {activeCustom.scheduleNote}
                </p>
              )}
              {activeCustom.summary && (
                <p style={{ margin: "0 0 12px", color: "var(--ink)", fontSize: ".96rem", lineHeight: 1.55 }}>
                  {activeCustom.summary}
                </p>
              )}
              {activeCustom.body && (
                <div style={{ margin: "0 0 14px", color: "#d7d2c6", fontSize: ".9rem", lineHeight: 1.6, whiteSpace: "pre-line" }}>
                  {activeCustom.body}
                </div>
              )}
              {activeCustom.tips.length > 0 && (
                <div className="hf-foot-bar" style={{ flexDirection: "column", gap: 6 }}>
                  <strong>Key Tips</strong>
                  <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 5 }}>
                    {activeCustom.tips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lazy-loaded Admin Guide Editor */}
      <AnimatePresence>
        {editorEntry && adminUnlocked && (
          <GuideEditorModal
            key={editorIsNew ? "new-guide" : editorEntry.id}
            initial={editorEntry}
            isNew={editorIsNew}
            existingIds={customIds}
            busy={adminBusy}
            onSave={handleSaveCustomGuide}
            onDelete={handleDeleteCustomGuide}
            onClose={() => setEditorEntry(null)}
          />
        )}
      </AnimatePresence>

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
