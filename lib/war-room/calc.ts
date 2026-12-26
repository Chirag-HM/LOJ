import type {
  DrillDef,
  DrillResult,
  GraveyardRecord,
  PrisonState,
  ReportBattleLite,
  SandseaTile,
  WarOpRecord
} from "./types";

/**
 * Parses numeric shorthand strings like "1,250", "2.5k", "1.2M", "-1.5K".
 * Matches the legacy War Room parser exactly (including optional leading "-").
 */
export function parseAmt(s: string | number | null | undefined): number {
  const m = String(s ?? "")
    .trim()
    .replace(/,/g, "")
    .match(/^(-?\d*\.?\d+)\s*([kmb])?$/i);
  if (!m) return 0;
  const suffix = (m[2] || "").toLowerCase();
  const mult = suffix === "k" ? 1e3 : suffix === "m" ? 1e6 : suffix === "b" ? 1e9 : 1;
  return parseFloat(m[1]) * mult;
}

/**
 * Formats large troop/score counts compactly (K / M / B).
 * Matches legacy War Room fmtC exactly.
 */
export function fmtC(n: number): string {
  const val = n || 0;
  const a = Math.abs(val);
  const t = (x: number, d: number) => String(+x.toFixed(d));
  if (a >= 1e9) return t(val / 1e9, 2) + "B";
  if (a >= 1e6) return t(val / 1e6, 2) + "M";
  if (a >= 1e3) return t(val / 1e3, 1) + "K";
  return String(Math.round(val));
}

/**
 * Normalizes Shield / Bomber / Shooter slider values to integer percentages summing to 100.
 */
export function normalizeRatio(s: number, b: number, t: number): {
  ps: number;
  pb: number;
  pt: number;
  rawSum: number;
  label: string;
} {
  const rawSum = s + b + t;
  const sum = rawSum || 1;
  const ps = Math.round((s / sum) * 100);
  const pb = Math.round((b / sum) * 100);
  const pt = Math.max(0, 100 - ps - pb);
  const label = rawSum === 100 ? "Exact 100%" : `Auto-normalized from ${rawSum}%`;
  return { ps, pb, pt, rawSum, label };
}

/**
 * Builds the automatic Supreme Prison Rule 1 sentence from orientation, side, and server IDs.
 */
export function spRule1(cfg: Pick<PrisonState, "axis" | "side" | "ours" | "them">): string {
  const pair = cfg.axis === "h" ? ["top", "bottom"] : ["left", "right"];
  const mySide = cfg.side === "a" ? pair[0] : pair[1];
  const thSide = cfg.side === "a" ? pair[1] : pair[0];
  return `S${cfg.ours || "248"} holds the ${mySide} side. S${cfg.them || "280"} holds the ${thSide} side.`;
}

/**
 * Combines automatic Rule 1 with custom non-empty rules.
 */
export function spAllRules(cfg: PrisonState): string[] {
  return [spRule1(cfg), ...cfg.rules.filter(Boolean)];
}

/**
 * Calculates per-tick income for Blue and Red teams on the Sandsea tactical board.
 */
export function ssRates(tiles: Array<Pick<SandseaTile, "owner" | "p">>): { b: number; r: number } {
  let b = 0;
  let r = 0;
  for (const t of tiles) {
    if (t.owner === "blue") b += t.p;
    if (t.owner === "red") r += t.p;
  }
  return { b, r };
}

/**
 * Scores a 3-march Sandsea Academy drill against its recommended picks.
 * Exact slot match = +1, right target in another slot = +0.5.
 * Stars: >= 2.5 -> 3, >= 1.5 -> 2, else 1.
 */
export function scoreDrill(drill: Pick<DrillDef, "best">, picks: string[]): DrillResult {
  let score = 0;
  const pool = [...drill.best];
  picks.forEach((choice, i) => {
    if (choice === drill.best[i]) score++;
    else if (pool.includes(choice)) score += 0.5;
  });
  const stars: 1 | 2 | 3 = score >= 2.5 ? 3 : score >= 1.5 ? 2 : 1;
  return { score, stars };
}

/**
 * Sums best earned stars across all Sandsea Academy drills.
 */
export function academyTotalStars(drills: Array<Pick<DrillDef, "id">>, stars: Record<number, number>): number {
  return drills.reduce((sum, d) => sum + (stars[d.id] || 0), 0);
}

/**
 * Formats a millisecond countdown into HH:MM:SS.
 */
export function formatOpCountdown(diffMs: number): string {
  const s = Math.floor(Math.max(0, diffMs) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

/**
 * Finds the soonest future operation relative to `nowMs`.
 */
export function findNextOp(ops: WarOpRecord[], nowMs: number): WarOpRecord | null {
  let best: WarOpRecord | null = null;
  let bestTime = Infinity;
  for (const op of ops) {
    if (!op.time) continue;
    const t = new Date(op.time).getTime();
    if (!Number.isFinite(t) || t <= nowMs) continue;
    if (t < bestTime) {
      bestTime = t;
      best = op;
    }
  }
  return best;
}

/**
 * Aggregates Graveyard totals combined with synced battle reports.
 */
export function graveyardTotals(
  graveyard: Array<Pick<GraveyardRecord, "lost" | "kills">>,
  reportBattles: ReportBattleLite[]
): {
  rLost: number;
  rKills: number;
  gLost: number;
  gKills: number;
  totalLost: number;
  totalKills: number;
} {
  const rLost = reportBattles.reduce((a, x) => a + (x.myLoss || 0), 0);
  const rKills = reportBattles.reduce((a, x) => a + (x.enLoss || 0), 0);
  const gLost = graveyard.reduce((a, x) => a + (x.lost || 0), 0);
  const gKills = graveyard.reduce((a, x) => a + (x.kills || 0), 0);
  return {
    rLost,
    rKills,
    gLost,
    gKills,
    totalLost: rLost + gLost,
    totalKills: rKills + gKills
  };
}

/**
 * Builds plain-text summary for copying Supreme Prison plan.
 */
export function formatPrisonCopyText(sp: PrisonState): string {
  const lines = [`SUPREME PRISON RULES · S${sp.ours || "248"} vs S${sp.them || "280"}`];
  spAllRules(sp).forEach((r, i) => lines.push(`${i + 1}. ${r}`));
  return lines.join("\n");
}

/**
 * Builds plain-text summary for copying Crystal Clash plan.
 */
export function formatCrystalCopyText(
  cc: {
    legion: string;
    side: string;
    phase: string;
    assign: Record<string, string[]>;
    squads: Record<string, string[]>;
  },
  squadsMeta: Array<{ id: string; name: string }>,
  nodes: Array<{ id: string; short: string }>
): string {
  const lines = [`CRYSTAL CLASH · LEGION ${cc.legion} (${cc.side.toUpperCase()} · ${cc.phase.toUpperCase()})`];
  for (const s of squadsMeta) {
    const objs = nodes.filter((n) => (cc.assign[n.id] || []).includes(s.id)).map((n) => n.short);
    const pls = cc.squads[s.id] || [];
    if (objs.length || pls.length) {
      lines.push(`${s.name}${objs.length ? ` [${objs.join(", ")}]` : ""}: ${pls.join(", ") || "—"}`);
    }
  }
  return lines.join("\n");
}

/**
 * Builds plain-text summary for copying Sandsea Route Planner squads.
 */
export function formatRoutesCopyText(sr: {
  side: string;
  note: string;
  squads: Array<{ id: string; nodes: string[]; note: string }>;
}): string {
  const body = sr.squads
    .map((s) => `Squad ${s.id}: ${s.nodes.join(" → ") || "—"}${s.note ? ` (${s.note})` : ""}`)
    .join("\n");
  return `SANDSEA CONQUEST · SIDE ${sr.side}\n${body}${sr.note ? `\nNote: ${sr.note}` : ""}`;
}
