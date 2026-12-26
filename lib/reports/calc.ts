import type { AllianceEventRecord, AllianceRow, BattleRecord, PowerSnapshotRecord } from "./types";

/**
 * Exact numeric parser from legacy Report Analyzer.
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

export function fmtN(n: number | null | undefined): string {
  return Math.round(n || 0).toLocaleString("en-US");
}

export function fmtC(n: number | null | undefined): string {
  const val = n || 0;
  const a = Math.abs(val);
  const t = (x: number, d: number) => String(+x.toFixed(d));
  if (a >= 1e9) return t(val / 1e9, 2) + "B";
  if (a >= 1e6) return t(val / 1e6, 2) + "M";
  if (a >= 1e3) return t(val / 1e3, 1) + "K";
  return String(Math.round(val));
}

export function fmtPct(n: number): string {
  return (n * 100).toFixed(1) + "%";
}

export function toCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (v: string | number | null | undefined) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(cell).join(","), ...rows.map((r) => r.map(cell).join(","))].join("\r\n");
}

/**
 * Computes exact legacy K/D trade analysis & power gap text.
 */
export function computeKdAnalysis(input: {
  enLoss: number;
  myLoss: number;
  myPower?: number;
  enPower?: number;
  outcome?: string;
}): {
  totalCas: number;
  killPct: number;
  kdNum: number;
  kdTxt: string;
  verdict: string;
  vCls: "win" | "low" | "loss" | "info";
  pwrDiff: number | null;
  pwrGapTxt: string;
  takeaway: string;
} {
  const enLoss = input.enLoss || 0;
  const myLoss = input.myLoss || 0;
  const myPower = input.myPower || 0;
  const enPower = input.enPower || 0;

  const totalCas = enLoss + myLoss;
  const killPct = totalCas > 0 ? (enLoss / totalCas) * 100 : 50;
  const kdNum = myLoss > 0 ? enLoss / myLoss : enLoss > 0 ? Infinity : 0;
  const kdTxt = myLoss > 0 ? `${kdNum.toFixed(2)}x` : enLoss > 0 ? "∞" : "–";

  let verdict = "Info Report";
  let vCls: "win" | "low" | "loss" | "info" = "info";
  let takeaway =
    "Open the full Report Analyzer to log exact troop numbers, compare screenshots, or attach CSV event tables.";

  if (myLoss > 0 || enLoss > 0) {
    if (kdNum >= 2.0) {
      verdict = "Dominant Trade";
      vCls = "win";
      takeaway =
        "Outstanding efficiency — you inflicted at least 2× more losses than you took. Strong rally timing or counter matchup.";
    } else if (kdNum >= 1.15) {
      verdict = "Favorable Trade";
      vCls = "win";
      takeaway =
        "Positive K/D trade. Worth saving this lineup & hero combo for future rallies/defenses.";
    } else if (kdNum >= 0.85) {
      verdict = "Even Trade";
      vCls = "low";
      takeaway =
        "Close exchange. Compare buffs, tome levels, or reinforcement timing to tilt the next clash in your favor.";
    } else {
      verdict = "Costly Trade";
      vCls = "loss";
      takeaway =
        "Heavy losses relative to enemy dead. Check troop counter, hero star gap, or enemy rally buffs before re-engaging.";
    }
  }

  const pwrDiff = myPower && enPower ? myPower - enPower : null;
  const pwrGapTxt =
    pwrDiff !== null
      ? `${pwrDiff >= 0 ? "+" : ""}${fmtC(pwrDiff)} (${pwrDiff >= 0 ? "+" : ""}${((pwrDiff / enPower) * 100).toFixed(1)}%)`
      : "–";

  if (pwrDiff !== null && pwrDiff < 0 && input.outcome === "Win") {
    takeaway = "Upset win! You beat a higher-power opponent — solid formation, buffs, or filler timing.";
  }

  return { totalCas, killPct, kdNum, kdTxt, verdict, vCls, pwrDiff, pwrGapTxt, takeaway };
}

/**
 * Exact legacy Battle KPIs computation.
 */
export function computeBattleKpis(battles: Array<Pick<BattleRecord, "outcome" | "myLoss" | "enLoss" | "myInj">>): {
  count: number;
  wins: number;
  losses: number;
  info: number;
  myLoss: number;
  enLoss: number;
  myInj: number;
  avgInj: number;
  kd: string;
  winRate: string;
} {
  const wins = battles.filter((x) => x.outcome === "Win").length;
  const losses = battles.filter((x) => x.outcome === "Loss").length;
  const myLoss = battles.reduce((a, x) => a + (x.myLoss || 0), 0);
  const enLoss = battles.reduce((a, x) => a + (x.enLoss || 0), 0);
  const myInj = battles.reduce((a, x) => a + (x.myInj || 0), 0);
  const kd = myLoss > 0 ? `${(enLoss / myLoss).toFixed(2)}x` : enLoss > 0 ? "∞" : "–";
  const winRate = wins + losses > 0 ? fmtPct(wins / (wins + losses)) : "–";
  return {
    count: battles.length,
    wins,
    losses,
    info: battles.length - wins - losses,
    myLoss,
    enLoss,
    myInj,
    avgInj: battles.length ? myInj / battles.length : 0,
    kd,
    winRate
  };
}

/**
 * Exact legacy Power Tracker growth calculation.
 */
export function computePowerGrowth(
  snapshots: Array<Pick<PowerSnapshotRecord, "date" | "ts" | "total" | "kills">>
): {
  latest: number;
  gain: number;
  days: number;
  perDay: number;
  pct: number;
  latestKills: number;
  killsGain: number;
} {
  if (!snapshots.length) {
    return { latest: 0, gain: 0, days: 0, perDay: 0, pct: 0, latestKills: 0, killsGain: 0 };
  }
  const sorted = [...snapshots].sort(
    (a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0)
  );
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const gain = last.total - first.total;
  const days = Math.max(0, (new Date(last.date).getTime() - new Date(first.date).getTime()) / 86400000);
  const perDay = days > 0 ? gain / days : 0;
  const pct = first.total > 0 ? gain / first.total : 0;
  const latestKills = last.kills || 0;
  const killsGain = last.kills && first.kills ? last.kills - first.kills : 0;
  return { latest: last.total, gain, days, perDay, pct, latestKills, killsGain };
}

/**
 * Exact legacy Alliance Event summary calculations.
 */
export function computeAllianceStats(ev: Pick<AllianceEventRecord, "target" | "rows">): {
  members: number;
  total: number;
  avg: number;
  median: number;
  top: AllianceRow | null;
  hit: number;
  zero: number;
  participation: string;
} {
  const scores = ev.rows.map((r) => r.score).sort((a, b) => a - b);
  const total = scores.reduce((a, b) => a + b, 0);
  const avg = scores.length ? total / scores.length : 0;
  const median = scores.length
    ? scores.length % 2
      ? scores[scores.length >> 1]
      : (scores[(scores.length >> 1) - 1] + scores[scores.length >> 1]) / 2
    : 0;
  const top = [...ev.rows].sort((a, b) => b.score - a.score)[0] || null;
  const hit =
    ev.target > 0
      ? ev.rows.filter((r) => r.score >= ev.target).length
      : ev.rows.filter((r) => r.score > 0).length;
  const zero = ev.rows.filter((r) => r.score <= 0).length;
  const participation = ev.rows.length ? fmtPct(hit / ev.rows.length) : "0%";
  return { members: ev.rows.length, total, avg, median, top, hit, zero, participation };
}

export function compareAllianceEvents(
  prev: Pick<AllianceEventRecord, "rows">,
  cur: Pick<AllianceEventRecord, "rows">
): Array<{ name: string; sA: number | null; sB: number | null; diff: number; tag: string }> {
  const mapA = new Map(prev.rows.map((r) => [r.player.toLowerCase(), r]));
  const mapB = new Map(cur.rows.map((r) => [r.player.toLowerCase(), r]));
  const keys = [...new Set([...mapA.keys(), ...mapB.keys()])];
  return keys
    .map((k) => {
      const a = mapA.get(k);
      const b = mapB.get(k);
      const name = (b || a)!.player;
      const sA = a ? a.score : null;
      const sB = b ? b.score : null;
      const tag = !a ? "New" : !b ? "Missed" : sB! > sA! ? "Up" : sB! < sA! ? "Down" : "Same";
      return { name, sA, sB, diff: (sB ?? 0) - (sA ?? 0), tag };
    })
    .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
}

export function splitDelimitedLine(line: string, delim: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === delim && !inQ) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function detectDelimiter(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(0, 5);
  const cands = ["\t", ",", "|", ";"];
  let best = ",";
  let bestScore = 0;
  for (const d of cands) {
    const counts = lines.map((l) => splitDelimitedLine(l, d).length);
    const min = Math.min(...counts);
    const avg = counts.reduce((a, b) => a + b, 0) / (counts.length || 1);
    if (min >= 2 && avg > bestScore) {
      bestScore = avg;
      best = d;
    }
  }
  return best;
}

export function parseTableInput(
  text: string,
  delimPref: string,
  hasHeader: boolean
): { headers: string[]; rows: string[][] } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const j = JSON.parse(trimmed) as unknown;
      const arr = Array.isArray(j)
        ? j
        : ((j as Record<string, unknown>)?.rows ||
            (j as Record<string, unknown>)?.data ||
            (j as Record<string, unknown>)?.members ||
            []) as unknown[];
      if (Array.isArray(arr) && arr.length && typeof arr[0] === "object" && arr[0] !== null) {
        const headers = [...new Set(arr.flatMap((o) => Object.keys(o as Record<string, unknown>)))];
        return {
          headers,
          rows: arr.map((o) =>
            headers.map((h) => String((o as Record<string, unknown>)[h] ?? ""))
          )
        };
      }
    } catch {
      // fall through to delimited parser
    }
  }
  const delim = delimPref === "auto" ? detectDelimiter(trimmed) : delimPref;
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return null;
  const matrix = lines
    .map((l) => {
      let cells = splitDelimitedLine(l, delim);
      if (delim === "|" && cells.length > 2 && cells[0] === "" && cells[cells.length - 1] === "") {
        cells = cells.slice(1, -1);
      }
      return cells;
    })
    .filter((r) => !r.every((c) => /^[\-: ]+$/.test(c)));
  if (!matrix.length) return null;
  const width = Math.max(...matrix.map((r) => r.length));
  const norm = matrix.map((r) => [...r, ...Array(Math.max(0, width - r.length)).fill("")]);
  if (hasHeader && norm.length > 1) {
    return {
      headers: norm[0].map((h, i) => h || `Col ${i + 1}`),
      rows: norm.slice(1)
    };
  }
  return {
    headers: Array.from({ length: width }, (_, i) => `Col ${i + 1}`),
    rows: norm
  };
}

export function parseRawBattleText(raw: string): {
  outcome?: "Win" | "Loss" | "Scout / Info";
  type?: "Rally" | "Defense" | "Scout";
  opponent?: string;
  myPower?: string;
  enPower?: string;
  myTroops?: string;
  enTroops?: string;
  myLoss?: string;
  enLoss?: string;
  myInj?: string;
  enInj?: string;
  hits: number;
} {
  const grab = (re: RegExp) => {
    const m = raw.match(re);
    return m ? m[1].trim() : "";
  };
  const out: ReturnType<typeof parseRawBattleText> = { hits: 0 };
  if (/\b(defeat|lost|loss|failed)\b/i.test(raw) && !/\b(victory|won|win)\b/i.test(raw)) {
    out.outcome = "Loss";
  } else if (/\b(victory|won|win)\b/i.test(raw)) {
    out.outcome = "Win";
  } else if (/\b(scout|recon)\b/i.test(raw)) {
    out.outcome = "Scout / Info";
  }
  if (/\brally\b/i.test(raw)) out.type = "Rally";
  else if (/\bdefen[cs]e\b/i.test(raw)) out.type = "Defense";
  else if (/\bscout\b/i.test(raw)) out.type = "Scout";

  const opp = grab(/(?:vs\.?|opponent|target|enemy)\s*[:\-]?\s*([A-Za-z0-9_\[\]\- ]{2,28})/i);
  if (opp) out.opponent = opp;

  const numPat = "([0-9][0-9.,]*\\s*[kmbKMB]?)";
  const pairs: Array<[keyof typeof out, RegExp]> = [
    ["myPower", new RegExp("(?:your|my|attacker)\\s+power\\s*[:=]?\\s*" + numPat, "i")],
    ["enPower", new RegExp("(?:enemy|defender|target|their)\\s+power\\s*[:=]?\\s*" + numPat, "i")],
    ["myTroops", new RegExp("(?:your|my|attacker)\\s+troops?\\s*[:=]?\\s*" + numPat, "i")],
    ["enTroops", new RegExp("(?:enemy|defender|target|their)\\s+troops?\\s*[:=]?\\s*" + numPat, "i")],
    ["myLoss", new RegExp("(?:your|my|attacker)\\s+(?:losses?|dead|lost|killed)\\s*[:=]?\\s*" + numPat, "i")],
    ["enLoss", new RegExp("(?:enemy|defender|target|their)\\s+(?:losses?|dead|lost)\\s*[:=]?\\s*" + numPat, "i")],
    ["enLoss", new RegExp("\\bkills?\\s*[:=]\\s*" + numPat, "i")],
    ["myInj", new RegExp("(?:your|my|attacker)\\s+(?:injured|wounded)\\s*[:=]?\\s*" + numPat, "i")],
    ["enInj", new RegExp("(?:enemy|defender|target|their)\\s+(?:injured|wounded)\\s*[:=]?\\s*" + numPat, "i")]
  ];
  for (const [k, re] of pairs) {
    if (out[k]) continue;
    const v = grab(re);
    if (v) {
      (out as Record<string, string | number | undefined>)[k] = v;
      out.hits++;
    }
  }
  return out;
}
