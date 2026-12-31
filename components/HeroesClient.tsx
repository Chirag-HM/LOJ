"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { KEYS, readJson, readString, writeJson, writeString } from "@/lib/storage";
import type { Hero, HeroOverrides } from "@/lib/types";
import { HeroCard, getMissingCoreFields, isHeroDataIncomplete } from "@/components/HeroCard";
import { MagneticButton } from "@/components/ui/MotionPrimitives";

const HeroEditorModal = dynamic(
  () => import("@/components/heroes/HeroEditorModal").then((m) => m.HeroEditorModal),
  { ssr: false }
);

const EMPTY_OVERRIDES: HeroOverrides = { added: [], updated: {}, deletedIds: [] };

function mergeHeroesWithOverrides(base: Hero[], ov: HeroOverrides): Hero[] {
  const deleted = new Set(ov.deletedIds || []);
  const out = base
    .filter((h) => !deleted.has(h.id))
    .map((h) => (ov.updated?.[h.id] ? ov.updated[h.id] : h));
  const seen = new Set(out.map((h) => h.id));
  for (const h of ov.added || []) {
    if (h?.id && !deleted.has(h.id) && !seen.has(h.id)) {
      seen.add(h.id);
      out.push(h);
    }
  }
  return out;
}

function makeBlankHero(): Hero {
  return {
    id: "",
    name: "",
    title: "",
    season: "S8",
    tier: "SSR",
    troopType: "Shield",
    roles: [],
    reinforcementSpin: false,
    highlight: null,
    stats: null,
    warTroopAtkDefPct: null,
    skills: { war: [], arrest: [] },
    exclusiveEquipment: null,
    shardSources: null,
    bestWayToObtain: null,
    note: null,
    image: ""
  };
}

const SEASON_ORDER: Record<string, number> = { S8: 8, S7: 7, S6: 6, S5: 5, S4: 4, S3: 3, S2: 2, S1: 1 };
const SEASONS = ["all", "S8", "S7", "S6", "S5", "S4", "S3", "S2", "S1", "SSR", "VIP", "SR"];
const TROOPS = ["all", "Shield", "Bomber", "Shooter"];

function statVal(v: string | number | undefined | null): string {
  if (v === undefined || v === null || v === "") return "—";
  if (typeof v === "number") return v.toLocaleString("en-US");
  return String(v);
}

/** Shimmer skeleton matching the exact Heroes grid (2 columns on phone, auto-fill on desktop). */
function HeroesSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="hr-grid" aria-busy="true" aria-label="Loading heroes">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="hr-sk-card">
          <div className="sk-bar hr-sk-port" />
          <div className="sk-bar" style={{ width: "68%", height: 16 }} />
          <div className="sk-bar" style={{ width: "52%", height: 10 }} />
          <div className="hr-sk-tags">
            <div className="sk-bar" style={{ width: 42, height: 16, borderRadius: 3 }} />
            <div className="sk-bar" style={{ width: 38, height: 16, borderRadius: 3 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function HeroesClient({ heroes }: { heroes: Hero[] }) {
  const reduced = useReducedMotion();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [troop, setTroop] = useState("all");
  const [season, setSeason] = useState("all");
  const [role, setRole] = useState("all");
  const [onlyMine, setOnlyMine] = useState(false);
  const [activeHero, setActiveHero] = useState<Hero | null>(null);
  const [cmpIds, setCmpIds] = useState<string[]>([]);
  const [cmpOpen, setCmpOpen] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [overrides, setOverrides] = useState<HeroOverrides>(EMPTY_OVERRIDES);
  const [editorHero, setEditorHero] = useState<Hero | null>(null);
  const [editorIsNew, setEditorIsNew] = useState(false);
  const [toast, setToast] = useState("");

  const baseIdSet = useMemo(() => new Set(heroes.map((h) => h.id)), [heroes]);
  const allHeroes = useMemo(() => mergeHeroesWithOverrides(heroes, overrides), [heroes, overrides]);
  const allIdSet = useMemo(() => new Set(allHeroes.map((h) => h.id)), [allHeroes]);
  const overrideCount =
    overrides.added.length + Object.keys(overrides.updated).length + overrides.deletedIds.length;

  const searchExpanded = searchFocused || search.length > 0;
  const hasFilters = Boolean(search.trim() || troop !== "all" || season !== "all" || role !== "all" || onlyMine);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2000);
  };

  useEffect(() => {
    const saved = readJson<string[]>(KEYS.OWNED_HEROES, []);
    if (Array.isArray(saved)) setOwnedIds(saved);
    const savedOv = readJson<Partial<HeroOverrides> | null>(KEYS.HEROES_CUSTOM, null);
    if (savedOv) {
      setOverrides({
        added: Array.isArray(savedOv.added) ? savedOv.added : [],
        updated: savedOv.updated && typeof savedOv.updated === "object" ? savedOv.updated : {},
        deletedIds: Array.isArray(savedOv.deletedIds) ? savedOv.deletedIds : []
      });
    }
    const id = window.requestAnimationFrame(() => setHydrated(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const persistOverrides = (next: HeroOverrides) => {
    setOverrides(next);
    writeJson(KEYS.HEROES_CUSTOM, next);
  };

  const handleToggleAdmin = () => {
    if (adminUnlocked) {
      setAdminUnlocked(false);
      setEditorHero(null);
      showToast("Hero database locked (read-only)");
      return;
    }
    const pin = readString(KEYS.ADMIN_PIN, "");
    if (!pin) {
      const np = window.prompt("Set your Owner Admin PIN (unlocks hero & calendar edits on this browser):");
      if (!np?.trim()) return;
      writeString(KEYS.ADMIN_PIN, np.trim());
      setAdminUnlocked(true);
      showToast("PIN set · Hero Admin Mode unlocked!");
      return;
    }
    const entered = window.prompt("Enter Owner Admin PIN to edit heroes:");
    if (entered === null) return;
    if (entered.trim() === pin) {
      setAdminUnlocked(true);
      showToast("Hero Admin Mode unlocked!");
    } else {
      showToast("Incorrect PIN — heroes stay locked.");
    }
  };

  const handleSaveHero = (saved: Hero) => {
    const next: HeroOverrides = {
      added: [...overrides.added],
      updated: { ...overrides.updated },
      deletedIds: overrides.deletedIds.filter((x) => x !== saved.id)
    };
    if (baseIdSet.has(saved.id)) {
      next.updated[saved.id] = saved;
    } else {
      const idx = next.added.findIndex((h) => h.id === saved.id);
      if (idx >= 0) next.added[idx] = saved;
      else next.added.push(saved);
    }
    persistOverrides(next);
    setEditorHero(null);
    if (activeHero?.id === saved.id) setActiveHero(saved);
    showToast(editorIsNew ? `Added ${saved.name}` : `Saved ${saved.name}`);
  };

  const handleDeleteHero = (id: string) => {
    const target = allHeroes.find((h) => h.id === id);
    if (!window.confirm(`Delete "${target?.name || id}" from your browser's hero list?`)) return;
    const next: HeroOverrides = {
      added: overrides.added.filter((h) => h.id !== id),
      updated: { ...overrides.updated },
      deletedIds: [...overrides.deletedIds]
    };
    delete next.updated[id];
    if (baseIdSet.has(id) && !next.deletedIds.includes(id)) next.deletedIds.push(id);
    persistOverrides(next);
    setEditorHero(null);
    if (activeHero?.id === id) setActiveHero(null);
    setCmpIds((prev) => prev.filter((x) => x !== id));
    showToast(`Deleted ${target?.name || id}`);
  };

  const handleResetHero = (id: string) => {
    const base = heroes.find((h) => h.id === id);
    if (!base) return;
    const next: HeroOverrides = {
      ...overrides,
      updated: { ...overrides.updated }
    };
    delete next.updated[id];
    persistOverrides(next);
    setEditorHero(null);
    if (activeHero?.id === id) setActiveHero(base);
    showToast(`Restored default ${base.name}`);
  };

  const handleExportHeroes = () => {
    const payload = {
      meta: {
        game: "Lands of Jail",
        heroesInThisFile: allHeroes.length,
        exportedAt: new Date().toISOString()
      },
      heroes: allHeroes
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "heroes.json";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${allHeroes.length} heroes`);
  };

  const handleImportHeroes = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as { heroes?: Hero[] } | Hero[];
      const list = Array.isArray(parsed) ? parsed : parsed?.heroes;
      if (!Array.isArray(list)) throw new Error("Missing heroes array");
      const baseMap = new Map(heroes.map((h) => [h.id, h]));
      const next: HeroOverrides = { added: [], updated: {}, deletedIds: [] };
      const incomingIds = new Set<string>();
      for (const h of list) {
        if (!h || typeof h.id !== "string" || !h.name) continue;
        incomingIds.add(h.id);
        if (baseMap.has(h.id)) next.updated[h.id] = h;
        else next.added.push(h);
      }
      for (const baseId of baseMap.keys()) {
        if (!incomingIds.has(baseId)) next.deletedIds.push(baseId);
      }
      persistOverrides(next);
      showToast(`Imported ${incomingIds.size} heroes locally`);
    } catch {
      showToast("Invalid heroes.json file");
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "Escape") {
        if (editorHero) setEditorHero(null);
        else if (activeHero) setActiveHero(null);
        else if (cmpOpen) setCmpOpen(false);
        else if (searchFocused) {
          setSearch("");
          searchInputRef.current?.blur();
        }
      } else if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && !activeHero && !cmpOpen && !editorHero) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeHero, cmpOpen, editorHero, searchFocused]);

  const ownedSet = useMemo(() => new Set(ownedIds), [ownedIds]);

  const ssrCount = useMemo(() => allHeroes.filter((h) => h.tier === "SSR").length, [allHeroes]);

  const resetFilters = () => {
    setSearch("");
    setTroop("all");
    setSeason("all");
    setRole("all");
    setOnlyMine(false);
  };

  const toggleOwned = (id: string) => {
    setOwnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      writeJson(KEYS.OWNED_HEROES, next);
      return next;
    });
  };

  const toggleCompare = (id: string) => {
    setCmpIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) {
        showToast("Compare holds 2 heroes — replaced oldest");
        return [prev[1], id];
      }
      return [...prev, id];
    });
  };

  const sortedHeroes = useMemo(
    () =>
      [...allHeroes].sort(
        (a, b) => (SEASON_ORDER[b.season] || 0) - (SEASON_ORDER[a.season] || 0) || a.name.localeCompare(b.name)
      ),
    [allHeroes]
  );

  const rolesList = useMemo(() => {
    const all = Array.from(new Set(allHeroes.flatMap((h) => h.roles || [])));
    return ["all", ...all, "Spin"];
  }, [allHeroes]);

  const seasonList = useMemo(() => {
    const extras = Array.from(
      new Set(allHeroes.map((h) => h.season).filter((s) => s && !SEASONS.includes(s)))
    );
    return ["all", ...extras, ...SEASONS.slice(1)];
  }, [allHeroes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedHeroes.filter((h) => {
      if (onlyMine && !ownedSet.has(h.id)) return false;
      if (troop !== "all" && h.troopType !== troop) return false;
      if (season !== "all") {
        if (["SSR", "VIP", "SR"].includes(season)) {
          if (h.tier !== season) return false;
        } else if (h.season !== season) return false;
      }
      if (role !== "all") {
        if (role === "Spin") {
          if (!h.reinforcementSpin) return false;
        } else if (!h.roles?.includes(role)) return false;
      }
      if (q) {
        const hay = [
          h.name,
          h.title || "",
          h.season,
          h.tier || "",
          h.troopType,
          ...(h.roles || []),
          ...(h.skills?.war || []).map((s) => `${s.name} ${s.effect}`),
          ...(h.skills?.arrest || []).map((s) => `${s.name} ${s.effect}`)
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedHeroes, search, troop, season, role, onlyMine, ownedSet]);

  const cmpHeroes = cmpIds.map((id) => allHeroes.find((h) => h.id === id)).filter((x): x is Hero => Boolean(x));
  const passiveSkill = activeHero?.skills?.war?.find((s) => /passive/i.test(s.tag || ""));

  return (
    <main className="hr-wrap">
      <motion.header
        className="hr-head hr-hero-banner"
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      >
        <div>
          <div className="hr-kicker">Server 248 · Hero Database</div>
          <h1>HEROES.</h1>
          <p className="hr-subline">Search skills, filter seasons, star your roster, and compare builds side-by-side.</p>
        </div>

        <div className="hr-kpi-row" aria-label="Roster overview">
          <div className="hr-kpi">
            <span>TOTAL</span>
            <b>{allHeroes.length}</b>
          </div>
          <div className="hr-kpi">
            <span>SSR</span>
            <b>{ssrCount}</b>
          </div>
          <div className="hr-kpi is-gold">
            <span>OWNED</span>
            <b>{ownedIds.length}</b>
          </div>
          <div className="hr-kpi">
            <span>SHOWING</span>
            <b>{filtered.length}</b>
          </div>
          <MagneticButton
            type="button"
            strength={0.18}
            className={`lock-btn hr-admin-toggle ${adminUnlocked ? "unlocked" : ""}`}
            onClick={handleToggleAdmin}
          >
            {adminUnlocked ? "🔓 Lock" : "🔒 Admin"}
          </MagneticButton>
        </div>
      </motion.header>

      <AnimatePresence>
        {adminUnlocked && (
          <motion.section
            className="admin-strip hr-admin-strip"
            aria-label="Hero admin controls"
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
                setEditorHero(makeBlankHero());
              }}
            >
              + Add Hero
            </button>
            <button type="button" className="sm-link" onClick={handleExportHeroes}>
              Export heroes.json
            </button>
            <label className="sm-link" style={{ margin: 0, cursor: "pointer" }}>
              Import JSON
              <input
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportHeroes(f);
                  e.target.value = "";
                }}
              />
            </label>
            {overrideCount > 0 && (
              <button
                type="button"
                className="sm-link"
                onClick={() => {
                  if (!window.confirm("Reset all local hero edits back to default data/heroes.json?")) return;
                  persistOverrides(EMPTY_OVERRIDES);
                  showToast("Heroes reset to default");
                }}
              >
                Reset Local Edits ({overrideCount})
              </button>
            )}
            <span className="hr-admin-hint">
              Saved locally in this browser · Export JSON to update <code>data/heroes.json</code> for everyone.
            </span>
          </motion.section>
        )}
      </AnimatePresence>

      <section className="hr-console" aria-label="Hero filters">
        <div className="hr-search-row">
          <div className={`hr-search-shell ${searchExpanded ? "is-expanded" : ""}`}>
            <svg className="hr-search-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <line x1="20" y1="20" x2="16.2" y2="16.2" strokeLinecap="round" />
            </svg>
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchExpanded ? "Search hero, title, skill, or role…" : "Search heroes… ( / )"}
              aria-label="Search heroes"
            />
            {search && (
              <button
                type="button"
                className="hr-search-clear"
                aria-label="Clear search"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setSearch("");
                  searchInputRef.current?.focus();
                }}
              >
                ×
              </button>
            )}
          </div>

          <div className="hr-search-actions">
            <MagneticButton
              type="button"
              strength={0.18}
              className={`hr-own-btn ${onlyMine ? "active" : ""}`}
              aria-pressed={onlyMine}
              onClick={() => setOnlyMine((v) => !v)}
            >
              ★ My Heroes ({ownedIds.length})
            </MagneticButton>
            <AnimatePresence>
              {hasFilters && (
                <motion.button
                  type="button"
                  className="hr-reset-btn"
                  initial={reduced ? false : { opacity: 0, scale: 0.9, width: 0 }}
                  animate={{ opacity: 1, scale: 1, width: "auto" }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.9, width: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={resetFilters}
                >
                  Reset ×
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="hr-troop-bar" role="tablist" aria-label="Troop filter">
          {TROOPS.map((t) => {
            const active = troop === t;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={active}
                className={`hr-tbtn hr-glide-btn ${active ? "active" : ""}`}
                onClick={() => setTroop(t)}
              >
                {active && (
                  <motion.span
                    layoutId="hr-troop-glide"
                    className="hr-glide-bg is-outline"
                    transition={{ type: "spring", stiffness: 440, damping: 32 }}
                    aria-hidden="true"
                  />
                )}
                <span className="hr-glide-lbl">{t === "all" ? "All Troops" : t}</span>
              </button>
            );
          })}
        </div>

        <div className="hr-pill-row" role="tablist" aria-label="Season and tier filters">
          {seasonList.map((s) => {
            const active = season === s;
            return (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={active}
                className={`hr-sp hr-glide-btn ${active ? "active" : ""}`}
                onClick={() => setSeason(s)}
              >
                {active && (
                  <motion.span
                    layoutId="hr-season-glide"
                    className="hr-glide-bg is-gold"
                    transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    aria-hidden="true"
                  />
                )}
                <span className="hr-glide-lbl">{s === "all" ? "ALL" : s}</span>
              </button>
            );
          })}
        </div>

        <div className="hr-pill-row" role="tablist" aria-label="Role filters">
          {rolesList.map((r) => {
            const active = role === r;
            return (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={active}
                className={`hr-sp hr-glide-btn ${active ? "active" : ""}`}
                onClick={() => setRole(r)}
              >
                {active && (
                  <motion.span
                    layoutId="hr-role-glide"
                    className="hr-glide-bg is-gold"
                    transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    aria-hidden="true"
                  />
                )}
                <span className="hr-glide-lbl">{r === "all" ? "All Roles" : r}</span>
              </button>
            );
          })}
        </div>

        <div className="hr-count-bar">
          <span>
            Showing <b style={{ color: "var(--gold)" }}>{filtered.length}</b> of {allHeroes.length} heroes
          </span>
          <div className="hr-cmp-bar">
            {cmpHeroes.length > 0 && (
              <>
                <span>
                  Compare ({cmpHeroes.length}/2): {cmpHeroes.map((h) => h.name).join(" vs ")}
                </span>
                {cmpHeroes.length === 2 && (
                  <MagneticButton type="button" strength={0.18} className="hr-act-btn on" onClick={() => setCmpOpen(true)}>
                    Compare Now
                  </MagneticButton>
                )}
                <button type="button" className="hr-act-btn" onClick={() => setCmpIds([])}>
                  Clear
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {!hydrated ? (
        <HeroesSkeleton count={12} />
      ) : (
        <motion.div className="hr-grid" layout={!reduced}>
          <AnimatePresence mode="popLayout">
            {filtered.length ? (
              filtered.map((h, i) => (
                <motion.div
                  key={h.id}
                  layout={reduced ? false : "position"}
                  initial={reduced ? false : { opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.94 }}
                  transition={{
                    duration: 0.22,
                    delay: reduced ? 0 : Math.min(0.24, i * 0.015),
                    ease: [0.22, 1, 0.36, 1]
                  }}
                >
                  <HeroCard
                    hero={h}
                    owned={ownedSet.has(h.id)}
                    comparing={cmpIds.includes(h.id)}
                    onOpen={() => setActiveHero(h)}
                    onToggleOwned={() => toggleOwned(h.id)}
                  />
                </motion.div>
              ))
            ) : (
              <motion.div
                key="empty"
                className="hr-empty"
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0 }}
              >
                No heroes match these filters.
                {onlyMine && " Star heroes with ☆ to build your My Heroes roster."}
                {hasFilters && (
                  <div style={{ marginTop: 12 }}>
                    <button type="button" className="hr-act-btn on" onClick={resetFilters}>
                      Reset Filters
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Floating compare tray */}
      <AnimatePresence>
        {cmpHeroes.length > 0 && !cmpOpen && (
          <motion.div
            className="hr-cmp-tray"
            role="region"
            aria-label="Compare tray"
            initial={reduced ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: 24 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
          >
            <div className="hr-cmp-tray-list">
              {cmpHeroes.map((h) => (
                <span key={h.id} className="hr-cmp-chip">
                  {h.name}
                </span>
              ))}
              {cmpHeroes.length === 1 && <span className="hr-cmp-hint">Pick 1 more hero</span>}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              {cmpHeroes.length === 2 && (
                <MagneticButton type="button" strength={0.18} className="hr-act-btn on" onClick={() => setCmpOpen(true)}>
                  Compare Now
                </MagneticButton>
              )}
              <button type="button" className="hr-act-btn" onClick={() => setCmpIds([])}>
                Clear
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hero Detail Modal */}
      <AnimatePresence>
        {activeHero && (
          <motion.div
            key="hero-modal"
            className="pmodal"
            role="dialog"
            aria-modal="true"
            aria-label={`${activeHero.name} hero file`}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveHero(null);
            }}
          >
            <motion.div
              className="hf-box"
              initial={reduced ? false : { opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: "spring", stiffness: 340, damping: 28 }}
            >
              <div className="hf-sticky-top">
                <span className="hf-kicker" style={{ margin: 0 }}>HERO FILE</span>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {adminUnlocked && (
                    <button
                      type="button"
                      className="hr-act-btn on"
                      style={{ minHeight: 40, padding: "6px 12px" }}
                      onClick={() => {
                        setEditorIsNew(false);
                        setEditorHero(activeHero);
                      }}
                    >
                      ✎ Edit Hero
                    </button>
                  )}
                  <button
                    type="button"
                    className="hf-close"
                    aria-label="Close hero file"
                    onClick={() => setActiveHero(null)}
                  >
                    ×
                  </button>
                </div>
              </div>

              <div className="hf-head">
                <div className="hf-port">
                  {activeHero.image ? (
                    <Image
                      src={activeHero.image}
                      alt={activeHero.name}
                      width={256}
                      height={256}
                      loading="lazy"
                      style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top center", display: "block" }}
                    />
                  ) : (
                    <div className="hr-img-fallback" style={{ fontSize: "3rem" }}>
                      {(activeHero.name || "?").slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 200 }}>
                  <h2 className="hf-name">{activeHero.name}</h2>
                  {activeHero.title && <p className="hf-title">{activeHero.title}</p>}
                  <div className="hf-badges">
                    <span className="htag gold">{activeHero.season}</span>
                    {activeHero.tier && <span className="htag cyan">{activeHero.tier}</span>}
                    <span className="htag">{activeHero.troopType || "Unknown"}</span>
                    {activeHero.roles.map((r) => (
                      <span key={r} className="htag">
                        {r}
                      </span>
                    ))}
                    {isHeroDataIncomplete(activeHero) && <span className="htag warn">Data incomplete</span>}
                  </div>
                  <div className="hf-actions">
                    <MagneticButton
                      type="button"
                      strength={0.16}
                      className={`hr-act-btn ${ownedSet.has(activeHero.id) ? "on" : ""}`}
                      onClick={() => toggleOwned(activeHero.id)}
                    >
                      {ownedSet.has(activeHero.id) ? "★ Owned" : "☆ I Own It"}
                    </MagneticButton>
                    <MagneticButton
                      type="button"
                      strength={0.16}
                      className={`hr-act-btn ${cmpIds.includes(activeHero.id) ? "on" : ""}`}
                      onClick={() => toggleCompare(activeHero.id)}
                    >
                      {cmpIds.includes(activeHero.id) ? "✓ In Compare" : "+ Compare"}
                    </MagneticButton>
                    <Link className="hr-act-btn" href="/planner">
                      Star Costs →
                    </Link>
                    <Link className="hr-act-btn" href="/teams">
                      Hero Teams →
                    </Link>
                  </div>
                </div>
              </div>

              {isHeroDataIncomplete(activeHero) && (
                <div className="hf-incomplete">
                  <strong>Data incomplete:</strong> Missing {getMissingCoreFields(activeHero).join(", ")} for{" "}
                  {activeHero.name || "this hero"}.
                </div>
              )}

              <div className="hf-stats">
                <div className="hf-stat">
                  <span>Arrest ATK</span>
                  <b>{statVal(activeHero.stats?.arrestAtk)}</b>
                </div>
                <div className="hf-stat">
                  <span>Arrest DEF</span>
                  <b>{statVal(activeHero.stats?.arrestDef)}</b>
                </div>
                <div className="hf-stat">
                  <span>Arrest HP</span>
                  <b>{statVal(activeHero.stats?.arrestHp)}</b>
                </div>
                <div className="hf-stat">
                  <span>War Troop ATK/DEF</span>
                  <b>{activeHero.warTroopAtkDefPct != null ? `${activeHero.warTroopAtkDefPct}%` : "—"}</b>
                </div>
              </div>

              <div className="hf-cols">
                <div className="hf-col">
                  <div className="hf-col-h">
                    WAR <span>TROOPS · RALLIES · PVP</span>
                  </div>
                  {activeHero.skills?.war?.length ? (
                    activeHero.skills.war.map((sk) => (
                      <div key={sk.name} className="sk-card">
                        <div className="sk-name">
                          {sk.name}
                          {sk.tag && <span className="sk-tag">{sk.tag}</span>}
                        </div>
                        <p className="sk-eff">{sk.effect}</p>
                      </div>
                    ))
                  ) : (
                    <p className="sk-eff">Data not available yet.</p>
                  )}
                </div>

                <div className="hf-col">
                  <div className="hf-col-h">
                    ARREST <span>HERO VS HERO</span>
                  </div>
                  {activeHero.skills?.arrest?.length ? (
                    activeHero.skills.arrest.map((sk) => (
                      <div key={sk.name} className="sk-card">
                        <div className="sk-name">
                          {sk.name}
                          {sk.tag && <span className="sk-tag">{sk.tag}</span>}
                        </div>
                        <p className="sk-eff">{sk.effect}</p>
                      </div>
                    ))
                  ) : (
                    <p className="sk-eff">Not listed in the season guide.</p>
                  )}
                </div>
              </div>

              {activeHero.exclusiveEquipment && (
                <div className="hf-foot-bar">
                  <strong>Ex. Equip</strong>
                  <div>
                    {activeHero.exclusiveEquipment.name ? <b>{activeHero.exclusiveEquipment.name}: </b> : null}
                    {activeHero.exclusiveEquipment.war?.name ? <em>{activeHero.exclusiveEquipment.war.name} — </em> : null}
                    {activeHero.exclusiveEquipment.war?.effect || "War effect not listed."}
                    {activeHero.exclusiveEquipment.arrest?.effect && (
                      <div style={{ marginTop: 4, opacity: 0.9 }}>
                        Arrest{activeHero.exclusiveEquipment.arrest.name ? ` (${activeHero.exclusiveEquipment.arrest.name})` : ""}:{" "}
                        {activeHero.exclusiveEquipment.arrest.effect}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {passiveSkill && (
                <div className="hf-foot-bar">
                  <strong>Without Deploying</strong>
                  <div>
                    {passiveSkill.name}: {passiveSkill.effect}
                  </div>
                </div>
              )}

              {activeHero.shardSources?.length ? (
                <div className="hf-foot-bar">
                  <strong>Where to Obtain</strong>
                  <div>{activeHero.shardSources.join(" · ")}</div>
                </div>
              ) : null}

              {activeHero.bestWayToObtain && (
                <div className="hf-foot-bar hf-best-obtain">
                  <strong>Best Way</strong>
                  <div>{activeHero.bestWayToObtain}</div>
                </div>
              )}

              {activeHero.note && (
                <div className="hf-foot-bar">
                  <strong>Note</strong>
                  <div>{activeHero.note}</div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2-Hero Compare Modal */}
      <AnimatePresence>
        {cmpOpen && cmpHeroes.length === 2 && (
          <motion.div
            key="cmp-modal"
            className="pmodal"
            role="dialog"
            aria-modal="true"
            aria-label="Compare two heroes"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setCmpOpen(false);
            }}
          >
            <motion.div
              className="hf-box"
              initial={reduced ? false : { opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: "spring", stiffness: 340, damping: 28 }}
            >
              <div className="hf-sticky-top">
                <h2 className="hf-name" style={{ fontSize: "1.9rem" }}>
                  Compare Heroes
                </h2>
                <button type="button" className="hf-close" aria-label="Close compare" onClick={() => setCmpOpen(false)}>
                  ×
                </button>
              </div>
              <div className="hf-cols">
                {cmpHeroes.map((h) => (
                  <div key={h.id} className="hf-col">
                    <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 10 }}>
                      {h.image && (
                        <Image
                          src={h.image}
                          alt={h.name}
                          width={64}
                          height={64}
                          loading="lazy"
                          style={{ borderRadius: 9, objectFit: "cover", objectPosition: "top", border: "1px solid var(--gold)" }}
                        />
                      )}
                      <div>
                        <div className="hr-name" style={{ fontSize: "1.45rem" }}>
                          {h.name}
                        </div>
                        <div className="hr-meta">
                          {h.season} · {h.troopType}
                        </div>
                      </div>
                    </div>
                    <div className="hf-stat" style={{ marginBottom: 8 }}>
                      <span>ATK / DEF / HP</span>
                      <b style={{ fontSize: "1.05rem" }}>
                        {statVal(h.stats?.arrestAtk)} / {statVal(h.stats?.arrestDef)} / {statVal(h.stats?.arrestHp)}
                      </b>
                    </div>
                    <div className="hf-stat" style={{ marginBottom: 10 }}>
                      <span>War Troop Bonus</span>
                      <b style={{ fontSize: "1.2rem" }}>{h.warTroopAtkDefPct != null ? `${h.warTroopAtkDefPct}%` : "—"}</b>
                    </div>
                    {(h.skills?.war || []).map((sk) => (
                      <div key={sk.name} className="sk-card">
                        <div className="sk-name">{sk.name}</div>
                        <p className="sk-eff">{sk.effect}</p>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lazy-loaded Admin Hero Editor Modal */}
      <AnimatePresence>
        {editorHero && (
          <HeroEditorModal
            key={editorIsNew ? "new-hero" : editorHero.id}
            initialHero={editorHero}
            isNew={editorIsNew}
            isBuiltInOverridden={Boolean(overrides.updated[editorHero.id])}
            existingIds={allIdSet}
            onSave={handleSaveHero}
            onDelete={handleDeleteHero}
            onResetHero={baseIdSet.has(editorHero.id) ? handleResetHero : undefined}
            onClose={() => setEditorHero(null)}
          />
        )}
      </AnimatePresence>

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
