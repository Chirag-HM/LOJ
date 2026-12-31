import { z } from "zod";

export const GUIDES_CONFIG_KEY = "guides_config_v1";
export const MAX_GUIDES_BODY_BYTES = 512 * 1024; // 512 KB (supports embedded WebP covers)

export type GuidePillar = "player" | "event" | "special";

const safeCoverSchema = z
  .string()
  .max(120_000)
  .refine(
    (s) =>
      s === "" ||
      s.startsWith("/images/") ||
      s.startsWith("/assets/") ||
      s.startsWith("data:image/webp;base64,") ||
      s.startsWith("data:image/jpeg;base64,") ||
      s.startsWith("data:image/png;base64,"),
    "Cover must be a local path or uploaded WebP/JPEG/PNG image."
  )
  .nullable()
  .optional();

export const customGuideEntrySchema = z
  .object({
    id: z.string().trim().min(1).max(48).regex(/^[a-z0-9-]+$/i),
    pillar: z.enum(["player", "event", "special"]),
    title: z.string().trim().min(1).max(60),
    tag: z.string().trim().max(32).default("GUIDE"),
    summary: z.string().trim().max(260).default(""),
    body: z.string().trim().max(3000).default(""),
    tips: z.array(z.string().trim().max(220)).max(15).default([]),
    accent: z
      .string()
      .trim()
      .regex(/^#[0-9a-f]{3,8}$/i)
      .default("#e6be6a"),
    coverImage: safeCoverSchema,
    scheduleNote: z.string().trim().max(120).optional()
  })
  .strict();

export const guidesConfigSchema = z
  .object({
    added: z.array(customGuideEntrySchema).max(40).optional(),
    updated: z.record(z.string().max(48), customGuideEntrySchema).optional(),
    deletedIds: z.array(z.string().max(48)).max(60).optional()
  })
  .strict();

export type CustomGuideEntry = z.infer<typeof customGuideEntrySchema>;
export type GuidesConfig = z.infer<typeof guidesConfigSchema>;

export interface GuidesHistoryEntry {
  id: number;
  action: "publish" | "reset" | "restore";
  createdAt: string;
}

/** Starter Special Event Guides (players see these immediately; admin can edit/add/delete). */
export const DEFAULT_SPECIAL_GUIDES: CustomGuideEntry[] = [
  {
    id: "special-gator-stash",
    pillar: "special",
    title: "Gator Stash",
    tag: "SPECIAL EVENT",
    summary: "Save keys and pulls for milestone thresholds instead of spending one-by-one.",
    body: "Track your Gator Stash progress across the event window. Aim for full milestone tiers and coordinate VIP / gem spending days with your alliance so you double-dip rewards.",
    tips: [
      "Hold keys until the final day if you are close to the next milestone tier.",
      "Pair Gator Stash spending with active Alliance Duel or Prestige Warden days.",
      "Edit this card in Admin Mode with your server's exact reward breakdown and dates."
    ],
    accent: "#51cf66",
    coverImage: null,
    scheduleNote: "Rotating special event"
  },
  {
    id: "special-christmas",
    pillar: "special",
    title: "Christmas Event",
    tag: "SEASONAL EVENT",
    summary: "Holiday missions, gift exchanges, limited skins, and daily bonus logins.",
    body: "Complete daily festive missions early before reset (00:00 ST / 07:30 AM IST) and pool alliance gift drops during peak activity hours.",
    tips: [
      "Prioritize permanent skins, exclusive gear materials, and rare shards first.",
      "Log in each day to keep streak bonuses active.",
      "Update this card in Admin Mode when seasonal tasks and exchange shops go live."
    ],
    accent: "#ff6b6b",
    coverImage: null,
    scheduleNote: "Seasonal / holiday"
  }
];

export function sanitizeGuidesConfig(raw: unknown): { valid: boolean; config: GuidesConfig } {
  const parsed = guidesConfigSchema.safeParse(raw);
  if (!parsed.success) return { valid: false, config: {} };
  return { valid: true, config: parsed.data };
}
