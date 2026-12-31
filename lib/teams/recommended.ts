import { neon } from "@neondatabase/serverless";
import { REPORTS_CONFIG } from "@/lib/reports/config";
import { getDefaultRepo } from "@/lib/reports/service";
import { verifyAdminAuthorization } from "@/lib/reports/security";
import {
  adminPostBodySchema,
  RECOMMENDED_CONFIG_KEY,
  teamsAdminOverridesSchema,
  type ConfigHistoryAction,
  type PublicHistoryEntry,
  type ValidatedTeamsAdminOverrides
} from "./recommended-schema";

export {
  adminPostBodySchema,
  RECOMMENDED_CONFIG_KEY,
  sanitizeRecommendedOverrides,
  teamsAdminOverridesSchema
} from "./recommended-schema";
export type {
  ConfigHistoryAction,
  PublicHistoryEntry,
  ValidatedTeamsAdminOverrides
} from "./recommended-schema";

export const GET_CACHE_CONTROL = "public, s-maxage=30, stale-while-revalidate=60";
export const MUTATION_CACHE_CONTROL = "no-store";
export const HISTORY_LIMIT_PER_KEY = 20;
export const GET_RATE_LIMIT_PER_MINUTE = 60;
const GET_RATE_WINDOW_MS = 60_000;

export interface SiteConfigRow {
  value: unknown;
  updated_at: string;
}

export interface SiteConfigHistoryRow {
  id: number;
  key: string;
  value: unknown;
  action: ConfigHistoryAction;
  created_at: string;
  ip_hash: string;
}

export interface SiteConfigStore {
  get(key: string): Promise<SiteConfigRow | null>;
  set(key: string, value: ValidatedTeamsAdminOverrides): Promise<SiteConfigRow>;
  remove(key: string): Promise<void>;
  recordHistory(entry: {
    key: string;
    value: ValidatedTeamsAdminOverrides;
    action: ConfigHistoryAction;
    ipHash: string;
  }): Promise<void>;
  listHistory(key: string, limit?: number): Promise<SiteConfigHistoryRow[]>;
  getHistoryById(key: string, id: number): Promise<SiteConfigHistoryRow | null>;
}

/** Detects Postgres undefined_table (42P01) so GET returns defaults gracefully before migration. */
export function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  const msg = String((err as { message?: unknown }).message || "").toLowerCase();
  return code === "42P01" || (msg.includes("does not exist") && msg.includes("relation"));
}

// Per-instance in-memory sliding window limiter for GET (60 req / min / ip_hash)
const getRateBuckets = new Map<string, number[]>();

export function checkGetRateLimit(
  ipHash: string,
  nowMs: number = Date.now(),
  buckets: Map<string, number[]> = getRateBuckets
): boolean {
  const cutoff = nowMs - GET_RATE_WINDOW_MS;
  const recent = (buckets.get(ipHash) || []).filter((ts) => ts > cutoff);
  if (recent.length >= GET_RATE_LIMIT_PER_MINUTE) {
    buckets.set(ipHash, recent);
    return false;
  }
  recent.push(nowMs);
  buckets.set(ipHash, recent);
  // Periodic light cleanup so map stays bounded
  if (buckets.size > 2000) {
    for (const [k, arr] of buckets.entries()) {
      const kept = arr.filter((ts) => ts > cutoff);
      if (kept.length === 0) buckets.delete(k);
      else buckets.set(k, kept);
    }
  }
  return true;
}

export function resetGetRateLimitBuckets(): void {
  getRateBuckets.clear();
}

export function toPublicHistory(rows: SiteConfigHistoryRow[]): PublicHistoryEntry[] {
  return rows.map((r) => {
    const parsed = teamsAdminOverridesSchema.safeParse(r.value);
    const modes = parsed.success ? Object.keys(parsed.data) : [];
    return {
      id: Number(r.id),
      action: r.action,
      createdAt: r.created_at,
      modes
    };
  });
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
      },
      async recordHistory({ key, value, action, ipHash }) {
        await sql`
          INSERT INTO site_config_history (key, value, action, ip_hash)
          VALUES (${key}, ${JSON.stringify(value)}::jsonb, ${action}, ${ipHash})
        `;
        await sql`
          DELETE FROM site_config_history
          WHERE key = ${key}
            AND id NOT IN (
              SELECT id FROM site_config_history
              WHERE key = ${key}
              ORDER BY created_at DESC, id DESC
              LIMIT ${HISTORY_LIMIT_PER_KEY}
            )
        `;
      },
      async listHistory(key, limit = HISTORY_LIMIT_PER_KEY) {
        const rows = (await sql`
          SELECT id, key, value, action, created_at, ip_hash
          FROM site_config_history
          WHERE key = ${key}
          ORDER BY created_at DESC, id DESC
          LIMIT ${limit}
        `) as SiteConfigHistoryRow[];
        return rows;
      },
      async getHistoryById(key, id) {
        const rows = (await sql`
          SELECT id, key, value, action, created_at, ip_hash
          FROM site_config_history
          WHERE key = ${key} AND id = ${id}
          LIMIT 1
        `) as SiteConfigHistoryRow[];
        return rows[0] ?? null;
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
      // Continue to constant-time secret check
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

function respJson(body: unknown, status: number, cacheControl: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export async function handleGetRecommended(params: {
  store: SiteConfigStore | null;
  ipHash: string;
  nowMs?: number;
  rateBuckets?: Map<string, number[]>;
}): Promise<Response> {
  if (!checkGetRateLimit(params.ipHash, params.nowMs, params.rateBuckets)) {
    return respJson(
      { error: "Too many requests. Please wait a minute and try again." },
      429,
      MUTATION_CACHE_CONTROL
    );
  }

  if (!params.store) {
    return respJson(
      { overrides: {}, updatedAt: null, source: "default", configured: false },
      200,
      GET_CACHE_CONTROL
    );
  }

  try {
    const row = await params.store.get(RECOMMENDED_CONFIG_KEY);
    if (!row) {
      return respJson(
        { overrides: {}, updatedAt: null, source: "default", configured: true },
        200,
        GET_CACHE_CONTROL
      );
    }
    const parsed = teamsAdminOverridesSchema.safeParse(row.value);
    return respJson(
      {
        overrides: parsed.success ? parsed.data : {},
        updatedAt: row.updated_at,
        source: parsed.success ? "db" : "default",
        configured: true
      },
      200,
      GET_CACHE_CONTROL
    );
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.error("GET /api/teams/recommended error:", err instanceof Error ? err.message : "unknown");
    }
    return respJson(
      { overrides: {}, updatedAt: null, source: "default", configured: true },
      200,
      GET_CACHE_CONTROL
    );
  }
}

export async function handlePutRecommended(params: {
  store: SiteConfigStore;
  data: unknown;
  ipHash: string;
}): Promise<Response> {
  const parsed = teamsAdminOverridesSchema.safeParse(params.data);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message || "Invalid recommended teams payload.";
    return respJson({ error: first }, 400, MUTATION_CACHE_CONTROL);
  }

  const row = await params.store.set(RECOMMENDED_CONFIG_KEY, parsed.data);
  await params.store.recordHistory({
    key: RECOMMENDED_CONFIG_KEY,
    value: parsed.data,
    action: "publish",
    ipHash: params.ipHash
  });
  const history = await params.store.listHistory(RECOMMENDED_CONFIG_KEY, HISTORY_LIMIT_PER_KEY);

  return respJson(
    {
      ok: true,
      overrides: parsed.data,
      updatedAt: row.updated_at,
      history: toPublicHistory(history)
    },
    200,
    MUTATION_CACHE_CONTROL
  );
}

export async function handleDeleteRecommended(params: {
  store: SiteConfigStore;
  ipHash: string;
}): Promise<Response> {
  await params.store.remove(RECOMMENDED_CONFIG_KEY);
  await params.store.recordHistory({
    key: RECOMMENDED_CONFIG_KEY,
    value: {},
    action: "reset",
    ipHash: params.ipHash
  });
  const history = await params.store.listHistory(RECOMMENDED_CONFIG_KEY, HISTORY_LIMIT_PER_KEY);

  return respJson(
    { ok: true, overrides: {}, history: toPublicHistory(history) },
    200,
    MUTATION_CACHE_CONTROL
  );
}

export async function handleRestoreRecommended(params: {
  store: SiteConfigStore;
  historyId?: number;
  ipHash: string;
}): Promise<Response> {
  let targetRow: SiteConfigHistoryRow | null = null;
  if (typeof params.historyId === "number") {
    targetRow = await params.store.getHistoryById(RECOMMENDED_CONFIG_KEY, params.historyId);
  } else {
    // Default "restore previous version": pick entry index 1 (previous) or index 0 if only one exists
    const recent = await params.store.listHistory(RECOMMENDED_CONFIG_KEY, 2);
    targetRow = recent[1] ?? recent[0] ?? null;
  }

  if (!targetRow) {
    return respJson({ error: "No previous version found to restore." }, 404, MUTATION_CACHE_CONTROL);
  }

  const parsed = teamsAdminOverridesSchema.safeParse(targetRow.value);
  if (!parsed.success) {
    return respJson({ error: "Stored snapshot failed validation." }, 500, MUTATION_CACHE_CONTROL);
  }

  let updatedAt: string | null = null;
  if (Object.keys(parsed.data).length === 0) {
    await params.store.remove(RECOMMENDED_CONFIG_KEY);
  } else {
    const saved = await params.store.set(RECOMMENDED_CONFIG_KEY, parsed.data);
    updatedAt = saved.updated_at;
  }

  await params.store.recordHistory({
    key: RECOMMENDED_CONFIG_KEY,
    value: parsed.data,
    action: "restore",
    ipHash: params.ipHash
  });
  const history = await params.store.listHistory(RECOMMENDED_CONFIG_KEY, HISTORY_LIMIT_PER_KEY);

  return respJson(
    {
      ok: true,
      overrides: parsed.data,
      updatedAt,
      restoredFromId: Number(targetRow.id),
      history: toPublicHistory(history)
    },
    200,
    MUTATION_CACHE_CONTROL
  );
}
