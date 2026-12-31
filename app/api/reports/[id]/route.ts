import { getPublicApiContext, jsonResponse, requireSameOrigin } from "@/lib/reports/http";
import { deleteOwnReportService } from "@/lib/reports/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const ctx = getPublicApiContext(req);
  if (!ctx.ok) return ctx.response;

  try {
    const { id } = await context.params;
    const result = await deleteOwnReportService(ctx.repo, {
      reportId: id,
      deviceHash: ctx.deviceHash
    });
    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.status, ctx.setCookieHeader);
    }
    return jsonResponse(result.body, result.status, ctx.setCookieHeader);
  } catch (err) {
    console.error("DELETE /api/reports/[id] error:", err);
    return jsonResponse({ error: "Could not delete report." }, 503, ctx.setCookieHeader);
  }
}
