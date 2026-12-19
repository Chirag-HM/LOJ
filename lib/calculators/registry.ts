import meta from "@/data/calculators/meta.json";
import type { BestDayResult, ToolMeta } from "./types";

export const TOOL_CATEGORIES: { id: string; label: string }[] = meta.categories;
export const TOOL_REGISTRY: ToolMeta[] = meta.tools as ToolMeta[];
export const FALLBACK_CAL = meta.fallbackCal;

export function getToolMeta(id: string): ToolMeta | undefined {
  return TOOL_REGISTRY.find((t) => t.id === id);
}

/**
 * Look up a saved Bag Scanner inventory amount using the exact keys stored in loj-s248-bag-v1.
 */
export function getBagAmount(bagInv: Record<string, number> | null | undefined, key: string): number {
  if (!bagInv) return 0;
  const val = bagInv[key];
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : 0;
}

export function computeBestDay(
  toolId: string,
  calInput?: { startDate?: string; events?: { name?: string; start?: number; span?: number }[] } | null,
  nowDate?: Date
): BestDayResult | null {
  const tool = getToolMeta(toolId);
  if (!tool || !tool.bestEvents.length) return null;

  const cal =
    calInput && calInput.startDate && Array.isArray(calInput.events) ? calInput : FALLBACK_CAL;
  const base = new Date(`${cal.startDate}T00:00:00Z`);
  const now = nowDate ?? new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const todayIdx = Math.floor((todayUtc - base.getTime()) / 86400000);

  let best: { name: string; diff: number; evDay: number; dateStr: string } | null = null;
  for (const target of tool.bestEvents) {
    const matches = (cal.events || []).filter((e) =>
      String(e.name || "")
        .toLowerCase()
        .includes(target.toLowerCase())
    );
    for (const ev of matches) {
      const s = Number(ev.start) || 0;
      const end = s + (Number(ev.span) || 1) - 1;
      let diff: number | null = null;
      let evDay = 1;
      if (todayIdx >= s && todayIdx <= end) {
        diff = 0;
        evDay = todayIdx - s + 1;
      } else if (s > todayIdx) {
        diff = s - todayIdx;
        evDay = 1;
      }
      if (diff !== null && (!best || diff < best.diff)) {
        const dt = new Date(base.getTime() + (s + (diff === 0 ? evDay - 1 : 0)) * 86400000);
        best = {
          name: String(ev.name || target),
          diff,
          evDay,
          dateStr: dt.toLocaleDateString("en-US", {
            weekday: "short",
            month: "numeric",
            day: "numeric",
            timeZone: "UTC"
          })
        };
      }
    }
  }

  if (!best) {
    return {
      live: false,
      diff: null,
      evDay: 1,
      name: tool.bestEvents[0],
      dateStr: "",
      fallbackTarget: tool.bestEvents[0]
    };
  }

  return {
    live: best.diff === 0,
    diff: best.diff,
    evDay: best.evDay,
    name: best.name,
    dateStr: best.dateStr,
    fallbackTarget: tool.bestEvents[0]
  };
}
