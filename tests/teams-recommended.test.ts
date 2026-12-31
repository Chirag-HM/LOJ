import { describe, expect, it } from "vitest";
import heroesJson from "@/data/heroes.json";
import { verifyAdminAuthorization } from "@/lib/reports/security";
import {
  GET_CACHE_CONTROL,
  GET_RATE_LIMIT_PER_MINUTE,
  handleDeleteRecommended,
  handleGetRecommended,
  handlePutRecommended,
  handleRestoreRecommended,
  HISTORY_LIMIT_PER_KEY,
  MUTATION_CACHE_CONTROL,
  sanitizeRecommendedOverrides,
  teamsAdminOverridesSchema,
  type ConfigHistoryAction,
  type SiteConfigHistoryRow,
  type SiteConfigStore,
  type ValidatedTeamsAdminOverrides
} from "@/lib/teams/recommended";

const VALID_HERO_IDS = new Set((heroesJson.heroes as Array<{ id: string }>).map((h) => h.id));

function makeFakeStore(options?: { throwMissingTable?: boolean }): SiteConfigStore & {
  rows: Map<string, { value: unknown; updated_at: string }>;
  history: SiteConfigHistoryRow[];
} {
  const rows = new Map<string, { value: unknown; updated_at: string }>();
  const history: SiteConfigHistoryRow[] = [];
  let seq = 0;

  return {
    rows,
    history,
    async get(key) {
      if (options?.throwMissingTable) {
        const err = new Error('relation "site_config" does not exist') as Error & { code?: string };
        err.code = "42P01";
        throw err;
      }
      return rows.get(key) ?? null;
    },
    async set(key, value) {
      const row = { value, updated_at: new Date().toISOString() };
      rows.set(key, row);
      return row;
    },
    async remove(key) {
      rows.delete(key);
    },
    async recordHistory(entry: {
      key: string;
      value: ValidatedTeamsAdminOverrides;
      action: ConfigHistoryAction;
      ipHash: string;
    }) {
      seq += 1;
      history.unshift({
        id: seq,
        key: entry.key,
        value: entry.value,
        action: entry.action,
        created_at: new Date().toISOString(),
        ip_hash: entry.ipHash
      });
      // Keep only the last 20 entries per key
      const matching = history.filter((r) => r.key === entry.key);
      if (matching.length > HISTORY_LIMIT_PER_KEY) {
        const dropIds = new Set(matching.slice(HISTORY_LIMIT_PER_KEY).map((r) => r.id));
        for (let i = history.length - 1; i >= 0; i--) {
          if (dropIds.has(history[i].id)) history.splice(i, 1);
        }
      }
    },
    async listHistory(key, limit = HISTORY_LIMIT_PER_KEY) {
      return history.filter((r) => r.key === key).slice(0, limit);
    },
    async getHistoryById(key, id) {
      return history.find((r) => r.key === key && r.id === id) ?? null;
    }
  };
}

const SAMPLE_V1: ValidatedTeamsAdminOverrides = {
  gorilla: {
    rank: {
      Shield: ["tyronn", "kane"],
      Bomber: ["worrell", "alph"],
      Shooter: ["rex", "nolan"]
    },
    ratio: { Shield: 0, Bomber: 20, Shooter: 80 }
  }
};

const SAMPLE_V2: ValidatedTeamsAdminOverrides = {
  gorilla: {
    rank: {
      Shield: ["kane", "otto"],
      Bomber: ["albert", "worrell"],
      Shooter: ["nolan", "rex"]
    },
    ratio: { Shield: 10, Bomber: 20, Shooter: 70 }
  }
};

describe("Recommended teams schema, sanitization & auth", () => {
  it("accepts valid recommended mode overrides", () => {
    expect(teamsAdminOverridesSchema.safeParse(SAMPLE_V1).success).toBe(true);
  });

  it("drops unknown hero ids not in data/heroes.json and rejects malformed payloads", () => {
    const cleaned = sanitizeRecommendedOverrides(
      {
        gorilla: {
          rank: {
            Shield: ["kane", "fake-hero-999", "kane", "tyronn"],
            Bomber: ["not-real"],
            Shooter: ["rex"]
          },
          ratio: { Shield: 0, Bomber: 20, Shooter: 80 }
        },
        cage: {
          rank: { Shield: ["kane"], Bomber: ["worrell"], Shooter: ["rex"] },
          ratio: { Shield: 10, Bomber: 30, Shooter: 60 },
          cageJoiners: ["drake", "ghost-joiner"]
        }
      },
      VALID_HERO_IDS
    );
    expect(cleaned.valid).toBe(true);
    expect(cleaned.overrides.gorilla?.rank.Shield).toEqual(["kane", "tyronn"]);
    expect(cleaned.overrides.gorilla?.rank.Bomber).toEqual([]);
    expect(cleaned.overrides.cage?.cageJoiners).toEqual(["drake"]);

    // Malformed payload falls back safely to empty overrides
    expect(sanitizeRecommendedOverrides({ unknown_mode: {} }, VALID_HERO_IDS)).toEqual({
      valid: false,
      overrides: {}
    });
    expect(sanitizeRecommendedOverrides("not-an-object", VALID_HERO_IDS)).toEqual({
      valid: false,
      overrides: {}
    });
  });

  it("requires valid ADMIN_SECRET via constant-time bearer auth", () => {
    expect(verifyAdminAuthorization(null, "super-secret-key")).toBe(false);
    expect(verifyAdminAuthorization("Bearer wrong", "super-secret-key")).toBe(false);
    expect(verifyAdminAuthorization("Bearer super-secret-key", "")).toBe(false);
    expect(verifyAdminAuthorization("Bearer super-secret-key", "super-secret-key")).toBe(true);
  });
});

describe("Recommended teams GET/PUT/DELETE/Restore handlers", () => {
  it("sets public s-maxage cache headers on GET and no-store on PUT/DELETE/restore", async () => {
    const store = makeFakeStore();
    const buckets = new Map<string, number[]>();

    const getRes = await handleGetRecommended({ store, ipHash: "ip-cache", rateBuckets: buckets });
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get("Cache-Control")).toBe(GET_CACHE_CONTROL);
    expect(GET_CACHE_CONTROL).toBe("public, s-maxage=30, stale-while-revalidate=60");

    const putRes = await handlePutRecommended({ store, data: SAMPLE_V1, ipHash: "ip-admin" });
    expect(putRes.status).toBe(200);
    expect(putRes.headers.get("Cache-Control")).toBe(MUTATION_CACHE_CONTROL);
    expect(MUTATION_CACHE_CONTROL).toBe("no-store");

    const restoreRes = await handleRestoreRecommended({ store, ipHash: "ip-admin" });
    expect(restoreRes.headers.get("Cache-Control")).toBe("no-store");

    const delRes = await handleDeleteRecommended({ store, ipHash: "ip-admin" });
    expect(delRes.status).toBe(200);
    expect(delRes.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rate-limits GET per ip_hash to 60 requests per minute with 429 JSON", async () => {
    const store = makeFakeStore();
    const buckets = new Map<string, number[]>();
    const nowMs = Date.now();

    for (let i = 0; i < GET_RATE_LIMIT_PER_MINUTE; i++) {
      const res = await handleGetRecommended({ store, ipHash: "ip-a", nowMs, rateBuckets: buckets });
      expect(res.status).toBe(200);
    }

    const blocked = await handleGetRecommended({ store, ipHash: "ip-a", nowMs, rateBuckets: buckets });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Cache-Control")).toBe("no-store");
    const body = (await blocked.json()) as { error?: string };
    expect(body.error).toMatch(/too many requests/i);

    // Different IP is unaffected
    const other = await handleGetRecommended({ store, ipHash: "ip-b", nowMs, rateBuckets: buckets });
    expect(other.status).toBe(200);
  });

  it("returns built-in defaults gracefully when site_config table is missing (42P01)", async () => {
    const store = makeFakeStore({ throwMissingTable: true });
    const buckets = new Map<string, number[]>();

    const res = await handleGetRecommended({ store, ipHash: "ip-missing", rateBuckets: buckets });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(GET_CACHE_CONTROL);
    const data = (await res.json()) as { overrides: unknown; source: string; configured: boolean };
    expect(data).toEqual({
      overrides: {},
      updatedAt: null,
      source: "default",
      configured: true
    });
  });

  it("writes history rows on PUT and DELETE, caps at last 20 per key, and restores previous version", async () => {
    const store = makeFakeStore();
    const buckets = new Map<string, number[]>();

    // Publish V1, then V2
    await handlePutRecommended({ store, data: SAMPLE_V1, ipHash: "ip-1" });
    expect(store.history).toHaveLength(1);
    expect(store.history[0].action).toBe("publish");

    await handlePutRecommended({ store, data: SAMPLE_V2, ipHash: "ip-2" });
    expect(store.history).toHaveLength(2);
    expect(store.history[0].value).toEqual(SAMPLE_V2);

    // Restore previous version (should bring back V1 and log a 'restore' row)
    const restRes = await handleRestoreRecommended({ store, ipHash: "ip-3" });
    expect(restRes.status).toBe(200);
    const restBody = (await restRes.json()) as { overrides: ValidatedTeamsAdminOverrides };
    expect(restBody.overrides).toEqual(SAMPLE_V1);
    expect(store.history[0].action).toBe("restore");

    const afterRestore = await handleGetRecommended({ store, ipHash: "ip-reader", rateBuckets: buckets });
    const afterBody = (await afterRestore.json()) as { overrides: ValidatedTeamsAdminOverrides; source: string };
    expect(afterBody.source).toBe("db");
    expect(afterBody.overrides).toEqual(SAMPLE_V1);

    // DELETE writes a 'reset' history row
    await handleDeleteRecommended({ store, ipHash: "ip-4" });
    expect(store.history[0].action).toBe("reset");
    expect(store.rows.size).toBe(0);

    // Cap at HISTORY_LIMIT_PER_KEY (20)
    for (let i = 0; i < 25; i++) {
      await handlePutRecommended({ store, data: i % 2 === 0 ? SAMPLE_V1 : SAMPLE_V2, ipHash: `ip-${i}` });
    }
    expect(store.history).toHaveLength(HISTORY_LIMIT_PER_KEY);
  });
});
