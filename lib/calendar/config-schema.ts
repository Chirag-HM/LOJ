import { z } from "zod";
import type { ScheduleData } from "@/lib/types";

export const CALENDAR_CONFIG_KEY = "official_calendar_v1";
export const MAX_CALENDAR_BODY_BYTES = 128 * 1024;

const safeGuideHref = z
  .string()
  .trim()
  .max(160)
  .refine(
    (s) => s === "" || (s.startsWith("/") && !s.startsWith("//")),
    "Guide link must start with / (internal route)."
  )
  .optional();

export const calEventSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    group: z.string().trim().min(1).max(40),
    name: z.string().trim().min(1).max(80),
    start: z.number().int().min(0).max(6),
    span: z.number().int().min(1).max(7),
    color: z.string().trim().min(1).max(20).default("gold"),
    guide: safeGuideHref
  })
  .strict();

export const calendarConfigSchema = z
  .object({
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD."),
    sections: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    events: z.array(calEventSchema).max(100)
  })
  .strict();

export type CalendarConfig = z.infer<typeof calendarConfigSchema>;

export interface CalendarHistoryEntry {
  id: number;
  action: "publish" | "reset" | "restore";
  createdAt: string;
}

export function sanitizeCalendarConfig(raw: unknown): { valid: boolean; config: ScheduleData | null } {
  const parsed = calendarConfigSchema.safeParse(raw);
  if (!parsed.success) return { valid: false, config: null };
  return { valid: true, config: parsed.data };
}
