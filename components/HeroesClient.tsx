"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import type { Hero } from "@/lib/types";
import { HeroCard, getMissingCoreFields, isHeroDataIncomplete } from "@/components/HeroCard";
import { MagneticButton } from "@/components/ui/MotionPrimitives";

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
  const [toast, setToast] = useState("");

  const searchExpanded = searchFocused || search.length > 0;
  const hasFilters = Boolean(search.trim() || troop !== "all" || season !== "all" || role !== "all" || onlyMine);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 1800);
  };

  useEffect(() => {
    const saved = readJson<string[]>(KEYS.OWNED_HEROES, []);
    if (Array.isArray(saved)) setOwnedIds(saved);
    const id = window.requestAnimationFrame(() => setHydrated(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "Escape") {
        if (activeHero) setActiveHero(null);
        else if (cmpOpen) setCmpOpen(false);
        else if (searchFocused) {
          setSearch("");
          searchInputRef.current?.blur();
        }
      } else if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && !activeHero && !cmpOpen) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeHero, cmpOpen, searchFocused]);

  const ownedSet = useMemo(() => new Set(ownedIds), [ownedIds]);

  const ssrCount = useMemo(() => heroes.filter((h) => h.tier === "SSR").length, [heroes]);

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
      [...heroes].sort(
        (a, b) => (SEASON_ORDER[b.season] || 0) - (SEASON_ORDER[a.season] || 0) || a.name.localeCompare(b.name)
      ),
    [heroes]
  );

  const rolesList = useMemo(() => {
    const all = Array.from(new Set(heroes.flatMap((h) => h.roles || [])));
    return ["all", ...all, "Spin"];
  }, [heroes]);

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

  const cmpHeroes = cmpIds.map((id) => heroes.find((h) => h.id === id)).filter((x): x is Hero => Boolean(x));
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
            <b>{heroes.length}</b>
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
        </div>
      </motion.header>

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
          {SEASONS.map((s) => {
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
            Showing <b style={{ color: "var(--gold)" }}>{filtered.length}</b> of {heroes.length} heroes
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
              <button
                type="button"
                className="hf-close"
                aria-label="Close hero file"
                onClick={() => setActiveHero(null)}
              >
                ×
              </button>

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
                  <div className="hf-kicker">HERO FILE</div>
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
                    {activeHero.exclusiveEquipment.war?.effect || "War effect not listed."}
                    {activeHero.exclusiveEquipment.arrest?.effect && (
                      <div style={{ marginTop: 4, opacity: 0.9 }}>
                        Arrest: {activeHero.exclusiveEquipment.arrest.effect}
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
                  <strong>Shards</strong>
                  <div>{activeHero.shardSources.join(" · ")}</div>
                </div>
              ) : null}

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
              <button type="button" className="hf-close" aria-label="Close compare" onClick={() => setCmpOpen(false)}>
                ×
              </button>
              <h2 className="hf-name" style={{ fontSize: "2.1rem", marginBottom: 14 }}>
                Compare Heroes
              </h2>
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

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
