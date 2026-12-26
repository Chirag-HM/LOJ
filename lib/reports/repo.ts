import { neon } from "@neondatabase/serverless";
import type { SharedReportDTO, SharedReportKind, SharedReportStats } from "./types";

export interface ReportRow {
  id: string;
  created_at: string;
  author_name: string;
  kind: SharedReportKind;
  title: string;
  body: string;
  stats: SharedReportStats;
  tags: string[];
  device_hash: string;
  flag_count: number;
  hidden: boolean;
  like_count: number;
  liked_by_me: boolean;
  device_blocked?: boolean;
}

export type RateAction = "post" | "like" | "flag" | "admin_fail";

export interface ReportsRepo {
  isDeviceBlocked(deviceHash: string): Promise<boolean>;
  countRateEvents(params: {
    deviceHash: string;
    ipHash: string;
    action: RateAction;
    sinceIso: string;
  }): Promise<{ deviceCount: number; ipCount: number }>;
  recordRateEvent(params: { deviceHash: string; ipHash: string; action: RateAction; nowIso?: string }): Promise<void>;
  cleanupExpired(params: { rateEventsBeforeIso: string; flagsBeforeIso: string }): Promise<{
    deletedRateEvents: number;
    deletedFlags: number;
  }>;
  listPublicReports(params: {
    limit: number;
    cursorTs?: string;
    cursorId?: string;
    deviceHash: string;
  }): Promise<ReportRow[]>;
  getReportById(id: string): Promise<{ id: string; device_hash: string; hidden: boolean; flag_count: number } | null>;
  insertReport(params: {
    authorName: string;
    kind: SharedReportKind;
    title: string;
    body: string;
    stats: SharedReportStats;
    tags: string[];
    deviceHash: string;
    hidden?: boolean;
  }): Promise<ReportRow>;
  toggleLike(params: { reportId: string; deviceHash: string }): Promise<{ liked: boolean; likeCount: number }>;
  addFlag(params: { reportId: string; deviceHash: string; autoHideAt: number }): Promise<{
    alreadyFlagged: boolean;
    flagCount: number;
    hidden: boolean;
  }>;
  deleteReport(id: string): Promise<boolean>;
  adminListReports(limit: number): Promise<ReportRow[]>;
  adminSetHidden(id: string, hidden: boolean): Promise<boolean>;
  adminBlockDevice(deviceHash: string, reason: string): Promise<void>;
  adminUnblockDevice(deviceHash: string): Promise<void>;
}

export function rowToDTO(row: ReportRow, viewerDeviceHash: string, includeAdmin = false): SharedReportDTO {
  const dto: SharedReportDTO = {
    id: row.id,
    createdAt: new Date(row.created_at).toISOString(),
    authorName: row.author_name,
    kind: row.kind,
    title: row.title,
    body: row.body,
    stats: row.stats || {},
    tags: Array.isArray(row.tags) ? row.tags : [],
    likeCount: Number(row.like_count) || 0,
    likedByMe: Boolean(row.liked_by_me),
    isMine: Boolean(viewerDeviceHash) && row.device_hash === viewerDeviceHash,
    flagCount: Number(row.flag_count) || 0
  };
  if (includeAdmin) {
    dto.hidden = Boolean(row.hidden);
    dto.deviceHash = row.device_hash;
    dto.deviceBlocked = Boolean(row.device_blocked);
  }
  return dto;
}

export function createNeonRepo(databaseUrl: string): ReportsRepo {
  const sql = neon(databaseUrl);

  return {
    async isDeviceBlocked(deviceHash) {
      const rows = (await sql`
        SELECT 1 FROM blocked_devices WHERE device_hash = ${deviceHash} LIMIT 1
      `) as unknown[];
      return rows.length > 0;
    },

    async countRateEvents({ deviceHash, ipHash, action, sinceIso }) {
      const rows = (await sql`
        SELECT
          COUNT(*) FILTER (WHERE device_hash = ${deviceHash})::int AS device_count,
          COUNT(*) FILTER (WHERE ip_hash = ${ipHash})::int AS ip_count
        FROM rate_events
        WHERE action = ${action}
          AND created_at >= ${sinceIso}::timestamptz
          AND (device_hash = ${deviceHash} OR ip_hash = ${ipHash})
      `) as Array<{ device_count: number; ip_count: number }>;
      return {
        deviceCount: Number(rows[0]?.device_count) || 0,
        ipCount: Number(rows[0]?.ip_count) || 0
      };
    },

    async recordRateEvent({ deviceHash, ipHash, action }) {
      await sql`
        INSERT INTO rate_events (device_hash, ip_hash, action)
        VALUES (${deviceHash}, ${ipHash}, ${action})
      `;
    },

    async cleanupExpired({ rateEventsBeforeIso, flagsBeforeIso }) {
      const deletedRates = (await sql`
        DELETE FROM rate_events
        WHERE created_at < ${rateEventsBeforeIso}::timestamptz
        RETURNING id
      `) as unknown[];
      const deletedFlags = (await sql`
        DELETE FROM flags
        WHERE created_at < ${flagsBeforeIso}::timestamptz
        RETURNING report_id
      `) as unknown[];
      return {
        deletedRateEvents: deletedRates.length,
        deletedFlags: deletedFlags.length
      };
    },

    async listPublicReports({ limit, cursorTs, cursorId, deviceHash }) {
      const rows = cursorTs && cursorId
        ? ((await sql`
            SELECT r.id, r.created_at, r.author_name, r.kind, r.title, r.body,
                   r.stats, r.tags, r.device_hash, r.flag_count, r.hidden,
                   (SELECT COUNT(*)::int FROM reactions rx WHERE rx.report_id = r.id) AS like_count,
                   EXISTS(SELECT 1 FROM reactions rx WHERE rx.report_id = r.id AND rx.device_hash = ${deviceHash}) AS liked_by_me
            FROM reports r
            WHERE r.hidden = false
              AND (r.created_at, r.id) < (${cursorTs}::timestamptz, ${cursorId}::uuid)
            ORDER BY r.created_at DESC, r.id DESC
            LIMIT ${limit}
          `) as ReportRow[])
        : ((await sql`
            SELECT r.id, r.created_at, r.author_name, r.kind, r.title, r.body,
                   r.stats, r.tags, r.device_hash, r.flag_count, r.hidden,
                   (SELECT COUNT(*)::int FROM reactions rx WHERE rx.report_id = r.id) AS like_count,
                   EXISTS(SELECT 1 FROM reactions rx WHERE rx.report_id = r.id AND rx.device_hash = ${deviceHash}) AS liked_by_me
            FROM reports r
            WHERE r.hidden = false
            ORDER BY r.created_at DESC, r.id DESC
            LIMIT ${limit}
          `) as ReportRow[]);
      return rows;
    },

    async getReportById(id) {
      const rows = (await sql`
        SELECT id, device_hash, hidden, flag_count FROM reports WHERE id = ${id}::uuid LIMIT 1
      `) as Array<{ id: string; device_hash: string; hidden: boolean; flag_count: number }>;
      return rows[0] || null;
    },

    async insertReport({ authorName, kind, title, body, stats, tags, deviceHash, hidden = false }) {
      const rows = (await sql`
        INSERT INTO reports (author_name, kind, title, body, stats, tags, device_hash, hidden)
        VALUES (${authorName}, ${kind}, ${title}, ${body}, ${JSON.stringify(stats)}::jsonb, ${tags}::text[], ${deviceHash}, ${hidden})
        RETURNING id, created_at, author_name, kind, title, body, stats, tags, device_hash, flag_count, hidden
      `) as Array<Omit<ReportRow, "like_count" | "liked_by_me">>;
      return { ...rows[0], like_count: 0, liked_by_me: false };
    },

    async toggleLike({ reportId, deviceHash }) {
      const deleted = (await sql`
        DELETE FROM reactions
        WHERE report_id = ${reportId}::uuid AND device_hash = ${deviceHash}
        RETURNING report_id
      `) as unknown[];
      let liked = false;
      if (deleted.length === 0) {
        await sql`
          INSERT INTO reactions (report_id, device_hash)
          VALUES (${reportId}::uuid, ${deviceHash})
          ON CONFLICT (report_id, device_hash) DO NOTHING
        `;
        liked = true;
      }
      const cnt = (await sql`
        SELECT COUNT(*)::int AS cnt FROM reactions WHERE report_id = ${reportId}::uuid
      `) as Array<{ cnt: number }>;
      return { liked, likeCount: Number(cnt[0]?.cnt) || 0 };
    },

    async addFlag({ reportId, deviceHash, autoHideAt }) {
      const inserted = (await sql`
        INSERT INTO flags (report_id, device_hash)
        VALUES (${reportId}::uuid, ${deviceHash})
        ON CONFLICT (report_id, device_hash) DO NOTHING
        RETURNING report_id
      `) as unknown[];
      const alreadyFlagged = inserted.length === 0;
      const updated = (await sql`
        UPDATE reports r
        SET flag_count = (SELECT COUNT(*)::int FROM flags f WHERE f.report_id = r.id),
            hidden = CASE
              WHEN (SELECT COUNT(*)::int FROM flags f WHERE f.report_id = r.id) >= ${autoHideAt} THEN true
              ELSE r.hidden
            END
        WHERE r.id = ${reportId}::uuid
        RETURNING flag_count, hidden
      `) as Array<{ flag_count: number; hidden: boolean }>;
      return {
        alreadyFlagged,
        flagCount: Number(updated[0]?.flag_count) || 0,
        hidden: Boolean(updated[0]?.hidden)
      };
    },

    async deleteReport(id) {
      const rows = (await sql`
        DELETE FROM reports WHERE id = ${id}::uuid RETURNING id
      `) as unknown[];
      return rows.length > 0;
    },

    async adminListReports(limit) {
      return (await sql`
        SELECT r.id, r.created_at, r.author_name, r.kind, r.title, r.body,
               r.stats, r.tags, r.device_hash, r.flag_count, r.hidden,
               (SELECT COUNT(*)::int FROM reactions rx WHERE rx.report_id = r.id) AS like_count,
               false AS liked_by_me,
               EXISTS(SELECT 1 FROM blocked_devices b WHERE b.device_hash = r.device_hash) AS device_blocked
        FROM reports r
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT ${limit}
      `) as ReportRow[];
    },

    async adminSetHidden(id, hidden) {
      const rows = (await sql`
        UPDATE reports SET hidden = ${hidden} WHERE id = ${id}::uuid RETURNING id
      `) as unknown[];
      return rows.length > 0;
    },

    async adminBlockDevice(deviceHash, reason) {
      await sql`
        INSERT INTO blocked_devices (device_hash, reason)
        VALUES (${deviceHash}, ${reason})
        ON CONFLICT (device_hash) DO UPDATE SET reason = EXCLUDED.reason
      `;
    },

    async adminUnblockDevice(deviceHash) {
      await sql`
        DELETE FROM blocked_devices WHERE device_hash = ${deviceHash}
      `;
    }
  };
}
