import { getPublicApiContext, jsonResponse, requireSameOrigin } from "@/lib/reports/http";
import { readJsonBodyBounded } from "@/lib/reports/security";
import { createReportService, listReportsService } from "@/lib/reports/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = getPublicApiContext(req);
  if (!ctx.ok) return ctx.response;

  try {
    const url = new URL(req.url);
    const cursor = url.searchParams.get("cursor");
    const result = await listReportsService(ctx.repo, {
      cursor,
      deviceHash: ctx.deviceHash
    });
    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.status, ctx.setCookieHeader);
    }
    return jsonResponse(result.body, result.status, ctx.setCookieHeader);
  } catch (err) {
    console.error("GET /api/reports error:", err);
    return jsonResponse({ error: "Shared feed unavailable." }, 503, ctx.setCookieHeader);
  }
}

export async function POST(req: Request) {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const ctx = getPublicApiContext(req);
  if (!ctx.ok) return ctx.response;

  const bodyRes = await readJsonBodyBounded(req);
  if (!bodyRes.ok) {
    return jsonResponse({ error: bodyRes.error }, bodyRes.status, ctx.setCookieHeader);
  }

  try {
    const result = await createReportService(ctx.repo, {
      body: bodyRes.data,
      deviceHash: ctx.deviceHash,
      ipHash: ctx.ipHash
    });
    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.status, ctx.setCookieHeader);
    }
    return jsonResponse(result.body, result.status, ctx.setCookieHeader);
  } catch (err) {
    console.error("POST /api/reports error:", err);
    return jsonResponse({ error: "Could not save shared report." }, 503, ctx.setCookieHeader);
  }
}
