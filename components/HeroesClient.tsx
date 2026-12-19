"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import type { Hero } from "@/lib/types";
import { HeroCard, isHeroDataIncomplete } from "@/components/HeroCard";

const SEASON_ORDER: Record<string, number> = { S8: 8, S7: 7, S6: 6, S5: 5, S4: 4, S3: 3, S2: 2, S1: 1 };
const SEASONS = ["all", "S8", "S7", "S6", "S5", "S4", "S3", "S2", "S1", "SSR", "VIP", "SR"];
const TROOPS = ["all", "Shield", "Bomber", "Shooter"];

function statVal(v: string | number | undefined | null): string {
  if (v === undefined || v === null || v === "") return "—";
  if (typeof v === "number") return v.toLocaleString("en-US");
  return String(v);
}

export function HeroesClient({ heroes }: { heroes: Hero[] }) {
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [troop, setTroop] = useState("all");
  const [season, setSeason] = useState("all");
  const [role, setRole] = useState("all");
  const [onlyMine, setOnlyMine] = useState(false);
  const [activeHero, setActiveHero] = useState<Hero | null>(null);
  const [cmpIds, setCmpIds] = useState<string[]>([]);
  const [cmpOpen, setCmpOpen] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 1800);
  };

  useEffect(() => {
    const saved = readJson<string[]>(KEYS.OWNED_HEROES, []);
    if (Array.isArray(saved)) setOwnedIds(saved);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveHero(null);
        setCmpOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ownedSet = useMemo(() => new Set(ownedIds), [ownedIds]);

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
      <header className="hr-head">
        <div>
          <div className="hr-kicker">Server 248 · Hero Database</div>
          <h1>HEROES.</h1>
        </div>
        <div className="hr-credit">Hero data from NICK #368&apos;s season guides</div>
      </header>

      <section className="hr-console" aria-label="Hero filters">
        <div className="hr-search-row">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hero, title, skill, or role…"
            aria-label="Search heroes"
          />
          <button
            type="button"
            className={`hr-own-btn ${onlyMine ? "active" : ""}`}
            aria-pressed={onlyMine}
            onClick={() => setOnlyMine((v) => !v)}
          >
            ★ My Heroes ({ownedIds.length})
          </button>
        </div>

        <div className="hr-troop-bar">
          {TROOPS.map((t) => (
            <button
              key={t}
              type="button"
              className={`hr-tbtn ${troop === t ? "active" : ""}`}
              onClick={() => setTroop(t)}
            >
              {t === "all" ? "All Troops" : t}
            </button>
          ))}
        </div>

        <div className="hr-pill-row" aria-label="Season and tier filters">
          {SEASONS.map((s) => (
            <button
              key={s}
              type="button"
              className={`hr-sp ${season === s ? "active" : ""}`}
              onClick={() => setSeason(s)}
            >
              {s === "all" ? "ALL" : s}
            </button>
          ))}
        </div>

        <div className="hr-pill-row" aria-label="Role filters">
          {rolesList.map((r) => (
            <button
              key={r}
              type="button"
              className={`hr-sp ${role === r ? "active" : ""}`}
              onClick={() => setRole(r)}
            >
              {r === "all" ? "All Roles" : r}
            </button>
          ))}
        </div>

        <div className="hr-count-bar">
          <span>
            Showing {filtered.length} of {heroes.length} heroes
          </span>
          <div className="hr-cmp-bar">
            {cmpHeroes.length > 0 && (
              <>
                <span>
                  Compare ({cmpHeroes.length}/2): {cmpHeroes.map((h) => h.name).join(" vs ")}
                </span>
                {cmpHeroes.length === 2 && (
                  <button type="button" className="hr-act-btn on" onClick={() => setCmpOpen(true)}>
                    Compare Now
                  </button>
                )}
                <button type="button" className="hr-act-btn" onClick={() => setCmpIds([])}>
                  Clear
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="hr-grid">
        {filtered.length ? (
          filtered.map((h) => (
            <HeroCard
              key={h.id}
              hero={h}
              owned={ownedSet.has(h.id)}
              comparing={cmpIds.includes(h.id)}
              onOpen={() => setActiveHero(h)}
              onToggleOwned={() => toggleOwned(h.id)}
            />
          ))
        ) : (
          <div className="hr-empty">
            No heroes match these filters.
            {onlyMine && " Star heroes with ☆ to build your My Heroes roster."}
          </div>
        )}
      </div>

      {/* Hero Detail Modal */}
      {activeHero && (
        <div
          className="pmodal"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeHero.name} hero file`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveHero(null);
          }}
        >
          <div className="hf-box">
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
                  <button
                    type="button"
                    className={`hr-act-btn ${ownedSet.has(activeHero.id) ? "on" : ""}`}
                    onClick={() => toggleOwned(activeHero.id)}
                  >
                    {ownedSet.has(activeHero.id) ? "★ Owned" : "☆ I Own It"}
                  </button>
                  <button
                    type="button"
                    className={`hr-act-btn ${cmpIds.includes(activeHero.id) ? "on" : ""}`}
                    onClick={() => toggleCompare(activeHero.id)}
                  >
                    {cmpIds.includes(activeHero.id) ? "✓ In Compare" : "+ Compare"}
                  </button>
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
                <strong>Data incomplete:</strong> Some fields for {activeHero.name} are not published in the season
                guides yet (missing{" "}
                {[
                  !activeHero.stats ? "max stats" : "",
                  !activeHero.skills?.war?.length ? "war skills" : "",
                  !activeHero.skills?.arrest?.length ? "arrest skills" : "",
                  !activeHero.image ? "portrait" : ""
                ]
                  .filter(Boolean)
                  .join(", ")}
                ).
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
                  <p className="sk-eff">Not listed in the season guide (data incomplete).</p>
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
          </div>
        </div>
      )}

      {/* 2-Hero Compare Modal */}
      {cmpOpen && cmpHeroes.length === 2 && (
        <div
          className="pmodal"
          role="dialog"
          aria-modal="true"
          aria-label="Compare two heroes"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCmpOpen(false);
          }}
        >
          <div className="hf-box">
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
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
