"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TEAMS_COPY, type TeamModeKey } from "@/content/copy";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import type { Hero, HeroOverrides } from "@/lib/types";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import {
  sanitizeRecommendedOverrides,
  type PublicHistoryEntry
} from "@/lib/teams/recommended-schema";
import type { RecommendedModeOverride, TeamsAdminOverrides } from "@/components/teams/RecommendedEditorModal";

const RecommendedEditorModal = dynamic(
  () => import("@/components/teams/RecommendedEditorModal").then((m) => m.RecommendedEditorModal),
  { ssr: false }
);

type TroopType = "Shield" | "Bomber" | "Shooter";
type CageRole = "lead" | "join";
type CageRatioKey = "20/80" | "12/88" | "10/90";
type ComboView = "recommended" | "custom";

interface CustomMarch {
  Shield: string | null;
  Bomber: string | null;
  Shooter: string | null;
}

interface CustomModePlan {
  marches: CustomMarch[];
  ratio: Record<TroopType, number>;
  note: string;
}

interface TeamsState {
  mode: TeamModeKey;
  view: ComboView;
  marches: 1 | 2 | 3;
  onlyMine: boolean;
  maxS: number;
  day: number;
  cageRole: CageRole;
  cageRatio: CageRatioKey;
  swaps: Record<string, string>;
  custom: Partial<Record<TeamModeKey, CustomModePlan>>;
}

function emptyCustomMarch(): CustomMarch {
  return { Shield: null, Bomber: null, Shooter: null };
}

function mergeHeroOverrides(base: Hero[], ov: Partial<HeroOverrides> | null): Hero[] {
  if (!ov) return base;
  const deleted = new Set(Array.isArray(ov.deletedIds) ? ov.deletedIds : []);
  const updated = ov.updated && typeof ov.updated === "object" ? ov.updated : {};
  const added = Array.isArray(ov.added) ? ov.added : [];
  const out = base
    .filter((h) => !deleted.has(h.id))
    .map((h) => (updated[h.id] ? updated[h.id] : h));
  const seen = new Set(out.map((h) => h.id));
  for (const h of added) {
    if (h?.id && !deleted.has(h.id) && !seen.has(h.id)) {
      seen.add(h.id);
      out.push(h);
    }
  }
  return out;
}

/** Shimmer skeleton while hydrating saved team preferences. */
function TeamsSkeleton() {
  return (
    <main className="tm-wrap" aria-busy="true" aria-label="Loading hero teams">
      <div className="sk-bar" style={{ width: 220, height: 14, marginBottom: 10 }} />
      <div className="sk-bar" style={{ width: 280, height: 48, marginBottom: 18 }} />
      <div className="tm-sk-modes">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="sk-bar" style={{ height: 82, borderRadius: 8 }} />
        ))}
      </div>
      <div className="tm-sk-tiles">
        <div className="sk-bar" style={{ height: 92, borderRadius: 8 }} />
        <div className="sk-bar" style={{ height: 92, borderRadius: 8 }} />
      </div>
      <div className="tm-sk-marches">
        {[0, 1, 2].map((i) => (
          <div key={i} className="sk-bar" style={{ height: 320, borderRadius: 10 }} />
        ))}
      </div>
    </main>
  );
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
  view: "recommended",
  marches: 3,
  onlyMine: false,
  maxS: 8,
  day: 0,
  cageRole: "lead",
  cageRatio: "20/80",
  swaps: {},
  custom: {}
};

interface MarchResult {
  Shield: Hero | null;
  Bomber: Hero | null;
  Shooter: Hero | null;
  missingSwaps: Partial<Record<TroopType, string>>;
  alts: { troop: TroopType; from: Hero | null; to: Hero; marchIdx: number }[];
}

export function TeamsClient({ heroes: baseHeroes }: { heroes: Hero[] }) {
  const reduced = useReducedMotion();
  const [hydrated, setHydrated] = useState(false);
  const [heroes, setHeroes] = useState<Hero[]>(baseHeroes);
  const [state, setState] = useState<TeamsState>(DEFAULT_STATE);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [todayIdx, setTodayIdx] = useState<number>(0);
  const [activeHeroId, setActiveHeroId] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<{ marchIdx: number; troop: TroopType } | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerAllTroops, setPickerAllTroops] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminSecret, setAdminSecret] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [metaSource, setMetaSource] = useState<"default" | "db">("default");
  const [metaConfigured, setMetaConfigured] = useState<boolean | null>(null);
  const [historyList, setHistoryList] = useState<PublicHistoryEntry[]>([]);
  const [adminOverrides, setAdminOverrides] = useState<TeamsAdminOverrides>({});
  const [recEditorOpen, setRecEditorOpen] = useState(false);
  const [toast, setToast] = useState("");

  const baseHeroIds = useMemo(() => new Set(baseHeroes.map((h) => h.id)), [baseHeroes]);
  const adminOverrideCount = Object.keys(adminOverrides).length;

  const lockAdmin = (msg?: string) => {
    setAdminUnlocked(false);
    setAdminSecret("");
    setRecEditorOpen(false);
    setHistoryList([]);
    if (msg) showToast(msg);
  };

  // Clear in-memory admin secret immediately when the page/tab becomes hidden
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

  const publishAdminOverrides = async (next: TeamsAdminOverrides, toastMsg: string) => {
    if (!adminSecret) {
      showToast("Unlock Admin first to publish changes.");
      return;
    }
    setAdminBusy(true);
    try {
      const hasEntries = Object.keys(next).length > 0;
      const res = await fetch("/api/teams/recommended", {
        method: hasEntries ? "PUT" : "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminSecret}`
        },
        body: hasEntries ? JSON.stringify(next) : undefined
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        overrides?: unknown;
        history?: PublicHistoryEntry[];
      };
      if (!res.ok) {
        if (res.status === 401) lockAdmin();
        showToast(data.error || "Could not publish to server.");
        return;
      }
      const checked = sanitizeRecommendedOverrides(data.overrides ?? next, baseHeroIds);
      setAdminOverrides(checked.valid ? checked.overrides : {});
      setMetaSource(hasEntries && checked.valid ? "db" : "default");
      setMetaConfigured(true);
      if (Array.isArray(data.history)) setHistoryList(data.history);
      showToast(`${toastMsg} — live for all players!`);
    } catch {
      showToast("Network error — could not publish changes.");
    } finally {
      setAdminBusy(false);
    }
  };

  const restorePreviousVersion = async () => {
    if (!adminSecret) {
      showToast("Unlock Admin first.");
      return;
    }
    if (!window.confirm("Restore the previous saved Recommended Heroes version for ALL players?")) return;
    setAdminBusy(true);
    try {
      const res = await fetch("/api/teams/recommended", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminSecret}`
        },
        body: JSON.stringify({ action: "restore" })
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        overrides?: unknown;
        history?: PublicHistoryEntry[];
      };
      if (!res.ok) {
        if (res.status === 401) lockAdmin();
        showToast(data.error || "No previous version available.");
        return;
      }
      const checked = sanitizeRecommendedOverrides(data.overrides ?? {}, baseHeroIds);
      setAdminOverrides(checked.valid ? checked.overrides : {});
      setMetaSource(checked.valid && Object.keys(checked.overrides).length > 0 ? "db" : "default");
      if (Array.isArray(data.history)) setHistoryList(data.history);
      showToast("Restored previous version — live for all players!");
    } catch {
      showToast("Network error — could not restore previous version.");
    } finally {
      setAdminBusy(false);
    }
  };

  const handleToggleAdmin = async () => {
    if (adminUnlocked) {
      lockAdmin("Recommended heroes locked (read-only)");
      return;
    }
    const entered = window.prompt(
      "Enter your server ADMIN_SECRET (kept in memory only; cleared when tab hides):"
    );
    if (!entered?.trim()) return;
    const sec = entered.trim();
    setAdminBusy(true);
    try {
      const res = await fetch("/api/teams/recommended", {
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
        history?: PublicHistoryEntry[];
      };
      if (!res.ok) {
        showToast(data.error || "Invalid ADMIN_SECRET");
        return;
      }
      setAdminSecret(sec);
      setAdminUnlocked(true);
      if (typeof data.configured === "boolean") setMetaConfigured(data.configured);
      if (Array.isArray(data.history)) setHistoryList(data.history);
      showToast(
        data.configured
          ? "Admin unlocked · Edits publish to all players!"
          : "Admin unlocked · Set DATABASE_URL to sync across devices"
      );
    } catch {
      showToast("Could not verify ADMIN_SECRET right now");
    } finally {
      setAdminBusy(false);
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 1800);
  };

  useEffect(() => {
    const localDay = (new Date().getDay() + 6) % 7;
    setTodayIdx(localDay);

    const savedOv = readJson<Partial<HeroOverrides> | null>(KEYS.HEROES_CUSTOM, null);
    if (savedOv) setHeroes(mergeHeroOverrides(baseHeroes, savedOv));

    // Fetch live shared admin-curated recommended teams; on ANY error or invalid payload,
    // silently fall back to built-in defaults and hide the LIVE META badge.
    const validIds = new Set(baseHeroes.map((h) => h.id));
    fetch("/api/teams/recommended")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad status"))))
      .then((data: { overrides?: unknown; source?: "db" | "default"; configured?: boolean }) => {
        if (typeof data?.configured === "boolean") setMetaConfigured(data.configured);
        if (data?.source === "db") {
          const checked = sanitizeRecommendedOverrides(data.overrides, validIds);
          if (checked.valid) {
            setAdminOverrides(checked.overrides);
            setMetaSource("db");
            return;
          }
        }
        setAdminOverrides({});
        setMetaSource("default");
      })
      .catch(() => {
        setAdminOverrides({});
        setMetaSource("default");
      });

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
      const view: ComboView = saved.view === "custom" ? "custom" : "recommended";
      setState({
        mode: saved.mode,
        view,
        marches: m,
        onlyMine: Boolean(saved.onlyMine),
        maxS,
        day: d,
        cageRole: cr,
        cageRatio: cRatio,
        swaps: saved.swaps && typeof saved.swaps === "object" ? saved.swaps : {},
        custom: saved.custom && typeof saved.custom === "object" ? saved.custom : {}
      });
    } else {
      setState((prev) => ({ ...prev, day: localDay }));
    }
    const id = window.requestAnimationFrame(() => setHydrated(true));
    return () => window.cancelAnimationFrame(id);
  }, [baseHeroes]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setRecEditorOpen(false);
        setPickerTarget(null);
        setActiveHeroId(null);
      }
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

  const effectiveRank = useMemo(
    () => adminOverrides[state.mode]?.rank || MODE_CONFIG[state.mode].rank,
    [adminOverrides, state.mode]
  );

  const effectiveRatio = useMemo(
    () => adminOverrides[state.mode]?.ratio || MODE_CONFIG[state.mode].ratio,
    [adminOverrides, state.mode]
  );

  const effectiveCageJoiners = useMemo(
    () => adminOverrides.cage?.cageJoiners || CAGE_JOINERS,
    [adminOverrides]
  );

  const marches = useMemo<MarchResult[]>(() => {
    const ranksByTroop = effectiveRank;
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
  }, [effectiveRank, heroes, heroMap, ownedSet, state.mode, state.marches, state.maxS, state.onlyMine, state.swaps]);

  const anyHero = marches.some((m) => m.Shield || m.Bomber || m.Shooter);

  const cageJoiners = useMemo(
    () =>
      effectiveCageJoiners
        .map((id) => heroMap.get(id))
        .filter((h): h is Hero => Boolean(h))
        .filter((h) => seasonNum(h.season) <= state.maxS),
    [effectiveCageJoiners, heroMap, state.maxS]
  );

  const activeHero = activeHeroId ? heroMap.get(activeHeroId) || null : null;

  const modeCopy = TEAMS_COPY.modes[state.mode];
  const currentRatio =
    state.mode === "gorilla"
      ? { Shield: 0, Bomber: GORILLA_RATIOS[state.day].b, Shooter: GORILLA_RATIOS[state.day].s }
      : state.mode === "cage"
        ? adminOverrides.cage?.ratio || CAGE_RATIOS[state.cageRatio]
        : effectiveRatio;

  const ratioLabel =
    state.mode === "gorilla"
      ? TEAMS_COPY.gorillaDays[state.day].note
      : state.mode === "cage"
        ? TEAMS_COPY.cage.ratioNote(state.cageRatio, state.cageRole)
        : modeCopy.note;

  const handleCopyLineup = () => {
    const dayTag = state.mode === "gorilla" ? ` (${TEAMS_COPY.gorillaDays[state.day].label})` : "";
    const viewTag = state.view === "custom" ? " Custom" : "";
    const hdr = `S248 · ${modeCopy.name}${dayTag}${viewTag} Lineup`;
    const activeMarches =
      state.view === "custom"
        ? customPlan.marches.slice(0, state.marches).map((cm) => ({
            Shield: cm.Shield ? heroMap.get(cm.Shield) || null : null,
            Bomber: cm.Bomber ? heroMap.get(cm.Bomber) || null : null,
            Shooter: cm.Shooter ? heroMap.get(cm.Shooter) || null : null
          }))
        : marches;
    const lines = activeMarches.map(
      (s, i) =>
        `${TEAMS_COPY.labels.marchPrefix} ${i + 1}: ${TROOPS.map((t) => s[t]?.name || "—").join(" / ")}`
    );
    const activeR = state.view === "custom" ? customPlan.ratio : currentRatio;
    const ratio = `Troops: ${activeR.Shield}% Shield / ${activeR.Bomber}% Bomber / ${activeR.Shooter}% Shooter`;
    const txt = [hdr, ...lines, ratio, ...(state.view === "custom" && customPlan.note ? [`Note: ${customPlan.note}`] : [])].join("\n");
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(txt).then(
        () => showToast(TEAMS_COPY.toasts.copied),
        () => showToast(TEAMS_COPY.toasts.copyFailed)
      );
    } else {
      showToast(TEAMS_COPY.toasts.clipboardUnavailable);
    }
  };

  const customPlan: CustomModePlan = useMemo(() => {
    const saved = state.custom[state.mode];
    const baseMarches = Array.isArray(saved?.marches)
      ? [
          saved!.marches[0] ? { ...emptyCustomMarch(), ...saved!.marches[0] } : emptyCustomMarch(),
          saved!.marches[1] ? { ...emptyCustomMarch(), ...saved!.marches[1] } : emptyCustomMarch(),
          saved!.marches[2] ? { ...emptyCustomMarch(), ...saved!.marches[2] } : emptyCustomMarch()
        ]
      : [emptyCustomMarch(), emptyCustomMarch(), emptyCustomMarch()];
    const ratio =
      saved?.ratio &&
      typeof saved.ratio.Shield === "number" &&
      typeof saved.ratio.Bomber === "number" &&
      typeof saved.ratio.Shooter === "number"
        ? saved.ratio
        : { ...currentRatio };
    return {
      marches: baseMarches,
      ratio,
      note: typeof saved?.note === "string" ? saved.note : ""
    };
  }, [currentRatio, state.custom, state.mode]);

  const updateCustomPlan = (updater: (plan: CustomModePlan) => CustomModePlan) => {
    updateState((prev) => ({
      ...prev,
      custom: {
        ...prev.custom,
        [prev.mode]: updater(customPlan)
      }
    }));
  };

  const setCustomSlot = (marchIdx: number, troop: TroopType, heroId: string | null) => {
    updateCustomPlan((plan) => {
      const nextMarches = plan.marches.map((m, idx) => {
        if (idx === marchIdx) return { ...m, [troop]: heroId };
        // Keep a hero unique across marches (clear if picked elsewhere)
        if (heroId) {
          const cleaned = { ...m };
          TROOPS.forEach((t) => {
            if (cleaned[t] === heroId) cleaned[t] = null;
          });
          return cleaned;
        }
        return m;
      });
      return { ...plan, marches: nextMarches };
    });
  };

  const loadRecommendedIntoCustom = () => {
    const nextMarches = [emptyCustomMarch(), emptyCustomMarch(), emptyCustomMarch()];
    marches.forEach((m, i) => {
      if (i < 3) {
        nextMarches[i] = {
          Shield: m.Shield?.id || null,
          Bomber: m.Bomber?.id || null,
          Shooter: m.Shooter?.id || null
        };
      }
    });
    updateCustomPlan((plan) => ({
      ...plan,
      marches: nextMarches,
      ratio: { ...currentRatio }
    }));
    showToast(`Loaded recommended ${modeCopy.name} lineup into Custom!`);
  };

  const customFilledCount = customPlan.marches
    .slice(0, state.marches)
    .reduce((sum, m) => sum + TROOPS.filter((t) => Boolean(m[t] && heroMap.has(m[t]!))).length, 0);
  const customTotalSlots = state.marches * 3;

  const pickerCandidates = useMemo(() => {
    if (!pickerTarget) return [];
    const q = pickerSearch.trim().toLowerCase();
    return heroes
      .filter((h) => pickerAllTroops || h.troopType === pickerTarget.troop)
      .filter((h) => !state.onlyMine || ownedSet.has(h.id))
      .filter((h) => {
        if (!q) return true;
        const hay = [
          h.name,
          h.season,
          h.troopType,
          ...(h.roles || []),
          ...(h.skills?.war || []).map((s) => `${s.name} ${s.effect}`)
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => seasonNum(b.season) - seasonNum(a.season) || a.name.localeCompare(b.name));
  }, [heroes, ownedSet, pickerAllTroops, pickerSearch, pickerTarget, state.onlyMine]);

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

  if (!hydrated) return <TeamsSkeleton />;

  return (
    <main className="tm-wrap">
      <motion.header
        className="tm-head tm-head-row"
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        <div>
          <div className="tm-kicker">
            <Link href="/heroes">{TEAMS_COPY.breadcrumbParent}</Link> › {TEAMS_COPY.kickerSuffix}
          </div>
          <h1>{TEAMS_COPY.heading}</h1>
          <p className="tm-lead">{TEAMS_COPY.lead}</p>
        </div>
        <MagneticButton
          type="button"
          strength={0.18}
          className={`lock-btn hr-admin-toggle ${adminUnlocked ? "unlocked" : ""}`}
          onClick={handleToggleAdmin}
        >
          {adminUnlocked ? "🔓 Lock Meta" : "🔒 Admin"}
        </MagneticButton>
      </motion.header>

      <AnimatePresence>
        {adminUnlocked && (
          <motion.section
            className="admin-strip hr-admin-strip"
            aria-label="Recommended heroes admin controls"
            initial={reduced ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <button type="button" className="sm-link" onClick={() => setRecEditorOpen(true)}>
              ✎ Edit {modeCopy.name} Recommended
            </button>
            <button
              type="button"
              className="sm-link"
              onClick={() => {
                const blob = new Blob([JSON.stringify(adminOverrides, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "s248-recommended-teams.json";
                a.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                showToast("Exported recommended teams JSON");
              }}
            >
              Export JSON
            </button>
            <label className="sm-link" style={{ margin: 0, cursor: "pointer" }}>
              Import JSON
              <input
                type="file"
                accept=".json,application/json"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const parsed = JSON.parse(await f.text()) as TeamsAdminOverrides;
                    if (!parsed || typeof parsed !== "object") throw new Error("bad");
                    await publishAdminOverrides(parsed, "Imported recommended meta");
                  } catch {
                    showToast("Invalid JSON file");
                  }
                  e.target.value = "";
                }}
              />
            </label>
            {historyList.length > 0 && (
              <button
                type="button"
                className="sm-link"
                disabled={adminBusy}
                onClick={() => void restorePreviousVersion()}
              >
                ↺ Restore previous version ({historyList.length})
              </button>
            )}
            {adminOverrideCount > 0 && (
              <button
                type="button"
                className="sm-link"
                disabled={adminBusy}
                onClick={() => {
                  if (!window.confirm("Reset recommended heroes back to default for ALL players?")) return;
                  void publishAdminOverrides({}, "Recommended meta reset");
                }}
              >
                Reset Meta ({adminOverrideCount})
              </button>
            )}
            <span className="hr-admin-hint">
              {metaConfigured === false
                ? "Shared DB not configured yet — add DATABASE_URL in Vercel & run npm run db:migrate."
                : "LIVE · Secret stays in memory only (cleared when tab hides)."}
            </span>
          </motion.section>
        )}
      </AnimatePresence>

      <div className="tm-mode-row" role="tablist" aria-label="Game modes">
        {MODE_KEYS.map((k) => {
          const active = state.mode === k;
          return (
            <motion.button
              key={k}
              type="button"
              role="tab"
              aria-selected={active}
              className={`tm-mcard ${active ? "active" : ""}`}
              whileHover={reduced ? undefined : { y: -3 }}
              whileTap={reduced ? undefined : { scale: 0.97 }}
              onClick={() => updateState((prev) => ({ ...prev, mode: k }))}
            >
              {active && (
                <motion.span
                  layoutId="tm-mode-glide"
                  className="tm-mode-glide"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                  aria-hidden="true"
                />
              )}
              <span className="tm-mico" aria-hidden="true">
                {MODE_CONFIG[k].icon}
              </span>
              <strong>{TEAMS_COPY.modes[k].name}</strong>
              <span className="tm-msub">{TEAMS_COPY.modes[k].sub}</span>
            </motion.button>
          );
        })}
      </div>

      {/* Two Animated Tile Cards per Event: 1. Recommended  2. Set Your Own */}
      <div className="tm-view-tiles" role="tablist" aria-label={`${modeCopy.name} combination type`}>
        <motion.button
          type="button"
          role="tab"
          aria-selected={state.view === "recommended"}
          className={`tm-vtile ${state.view === "recommended" ? "is-active" : ""}`}
          whileHover={reduced ? undefined : { y: -2 }}
          whileTap={reduced ? undefined : { scale: 0.985 }}
          onClick={() => updateState((prev) => ({ ...prev, view: "recommended" }))}
        >
          {state.view === "recommended" && (
            <motion.span
              layoutId="tm-view-glide"
              className="tm-vtile-glow"
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              aria-hidden="true"
            />
          )}
          <span className="tm-vtile-ico" aria-hidden="true">✦</span>
          <span className="tm-vtile-txt">
            <strong>Recommended Combinations</strong>
            <small>Admin-curated {modeCopy.name} picks with ranked War skills &amp; ratios</small>
          </span>
          <span className="tm-vtile-badge">
            {adminUnlocked ? "✎ EDITABLE" : metaSource === "db" ? "● LIVE META" : "🔒 ADMIN"}
          </span>
        </motion.button>

        <motion.button
          type="button"
          role="tab"
          aria-selected={state.view === "custom"}
          className={`tm-vtile ${state.view === "custom" ? "is-active is-custom" : ""}`}
          whileHover={reduced ? undefined : { y: -2 }}
          whileTap={reduced ? undefined : { scale: 0.985 }}
          onClick={() => updateState((prev) => ({ ...prev, view: "custom" }))}
        >
          {state.view === "custom" && (
            <motion.span
              layoutId="tm-view-glide"
              className="tm-vtile-glow is-cyan"
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              aria-hidden="true"
            />
          )}
          <span className="tm-vtile-ico" aria-hidden="true">⚙</span>
          <span className="tm-vtile-txt">
            <strong>Set Your Own Combination</strong>
            <small>Pick your exact Shield / Bomber / Shooter heroes, see War skills &amp; save per event</small>
          </span>
          <span className="tm-vtile-badge">{customFilledCount}/{customTotalSlots} SET</span>
        </motion.button>
      </div>

      <section className="tm-board">
        <div className="tm-ctrl-bar">
          <div className="tm-seg">
            <span className="tm-sel-lbl">{TEAMS_COPY.controls.marchesLabel}</span>
            {([1, 2, 3] as const).map((mc) => {
              const active = state.marches === mc;
              return (
                <button
                  key={mc}
                  type="button"
                  className={`tm-pill tm-glide-pill ${active ? "active" : ""}`}
                  onClick={() => updateState((prev) => ({ ...prev, marches: mc }))}
                >
                  {active && (
                    <motion.span
                      layoutId="tm-march-glide"
                      className="tm-pill-bg"
                      transition={{ type: "spring", stiffness: 450, damping: 32 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="tm-pill-lbl">
                    {mc === 1
                      ? TEAMS_COPY.controls.marches1
                      : mc === 2
                        ? TEAMS_COPY.controls.marches2
                        : TEAMS_COPY.controls.marches3}
                  </span>
                </button>
              );
            })}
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
            {state.view === "recommended" ? (
              <>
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
                {adminUnlocked && (
                  <>
                    <MagneticButton type="button" strength={0.16} className="tm-pill" onClick={() => setRecEditorOpen(true)}>
                      ✎ Edit Recommended
                    </MagneticButton>
                    <MagneticButton type="button" strength={0.16} className="tm-pill" onClick={handleResetSwaps}>
                      {TEAMS_COPY.controls.resetSwaps}
                    </MagneticButton>
                  </>
                )}
              </>
            ) : (
              <>
                <MagneticButton type="button" strength={0.16} className="tm-pill" onClick={loadRecommendedIntoCustom}>
                  ✦ Load Recommended
                </MagneticButton>
                <button
                  type="button"
                  className="tm-pill"
                  onClick={() => {
                    if (!window.confirm(`Clear all custom ${modeCopy.name} heroes?`)) return;
                    updateCustomPlan((plan) => ({
                      ...plan,
                      marches: [emptyCustomMarch(), emptyCustomMarch(), emptyCustomMarch()],
                      note: ""
                    }));
                    showToast(`Cleared custom ${modeCopy.name} lineup`);
                  }}
                >
                  Clear All
                </button>
              </>
            )}
            <MagneticButton type="button" strength={0.16} className="tm-pill" onClick={handleCopyLineup}>
              {TEAMS_COPY.controls.copyLineup}
            </MagneticButton>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {state.view === "custom" ? (
            <motion.div
              key={`${state.mode}-custom`}
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <div className="tm-mgrid">
                {customPlan.marches.slice(0, state.marches).map((cm, i) => {
                  const pickedHeroes = TROOPS.map((t) => (cm[t] ? heroMap.get(cm[t]!) || null : null));
                  return (
                    <motion.article
                      key={`custom-${i}`}
                      className="tm-march tm-march-custom"
                      initial={reduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: reduced ? 0 : i * 0.05, duration: 0.24 }}
                    >
                      <div className="tm-march-h">
                        <strong>CUSTOM MARCH {i + 1}</strong>
                        <span>{modeCopy.name}</span>
                      </div>

                      <div className="tm-slots">
                        {TROOPS.map((troop) => {
                          const h = cm[troop] ? heroMap.get(cm[troop]!) || null : null;
                          return (
                            <div key={troop} className="tm-custom-slot-wrap">
                              <button
                                type="button"
                                className={`tm-slot ${!h ? "tm-slot-pick-empty" : ""}`}
                                onClick={() => {
                                  setPickerSearch("");
                                  setPickerAllTroops(false);
                                  setPickerTarget({ marchIdx: i, troop });
                                }}
                                aria-label={
                                  h
                                    ? `Change ${troop} hero ${h.name} in custom march ${i + 1}`
                                    : `Select ${troop} hero for custom march ${i + 1}`
                                }
                              >
                                <span className={`tm-slot-type ${troop}`}>{troop}</span>
                                {h ? (
                                  <>
                                    <span className="tm-slot-pic">
                                      {h.image ? (
                                        <Image
                                          src={h.image}
                                          alt={h.name}
                                          width={256}
                                          height={256}
                                          loading="lazy"
                                          style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top center", display: "block" }}
                                        />
                                      ) : (
                                        <span className="tm-slot-fallback" aria-hidden="true">
                                          {(h.name || "?").slice(0, 1).toUpperCase()}
                                        </span>
                                      )}
                                      <span className="tm-slot-sn">{h.season}</span>
                                    </span>
                                    <span className="tm-slot-name">{h.name}</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="tm-slot-pic tm-slot-pic-add">+</span>
                                    <span className="tm-slot-name">Pick Hero</span>
                                  </>
                                )}
                              </button>
                              {h && (
                                <div className="tm-cslot-acts">
                                  <button type="button" onClick={() => setActiveHeroId(h.id)}>
                                    Skills
                                  </button>
                                  <button type="button" onClick={() => setCustomSlot(i, troop, null)}>
                                    ×
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="tm-reasons">
                        {TROOPS.filter((_, idx) => Boolean(pickedHeroes[idx])).length ? (
                          TROOPS.map((t, idx) => {
                            const h = pickedHeroes[idx];
                            if (!h) return null;
                            const warList = h.skills?.war || [];
                            return (
                              <div key={t} className="tm-custom-skill-block">
                                <div className="tm-rline">
                                  {h.image ? (
                                    <Image src={h.image} alt="" width={40} height={40} loading="lazy" className="tm-mini-img" />
                                  ) : (
                                    <span className="tm-mini-fallback" aria-hidden="true">
                                      {(h.name || "?").slice(0, 1).toUpperCase()}
                                    </span>
                                  )}
                                  <span className="tm-rtxt">
                                    <b>{h.name}</b> <small className="tm-csk-troop">{t}</small>
                                  </span>
                                </div>
                                {warList.length ? (
                                  <ul className="tm-csk-list">
                                    {warList.slice(0, 3).map((sk) => (
                                      <li key={sk.name}>
                                        <b>{sk.name}</b>
                                        {sk.tag ? <span className="tm-tag">{sk.tag}</span> : null}
                                        <span>: {sk.effect}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <div className="tm-csk-empty">No war skills listed yet.</div>
                                )}
                                {h.exclusiveEquipment?.war?.effect && (
                                  <div className="tm-csk-eq">
                                    Ex. Equip{h.exclusiveEquipment.name ? ` (${h.exclusiveEquipment.name})` : ""}:{" "}
                                    {h.exclusiveEquipment.war.effect}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <div className="tm-csk-empty">
                            Tap any slot above to pick your heroes — their War skills and Exclusive Equipment appear here automatically.
                          </div>
                        )}
                      </div>
                    </motion.article>
                  );
                })}
              </div>

              <div className="tm-ratio-box" style={{ marginTop: 14 }}>
                <div className="tm-ratio-head">
                  <strong>Custom Troop Ratio ({modeCopy.name})</strong>
                  <span>Adjust Shield / Bomber / Shooter % for your own combination</span>
                </div>
                <div className="tm-custom-ratios">
                  {TROOPS.map((t) => (
                    <label key={t} className="tm-cr-row">
                      <span className={`tm-slot-type ${t}`}>{t}</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={customPlan.ratio[t]}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          updateCustomPlan((plan) => ({
                            ...plan,
                            ratio: { ...plan.ratio, [t]: v }
                          }));
                        }}
                      />
                      <b>{customPlan.ratio[t]}%</b>
                    </label>
                  ))}
                </div>
                <div className="tm-rbar" style={{ marginTop: 8 }}>
                  {(() => {
                    const tot = Math.max(1, customPlan.ratio.Shield + customPlan.ratio.Bomber + customPlan.ratio.Shooter);
                    return TROOPS.filter((t) => customPlan.ratio[t] > 0).map((t) => {
                      const pct = Math.round((customPlan.ratio[t] / tot) * 100);
                      return (
                        <span key={t} className={`tm-rseg ${t}`} style={{ width: `${pct}%` }}>
                          {pct >= 12 ? `${t.toUpperCase()} ${pct}%` : `${pct}%`}
                        </span>
                      );
                    });
                  })()}
                </div>
                <label className="tm-custom-note-wrap">
                  <span>Lineup Notes (optional)</span>
                  <textarea
                    rows={2}
                    placeholder={`Notes for your custom ${modeCopy.name} combo (e.g. joiner timing, gear swap)…`}
                    value={customPlan.note}
                    onChange={(e) => updateCustomPlan((plan) => ({ ...plan, note: e.target.value }))}
                  />
                </label>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={`${state.mode}-rec-${state.day}-${state.cageRole}`}
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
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
                  {TEAMS_COPY.gorillaDays.map((d, i) => {
                    const active = state.day === i;
                    return (
                      <button
                        key={d.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`tm-dbtn tm-glide-pill ${active ? "active" : ""}`}
                        onClick={() => updateState((prev) => ({ ...prev, day: i }))}
                      >
                        {active && (
                          <motion.span
                            layoutId="tm-day-glide"
                            className="tm-day-bg"
                            transition={{ type: "spring", stiffness: 420, damping: 30 }}
                            aria-hidden="true"
                          />
                        )}
                        <strong className="tm-pill-lbl">{d.label}</strong>
                        <small className="tm-pill-lbl">{i === todayIdx ? TEAMS_COPY.labels.todayTag : d.sub}</small>
                      </button>
                    );
                  })}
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
                    <motion.article
                      key={i}
                      className="tm-march"
                      initial={reduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: reduced ? 0 : i * 0.055, duration: 0.24 }}
                    >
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

                {adminUnlocked && m.alts.length > 0 && (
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
                  </motion.article>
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
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <p className="tm-disclaimer">{TEAMS_COPY.disclaimer}</p>

      {/* Custom Combination Hero Picker Modal */}
      <AnimatePresence>
        {pickerTarget && (
          <motion.div
            key="tm-picker"
            className="tm-modal-bg"
            role="dialog"
            aria-modal="true"
            aria-label={`Select ${pickerTarget.troop} hero`}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setPickerTarget(null);
            }}
          >
            <motion.div
              className="tm-modal tm-picker-modal"
              initial={reduced ? false : { opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
            >
              <div className="hf-sticky-top">
                <div>
                  <span className="hf-kicker" style={{ margin: 0 }}>
                    CUSTOM MARCH {pickerTarget.marchIdx + 1} · {pickerTarget.troop.toUpperCase()}
                  </span>
                  <h2 className="tm-picker-title">Select Hero</h2>
                </div>
                <button
                  type="button"
                  className="hf-close"
                  aria-label="Close hero picker"
                  onClick={() => setPickerTarget(null)}
                >
                  ×
                </button>
              </div>

              <div className="tm-picker-tools">
                <input
                  type="search"
                  placeholder="Search hero name or war skill…"
                  value={pickerSearch}
                  autoFocus
                  onChange={(e) => setPickerSearch(e.target.value)}
                />
                <button
                  type="button"
                  className={`tm-pill ${pickerAllTroops ? "active" : ""}`}
                  onClick={() => setPickerAllTroops((v) => !v)}
                >
                  {pickerAllTroops ? "All Troops" : `${pickerTarget.troop} Only`}
                </button>
              </div>

              <div className="tm-picker-grid">
                {pickerCandidates.map((h) => {
                  const chosen = customPlan.marches[pickerTarget.marchIdx]?.[pickerTarget.troop] === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      className={`tm-pick-card ${chosen ? "is-chosen" : ""}`}
                      onClick={() => {
                        setCustomSlot(pickerTarget.marchIdx, pickerTarget.troop, h.id);
                        setPickerTarget(null);
                        showToast(`${h.name} set for March ${pickerTarget.marchIdx + 1} ${pickerTarget.troop}`);
                      }}
                    >
                      {h.image ? (
                        <Image
                          src={h.image}
                          alt={h.name}
                          width={64}
                          height={64}
                          loading="lazy"
                          className="tm-pick-img"
                        />
                      ) : (
                        <span className="tm-pick-fallback" aria-hidden="true">
                          {(h.name || "?").slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div className="tm-pick-meta">
                        <strong>
                          {h.name} <small>{h.season} · {h.troopType}</small>
                        </strong>
                        <span>{keySkill(h, state.mode)}</span>
                      </div>
                    </button>
                  );
                })}
                {!pickerCandidates.length && (
                  <p className="tm-csk-empty">No matching heroes found. Try toggling &quot;All Troops&quot;.</p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeHeroId && (
          <motion.div
            key="tm-hero-modal"
            className="tm-modal-bg"
            role="dialog"
            aria-modal="true"
            aria-label={activeHero ? activeHero.name : TEAMS_COPY.labels.missingHero}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveHeroId(null);
            }}
          >
            <motion.div
              className="tm-modal"
              initial={reduced ? false : { opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
            >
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
          </motion.div>
        </motion.div>
        )}
      </AnimatePresence>

      {/* Lazy-loaded Admin Recommended Meta Editor */}
      <AnimatePresence>
        {recEditorOpen && adminUnlocked && (
          <RecommendedEditorModal
            key={`rec-${state.mode}`}
            mode={state.mode}
            modeName={modeCopy.name}
            heroes={heroes}
            initial={{
              rank: effectiveRank,
              ratio: effectiveRatio,
              ...(state.mode === "cage" ? { cageJoiners: effectiveCageJoiners } : {})
            }}
            isOverridden={Boolean(adminOverrides[state.mode])}
            onSave={(next: RecommendedModeOverride) => {
              setRecEditorOpen(false);
              void publishAdminOverrides({ ...adminOverrides, [state.mode]: next }, `Published ${modeCopy.name} meta`);
            }}
            onResetMode={() => {
              const copy = { ...adminOverrides };
              delete copy[state.mode];
              setRecEditorOpen(false);
              void publishAdminOverrides(copy, `Restored default ${modeCopy.name} meta`);
            }}
            onClose={() => setRecEditorOpen(false)}
          />
        )}
      </AnimatePresence>

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
