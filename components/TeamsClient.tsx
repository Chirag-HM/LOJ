"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TEAMS_COPY, type TeamModeKey } from "@/content/copy";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import type { Hero } from "@/lib/types";

type TroopType = "Shield" | "Bomber" | "Shooter";
type CageRole = "lead" | "join";
type CageRatioKey = "20/80" | "12/88" | "10/90";

interface TeamsState {
  mode: TeamModeKey;
  marches: 1 | 2 | 3;
  onlyMine: boolean;
  maxS: number;
  day: number;
  cageRole: CageRole;
  cageRatio: CageRatioKey;
  swaps: Record<string, string>;
}

const TROOPS: TroopType[] = ["Shield", "Bomber", "Shooter"];
const MODE_KEYS: TeamModeKey[] = ["gorilla", "cage", "solo", "rally_atk", "rally_def"];

const MODE_CONFIG: Record<
  TeamModeKey,
  { icon: string; ratio: Record<TroopType, number>; rank: Record<TroopType, string[]> }
> = {
  gorilla: {
    icon: "🦍",
    ratio: { Shield: 0, Bomber: 21, Shooter: 79 },
    rank: {
      Shield: ["tyronn", "phoenix", "otto", "kane", "marcus", "xuanming", "zoltan", "fran-and-pike", "caesar", "sumo-tyrant", "gerd", "vesaryon"],
      Bomber: ["worrell", "alph", "albert", "tanya", "boogie", "wukong", "koschevoi", "ryuichi-ito", "lunarl", "lee", "whisper", "lanchester", "flameborne", "samir", "ekko", "vivian", "tormund", "gimes"],
      Shooter: ["rex", "nolan", "drake", "veronica", "rin", "lofili", "edwin", "ada", "kate", "mireya", "sawyer", "inata", "devilian", "platos", "flora", "mia"]
    }
  },
  cage: {
    icon: "⚔️",
    ratio: { Shield: 10, Bomber: 30, Shooter: 60 },
    rank: {
      Shield: ["tyronn", "kane", "otto", "phoenix", "marcus", "xuanming", "fran-and-pike", "zoltan", "caesar", "sumo-tyrant", "gerd", "vesaryon"],
      Bomber: ["flameborne", "worrell", "albert", "boogie", "wukong", "koschevoi", "tanya", "ryuichi-ito", "alph", "lunarl", "whisper", "lee", "lanchester", "samir", "vivian", "ekko", "tormund", "gimes"],
      Shooter: ["rex", "nolan", "drake", "veronica", "rin", "ada", "lofili", "edwin", "kate", "sawyer", "mireya", "inata", "devilian", "platos", "flora", "mia"]
    }
  },
  solo: {
    icon: "🎯",
    ratio: { Shield: 35, Bomber: 20, Shooter: 45 },
    rank: {
      Shield: ["fran-and-pike", "kane", "otto", "tyronn", "phoenix", "xuanming", "marcus", "zoltan", "caesar", "sumo-tyrant", "gerd", "vesaryon"],
      Bomber: ["albert", "worrell", "tanya", "boogie", "wukong", "koschevoi", "alph", "lee", "ryuichi-ito", "whisper", "lanchester", "lunarl", "samir", "vivian", "tormund", "gimes", "flameborne", "ekko"],
      Shooter: ["rex", "nolan", "rin", "edwin", "veronica", "ada", "drake", "kate", "mireya", "sawyer", "lofili", "inata", "devilian", "platos", "flora", "mia"]
    }
  },
  rally_atk: {
    icon: "🚩",
    ratio: { Shield: 40, Bomber: 20, Shooter: 40 },
    rank: {
      Shield: ["kane", "tyronn", "otto", "marcus", "fran-and-pike", "phoenix", "xuanming", "zoltan", "caesar", "sumo-tyrant", "gerd", "vesaryon"],
      Bomber: ["albert", "wukong", "worrell", "tanya", "koschevoi", "ryuichi-ito", "boogie", "alph", "lee", "whisper", "lunarl", "lanchester", "samir", "vivian", "tormund", "flameborne", "gimes", "ekko"],
      Shooter: ["nolan", "rin", "rex", "ada", "edwin", "veronica", "drake", "kate", "mireya", "sawyer", "lofili", "devilian", "inata", "platos", "flora", "mia"]
    }
  },
  rally_def: {
    icon: "🛡️",
    ratio: { Shield: 45, Bomber: 20, Shooter: 35 },
    rank: {
      Shield: ["fran-and-pike", "kane", "otto", "caesar", "xuanming", "marcus", "zoltan", "phoenix", "tyronn", "sumo-tyrant", "gerd", "vesaryon"],
      Bomber: ["tanya", "alph", "lanchester", "lee", "boogie", "albert", "worrell", "koschevoi", "wukong", "whisper", "ryuichi-ito", "tormund", "lunarl", "gimes", "samir", "vivian", "flameborne", "ekko"],
      Shooter: ["edwin", "rin", "kate", "inata", "platos", "veronica", "rex", "nolan", "ada", "drake", "mireya", "sawyer", "lofili", "devilian", "flora", "mia"]
    }
  }
};

const GORILLA_RATIOS = [
  { b: 18, s: 82 },
  { b: 11, s: 89 },
  { b: 0, s: 100 },
  { b: 6, s: 94 },
  { b: 8, s: 92 },
  { b: 21, s: 79 },
  { b: 23, s: 77 }
];

const CAGE_RATIOS: Record<CageRatioKey, Record<TroopType, number>> = {
  "20/80": { Shield: 0, Bomber: 20, Shooter: 80 },
  "12/88": { Shield: 0, Bomber: 12, Shooter: 88 },
  "10/90": { Shield: 0, Bomber: 10, Shooter: 90 }
};

const CAGE_JOINERS = ["drake", "vivian", "veronica", "flameborne"];

function seasonNum(s?: string): number {
  const n = parseInt(String(s || "S1").replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function keySkill(h: Hero | null | undefined, mode: TeamModeKey): string {
  if (!h) return TEAMS_COPY.labels.missingHeroSkillFallback;
  const war = h.skills?.war;
  if (!war || !war.length) return TEAMS_COPY.labels.defaultSkillFallback;
  const bad = /gather|stamina|research|construction|build cost|training speed/i;
  const preferred =
    mode === "cage"
      ? war.find((w) => /wild monster|cage/i.test(w.effect || ""))
      : mode === "rally_def"
        ? war.find((w) =>
            /defend|less damage|damage taken|bring back|recover|regen|guard|lethality.*-|atk.*-/i.test(
              (w.effect || "") + (w.name || "")
            )
          )
        : undefined;
  const chosen =
    preferred || war.find((w) => !bad.test(w.name || "") && !/not confirmed/i.test(w.effect || "")) || war[0];
  let txt = chosen.effect || chosen.name;
  if (txt.length > 74) txt = txt.slice(0, 71).replace(/\s+\S*$/, "") + "…";
  return txt;
}

const DEFAULT_STATE: TeamsState = {
  mode: "gorilla",
  marches: 3,
  onlyMine: false,
  maxS: 8,
  day: 0,
  cageRole: "lead",
  cageRatio: "20/80",
  swaps: {}
};

interface MarchResult {
  Shield: Hero | null;
  Bomber: Hero | null;
  Shooter: Hero | null;
  missingSwaps: Partial<Record<TroopType, string>>;
  alts: { troop: TroopType; from: Hero | null; to: Hero; marchIdx: number }[];
}

export function TeamsClient({ heroes }: { heroes: Hero[] }) {
  const [state, setState] = useState<TeamsState>(DEFAULT_STATE);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [todayIdx, setTodayIdx] = useState<number>(0);
  const [activeHeroId, setActiveHeroId] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 1800);
  };

  useEffect(() => {
    const localDay = (new Date().getDay() + 6) % 7;
    setTodayIdx(localDay);

    const savedOwned = readJson<string[]>(KEYS.OWNED_HEROES, []);
    if (Array.isArray(savedOwned)) setOwnedIds(savedOwned);

    const saved = readJson<Partial<TeamsState> | null>(KEYS.TEAMS, null);
    if (saved && saved.mode && MODE_CONFIG[saved.mode]) {
      const m = saved.marches === 1 || saved.marches === 2 || saved.marches === 3 ? saved.marches : 3;
      const d = typeof saved.day === "number" && saved.day >= 0 && saved.day <= 6 ? saved.day : localDay;
      const cr: CageRole = saved.cageRole === "join" ? "join" : "lead";
      const cRatio: CageRatioKey =
        saved.cageRatio && saved.cageRatio in CAGE_RATIOS ? saved.cageRatio : "20/80";
      const maxS = typeof saved.maxS === "number" && saved.maxS >= 1 && saved.maxS <= 8 ? saved.maxS : 8;
      setState({
        mode: saved.mode,
        marches: m,
        onlyMine: Boolean(saved.onlyMine),
        maxS,
        day: d,
        cageRole: cr,
        cageRatio: cRatio,
        swaps: saved.swaps && typeof saved.swaps === "object" ? saved.swaps : {}
      });
    } else {
      setState((prev) => ({ ...prev, day: localDay }));
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveHeroId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const updateState = (updater: (prev: TeamsState) => TeamsState) => {
    setState((prev) => {
      const next = updater(prev);
      writeJson(KEYS.TEAMS, next);
      return next;
    });
  };

  const heroMap = useMemo(() => {
    const map = new Map<string, Hero>();
    heroes.forEach((h) => {
      if (h?.id) map.set(h.id, h);
    });
    return map;
  }, [heroes]);

  const ownedSet = useMemo(() => new Set(ownedIds), [ownedIds]);

  const toggleOwned = (id: string) => {
    setOwnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      writeJson(KEYS.OWNED_HEROES, next);
      return next;
    });
  };

  const marches = useMemo<MarchResult[]>(() => {
    const ranksByTroop = MODE_CONFIG[state.mode].rank;
    const pools = Object.fromEntries(
      TROOPS.map((troop) => {
        const ranks = ranksByTroop[troop] || [];
        const score = (id: string) => {
          const idx = ranks.indexOf(id);
          if (idx !== -1) return idx;
          return 100 - seasonNum(heroMap.get(id)?.season);
        };
        const list = heroes
          .filter((h) => h && h.id && h.troopType === troop)
          .filter((h) => seasonNum(h.season) <= state.maxS)
          .filter((h) => !state.onlyMine || ownedSet.has(h.id))
          .sort((a, b) => score(a.id) - score(b.id));
        return [troop, list];
      })
    ) as Record<TroopType, Hero[]>;

    const used = new Set<string>();
    const built: MarchResult[] = [];

    for (let i = 0; i < state.marches; i++) {
      const m: MarchResult = {
        Shield: null,
        Bomber: null,
        Shooter: null,
        missingSwaps: {},
        alts: []
      };
      TROOPS.forEach((troop) => {
        const swapKey = `${state.mode}:${i}:${troop}`;
        const forcedId = state.swaps[swapKey];
        if (forcedId && !heroMap.has(forcedId)) {
          m.missingSwaps[troop] = forcedId;
        }
        const forced = forcedId ? pools[troop].find((h) => h.id === forcedId && !used.has(h.id)) : undefined;
        const pick = forced || pools[troop].find((h) => !used.has(h.id)) || null;
        if (pick) used.add(pick.id);
        m[troop] = pick;
      });
      built.push(m);
    }

    built.forEach((m, i) => {
      TROOPS.forEach((troop) => {
        const cur = m[troop];
        const alt = pools[troop].find((h) => !used.has(h.id) && (!cur || h.id !== cur.id));
        if (alt) m.alts.push({ troop, from: cur, to: alt, marchIdx: i });
      });
    });

    return built;
  }, [heroes, heroMap, ownedSet, state.mode, state.marches, state.maxS, state.onlyMine, state.swaps]);

  const anyHero = marches.some((m) => m.Shield || m.Bomber || m.Shooter);

  const cageJoiners = useMemo(
    () =>
      CAGE_JOINERS.map((id) => heroMap.get(id))
        .filter((h): h is Hero => Boolean(h))
        .filter((h) => seasonNum(h.season) <= state.maxS),
    [heroMap, state.maxS]
  );

  const activeHero = activeHeroId ? heroMap.get(activeHeroId) || null : null;

  const modeCopy = TEAMS_COPY.modes[state.mode];
  const currentRatio =
    state.mode === "gorilla"
      ? { Shield: 0, Bomber: GORILLA_RATIOS[state.day].b, Shooter: GORILLA_RATIOS[state.day].s }
      : state.mode === "cage"
        ? CAGE_RATIOS[state.cageRatio]
        : MODE_CONFIG[state.mode].ratio;

  const ratioLabel =
    state.mode === "gorilla"
      ? TEAMS_COPY.gorillaDays[state.day].note
      : state.mode === "cage"
        ? TEAMS_COPY.cage.ratioNote(state.cageRatio, state.cageRole)
        : modeCopy.note;

  const handleCopyLineup = () => {
    const dayTag = state.mode === "gorilla" ? ` (${TEAMS_COPY.gorillaDays[state.day].label})` : "";
    const hdr = `S248 · ${modeCopy.name}${dayTag} Lineup`;
    const lines = marches.map(
      (s, i) =>
        `${TEAMS_COPY.labels.marchPrefix} ${i + 1}: ${TROOPS.map((t) => s[t]?.name || "—").join(" / ")}`
    );
    const ratio =
      state.mode === "gorilla"
        ? `Troops: ${GORILLA_RATIOS[state.day].b}% Bomber / ${GORILLA_RATIOS[state.day].s}% Shooter`
        : `Troops: ${currentRatio.Shield}% Shield / ${currentRatio.Bomber}% Bomber / ${currentRatio.Shooter}% Shooter`;
    const txt = [hdr, ...lines, ratio].join("\n");
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(txt).then(
        () => showToast(TEAMS_COPY.toasts.copied),
        () => showToast(TEAMS_COPY.toasts.copyFailed)
      );
    } else {
      showToast(TEAMS_COPY.toasts.clipboardUnavailable);
    }
  };

  const handleResetSwaps = () => {
    updateState((prev) => {
      const nextSwaps: Record<string, string> = {};
      Object.entries(prev.swaps).forEach(([k, v]) => {
        if (!k.startsWith(`${prev.mode}:`)) nextSwaps[k] = v;
      });
      return { ...prev, swaps: nextSwaps };
    });
    showToast(TEAMS_COPY.toasts.swapsReset);
  };

  return (
    <main className="tm-wrap">
      <header className="tm-head">
        <div className="tm-kicker">
          <Link href="/heroes">{TEAMS_COPY.breadcrumbParent}</Link> › {TEAMS_COPY.kickerSuffix}
        </div>
        <h1>{TEAMS_COPY.heading}</h1>
        <p className="tm-lead">{TEAMS_COPY.lead}</p>
      </header>

      <div className="tm-mode-row" role="tablist" aria-label="Game modes">
        {MODE_KEYS.map((k) => {
          const active = state.mode === k;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={active}
              className={`tm-mcard ${active ? "active" : ""}`}
              onClick={() => updateState((prev) => ({ ...prev, mode: k }))}
            >
              <span className="tm-mico" aria-hidden="true">
                {MODE_CONFIG[k].icon}
              </span>
              <strong>{TEAMS_COPY.modes[k].name}</strong>
              <span className="tm-msub">{TEAMS_COPY.modes[k].sub}</span>
            </button>
          );
        })}
      </div>

      <section className="tm-board">
        <div className="tm-ctrl-bar">
          <div className="tm-seg">
            <span className="tm-sel-lbl">{TEAMS_COPY.controls.marchesLabel}</span>
            {([1, 2, 3] as const).map((mc) => (
              <button
                key={mc}
                type="button"
                className={`tm-pill ${state.marches === mc ? "active" : ""}`}
                onClick={() => updateState((prev) => ({ ...prev, marches: mc }))}
              >
                {mc === 1
                  ? TEAMS_COPY.controls.marches1
                  : mc === 2
                    ? TEAMS_COPY.controls.marches2
                    : TEAMS_COPY.controls.marches3}
              </button>
            ))}
            <span className="tm-sep" aria-hidden="true" />
            <button
              type="button"
              className={`tm-pill ${!state.onlyMine ? "active" : ""}`}
              onClick={() => updateState((prev) => ({ ...prev, onlyMine: false }))}
            >
              {TEAMS_COPY.controls.allHeroes(heroes.length)}
            </button>
            <button
              type="button"
              className={`tm-pill mine ${state.onlyMine ? "active" : ""}`}
              onClick={() => {
                if (!ownedIds.length) {
                  showToast(TEAMS_COPY.toasts.noOwnedYet);
                  return;
                }
                updateState((prev) => ({ ...prev, onlyMine: true }));
              }}
            >
              {TEAMS_COPY.controls.myHeroes(ownedIds.length)}
            </button>
          </div>

          <div className="tm-seg">
            <label className="tm-sel-wrap">
              <span>{TEAMS_COPY.controls.maxSeasonLabel}</span>
              <select
                value={state.maxS}
                onChange={(e) => updateState((prev) => ({ ...prev, maxS: Number(e.target.value) || 8 }))}
              >
                <option value={8}>{TEAMS_COPY.controls.maxSeasonAll}</option>
                <option value={7}>{TEAMS_COPY.controls.maxSeasonUpTo(7)}</option>
                <option value={6}>{TEAMS_COPY.controls.maxSeasonUpTo(6)}</option>
                <option value={5}>{TEAMS_COPY.controls.maxSeasonUpTo(5)}</option>
                <option value={4}>{TEAMS_COPY.controls.maxSeasonUpTo(4)}</option>
                <option value={3}>{TEAMS_COPY.controls.maxSeasonUpTo(3)}</option>
                <option value={2}>{TEAMS_COPY.controls.maxSeasonUpTo(2)}</option>
                <option value={1}>{TEAMS_COPY.controls.maxSeasonS1}</option>
              </select>
            </label>
            <button type="button" className="tm-pill" onClick={handleResetSwaps}>
              {TEAMS_COPY.controls.resetSwaps}
            </button>
            <button type="button" className="tm-pill" onClick={handleCopyLineup}>
              {TEAMS_COPY.controls.copyLineup}
            </button>
          </div>
        </div>

        {state.mode === "cage" && (
          <div className="tm-cage-bar">
            <div className="tm-seg">
              <button
                type="button"
                className={`tm-pill ${state.cageRole === "lead" ? "active" : ""}`}
                onClick={() => updateState((prev) => ({ ...prev, cageRole: "lead" }))}
              >
                {TEAMS_COPY.cage.leadBtn}
              </button>
              <button
                type="button"
                className={`tm-pill ${state.cageRole === "join" ? "active" : ""}`}
                onClick={() => updateState((prev) => ({ ...prev, cageRole: "join" }))}
              >
                {TEAMS_COPY.cage.joinBtn}
              </button>
              <span className="tm-sep" aria-hidden="true" />
              {(Object.keys(CAGE_RATIOS) as CageRatioKey[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`tm-pill ${state.cageRatio === k ? "active" : ""}`}
                  onClick={() => updateState((prev) => ({ ...prev, cageRatio: k }))}
                >
                  {k}
                </button>
              ))}
            </div>
            <span className="tm-cage-note">
              {state.cageRole === "join" ? TEAMS_COPY.cage.joinNote : TEAMS_COPY.cage.leadNote}
            </span>
          </div>
        )}

        {state.mode === "gorilla" && (
          <div className="tm-day-row" role="tablist" aria-label="Gorilla days">
            {TEAMS_COPY.gorillaDays.map((d, i) => (
              <button
                key={d.key}
                type="button"
                role="tab"
                aria-selected={state.day === i}
                className={`tm-dbtn ${state.day === i ? "active" : ""}`}
                onClick={() => updateState((prev) => ({ ...prev, day: i }))}
              >
                <strong>{d.label}</strong>
                <small>{i === todayIdx ? TEAMS_COPY.labels.todayTag : d.sub}</small>
              </button>
            ))}
          </div>
        )}

        <div className="tm-mgrid">
          {!anyHero ? (
            <div className="tm-empty">
              {TEAMS_COPY.emptyState.noMatches}{" "}
              {state.onlyMine ? (
                <>
                  {TEAMS_COPY.emptyState.noMatchesMinePrefix}
                  <Link href="/heroes">{TEAMS_COPY.emptyState.noMatchesMineLink}</Link>
                  {TEAMS_COPY.emptyState.noMatchesMineSuffix}
                </>
              ) : (
                TEAMS_COPY.emptyState.noMatchesSeason
              )}
            </div>
          ) : (
            marches.map((m, i) => (
              <article key={i} className="tm-march">
                <div className="tm-march-h">
                  <strong>
                    {TEAMS_COPY.labels.marchPrefix} {i + 1}
                  </strong>
                  <span>
                    {state.mode === "gorilla"
                      ? `${TEAMS_COPY.gorillaDays[state.day].label} ${TEAMS_COPY.labels.bossSuffix}`
                      : modeCopy.name}
                  </span>
                </div>

                <div className="tm-slots">
                  {TROOPS.map((troop) => {
                    const h = m[troop];
                    if (!h) {
                      const missingId = m.missingSwaps[troop];
                      return (
                        <div key={troop} className="tm-slot tm-slot-empty">
                          <span className={`tm-slot-type ${troop}`}>{troop}</span>
                          <div className="tm-slot-pic tm-slot-pic-empty">
                            {missingId ? TEAMS_COPY.labels.missingHero : TEAMS_COPY.labels.emptySlot}
                          </div>
                          <span className="tm-slot-name">{missingId || "—"}</span>
                        </div>
                      );
                    }
                    const isOwn = ownedSet.has(h.id);
                    return (
                      <button
                        key={troop}
                        type="button"
                        className="tm-slot"
                        title={`View ${h.name} War skills`}
                        onClick={() => setActiveHeroId(h.id)}
                      >
                        <span className={`tm-slot-type ${troop}`}>{troop}</span>
                        <span className="tm-slot-pic">
                          {h.image ? (
                            <Image
                              src={h.image}
                              alt={h.name}
                              width={256}
                              height={256}
                              loading="lazy"
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                objectPosition: "top center",
                                display: "block"
                              }}
                            />
                          ) : (
                            <span className="tm-slot-fallback" aria-hidden="true">
                              {(h.name || "?").slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <span className="tm-slot-sn">{h.season}</span>
                          {isOwn && <span className="tm-slot-own">{TEAMS_COPY.labels.ownedBadge}</span>}
                        </span>
                        <span className="tm-slot-name">{h.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="tm-reasons">
                  {TROOPS.filter((t) => m[t]).map((t) => {
                    const h = m[t]!;
                    return (
                      <div key={t} className="tm-rline">
                        {h.image ? (
                          <Image
                            src={h.image}
                            alt=""
                            width={44}
                            height={44}
                            loading="lazy"
                            className="tm-mini-img"
                          />
                        ) : (
                          <span className="tm-mini-fallback" aria-hidden="true">
                            {(h.name || "?").slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <span className="tm-rtxt">
                          <b>{h.name}</b> {keySkill(h, state.mode)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {m.alts.length > 0 && (
                  <div className="tm-swaps">
                    <span className="tm-sw-lbl">{TEAMS_COPY.labels.swapSection}</span>
                    {m.alts.map((a) => (
                      <div key={`${a.marchIdx}-${a.troop}-${a.to.id}`} className="tm-sw-row">
                        {a.to.image ? (
                          <Image
                            src={a.to.image}
                            alt=""
                            width={48}
                            height={48}
                            loading="lazy"
                            className="tm-sw-img"
                          />
                        ) : (
                          <span className="tm-mini-fallback" aria-hidden="true">
                            {(a.to.name || "?").slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <span className="tm-sw-txt">
                          {a.from ? a.from.name : a.troop} → <strong>{a.to.name}</strong>
                          <small>
                            {a.to.season} {a.troop}
                          </small>
                        </span>
                        <button
                          type="button"
                          className="tm-sw-btn"
                          onClick={() =>
                            updateState((prev) => ({
                              ...prev,
                              swaps: {
                                ...prev.swaps,
                                [`${prev.mode}:${a.marchIdx}:${a.troop}`]: a.to.id
                              }
                            }))
                          }
                        >
                          {TEAMS_COPY.labels.useSwap}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </div>

        {state.mode === "cage" && cageJoiners.length > 0 && (
          <div className="tm-joiner-box">
            <div className="tm-joiner-head">
              <strong>{TEAMS_COPY.cage.joinersHeading}</strong>
              <span>{TEAMS_COPY.cage.joinersSub}</span>
            </div>
            <div className="tm-jgrid">
              {cageJoiners.map((h, i) => (
                <button
                  key={h.id}
                  type="button"
                  className="tm-jcard"
                  onClick={() => setActiveHeroId(h.id)}
                >
                  <span className="tm-jrank">
                    {TEAMS_COPY.cage.joinerRankPrefix} {i + 1}
                    {ownedSet.has(h.id) ? ` · ${TEAMS_COPY.labels.ownedBadge}` : ""}
                  </span>
                  {h.image ? (
                    <Image
                      src={h.image}
                      alt={h.name}
                      width={128}
                      height={128}
                      loading="lazy"
                      className="tm-jimg"
                    />
                  ) : (
                    <span className="tm-jfallback" aria-hidden="true">
                      {(h.name || "?").slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <strong>{h.name}</strong>
                  <small>{keySkill(h, "cage")}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="tm-ratio-box">
          <div className="tm-ratio-head">
            <strong>{TEAMS_COPY.labels.ratioHeading}</strong>
            <span>{ratioLabel}</span>
          </div>
          <div className="tm-rbar">
            {TROOPS.filter((t) => currentRatio[t] > 0).map((t) => (
              <span key={t} className={`tm-rseg ${t}`} style={{ width: `${currentRatio[t]}%` }}>
                {currentRatio[t] >= 12 ? `${t.toUpperCase()} ${currentRatio[t]}%` : `${currentRatio[t]}%`}
              </span>
            ))}
          </div>
          <ul className="tm-tips">
            {modeCopy.tips.map((tip, idx) => (
              <li key={idx}>{tip}</li>
            ))}
          </ul>
        </div>

        {state.mode === "gorilla" && (
          <div className="tm-g-matrix">
            <h3>{TEAMS_COPY.labels.gorillaMatrixHeading}</h3>
            {TEAMS_COPY.gorillaDays.map((d, i) => (
              <div key={d.key} className="tm-gm-row">
                <span className={`tm-gm-day ${i === todayIdx ? "cur" : ""}`}>
                  {d.label}
                  {i === todayIdx ? " •" : ""}
                </span>
                <div className="tm-gm-bar">
                  {GORILLA_RATIOS[i].b > 0 && (
                    <span className="b" style={{ width: `${GORILLA_RATIOS[i].b}%` }}>
                      {GORILLA_RATIOS[i].b >= 10
                        ? `${GORILLA_RATIOS[i].b}% B`
                        : `${GORILLA_RATIOS[i].b}%`}
                    </span>
                  )}
                  <span className="s" style={{ width: `${GORILLA_RATIOS[i].s}%` }}>
                    {GORILLA_RATIOS[i].s}% Shooters
                  </span>
                </div>
              </div>
            ))}
            <p className="tm-gm-note">{TEAMS_COPY.labels.gorillaMatrixFootnote}</p>
          </div>
        )}
      </section>

      <p className="tm-disclaimer">{TEAMS_COPY.disclaimer}</p>

      {activeHeroId && (
        <div
          className="tm-modal-bg"
          role="dialog"
          aria-modal="true"
          aria-label={activeHero ? activeHero.name : TEAMS_COPY.labels.missingHero}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveHeroId(null);
          }}
        >
          <div className="tm-modal">
            <button
              type="button"
              className="tm-modal-x"
              aria-label={TEAMS_COPY.labels.closeModal}
              onClick={() => setActiveHeroId(null)}
            >
              ×
            </button>
            {activeHero ? (
              <>
                <div className="tm-mh">
                  {activeHero.image ? (
                    <Image
                      src={activeHero.image}
                      alt={activeHero.name}
                      width={168}
                      height={168}
                      loading="lazy"
                      className="tm-mh-img"
                    />
                  ) : (
                    <span className="tm-mh-fallback" aria-hidden="true">
                      {(activeHero.name || "?").slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div>
                    <h2>{activeHero.name}</h2>
                    <p>
                      {activeHero.title ? `${activeHero.title} · ` : ""}
                      {activeHero.season} · {activeHero.troopType}
                      {activeHero.roles?.length ? ` · ${activeHero.roles.join(", ")}` : ""}
                    </p>
                  </div>
                </div>

                {(activeHero.skills?.war || []).map((s) => (
                  <div key={s.name} className="tm-sk-box">
                    <strong>
                      {s.name}
                      {s.tag && <span className="tm-tag">{s.tag}</span>}
                    </strong>
                    <p>{s.effect || ""}</p>
                  </div>
                ))}

                {activeHero.exclusiveEquipment?.war && (
                  <div className="tm-sk-box">
                    <strong>
                      {TEAMS_COPY.labels.exEquipPrefix}
                      {activeHero.exclusiveEquipment.name ? ` · ${activeHero.exclusiveEquipment.name}` : ""}
                      <span className="tm-tag">{TEAMS_COPY.labels.warTag}</span>
                    </strong>
                    <p>{activeHero.exclusiveEquipment.war.effect || ""}</p>
                  </div>
                )}

                {activeHero.note && <p className="tm-modal-note">{activeHero.note}</p>}

                <div className="tm-modal-actions">
                  <button
                    type="button"
                    className={`tm-pill mine ${ownedSet.has(activeHero.id) ? "active" : ""}`}
                    onClick={() => toggleOwned(activeHero.id)}
                  >
                    {ownedSet.has(activeHero.id)
                      ? TEAMS_COPY.labels.removeOwned
                      : TEAMS_COPY.labels.markOwned}
                  </button>
                  <Link className="tm-pill" href="/heroes">
                    {TEAMS_COPY.labels.openHeroesDb}
                  </Link>
                </div>
              </>
            ) : (
              <div className="tm-sk-box">
                <strong>{TEAMS_COPY.labels.missingHero}</strong>
                <p>{TEAMS_COPY.labels.missingHeroSkillFallback}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
