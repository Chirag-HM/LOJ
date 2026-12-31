import { requireSameOrigin } from "@/lib/reports/http";
import { extractClientIp, hashIpAddress, readJsonBodyBounded } from "@/lib/reports/security";
import {
  adminPostBodySchema,
  checkTeamsAdminAuth,
  getDefaultConfigStore,
  handleDeleteRecommended,
  handleGetRecommended,
  handlePutRecommended,
  handleRestoreRecommended,
  HISTORY_LIMIT_PER_KEY,
  MUTATION_CACHE_CONTROL,
  RECOMMENDED_CONFIG_KEY,
  toPublicHistory
} from "@/lib/teams/recommended";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getIpHash(req: Request): string {
  const salt = process.env.IP_SALT || "admin-fallback-salt";
  return hashIpAddress(extractClientIp(req), salt);
}

function noStoreJson(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": MUTATION_CACHE_CONTROL,
      "X-Content-Type-Options": "nosniff"
    }
  });
}

/** Public cached read (s-maxage=30, stale-while-revalidate=60), rate-limited 60/min/ip_hash. */
export async function GET(req: Request) {
  return handleGetRecommended({
    store: getDefaultConfigStore(),
    ipHash: getIpHash(req)
  });
}

/** Admin-only verify / list history / restore previous version (always no-store). */
export async function POST(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) {
    return noStoreJson({ error: "Cross-origin requests are not allowed." }, 403);
  }

  const ipHash = getIpHash(req);
  const auth = await checkTeamsAdminAuth(
    req.headers.get("authorization"),
    process.env.ADMIN_SECRET,
    ipHash
  );
  if (!auth.ok) return noStoreJson({ error: auth.error }, auth.status);

  const store = getDefaultConfigStore();

  // Optional JSON body: { action: "verify" | "history" | "restore", historyId?: number }
  let rawAction: { action: "verify" | "history" | "restore"; historyId?: number } = {
    action: "verify"
  };
  const contentLen = Number(req.headers.get("content-length") || "0");
  if (contentLen > 0) {
    const bodyRes = await readJsonBodyBounded(req);
    if (!bodyRes.ok) return noStoreJson({ error: bodyRes.error }, bodyRes.status);
    const parsed = adminPostBodySchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return noStoreJson({ error: "Invalid admin action payload." }, 400);
    }
    rawAction = parsed.data;
  }

  if (rawAction.action === "restore") {
    if (!store) {
      return noStoreJson({ error: "Database is not configured." }, 503);
    }
    try {
      return await handleRestoreRecommended({
        store,
        historyId: rawAction.historyId,
        ipHash
      });
    } catch (err) {
      console.error("POST /api/teams/recommended restore error:", err instanceof Error ? err.message : "unknown");
      return noStoreJson({ error: "Could not restore previous version." }, 503);
    }
  }

  let history: ReturnType<typeof toPublicHistory> = [];
  if (store) {
    try {
      const rows = await store.listHistory(RECOMMENDED_CONFIG_KEY, HISTORY_LIMIT_PER_KEY);
      history = toPublicHistory(rows);
    } catch {
      history = [];
    }
  }

  return noStoreJson(
    { ok: true, configured: Boolean(store), history },
    200
  );
}

/** Admin-only publish (always no-store, records history snapshot). */
export async function PUT(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) {
    return noStoreJson({ error: "Cross-origin requests are not allowed." }, 403);
  }

  const ipHash = getIpHash(req);
  const auth = await checkTeamsAdminAuth(
    req.headers.get("authorization"),
    process.env.ADMIN_SECRET,
    ipHash
  );
  if (!auth.ok) return noStoreJson({ error: auth.error }, auth.status);

  const store = getDefaultConfigStore();
  if (!store) {
    return noStoreJson(
      { error: "Database is not configured. Add DATABASE_URL and run npm run db:migrate." },
      503
    );
  }

  const bodyRes = await readJsonBodyBounded(req);
  if (!bodyRes.ok) return noStoreJson({ error: bodyRes.error }, bodyRes.status);

  try {
    return await handlePutRecommended({
      store,
      data: bodyRes.data,
      ipHash
    });
  } catch (err) {
    console.error("PUT /api/teams/recommended error:", err instanceof Error ? err.message : "unknown");
    return noStoreJson({ error: "Could not save recommended teams." }, 503);
  }
}

/** Admin-only reset to built-in defaults (always no-store, records history snapshot). */
export async function DELETE(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) {
    return noStoreJson({ error: "Cross-origin requests are not allowed." }, 403);
  }

  const ipHash = getIpHash(req);
  const auth = await checkTeamsAdminAuth(
    req.headers.get("authorization"),
    process.env.ADMIN_SECRET,
    ipHash
  );
  if (!auth.ok) return noStoreJson({ error: auth.error }, auth.status);

  const store = getDefaultConfigStore();
  if (!store) {
    return noStoreJson({ error: "Database is not configured." }, 503);
  }

  try {
    return await handleDeleteRecommended({ store, ipHash });
  } catch (err) {
    console.error("DELETE /api/teams/recommended error:", err instanceof Error ? err.message : "unknown");
    return noStoreJson({ error: "Could not reset recommended teams." }, 503);
  }
}
