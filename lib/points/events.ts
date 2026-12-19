import {
  EP_ITEMS,
  FALLBACK_POINTS_CAL,
  type PointEventDef,
  type PointEventId,
  type PointItemDef
} from "./data";
import { parseAmt, parseMins } from "./format";

export interface EventItemResult {
  qty: number;
  rate: number;
  pts: number;
}

export interface EventTotalsResult {
  total: number;
  breakdown: Record<string, EventItemResult>;
}

export function getItemRate(
  item: PointItemDef,
  ev: PointEventId,
  customRates?: Record<string, number>
): number {
  const key = `${ev}:${item.id}`;
  if (customRates && customRates[key] !== undefined) {
    return Number(customRates[key]);
  }
  return item.rates[ev];
}

export function parseItemQty(item: PointItemDef, raw: string | number | undefined): number {
  if (raw === undefined) return 0;
  return Math.max(0, item.unit === "min" ? parseMins(raw) : parseAmt(raw));
}

export function calcEventTotals(
  ev: PointEventId,
  qtyMap: Record<string, string | number | undefined>,
  customRates?: Record<string, number>
): EventTotalsResult {
  let total = 0;
  const breakdown: Record<string, EventItemResult> = {};

  for (const it of EP_ITEMS) {
    const qty = parseItemQty(it, qtyMap[it.id]);
    const rate = getItemRate(it, ev, customRates);
    const pts = qty * rate;
    breakdown[it.id] = { qty, rate, pts };
    total += pts;
  }

  return { total, breakdown };
}

export function mergeBagIntoQty(
  currentQty: Record<string, number>,
  bagInv: Record<string, number | string | null | undefined>
): { qty: Record<string, number>; syncedCount: number } {
  const nextQty: Record<string, number> = { ...currentQty };
  let syncedCount = 0;
  for (const it of EP_ITEMS) {
    if (it.bag && bagInv[it.bag] !== undefined && bagInv[it.bag] !== null && bagInv[it.bag] !== "") {
      const v = parseAmt(bagInv[it.bag]);
      nextQty[it.id] = v;
      if (v > 0) syncedCount++;
    }
  }
  return { qty: nextQty, syncedCount };
}

export function getEventCalStatus(
  ev: PointEventDef,
  calInput?: { startDate?: string; events?: { name?: string; start?: number; span?: number }[] } | null,
  nowDate?: Date
): { text: string; live: boolean } {
  const cal =
    calInput && calInput.startDate && Array.isArray(calInput.events) ? calInput : FALLBACK_POINTS_CAL;
  const base = new Date(`${cal.startDate}T00:00:00Z`);
  const now = nowDate ?? new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const todayIdx = Math.floor((todayUtc - base.getTime()) / 86400000);

  const hits = (cal.events || []).filter((e) =>
    String(e.name || "")
      .toLowerCase()
      .includes(ev.match.toLowerCase())
  );

  for (const e of hits) {
    const s = Number(e.start) || 0;
    const end = s + (Number(e.span) || 1) - 1;
    if (todayIdx >= s && todayIdx <= end) {
      return { text: `DAY ${todayIdx - s + 1} · NOW`, live: true };
    }
    if (s > todayIdx) {
      const d = s - todayIdx;
      return { text: `IN ${d} DAY${d === 1 ? "" : "S"}`, live: false };
    }
  }

  return { text: ev.fallback, live: false };
}
