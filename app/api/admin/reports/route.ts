import { jsonResponse, requireSameOrigin } from "@/lib/reports/http";
import { extractClientIp, hashIpAddress, readJsonBodyBounded } from "@/lib/reports/security";
import {
  adminDeleteReportService,
  adminListReportsService,
  adminPatchReportService,
  getDefaultRepo
} from "@/lib/reports/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getAdminIpHash(req: Request): string {
  const salt = process.env.IP_SALT || "admin-fallback-salt";
  return hashIpAddress(extractClientIp(req), salt);
}

export async function GET(req: Request) {
  const repo = getDefaultRepo();
  if (!repo) {
    return jsonResponse({ error: "Database is not configured." }, 503);
  }
  try {
    const result = await adminListReportsService(
      repo,
      req.headers.get("authorization"),
      process.env.ADMIN_SECRET,
      getAdminIpHash(req)
    );
    if (!result.ok) return jsonResponse({ error: result.error }, result.status);
    return jsonResponse(result.body, result.status);
  } catch (err) {
    console.error("GET /api/admin/reports error:", err instanceof Error ? err.message : "unknown");
    return jsonResponse({ error: "Admin query failed." }, 503);
  }
}

export async function PATCH(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const repo = getDefaultRepo();
  if (!repo) {
    return jsonResponse({ error: "Database is not configured." }, 503);
  }

  const bodyRes = await readJsonBodyBounded(req);
  if (!bodyRes.ok) {
    return jsonResponse({ error: bodyRes.error }, bodyRes.status);
  }

  try {
    const result = await adminPatchReportService(
      repo,
      req.headers.get("authorization"),
      process.env.ADMIN_SECRET,
      bodyRes.data,
      getAdminIpHash(req)
    );
    if (!result.ok) return jsonResponse({ error: result.error }, result.status);
    return jsonResponse(result.body, result.status);
  } catch (err) {
    console.error("PATCH /api/admin/reports error:", err instanceof Error ? err.message : "unknown");
    return jsonResponse({ error: "Admin update failed." }, 503);
  }
}

export async function DELETE(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const repo = getDefaultRepo();
  if (!repo) {
    return jsonResponse({ error: "Database is not configured." }, 503);
  }

  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    const result = await adminDeleteReportService(
      repo,
      req.headers.get("authorization"),
      process.env.ADMIN_SECRET,
      id,
      getAdminIpHash(req)
    );
    if (!result.ok) return jsonResponse({ error: result.error }, result.status);
    return jsonResponse(result.body, result.status);
  } catch (err) {
    console.error("DELETE /api/admin/reports error:", err instanceof Error ? err.message : "unknown");
    return jsonResponse({ error: "Admin delete failed." }, 503);
  }
}
