"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { ToolIconView } from "@/components/planner/ToolIcons";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import {
  sanitizePlannerConfig,
  type CustomPlannerLevel,
  type PlannerConfig,
  type PlannerHistoryEntry
} from "@/lib/calculators/config-schema";
import {
  TOOL_CATEGORIES,
  TOOL_REGISTRY,
  computeBestDay,
  getToolMeta
} from "@/lib/calculators/registry";
import type { BagStore, PlanItem, ToolId, ToolMeta } from "@/lib/calculators/types";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import type { ScheduleData } from "@/lib/types";

// Default JSON datasets loaded only when Admin opens the editor (keeps player load light)
import armorJson from "@/data/calculators/armor.json";
import checklistJson from "@/data/calculators/checklist.json";
import collectionJson from "@/data/calculators/collection.json";
import equipmentJson from "@/data/calculators/equipment.json";
import fcLabJson from "@/data/calculators/fc-lab.json";
import forticladJson from "@/data/calculators/forticlad.json";
import heroEquipJson from "@/data/calculators/hero-equip.json";
import heroStarJson from "@/data/calculators/hero-star.json";
import satellitesJson from "@/data/calculators/satellites.json";
import speedupsJson from "@/data/calculators/speedups.json";
import tomeJson from "@/data/calculators/tome.json";
import vipJson from "@/data/calculators/vip.json";

const DEFAULT_DATASETS: Record<string, unknown> = {
  forticlad: forticladJson,
  satellites: satellitesJson,
  "fc-lab": fcLabJson,
  collection: collectionJson,
  armor: armorJson,
  equipment: equipmentJson,
  "hero-equip": heroEquipJson,
  "hero-star": heroStarJson,
  tome: tomeJson,
  vip: vipJson,
  speedups: speedupsJson,
  checklist: checklistJson
};

const ForticladCalc = dynamic(() =>
  import("@/components/planner/ForticladCalc").then((m) => m.ForticladCalc)
);
const ArmorCalc = dynamic(() =>
  import("@/components/planner/StandardCalcs").then((m) => m.ArmorCalc)
);
const CollectionCalc = dynamic(() =>
  import("@/components/planner/StandardCalcs").then((m) => m.CollectionCalc)
);
const EquipmentCalc = dynamic(() =>
  import("@/components/planner/StandardCalcs").then((m) => m.EquipmentCalc)
);
const FcLabCalc = dynamic(() =>
  import("@/components/planner/StandardCalcs").then((m) => m.FcLabCalc)
);
const HeroEquipCalc = dynamic(() =>
  import("@/components/planner/StandardCalcs").then((m) => m.HeroEquipCalc)
);
const HeroStarCalc = dynamic(() =>
  import("@/components/planner/StandardCalcs").then((m) => m.HeroStarCalc)
);
const SatelliteCalc = dynamic(() =>
  import("@/components/planner/StandardCalcs").then((m) => m.SatelliteCalc)
);
const TomeCalc = dynamic(() =>
  import("@/components/planner/StandardCalcs").then((m) => m.TomeCalc)
);
const VipCalc = dynamic(() =>
  import("@/components/planner/StandardCalcs").then((m) => m.VipCalc)
);
const ChecklistCalc = dynamic(() =>
  import("@/components/planner/UtilityCalcs").then((m) => m.ChecklistCalc)
);
const MyPlanView = dynamic(() =>
  import("@/components/planner/UtilityCalcs").then((m) => m.MyPlanView)
);
const ResourceGoalCalc = dynamic(() =>
  import("@/components/planner/UtilityCalcs").then((m) => m.ResourceGoalCalc)
);
const SpeedupsCalc = dynamic(() =>
  import("@/components/planner/UtilityCalcs").then((m) => m.SpeedupsCalc)
);
const UpgradeCalc = dynamic(() =>
  import("@/components/planner/UtilityCalcs").then((m) => m.UpgradeCalc)
);
const PlannerAdminModal = dynamic(
  () => import("@/components/planner/PlannerAdminModal").then((m) => m.PlannerAdminModal),
  { ssr: false }
);

const TAB_ORDER: ToolId[] = [
  "home",
  "plan",
  "upg",
  "fort",
  "sat",
  "lab",
  "col",
  "hq",
  "hstar",
  "eqp",
  "tom",
  "arm",
  "vip",
  "spd",
  "res",
  "chk"
];

function PlannerSkeleton() {
  return (
    <main className="pl-wrap" aria-busy="true" aria-label="Loading growth planner">
      <div className="sk-bar" style={{ width: 290, height: 48, marginBottom: 16 }} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="sk-bar" style={{ width: 120, height: 40, borderRadius: 6 }} />
        ))}
      </div>
      <div className="pl-sk-grid">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="sk-bar" style={{ height: 140, borderRadius: 8 }} />
        ))}
      </div>
    </main>
  );
}

function CustomLevelsPanel({
  toolTitle,
  levels
}: {
  toolTitle: string;
  levels: CustomPlannerLevel[];
}) {
  if (!levels.length) return null;
  return (
    <section className="pl-custom-levels" aria-label={`Added levels for ${toolTitle}`}>
      <div className="pl-cl-head">
        <strong>Extra {toolTitle} Levels</strong>
        <span className="tm-vtile-badge">● LIVE ADMIN DATA</span>
      </div>
      <div className="pl-cl-grid">
        {levels.map((lvl) => (
          <article key={lvl.id} className="pl-cl-card">
            <h3>{lvl.label}</h3>
            <ul>
              {lvl.costs.map((c, idx) => (
                <li key={idx}>
                  <span>{c.resource}</span>
                  <b>{Number(c.amount).toLocaleString("en-US")}</b>
                </li>
              ))}
            </ul>
            {lvl.note && <p>{lvl.note}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}

export function PlannerClient() {
  const reduced = useReducedMotion();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [activeTool, setActiveTool] = useState<ToolId>("home");
  const [cat, setCat] = useState("all");
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [plan, setPlan] = useState<PlanItem[]>([]);
  const [bagInv, setBagInv] = useState<Record<string, number>>({});
  const [cal, setCal] = useState<ScheduleData | null>(null);

  // Live shared admin config (memory-only ADMIN_SECRET, cleared when tab hides)
  const [liveConfig, setLiveConfig] = useState<PlannerConfig>({});
  const [configSource, setConfigSource] = useState<"default" | "db">("default");
  const [configConfigured, setConfigConfigured] = useState<boolean | null>(null);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminSecret, setAdminSecret] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [historyList, setHistoryList] = useState<PlannerHistoryEntry[]>([]);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2400);
  };

  const lockAdmin = (msg?: string) => {
    setAdminUnlocked(false);
    setAdminSecret("");
    setAdminModalOpen(false);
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

  useEffect(() => {
    const savedPlan = readJson<PlanItem[]>(KEYS.PLAN, []);
    if (Array.isArray(savedPlan)) setPlan(savedPlan);

    const savedBag = readJson<BagStore | null>(KEYS.BAG, null);
    if (savedBag && savedBag.inv && typeof savedBag.inv === "object") {
      setBagInv(savedBag.inv);
    }

    const savedCal = readJson<ScheduleData | null>(KEYS.OFFICIAL_CAL, null);
    if (savedCal && savedCal.startDate && Array.isArray(savedCal.events)) {
      setCal(savedCal);
    }

    // Fetch live shared planner overrides (icons, titles, custom levels, datasets)
    fetch("/api/planner/config")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad status"))))
      .then((data: { config?: unknown; source?: "db" | "default"; configured?: boolean }) => {
        if (typeof data?.configured === "boolean") setConfigConfigured(data.configured);
        if (data?.source === "db") {
          const checked = sanitizePlannerConfig(data.config);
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

    const id = window.requestAnimationFrame(() => setHydrated(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "Escape") {
        if (adminModalOpen) setAdminModalOpen(false);
        else if (searchFocused) {
          setSearch("");
          searchRef.current?.blur();
        }
      } else if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && !adminModalOpen && activeTool === "home") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeTool, adminModalOpen, searchFocused]);

  const effectiveTools: ToolMeta[] = useMemo(() => {
    const ov = liveConfig.toolOverrides || {};
    return TOOL_REGISTRY.map((t) => {
      const patch = ov[t.id];
      if (!patch) return t;
      return {
        ...t,
        title: patch.title || t.title,
        tabLabel: patch.tabLabel || t.tabLabel,
        desc: patch.desc ?? t.desc,
        color: patch.color || t.color,
        icon: patch.icon === undefined ? t.icon : patch.icon
      };
    });
  }, [liveConfig.toolOverrides]);

  const getEffectiveMeta = (id: string): ToolMeta | undefined =>
    effectiveTools.find((t) => t.id === id) || getToolMeta(id);

  const handleToggleAdmin = async () => {
    if (adminUnlocked) {
      lockAdmin("Planner locked (read-only)");
      return;
    }
    const entered = window.prompt(
      "Enter your server ADMIN_SECRET to edit Planner tools, photos & levels for ALL players (kept in memory only):"
    );
    if (!entered?.trim()) return;
    const sec = entered.trim();
    setAdminBusy(true);
    try {
      const res = await fetch("/api/planner/config", {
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
        history?: PlannerHistoryEntry[];
      };
      if (!res.ok) {
        showToast(data.error || "Invalid ADMIN_SECRET");
        return;
      }
      setAdminSecret(sec);
      setAdminUnlocked(true);
      if (typeof data.configured === "boolean") setConfigConfigured(data.configured);
      if (Array.isArray(data.history)) setHistoryList(data.history);
      showToast("Admin unlocked · Edits publish live to all players!");
    } catch {
      showToast("Could not verify ADMIN_SECRET right now");
    } finally {
      setAdminBusy(false);
    }
  };

  const publishConfig = async (next: PlannerConfig) => {
    if (!adminSecret) {
      showToast("Unlock Admin first.");
      return;
    }
    setAdminBusy(true);
    try {
      const res = await fetch("/api/planner/config", {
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
        history?: PlannerHistoryEntry[];
      };
      if (!res.ok) {
        if (res.status === 401) lockAdmin();
        showToast(data.error || "Could not publish planner updates.");
        return;
      }
      const checked = sanitizePlannerConfig(data.config ?? next);
      if (checked.valid) {
        setLiveConfig(checked.config);
        setConfigSource("db");
      }
      if (Array.isArray(data.history)) setHistoryList(data.history);
      setAdminModalOpen(false);
      showToast("Published! All players see the updated planner.");
    } catch {
      showToast("Network error — could not publish.");
    } finally {
      setAdminBusy(false);
    }
  };

  const resetAllConfig = async () => {
    if (!adminSecret) return;
    if (!window.confirm("Reset ALL Planner icons, labels, custom levels & JSON overrides for ALL players?")) return;
    setAdminBusy(true);
    try {
      const res = await fetch("/api/planner/config", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminSecret}` }
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; history?: PlannerHistoryEntry[] };
      if (!res.ok) {
        if (res.status === 401) lockAdmin();
        showToast(data.error || "Could not reset planner.");
        return;
      }
      setLiveConfig({});
      setConfigSource("default");
      if (Array.isArray(data.history)) setHistoryList(data.history);
      showToast("Planner reset to defaults for all players.");
    } catch {
      showToast("Network error.");
    } finally {
      setAdminBusy(false);
    }
  };

  const restorePrevious = async () => {
    if (!adminSecret) return;
    if (!window.confirm("Restore the previous saved Planner configuration for ALL players?")) return;
    setAdminBusy(true);
    try {
      const res = await fetch("/api/planner/config", {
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
        history?: PlannerHistoryEntry[];
      };
      if (!res.ok) {
        if (res.status === 401) lockAdmin();
        showToast(data.error || "No previous version found.");
        return;
      }
      const checked = sanitizePlannerConfig(data.config ?? {});
      setLiveConfig(checked.valid ? checked.config : {});
      setConfigSource(checked.valid && Object.keys(checked.config).length > 0 ? "db" : "default");
      if (Array.isArray(data.history)) setHistoryList(data.history);
      showToast("Restored previous planner version!");
    } catch {
      showToast("Network error.");
    } finally {
      setAdminBusy(false);
    }
  };

  const updatePlan = (fn: (prev: PlanItem[]) => PlanItem[]) => {
    setPlan((prev) => {
      const next = fn(prev);
      writeJson(KEYS.PLAN, next);
      return next;
    });
  };

  const handleAddToPlan = (item: PlanItem) => {
    updatePlan((prev) => [...prev, item]);
  };

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return effectiveTools.filter((t) => {
      if (cat !== "all" && t.cat !== cat) return false;
      if (q && !`${t.title} ${t.desc} ${t.catLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [cat, effectiveTools, search]);

  const openTool = (id: ToolId) => {
    setActiveTool(id);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  };

  const activeMeta = activeTool !== "home" ? getEffectiveMeta(activeTool) : undefined;
  const bestDay = activeTool !== "home" ? computeBestDay(activeTool, cal) : null;
  const activeCustomLevels = activeTool !== "home" ? liveConfig.customLevels?.[activeTool] || [] : [];
  const searchExpanded = searchFocused || search.length > 0;

  if (!hydrated) return <PlannerSkeleton />;

  return (
    <main className="pl-wrap">
      <motion.header
        className="pl-head pl-head-row"
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        <div>
          <h1>GROWTH PLANNER.</h1>
          {configSource === "db" && !adminUnlocked && (
            <span className="pl-live-pill">● LIVE DATA</span>
          )}
        </div>
        <MagneticButton
          type="button"
          strength={0.18}
          disabled={adminBusy}
          className={`lock-btn hr-admin-toggle ${adminUnlocked ? "unlocked" : ""}`}
          onClick={() => void handleToggleAdmin()}
        >
          {adminUnlocked ? "🔓 Lock Planner" : "🔒 Admin"}
        </MagneticButton>
      </motion.header>

      <AnimatePresence>
        {adminUnlocked && (
          <motion.section
            className="admin-strip hr-admin-strip"
            aria-label="Planner admin controls"
            initial={reduced ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <button type="button" className="sm-link" onClick={() => setAdminModalOpen(true)}>
              ✎ Edit Tools, Photos &amp; Levels
            </button>
            {historyList.length > 0 && (
              <button
                type="button"
                className="sm-link"
                disabled={adminBusy}
                onClick={() => void restorePrevious()}
              >
                ↺ Restore previous ({historyList.length})
              </button>
            )}
            <button
              type="button"
              className="sm-link"
              onClick={() => {
                const blob = new Blob([JSON.stringify(liveConfig, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "s248-planner-config.json";
                a.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                showToast("Exported planner config JSON");
              }}
            >
              Export JSON
            </button>
            {configSource === "db" && (
              <button
                type="button"
                className="sm-link"
                disabled={adminBusy}
                onClick={() => void resetAllConfig()}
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

      {activeTool !== "home" && (
        <nav className="pl-tabs pl-tabs-glide" role="tablist" aria-label="Growth Planner tools">
          {TAB_ORDER.map((id) => {
            const active = activeTool === id;
            const label =
              id === "home"
                ? "All tools"
                : id === "plan"
                  ? `My Plan${plan.length ? ` (${plan.length})` : ""}`
                  : getEffectiveMeta(id)?.tabLabel || id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`pl-glide-btn ${active ? "is-active" : ""}`}
                onClick={() => openTool(id)}
              >
                {active && (
                  <motion.span
                    layoutId="pl-tab-glide"
                    className="pl-glide-bg"
                    transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    aria-hidden="true"
                  />
                )}
                <span className="pl-glide-lbl">{label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <AnimatePresence mode="wait">
        {activeTool === "home" ? (
          <motion.section
            key="pl-home"
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
          >
            <div className="pl-toolbar">
              <div className="pl-chips" role="tablist" aria-label="Tool categories">
                {TOOL_CATEGORIES.map((c) => {
                  const active = cat === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`pl-tchip pl-glide-btn ${active ? "active" : ""}`}
                      onClick={() => setCat(c.id)}
                    >
                      {active && (
                        <motion.span
                          layoutId="pl-cat-glide"
                          className="pl-glide-bg"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          aria-hidden="true"
                        />
                      )}
                      <span className="pl-glide-lbl">{c.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className={`hr-search-shell pl-search-shell ${searchExpanded ? "is-expanded" : ""}`}>
                <svg className="hr-search-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <line x1="20" y1="20" x2="16.2" y2="16.2" strokeLinecap="round" />
                </svg>
                <input
                  ref={searchRef}
                  type="search"
                  value={search}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  placeholder={searchExpanded ? "Search calculators…" : "Search… ( / )"}
                  aria-label="Search calculators"
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    className="hr-search-clear"
                    aria-label="Clear search"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setSearch("");
                      searchRef.current?.focus();
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            <motion.div className="pl-tiles" layout={!reduced}>
              <AnimatePresence mode="popLayout">
                {filteredTools.length ? (
                  filteredTools.map((t, i) => (
                    <motion.button
                      key={t.id}
                      layout={reduced ? false : "position"}
                      type="button"
                      className="pl-tile"
                      style={{ ["--tc" as string]: t.color }}
                      initial={reduced ? false : { opacity: 0, y: 12, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduced ? undefined : { opacity: 0, scale: 0.94 }}
                      transition={{
                        duration: 0.22,
                        delay: reduced ? 0 : Math.min(0.22, i * 0.018),
                        ease: [0.22, 1, 0.36, 1]
                      }}
                      whileHover={reduced ? undefined : { y: -4 }}
                      whileTap={reduced ? undefined : { scale: 0.98 }}
                      onClick={() => openTool(t.id)}
                    >
                      <div className="pl-tile-top">
                        <span className="pl-tile-ico">
                          <ToolIconView id={t.id} icon={t.icon} size={62} />
                        </span>
                        <span className="pl-tile-cat">{t.catLabel}</span>
                      </div>
                      <strong>{t.title}</strong>
                      <span className="pl-tdesc">{t.desc}</span>
                    </motion.button>
                  ))
                ) : (
                  <p className="pl-note" style={{ gridColumn: "1 / -1", textAlign: "center", padding: 24 }}>
                    No matching tools found.
                  </p>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.section>
        ) : (
          <motion.div
            key={`pl-tool-${activeTool}`}
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            {activeMeta && activeTool === "fort" && (
              <ForticladCalc meta={activeMeta} bagInv={bagInv} bestDay={bestDay} onAddToPlan={handleAddToPlan} />
            )}
            {activeMeta && activeTool === "sat" && (
              <SatelliteCalc meta={activeMeta} bagInv={bagInv} bestDay={bestDay} onAddToPlan={handleAddToPlan} />
            )}
            {activeMeta && activeTool === "lab" && (
              <FcLabCalc meta={activeMeta} bagInv={bagInv} bestDay={bestDay} onAddToPlan={handleAddToPlan} />
            )}
            {activeMeta && activeTool === "col" && (
              <CollectionCalc meta={activeMeta} bagInv={bagInv} bestDay={bestDay} onAddToPlan={handleAddToPlan} />
            )}
            {activeMeta && activeTool === "hq" && (
              <HeroEquipCalc meta={activeMeta} bagInv={bagInv} bestDay={bestDay} onAddToPlan={handleAddToPlan} />
            )}
            {activeMeta && activeTool === "hstar" && (
              <HeroStarCalc meta={activeMeta} bagInv={bagInv} bestDay={bestDay} onAddToPlan={handleAddToPlan} />
            )}
            {activeMeta && activeTool === "eqp" && (
              <EquipmentCalc meta={activeMeta} bagInv={bagInv} bestDay={bestDay} onAddToPlan={handleAddToPlan} />
            )}
            {activeMeta && activeTool === "tom" && (
              <TomeCalc meta={activeMeta} bagInv={bagInv} bestDay={bestDay} onAddToPlan={handleAddToPlan} />
            )}
            {activeMeta && activeTool === "arm" && (
              <ArmorCalc meta={activeMeta} bagInv={bagInv} bestDay={bestDay} onAddToPlan={handleAddToPlan} />
            )}
            {activeMeta && activeTool === "vip" && (
              <VipCalc meta={activeMeta} bagInv={bagInv} bestDay={bestDay} onAddToPlan={handleAddToPlan} />
            )}
            {activeMeta && activeTool === "upg" && <UpgradeCalc meta={activeMeta} />}
            {activeMeta && activeTool === "spd" && <SpeedupsCalc meta={activeMeta} />}
            {activeMeta && activeTool === "res" && <ResourceGoalCalc meta={activeMeta} />}
            {activeMeta && activeTool === "chk" && <ChecklistCalc meta={activeMeta} />}
            {activeMeta && activeTool === "plan" && (
              <MyPlanView
                meta={activeMeta}
                plan={plan}
                onRemove={(idx) => updatePlan((prev) => prev.filter((_, i) => i !== idx))}
                onClear={() => updatePlan(() => [])}
              />
            )}

            {activeMeta && (
              <CustomLevelsPanel toolTitle={activeMeta.title} levels={activeCustomLevels} />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <p className="pl-disclaimer">
        Unofficial fan tool. Not affiliated with Singapore Just Game Technology Pte. Ltd. Always
        check numbers against your game.
      </p>

      <AnimatePresence>
        {adminModalOpen && adminUnlocked && (
          <PlannerAdminModal
            tools={TOOL_REGISTRY}
            initialToolId={activeTool}
            initialConfig={liveConfig}
            defaultDatasets={DEFAULT_DATASETS}
            onPublish={publishConfig}
            onClose={() => setAdminModalOpen(false)}
          />
        )}
      </AnimatePresence>

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
