import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import {
  MAX_PLANNER_BODY_BYTES,
  PLANNER_CONFIG_KEY,
  plannerConfigSchema,
  type PlannerConfig,
  type PlannerHistoryEntry
} from "@/lib/calculators/config-schema";
import { requireSameOrigin } from "@/lib/reports/http";
import { extractClientIp, hashIpAddress } from "@/lib/reports/security";
import {
  checkGetRateLimit,
  checkTeamsAdminAuth,
  GET_CACHE_CONTROL,
  HISTORY_LIMIT_PER_KEY,
  isMissingTableError,
  MUTATION_CACHE_CONTROL
} from "@/lib/teams/recommended";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const postActionSchema = z
  .object({
    action: z.enum(["verify", "history", "restore"]).default("verify"),
    historyId: z.number().int().positive().optional()
  })
  .strict();

function getIpHash(req: Request): string {
  const salt = process.env.IP_SALT || "admin-fallback-salt";
  return hashIpAddress(extractClientIp(req), salt);
}

function jsonResp(body: unknown, status: number, cacheControl: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff"
    }
  });
}

async function readBoundedJson(
  req: Request,
  maxBytes: number
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const ct = req.headers.get("content-type") || "";
  if (!ct.toLowerCase().includes("application/json")) {
    return { ok: false, status: 415, error: "Content-Type must be application/json." };
  }
  const lenHeader = req.headers.get("content-length");
  if (lenHeader && Number(lenHeader) > maxBytes) {
    return { ok: false, status: 413, error: "Payload too large." };
  }
  const text = await req.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    return { ok: false, status: 413, error: "Payload too large." };
  }
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON body." };
  }
}

async function listPlannerHistory(url: string): Promise<PlannerHistoryEntry[]> {
  const sql = neon(url);
  const rows = (await sql`
    SELECT id, action, created_at
    FROM site_config_history
    WHERE key = ${PLANNER_CONFIG_KEY}
    ORDER BY created_at DESC, id DESC
    LIMIT ${HISTORY_LIMIT_PER_KEY}
  `) as Array<{ id: number; action: "publish" | "reset" | "restore"; created_at: string }>;
  return rows.map((r) => ({ id: Number(r.id), action: r.action, createdAt: r.created_at }));
}

async function recordPlannerHistory(
  url: string,
  value: PlannerConfig,
  action: "publish" | "reset" | "restore",
  ipHash: string
): Promise<void> {
  const sql = neon(url);
  await sql`
    INSERT INTO site_config_history (key, value, action, ip_hash)
    VALUES (${PLANNER_CONFIG_KEY}, ${JSON.stringify(value)}::jsonb, ${action}, ${ipHash})
  `;
  await sql`
    DELETE FROM site_config_history
    WHERE key = ${PLANNER_CONFIG_KEY}
      AND id NOT IN (
        SELECT id FROM site_config_history
        WHERE key = ${PLANNER_CONFIG_KEY}
        ORDER BY created_at DESC, id DESC
        LIMIT ${HISTORY_LIMIT_PER_KEY}
      )
  `;
}

/** Public cached read (s-maxage=30, stale-while-revalidate=60), rate-limited 60/min/ip_hash. */
export async function GET(req: Request) {
  if (!checkGetRateLimit(getIpHash(req))) {
    return jsonResp(
      { error: "Too many requests. Please wait a minute and try again." },
      429,
      MUTATION_CACHE_CONTROL
    );
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    return jsonResp({ config: {}, source: "default", configured: false }, 200, GET_CACHE_CONTROL);
  }
  try {
    const sql = neon(url);
    const rows = (await sql`
      SELECT value, updated_at FROM site_config WHERE key = ${PLANNER_CONFIG_KEY} LIMIT 1
    `) as Array<{ value: unknown; updated_at: string }>;
    if (!rows[0]) {
      return jsonResp({ config: {}, source: "default", configured: true }, 200, GET_CACHE_CONTROL);
    }
    const parsed = plannerConfigSchema.safeParse(rows[0].value);
    return jsonResp(
      {
        config: parsed.success ? parsed.data : {},
        updatedAt: rows[0].updated_at,
        source: parsed.success ? "db" : "default",
        configured: true
      },
      200,
      GET_CACHE_CONTROL
    );
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.error("GET /api/planner/config error:", err instanceof Error ? err.message : "unknown");
    }
    return jsonResp({ config: {}, source: "default", configured: true }, 200, GET_CACHE_CONTROL);
  }
}

/** Admin-only verify / list history / restore previous version (no-store). */
export async function POST(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) return jsonResp({ error: "Cross-origin requests are not allowed." }, 403, MUTATION_CACHE_CONTROL);

  const ipHash = getIpHash(req);
  const auth = await checkTeamsAdminAuth(req.headers.get("authorization"), process.env.ADMIN_SECRET, ipHash);
  if (!auth.ok) return jsonResp({ error: auth.error }, auth.status, MUTATION_CACHE_CONTROL);

  const url = process.env.DATABASE_URL;
  let payload: z.infer<typeof postActionSchema> = { action: "verify" };
  const len = Number(req.headers.get("content-length") || "0");
  if (len > 0) {
    const res = await readBoundedJson(req, MAX_PLANNER_BODY_BYTES);
    if (!res.ok) return jsonResp({ error: res.error }, res.status, MUTATION_CACHE_CONTROL);
    const parsed = postActionSchema.safeParse(res.data);
    if (!parsed.success) return jsonResp({ error: "Invalid action payload." }, 400, MUTATION_CACHE_CONTROL);
    payload = parsed.data;
  }

  if (payload.action === "restore") {
    if (!url) return jsonResp({ error: "Database is not configured." }, 503, MUTATION_CACHE_CONTROL);
    try {
      const sql = neon(url);
      const rows = payload.historyId
        ? ((await sql`
            SELECT id, value FROM site_config_history
            WHERE key = ${PLANNER_CONFIG_KEY} AND id = ${payload.historyId}
            LIMIT 1
          `) as Array<{ id: number; value: unknown }>)
        : ((await sql`
            SELECT id, value FROM site_config_history
            WHERE key = ${PLANNER_CONFIG_KEY}
            ORDER BY created_at DESC, id DESC
            LIMIT 2
          `) as Array<{ id: number; value: unknown }>);
      const target = payload.historyId ? rows[0] : rows[1] ?? rows[0];
      if (!target) {
        return jsonResp({ error: "No previous version found to restore." }, 404, MUTATION_CACHE_CONTROL);
      }
      const parsed = plannerConfigSchema.safeParse(target.value);
      if (!parsed.success) {
        return jsonResp({ error: "Stored snapshot failed validation." }, 500, MUTATION_CACHE_CONTROL);
      }
      if (Object.keys(parsed.data).length === 0) {
        await sql`DELETE FROM site_config WHERE key = ${PLANNER_CONFIG_KEY}`;
      } else {
        await sql`
          INSERT INTO site_config (key, value, updated_at)
          VALUES (${PLANNER_CONFIG_KEY}, ${JSON.stringify(parsed.data)}::jsonb, now())
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
        `;
      }
      await recordPlannerHistory(url, parsed.data, "restore", ipHash);
      const history = await listPlannerHistory(url);
      return jsonResp({ ok: true, config: parsed.data, history }, 200, MUTATION_CACHE_CONTROL);
    } catch (err) {
      console.error("POST /api/planner/config restore error:", err instanceof Error ? err.message : "unknown");
      return jsonResp({ error: "Could not restore previous version." }, 503, MUTATION_CACHE_CONTROL);
    }
  }

  let history: PlannerHistoryEntry[] = [];
  if (url) {
    try {
      history = await listPlannerHistory(url);
    } catch {
      history = [];
    }
  }
  return jsonResp({ ok: true, configured: Boolean(url), history }, 200, MUTATION_CACHE_CONTROL);
}

/** Admin-only publish (saves to Neon Postgres for all players, logs history). */
export async function PUT(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) return jsonResp({ error: "Cross-origin requests are not allowed." }, 403, MUTATION_CACHE_CONTROL);

  const ipHash = getIpHash(req);
  const auth = await checkTeamsAdminAuth(req.headers.get("authorization"), process.env.ADMIN_SECRET, ipHash);
  if (!auth.ok) return jsonResp({ error: auth.error }, auth.status, MUTATION_CACHE_CONTROL);

  const url = process.env.DATABASE_URL;
  if (!url) return jsonResp({ error: "Database is not configured." }, 503, MUTATION_CACHE_CONTROL);

  const bodyRes = await readBoundedJson(req, MAX_PLANNER_BODY_BYTES);
  if (!bodyRes.ok) return jsonResp({ error: bodyRes.error }, bodyRes.status, MUTATION_CACHE_CONTROL);

  const parsed = plannerConfigSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message || "Invalid planner config payload.";
    return jsonResp({ error: first }, 400, MUTATION_CACHE_CONTROL);
  }

  try {
    const sql = neon(url);
    await sql`
      INSERT INTO site_config (key, value, updated_at)
      VALUES (${PLANNER_CONFIG_KEY}, ${JSON.stringify(parsed.data)}::jsonb, now())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
    `;
    await recordPlannerHistory(url, parsed.data, "publish", ipHash);
    const history = await listPlannerHistory(url);
    return jsonResp({ ok: true, config: parsed.data, history }, 200, MUTATION_CACHE_CONTROL);
  } catch (err) {
    console.error("PUT /api/planner/config error:", err instanceof Error ? err.message : "unknown");
    return jsonResp({ error: "Could not save planner config." }, 503, MUTATION_CACHE_CONTROL);
  }
}

/** Admin-only reset (always no-store, logs history). */
export async function DELETE(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) return jsonResp({ error: "Cross-origin requests are not allowed." }, 403, MUTATION_CACHE_CONTROL);

  const ipHash = getIpHash(req);
  const auth = await checkTeamsAdminAuth(req.headers.get("authorization"), process.env.ADMIN_SECRET, ipHash);
  if (!auth.ok) return jsonResp({ error: auth.error }, auth.status, MUTATION_CACHE_CONTROL);

  const url = process.env.DATABASE_URL;
  if (!url) return jsonResp({ error: "Database is not configured." }, 503, MUTATION_CACHE_CONTROL);

  try {
    const sql = neon(url);
    await sql`DELETE FROM site_config WHERE key = ${PLANNER_CONFIG_KEY}`;
    await recordPlannerHistory(url, {}, "reset", ipHash);
    const history = await listPlannerHistory(url);
    return jsonResp({ ok: true, config: {}, history }, 200, MUTATION_CACHE_CONTROL);
  } catch (err) {
    console.error("DELETE /api/planner/config error:", err instanceof Error ? err.message : "unknown");
    return jsonResp({ error: "Could not reset planner config." }, 503, MUTATION_CACHE_CONTROL);
  }
}
