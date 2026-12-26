import { createNeonRepo, rowToDTO, type ReportsRepo } from "./repo";
import { verifyAdminAuthorization } from "./security";
import type { SharedReportDTO } from "./types";
import {
  adminPatchSchema,
  createReportSchema,
  cursorSchema,
  uuidSchema
} from "./validation";

export const PAGE_SIZE = 20;
export const AUTO_HIDE_FLAGS = 3;

export const RATE_LIMITS = {
  postPerHour: 5,
  postPerDay: 20,
  likePerHour: 60,
  flagPerDay: 10
} as const;

export type ServiceResult<T> =
  | { ok: true; status: number; body: T }
  | { ok: false; status: number; error: string };

let cachedRepo: ReportsRepo | null = null;
export function getDefaultRepo(): ReportsRepo | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!cachedRepo) cachedRepo = createNeonRepo(url);
  return cachedRepo;
}

export async function listReportsService(
  repo: ReportsRepo,
  params: { cursor?: string | null; deviceHash: string }
): Promise<ServiceResult<{ items: SharedReportDTO[]; nextCursor: string | null }>> {
  let cursorTs: string | undefined;
  let cursorId: string | undefined;
  if (params.cursor) {
    const parsed = cursorSchema.safeParse(params.cursor);
    if (!parsed.success) {
      return { ok: false, status: 400, error: "Invalid cursor parameter." };
    }
    const [ts, id] = parsed.data.split("|");
    cursorTs = ts;
    cursorId = id;
  }

  const rows = await repo.listPublicReports({
    limit: PAGE_SIZE + 1,
    cursorTs,
    cursorId,
    deviceHash: params.deviceHash
  });
  const hasMore = rows.length > PAGE_SIZE;
  const page = hasMore ? rows.slice(0, PAGE_SIZE) : rows;
  const last = page[page.length - 1];
  const nextCursor = hasMore && last ? `${new Date(last.created_at).toISOString()}|${last.id}` : null;

  return {
    ok: true,
    status: 200,
    body: {
      items: page.map((r) => rowToDTO(r, params.deviceHash, false)),
      nextCursor
    }
  };
}

export async function createReportService(
  repo: ReportsRepo,
  params: { body: unknown; deviceHash: string; ipHash: string; nowMs?: number }
): Promise<ServiceResult<{ item: SharedReportDTO }>> {
  const parsed = createReportSchema.safeParse(params.body);
  if (!parsed.success) {
    const firstErr = parsed.error.issues[0]?.message || "Invalid report payload.";
    return { ok: false, status: 400, error: firstErr };
  }

  if (await repo.isDeviceBlocked(params.deviceHash)) {
    return { ok: false, status: 403, error: "This browser has been blocked from posting." };
  }

  const nowMs = params.nowMs ?? Date.now();
  const hourAgo = new Date(nowMs - 3600_000).toISOString();
  const dayAgo = new Date(nowMs - 86400_000).toISOString();

  const hr = await repo.countRateEvents({
    deviceHash: params.deviceHash,
    ipHash: params.ipHash,
    action: "post",
    sinceIso: hourAgo
  });
  if (hr.deviceCount >= RATE_LIMITS.postPerHour || hr.ipCount >= RATE_LIMITS.postPerHour) {
    return {
      ok: false,
      status: 429,
      error: `Post limit reached (${RATE_LIMITS.postPerHour} posts per hour). Try again later.`
    };
  }

  const day = await repo.countRateEvents({
    deviceHash: params.deviceHash,
    ipHash: params.ipHash,
    action: "post",
    sinceIso: dayAgo
  });
  if (day.deviceCount >= RATE_LIMITS.postPerDay || day.ipCount >= RATE_LIMITS.postPerDay) {
    return {
      ok: false,
      status: 429,
      error: `Daily post limit reached (${RATE_LIMITS.postPerDay} posts per day). Try again tomorrow.`
    };
  }

  const created = await repo.insertReport({
    ...parsed.data,
    deviceHash: params.deviceHash
  });
  await repo.recordRateEvent({
    deviceHash: params.deviceHash,
    ipHash: params.ipHash,
    action: "post",
    nowIso: new Date(nowMs).toISOString()
  });

  return {
    ok: true,
    status: 201,
    body: { item: rowToDTO(created, params.deviceHash, false) }
  };
}

export async function toggleLikeService(
  repo: ReportsRepo,
  params: { reportId: string; deviceHash: string; ipHash: string; nowMs?: number }
): Promise<ServiceResult<{ liked: boolean; likeCount: number }>> {
  const idCheck = uuidSchema.safeParse(params.reportId);
  if (!idCheck.success) return { ok: false, status: 400, error: "Invalid report ID." };

  const existing = await repo.getReportById(idCheck.data);
  if (!existing || existing.hidden) {
    return { ok: false, status: 404, error: "Report not found." };
  }

  const nowMs = params.nowMs ?? Date.now();
  const hourAgo = new Date(nowMs - 3600_000).toISOString();
  const hr = await repo.countRateEvents({
    deviceHash: params.deviceHash,
    ipHash: params.ipHash,
    action: "like",
    sinceIso: hourAgo
  });
  if (hr.deviceCount >= RATE_LIMITS.likePerHour || hr.ipCount >= RATE_LIMITS.likePerHour) {
    return {
      ok: false,
      status: 429,
      error: `Like limit reached (${RATE_LIMITS.likePerHour} likes per hour). Slow down and try again shortly.`
    };
  }

  const res = await repo.toggleLike({ reportId: idCheck.data, deviceHash: params.deviceHash });
  await repo.recordRateEvent({
    deviceHash: params.deviceHash,
    ipHash: params.ipHash,
    action: "like",
    nowIso: new Date(nowMs).toISOString()
  });
  return { ok: true, status: 200, body: res };
}

export async function flagReportService(
  repo: ReportsRepo,
  params: { reportId: string; deviceHash: string; ipHash: string; nowMs?: number }
): Promise<ServiceResult<{ flagCount: number; hidden: boolean; alreadyFlagged: boolean }>> {
  const idCheck = uuidSchema.safeParse(params.reportId);
  if (!idCheck.success) return { ok: false, status: 400, error: "Invalid report ID." };

  const existing = await repo.getReportById(idCheck.data);
  if (!existing) {
    return { ok: false, status: 404, error: "Report not found." };
  }

  const nowMs = params.nowMs ?? Date.now();
  const dayAgo = new Date(nowMs - 86400_000).toISOString();
  const day = await repo.countRateEvents({
    deviceHash: params.deviceHash,
    ipHash: params.ipHash,
    action: "flag",
    sinceIso: dayAgo
  });
  if (day.deviceCount >= RATE_LIMITS.flagPerDay || day.ipCount >= RATE_LIMITS.flagPerDay) {
    return {
      ok: false,
      status: 429,
      error: `Flag limit reached (${RATE_LIMITS.flagPerDay} flags per day). Try again tomorrow.`
    };
  }

  const res = await repo.addFlag({
    reportId: idCheck.data,
    deviceHash: params.deviceHash,
    autoHideAt: AUTO_HIDE_FLAGS
  });
  if (!res.alreadyFlagged) {
    await repo.recordRateEvent({
      deviceHash: params.deviceHash,
      ipHash: params.ipHash,
      action: "flag",
      nowIso: new Date(nowMs).toISOString()
    });
  }
  return { ok: true, status: 200, body: res };
}

export async function deleteOwnReportService(
  repo: ReportsRepo,
  params: { reportId: string; deviceHash: string }
): Promise<ServiceResult<{ deleted: true }>> {
  const idCheck = uuidSchema.safeParse(params.reportId);
  if (!idCheck.success) return { ok: false, status: 400, error: "Invalid report ID." };

  const existing = await repo.getReportById(idCheck.data);
  if (!existing) {
    return { ok: false, status: 404, error: "Report not found." };
  }
  if (existing.device_hash !== params.deviceHash) {
    return { ok: false, status: 403, error: "You can only delete reports posted from this browser." };
  }
  await repo.deleteReport(idCheck.data);
  return { ok: true, status: 200, body: { deleted: true } };
}

export function checkAdminHeader(authHeader: string | null, adminSecret: string | undefined): boolean {
  return verifyAdminAuthorization(authHeader, adminSecret);
}

export async function adminListReportsService(
  repo: ReportsRepo,
  authHeader: string | null,
  adminSecret: string | undefined
): Promise<ServiceResult<{ items: SharedReportDTO[] }>> {
  if (!checkAdminHeader(authHeader, adminSecret)) {
    return { ok: false, status: 401, error: "Unauthorized." };
  }
  const rows = await repo.adminListReports(100);
  return {
    ok: true,
    status: 200,
    body: { items: rows.map((r) => rowToDTO(r, "", true)) }
  };
}

export async function adminPatchReportService(
  repo: ReportsRepo,
  authHeader: string | null,
  adminSecret: string | undefined,
  body: unknown
): Promise<ServiceResult<{ updated: true }>> {
  if (!checkAdminHeader(authHeader, adminSecret)) {
    return { ok: false, status: 401, error: "Unauthorized." };
  }
  const parsed = adminPatchSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message || "Invalid request." };
  }
  if (parsed.data.id !== undefined && parsed.data.hidden !== undefined) {
    const ok = await repo.adminSetHidden(parsed.data.id, parsed.data.hidden);
    if (!ok) return { ok: false, status: 404, error: "Report not found." };
  }
  if (parsed.data.blockDeviceHash) {
    await repo.adminBlockDevice(parsed.data.blockDeviceHash, parsed.data.reason || "Blocked by admin");
  }
  if (parsed.data.unblockDeviceHash) {
    await repo.adminUnblockDevice(parsed.data.unblockDeviceHash);
  }
  return { ok: true, status: 200, body: { updated: true } };
}

export async function adminDeleteReportService(
  repo: ReportsRepo,
  authHeader: string | null,
  adminSecret: string | undefined,
  reportId: string | null
): Promise<ServiceResult<{ deleted: true }>> {
  if (!checkAdminHeader(authHeader, adminSecret)) {
    return { ok: false, status: 401, error: "Unauthorized." };
  }
  const idCheck = uuidSchema.safeParse(reportId || "");
  if (!idCheck.success) return { ok: false, status: 400, error: "Invalid report ID." };
  const ok = await repo.deleteReport(idCheck.data);
  if (!ok) return { ok: false, status: 404, error: "Report not found." };
  return { ok: true, status: 200, body: { deleted: true } };
}
