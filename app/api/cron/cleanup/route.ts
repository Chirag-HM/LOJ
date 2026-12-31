import { jsonResponse } from "@/lib/reports/http";
import { verifyAdminAuthorization } from "@/lib/reports/security";
import { cleanupExpiredService, getDefaultRepo } from "@/lib/reports/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleCleanup(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!verifyAdminAuthorization(req.headers.get("authorization"), cronSecret)) {
    return jsonResponse({ error: "Unauthorized." }, 401);
  }

  const repo = getDefaultRepo();
  if (!repo) {
    return jsonResponse({ error: "Database is not configured." }, 503);
  }

  try {
    const result = await cleanupExpiredService(repo);
    return jsonResponse({ ok: true, ...result }, 200);
  } catch (err) {
    console.error("Cleanup cron error:", err instanceof Error ? err.message : "unknown");
    return jsonResponse({ error: "Cleanup failed." }, 503);
  }
}

export async function GET(req: Request) {
  return handleCleanup(req);
}

export async function POST(req: Request) {
  return handleCleanup(req);
}
