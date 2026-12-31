import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { REPORTS_CONFIG } from "@/lib/reports/config";
import { getDefaultRepo } from "@/lib/reports/service";
import { verifyAdminAuthorization } from "@/lib/reports/security";

export const RECOMMENDED_CONFIG_KEY = "teams_recommended_v1";

const heroIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .regex(/^[a-z0-9-]+$/i, "Invalid hero ID format.");

const ratioSchema = z
  .object({
    Shield: z.number().int().min(0).max(100),
    Bomber: z.number().int().min(0).max(100),
    Shooter: z.number().int().min(0).max(100)
  })
  .strict();

const modeOverrideSchema = z
  .object({
    rank: z
      .object({
        Shield: z.array(heroIdSchema).max(40),
        Bomber: z.array(heroIdSchema).max(40),
        Shooter: z.array(heroIdSchema).max(40)
      })
      .strict(),
    ratio: ratioSchema,
    cageJoiners: z.array(heroIdSchema).max(20).optional()
  })
  .strict();

export const teamsAdminOverridesSchema = z
  .object({
    gorilla: modeOverrideSchema.optional(),
    cage: modeOverrideSchema.optional(),
    solo: modeOverrideSchema.optional(),
    rally_atk: modeOverrideSchema.optional(),
    rally_def: modeOverrideSchema.optional()
  })
  .strict();

export type ValidatedTeamsAdminOverrides = z.infer<typeof teamsAdminOverridesSchema>;

export interface SiteConfigRow {
  value: unknown;
  updated_at: string;
}

export interface SiteConfigStore {
  get(key: string): Promise<SiteConfigRow | null>;
  set(key: string, value: ValidatedTeamsAdminOverrides): Promise<SiteConfigRow>;
  remove(key: string): Promise<void>;
}

let cachedStore: SiteConfigStore | null = null;
export function getDefaultConfigStore(): SiteConfigStore | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!cachedStore) {
    const sql = neon(url);
    cachedStore = {
      async get(key) {
        const rows = (await sql`
          SELECT value, updated_at FROM site_config WHERE key = ${key} LIMIT 1
        `) as SiteConfigRow[];
        return rows[0] ?? null;
      },
      async set(key, value) {
        const rows = (await sql`
          INSERT INTO site_config (key, value, updated_at)
          VALUES (${key}, ${JSON.stringify(value)}::jsonb, now())
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
          RETURNING value, updated_at
        `) as SiteConfigRow[];
        return rows[0];
      },
      async remove(key) {
        await sql`DELETE FROM site_config WHERE key = ${key}`;
      }
    };
  }
  return cachedStore;
}

/** Shared admin auth check with 5-failed-attempts / 15-min lockout (reusing rate_events). */
export async function checkTeamsAdminAuth(
  authHeader: string | null | undefined,
  adminSecret: string | undefined | null,
  ipHash: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const repo = getDefaultRepo();
  const nowMs = Date.now();
  const windowMs = REPORTS_CONFIG.rateLimits.adminFailWindowMinutes * 60_000;
  const sinceIso = new Date(nowMs - windowMs).toISOString();

  if (repo) {
    try {
      const counts = await repo.countRateEvents({
        deviceHash: "admin",
        ipHash,
        action: "admin_fail",
        sinceIso
      });
      if (counts.ipCount >= REPORTS_CONFIG.rateLimits.adminFailMax) {
        return {
          ok: false,
          status: 429,
          error: "Too many failed admin attempts. Try again in 15 minutes."
        };
      }
    } catch {
      // Do not fail open on auth check itself; continue to secret verification
    }
  }

  if (!verifyAdminAuthorization(authHeader, adminSecret)) {
    if (repo) {
      try {
        await repo.recordRateEvent({
          deviceHash: "admin",
          ipHash,
          action: "admin_fail"
        });
      } catch {
        // Ignore rate log errors
      }
    }
    return {
      ok: false,
      status: 401,
      error: "Invalid or missing ADMIN_SECRET."
    };
  }

  return { ok: true };
}
