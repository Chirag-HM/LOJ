import { jsonResponse, requireSameOrigin } from "@/lib/reports/http";
import { extractClientIp, hashIpAddress, readJsonBodyBounded } from "@/lib/reports/security";
import {
  checkTeamsAdminAuth,
  getDefaultConfigStore,
  RECOMMENDED_CONFIG_KEY,
  teamsAdminOverridesSchema
} from "@/lib/teams/recommended";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getIpHash(req: Request): string {
  const salt = process.env.IP_SALT || "admin-fallback-salt";
  return hashIpAddress(extractClientIp(req), salt);
}

/** Public read: every player's device loads the admin-curated recommended teams. */
export async function GET() {
  const store = getDefaultConfigStore();
  if (!store) {
    return new Response(
      JSON.stringify({ overrides: {}, updatedAt: null, source: "default", configured: false }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store"
        }
      }
    );
  }
  try {
    const row = await store.get(RECOMMENDED_CONFIG_KEY);
    if (!row) {
      return new Response(
        JSON.stringify({ overrides: {}, updatedAt: null, source: "default", configured: true }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"
          }
        }
      );
    }
    const parsed = teamsAdminOverridesSchema.safeParse(row.value);
    return new Response(
      JSON.stringify({
        overrides: parsed.success ? parsed.data : {},
        updatedAt: row.updated_at,
        source: "db",
        configured: true
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store"
        }
      }
    );
  } catch (err) {
    console.error("GET /api/teams/recommended error:", err instanceof Error ? err.message : "unknown");
    return new Response(
      JSON.stringify({ overrides: {}, updatedAt: null, source: "default", configured: true }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store"
        }
      }
    );
  }
}

/** Admin secret check when unlocking the editor on /teams. */
export async function POST(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const auth = await checkTeamsAdminAuth(
    req.headers.get("authorization"),
    process.env.ADMIN_SECRET,
    getIpHash(req)
  );
  if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

  return jsonResponse({ ok: true, configured: Boolean(getDefaultConfigStore()) }, 200);
}

/** Admin-only publish: saves recommended teams to Neon Postgres so ALL players see the update. */
export async function PUT(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const auth = await checkTeamsAdminAuth(
    req.headers.get("authorization"),
    process.env.ADMIN_SECRET,
    getIpHash(req)
  );
  if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

  const store = getDefaultConfigStore();
  if (!store) {
    return jsonResponse(
      { error: "Database is not configured. Add DATABASE_URL and run npm run db:migrate." },
      503
    );
  }

  const bodyRes = await readJsonBodyBounded(req);
  if (!bodyRes.ok) return jsonResponse({ error: bodyRes.error }, bodyRes.status);

  const parsed = teamsAdminOverridesSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message || "Invalid recommended teams payload.";
    return jsonResponse({ error: first }, 400);
  }

  try {
    const row = await store.set(RECOMMENDED_CONFIG_KEY, parsed.data);
    return jsonResponse(
      { ok: true, overrides: parsed.data, updatedAt: row.updated_at },
      200
    );
  } catch (err) {
    console.error("PUT /api/teams/recommended error:", err instanceof Error ? err.message : "unknown");
    return jsonResponse({ error: "Could not save recommended teams." }, 503);
  }
}

/** Admin-only reset: clears shared recommended teams override back to built-in defaults. */
export async function DELETE(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const auth = await checkTeamsAdminAuth(
    req.headers.get("authorization"),
    process.env.ADMIN_SECRET,
    getIpHash(req)
  );
  if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

  const store = getDefaultConfigStore();
  if (!store) {
    return jsonResponse({ error: "Database is not configured." }, 503);
  }

  try {
    await store.remove(RECOMMENDED_CONFIG_KEY);
    return jsonResponse({ ok: true, overrides: {} }, 200);
  } catch (err) {
    console.error("DELETE /api/teams/recommended error:", err instanceof Error ? err.message : "unknown");
    return jsonResponse({ error: "Could not reset recommended teams." }, 503);
  }
}
