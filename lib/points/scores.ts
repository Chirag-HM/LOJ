import type { ScoreEntry } from "./data";

export interface ScoreStats {
  sorted: ScoreEntry[];
  best: number;
  last: number;
  days: number;
  avg: number;
  metCount: number;
}

export function calcScoreStats(entries: ScoreEntry[], minVal = 0): ScoreStats {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const best = sorted.length ? Math.max(...sorted.map((x) => x.pts)) : 0;
  const last = sorted.length ? sorted[sorted.length - 1].pts : 0;
  const avg = sorted.length ? sorted.reduce((a, x) => a + x.pts, 0) / sorted.length : 0;
  const metCount = minVal > 0 ? sorted.filter((x) => x.pts >= minVal).length : 0;
  return {
    sorted,
    best,
    last,
    days: sorted.length,
    avg,
    metCount
  };
}

export function buildChartModel(sorted: ScoreEntry[], minVal = 0) {
  const last14 = sorted.slice(-14);
  const pad = Math.max(0, 14 - last14.length);
  const maxY = Math.max(minVal * 1.15, ...last14.map((x) => x.pts), 1);
  const minLineBottomPx = minVal > 0 ? Math.min(96, 24 + (minVal / maxY) * 146) : 0;

  const bars = last14.map((x) => ({
    date: x.date,
    pts: x.pts,
    shortDate: x.date.slice(5).replace("-", "/"),
    heightPct: Math.max(3, Math.round((x.pts / maxY) * 100)),
    met: minVal > 0 && x.pts >= minVal
  }));

  return { bars, pad, maxY, minLineBottomPx };
}

export function upsertScore(entries: ScoreEntry[], date: string, pts: number): ScoreEntry[] {
  const idx = entries.findIndex((x) => x.date === date);
  if (idx >= 0) {
    return entries.map((x, i) => (i === idx ? { date, pts } : x));
  }
  return [...entries, { date, pts }];
}

export function removeScore(entries: ScoreEntry[], date: string): ScoreEntry[] {
  return entries.filter((x) => x.date !== date);
}
