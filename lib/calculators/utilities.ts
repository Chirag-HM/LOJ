import speedupsData from "@/data/calculators/speedups.json";

export const SPEEDUP_TYPES: { label: string; minutes: number }[] = speedupsData;

export function calcUpgrade(params: {
  from: number;
  to: number;
  cost0: number;
  costGrowthPct: number;
  time0Min: number;
  timeGrowthPct: number;
  buildSpeedBonusPct: number;
}): {
  error?: string;
  count: number;
  cost: number;
  timeMin: number;
  lastCost: number;
  lastTimeMin: number;
} {
  const a = Math.floor(params.from);
  const b = Math.floor(params.to);
  const n = b - a;
  if (n <= 0) {
    return {
      error: "Target level must be higher than current level.",
      count: 0,
      cost: 0,
      timeMin: 0,
      lastCost: 0,
      lastTimeMin: 0
    };
  }
  if (n > 200) {
    return {
      error: "Keep the gap under 200 levels.",
      count: 0,
      cost: 0,
      timeMin: 0,
      lastCost: 0,
      lastTimeMin: 0
    };
  }
  const cg = 1 + Math.max(0, params.costGrowthPct) / 100;
  const tg = 1 + Math.max(0, params.timeGrowthPct) / 100;
  const bonus = 1 + Math.max(0, params.buildSpeedBonusPct) / 100;
  let cost = 0;
  let time = 0;
  let c = Math.max(0, params.cost0);
  let t = Math.max(0, params.time0Min);
  for (let i = 0; i < n; i++) {
    cost += c;
    time += t / bonus;
    c *= cg;
    t *= tg;
  }
  return {
    count: n,
    cost,
    timeMin: time,
    lastCost: c / cg,
    lastTimeMin: t / tg / bonus
  };
}

export function calcSpeedups(
  counts: number[],
  needDays: number,
  needHours: number,
  needMinutes: number
): { ownMin: number; needMin: number; diffMin: number } {
  const ownMin = SPEEDUP_TYPES.reduce((sum, t, i) => sum + t.minutes * Math.max(0, counts[i] || 0), 0);
  const needMin = Math.max(0, needDays) * 1440 + Math.max(0, needHours) * 60 + Math.max(0, needMinutes);
  return { ownMin, needMin, diffMin: ownMin - needMin };
}

export function calcResourceGoal(params: {
  have: number;
  need: number;
  incomePerHr: number;
  spendPerHr: number;
  extra: number;
}): {
  status: "ready" | "never" | "wait";
  missing: number;
  netPerHr: number;
  hours: number;
} {
  const totalHave = Math.max(0, params.have) + Math.max(0, params.extra);
  const target = Math.max(0, params.need);
  const netPerHr = Math.max(0, params.incomePerHr) - Math.max(0, params.spendPerHr);
  if (totalHave >= target) return { status: "ready", missing: 0, netPerHr, hours: 0 };
  if (netPerHr <= 0) return { status: "never", missing: target - totalHave, netPerHr, hours: Infinity };
  const missing = target - totalHave;
  return { status: "wait", missing, netPerHr, hours: missing / netPerHr };
}
