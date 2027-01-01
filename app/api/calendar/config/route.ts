import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import {
  CALENDAR_CONFIG_KEY,
  calendarConfigSchema,
  MAX_CALENDAR_BODY_BYTES,
  type CalendarConfig,
  type CalendarHistoryEntry
} from "@/lib/calendar/config-schema";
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

async function listHistory(url: string): Promise<CalendarHistoryEntry[]> {
  const sql = neon(url);
  const rows = (await sql`
    SELECT id, action, created_at
    FROM site_config_history
    WHERE key = ${CALENDAR_CONFIG_KEY}
    ORDER BY created_at DESC, id DESC
    LIMIT ${HISTORY_LIMIT_PER_KEY}
  `) as Array<{ id: number; action: "publish" | "reset" | "restore"; created_at: string }>;
  return rows.map((r) => ({ id: Number(r.id), action: r.action, createdAt: r.created_at }));
}

async function recordHistory(
  url: string,
  value: CalendarConfig | Record<string, never>,
  action: "publish" | "reset" | "restore",
  ipHash: string
): Promise<void> {
  const sql = neon(url);
  await sql`
    INSERT INTO site_config_history (key, value, action, ip_hash)
    VALUES (${CALENDAR_CONFIG_KEY}, ${JSON.stringify(value)}::jsonb, ${action}, ${ipHash})
  `;
  await sql`
    DELETE FROM site_config_history
    WHERE key = ${CALENDAR_CONFIG_KEY}
      AND id NOT IN (
        SELECT id FROM site_config_history
        WHERE key = ${CALENDAR_CONFIG_KEY}
        ORDER BY created_at DESC, id DESC
        LIMIT ${HISTORY_LIMIT_PER_KEY}
      )
  `;
}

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
    return jsonResp({ calendar: null, source: "default", configured: false }, 200, GET_CACHE_CONTROL);
  }
  try {
    const sql = neon(url);
    const rows = (await sql`
      SELECT value, updated_at FROM site_config WHERE key = ${CALENDAR_CONFIG_KEY} LIMIT 1
    `) as Array<{ value: unknown; updated_at: string }>;
    if (!rows[0]) {
      return jsonResp({ calendar: null, source: "default", configured: true }, 200, GET_CACHE_CONTROL);
    }
    const parsed = calendarConfigSchema.safeParse(rows[0].value);
    return jsonResp(
      {
        calendar: parsed.success ? parsed.data : null,
        updatedAt: rows[0].updated_at,
        source: parsed.success ? "db" : "default",
        configured: true
      },
      200,
      GET_CACHE_CONTROL
    );
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.error("GET /api/calendar/config error:", err instanceof Error ? err.message : "unknown");
    }
    return jsonResp({ calendar: null, source: "default", configured: true }, 200, GET_CACHE_CONTROL);
  }
}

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
    const res = await readBoundedJson(req, MAX_CALENDAR_BODY_BYTES);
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
            WHERE key = ${CALENDAR_CONFIG_KEY} AND id = ${payload.historyId}
            LIMIT 1
          `) as Array<{ id: number; value: unknown }>)
        : ((await sql`
            SELECT id, value FROM site_config_history
            WHERE key = ${CALENDAR_CONFIG_KEY}
            ORDER BY created_at DESC, id DESC
            LIMIT 2
          `) as Array<{ id: number; value: unknown }>);
      const target = payload.historyId ? rows[0] : rows[1] ?? rows[0];
      if (!target) return jsonResp({ error: "No previous calendar version found." }, 404, MUTATION_CACHE_CONTROL);

      const isEmptyReset =
        target.value && typeof target.value === "object" && Object.keys(target.value as object).length === 0;
      if (isEmptyReset) {
        await sql`DELETE FROM site_config WHERE key = ${CALENDAR_CONFIG_KEY}`;
        await recordHistory(url, {}, "restore", ipHash);
        const history = await listHistory(url);
        return jsonResp({ ok: true, calendar: null, history }, 200, MUTATION_CACHE_CONTROL);
      }

      const parsed = calendarConfigSchema.safeParse(target.value);
      if (!parsed.success) return jsonResp({ error: "Stored calendar snapshot invalid." }, 500, MUTATION_CACHE_CONTROL);
      await sql`
        INSERT INTO site_config (key, value, updated_at)
        VALUES (${CALENDAR_CONFIG_KEY}, ${JSON.stringify(parsed.data)}::jsonb, now())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
      `;
      await recordHistory(url, parsed.data, "restore", ipHash);
      const history = await listHistory(url);
      return jsonResp({ ok: true, calendar: parsed.data, history }, 200, MUTATION_CACHE_CONTROL);
    } catch (err) {
      console.error("POST /api/calendar/config restore error:", err instanceof Error ? err.message : "unknown");
      return jsonResp({ error: "Could not restore previous calendar." }, 503, MUTATION_CACHE_CONTROL);
    }
  }

  let history: CalendarHistoryEntry[] = [];
  if (url) {
    try {
      history = await listHistory(url);
    } catch {
      history = [];
    }
  }
  return jsonResp({ ok: true, configured: Boolean(url), history }, 200, MUTATION_CACHE_CONTROL);
}

export async function PUT(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) return jsonResp({ error: "Cross-origin requests are not allowed." }, 403, MUTATION_CACHE_CONTROL);

  const ipHash = getIpHash(req);
  const auth = await checkTeamsAdminAuth(req.headers.get("authorization"), process.env.ADMIN_SECRET, ipHash);
  if (!auth.ok) return jsonResp({ error: auth.error }, auth.status, MUTATION_CACHE_CONTROL);

  const url = process.env.DATABASE_URL;
  if (!url) return jsonResp({ error: "Database is not configured." }, 503, MUTATION_CACHE_CONTROL);

  const bodyRes = await readBoundedJson(req, MAX_CALENDAR_BODY_BYTES);
  if (!bodyRes.ok) return jsonResp({ error: bodyRes.error }, bodyRes.status, MUTATION_CACHE_CONTROL);

  const parsed = calendarConfigSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message || "Invalid calendar payload.";
    return jsonResp({ error: first }, 400, MUTATION_CACHE_CONTROL);
  }

  try {
    const sql = neon(url);
    await sql`
      INSERT INTO site_config (key, value, updated_at)
      VALUES (${CALENDAR_CONFIG_KEY}, ${JSON.stringify(parsed.data)}::jsonb, now())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
    `;
    await recordHistory(url, parsed.data, "publish", ipHash);
    const history = await listHistory(url);
    return jsonResp({ ok: true, calendar: parsed.data, history }, 200, MUTATION_CACHE_CONTROL);
  } catch (err) {
    console.error("PUT /api/calendar/config error:", err instanceof Error ? err.message : "unknown");
    return jsonResp({ error: "Could not publish calendar." }, 503, MUTATION_CACHE_CONTROL);
  }
}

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
    await sql`DELETE FROM site_config WHERE key = ${CALENDAR_CONFIG_KEY}`;
    await recordHistory(url, {}, "reset", ipHash);
    const history = await listHistory(url);
    return jsonResp({ ok: true, calendar: null, history }, 200, MUTATION_CACHE_CONTROL);
  } catch (err) {
    console.error("DELETE /api/calendar/config error:", err instanceof Error ? err.message : "unknown");
    return jsonResp({ error: "Could not reset calendar." }, 503, MUTATION_CACHE_CONTROL);
  }
}
