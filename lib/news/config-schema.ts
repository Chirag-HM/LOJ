import { z } from "zod";

export const NEWS_CONFIG_KEY = "news_config_v1";
export const MAX_NEWS_BODY_BYTES = 512 * 1024; // 512 KB (supports embedded WebP covers)

export type NewsCategory = "alert" | "event" | "dos-donts" | "guide";

const safeCoverSchema = z
  .string()
  .max(140_000)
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

const safeHrefSchema = z
  .string()
  .trim()
  .max(160)
  .refine(
    (s) => s === "" || (s.startsWith("/") && !s.startsWith("//")),
    "Link must be an internal path starting with /."
  )
  .optional();

export const newsArticleSchema = z
  .object({
    id: z.string().trim().min(1).max(48).regex(/^[a-z0-9-]+$/i),
    title: z.string().trim().min(1).max(80),
    badge: z.string().trim().max(28).default("BULLETIN"),
    category: z.enum(["alert", "event", "dos-donts", "guide"]).default("event"),
    accent: z
      .string()
      .trim()
      .regex(/^#[0-9a-f]{3,8}$/i)
      .default("#f3c46b"),
    dateLabel: z.string().trim().max(64).default(""),
    pinned: z.boolean().default(false),
    summary: z.string().trim().max(280).default(""),
    body: z.string().trim().max(4000).default(""),
    dos: z.array(z.string().trim().max(200)).max(15).default([]),
    donts: z.array(z.string().trim().max(200)).max(15).default([]),
    ctaLabel: z.string().trim().max(40).optional(),
    ctaHref: safeHrefSchema,
    coverImage: safeCoverSchema
  })
  .strict();

export const newsConfigSchema = z
  .object({
    added: z.array(newsArticleSchema).max(30).optional(),
    updated: z.record(z.string().max(48), newsArticleSchema).optional(),
    deletedIds: z.array(z.string().max(48)).max(50).optional()
  })
  .strict();

export type NewsArticle = z.infer<typeof newsArticleSchema>;
export type NewsConfig = z.infer<typeof newsConfigSchema>;

export interface NewsHistoryEntry {
  id: number;
  action: "publish" | "reset" | "restore";
  createdAt: string;
}

export const NEWS_CATEGORY_META: Record<NewsCategory, { label: string; color: string }> = {
  alert: { label: "Alert", color: "#ff6b6b" },
  event: { label: "Event Brief", color: "#f3c46b" },
  "dos-donts": { label: "Do's & Don'ts", color: "#51cf66" },
  guide: { label: "Guide", color: "#38d9e8" }
};

/** Starter editorial issues shown immediately until edited/replaced in Admin Mode. */
export const DEFAULT_NEWS_ARTICLES: NewsArticle[] = [
  {
    id: "supreme-honor-7d",
    title: "Supreme Honor — 7-Day Command Brief",
    badge: "7-DAY BRIEF",
    category: "dos-donts",
    accent: "#f3c46b",
    dateLabel: "Upcoming · 7 Days · Reset 00:00 ST",
    pinned: true,
    summary:
      "Plan your speed-ups, cores, and daily pulls before Supreme Honor opens so every spend hits full milestone value.",
    body:
      "Supreme Honor rewards coordinated growth across a full 7-day window. Edit this issue in Admin Mode with exact server dates, daily theme order, and alliance targets before day one goes live.",
    dos: [
      "Save Forticlad Cores, speed-ups, and hero shards until the matching bonus day opens.",
      "Check your bag gaps in Inventory Scan and log your stock in Event Points first.",
      "Claim every daily milestone tier before server reset (00:00 ST / 07:30 AM IST).",
      "Stack active buffs and alliance help requests before firing long construction or research queues."
    ],
    donts: [
      "Don't burn universal speed-ups or rare shards blindly on Day 1 without checking the 7-day order.",
      "Don't spend past a completed milestone unless you are pushing top-rank rewards on purpose.",
      "Don't forget to double-check your shield and alliance orders during overlapping war events."
    ],
    ctaLabel: "Open Event Points",
    ctaHref: "/points",
    coverImage: null
  },
  {
    id: "svs-prep-notice",
    title: "Prep & Rotation Heads-Up",
    badge: "ANNOUNCEMENT",
    category: "event",
    accent: "#38d9e8",
    dateLabel: "Weekly Bulletin",
    pinned: false,
    summary:
      "Keep daily stamina, gears, and magnets aligned with active alliance events so Server 248 enters every matchup ready.",
    body:
      "Use this bulletin card to announce server-wide schedules, alliance mergers, rule updates, or upcoming special events like Gator Stash and seasonal drops.",
    dos: [
      "Sync your local clock toggle (ST / LOC) in the top bar before every rally window.",
      "Review updated team lineups in Hero Teams before committing hero skill books."
    ],
    donts: [
      "Don't miss rally check-ins posted in the Server Hub recruiting & schedule board."
    ],
    ctaLabel: "Open Event Guides",
    ctaHref: "/guides#events",
    coverImage: null
  }
];

export function sanitizeNewsConfig(raw: unknown): { valid: boolean; config: NewsConfig } {
  const parsed = newsConfigSchema.safeParse(raw);
  if (!parsed.success) return { valid: false, config: {} };
  return { valid: true, config: parsed.data };
}
