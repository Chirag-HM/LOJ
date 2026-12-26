import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import fixture from "./fixtures/reports-legacy.json";
import {
  compareAllianceEvents,
  computeAllianceStats,
  computeBattleKpis,
  computeKdAnalysis,
  computePowerGrowth,
  fmtC,
  fmtPct,
  parseAmt
} from "@/lib/reports/calc";
import type { RateAction, ReportRow, ReportsRepo } from "@/lib/reports/repo";
import {
  checkSameOrigin,
  hashDeviceId,
  hashIpAddress,
  readJsonBodyBounded,
  signSessionCookie,
  verifyAdminAuthorization,
  verifySessionCookie
} from "@/lib/reports/security";
import {
  adminDeleteReportService,
  adminListReportsService,
  adminPatchReportService,
  AUTO_HIDE_FLAGS,
  createReportService,
  deleteOwnReportService,
  flagReportService,
  listReportsService,
  RATE_LIMITS,
  toggleLikeService
} from "@/lib/reports/service";
import { createReportSchema } from "@/lib/reports/validation";
import { REPORTS_COPY } from "@/content/copy";

function createFakeRepo(): ReportsRepo & {
  reports: ReportRow[];
  reactions: Set<string>;
  flags: Set<string>;
  blocked: Set<string>;
  rateEvents: Array<{ deviceHash: string; ipHash: string; action: RateAction; ts: number }>;
} {
  const reports: ReportRow[] = [];
  const reactions = new Set<string>();
  const flags = new Set<string>();
  const blocked = new Set<string>();
  const rateEvents: Array<{ deviceHash: string; ipHash: string; action: RateAction; ts: number }> = [];
  let seq = 0;

  return {
    reports,
    reactions,
    flags,
    blocked,
    rateEvents,
    async isDeviceBlocked(deviceHash) {
      return blocked.has(deviceHash);
    },
    async countRateEvents({ deviceHash, ipHash, action, sinceIso }) {
      const sinceMs = new Date(sinceIso).getTime();
      let deviceCount = 0;
      let ipCount = 0;
      for (const ev of rateEvents) {
        if (ev.action !== action || ev.ts < sinceMs) continue;
        if (ev.deviceHash === deviceHash) deviceCount++;
        if (ev.ipHash === ipHash) ipCount++;
      }
      return { deviceCount, ipCount };
    },
    async recordRateEvent({ deviceHash, ipHash, action, nowIso }) {
      rateEvents.push({
        deviceHash,
        ipHash,
        action,
        ts: nowIso ? new Date(nowIso).getTime() : Date.now()
      });
    },
    async listPublicReports({ limit, cursorTs, cursorId, deviceHash }) {
      const vis = reports
        .filter((r) => !r.hidden)
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime() ||
            b.id.localeCompare(a.id)
        );
      const filtered =
        cursorTs && cursorId
          ? vis.filter((r) => {
              const t = new Date(r.created_at).getTime();
              const ct = new Date(cursorTs).getTime();
              return t < ct || (t === ct && r.id < cursorId);
            })
          : vis;
      return filtered.slice(0, limit).map((r) => ({
        ...r,
        like_count: [...reactions].filter((k) => k.startsWith(`${r.id}|`)).length,
        liked_by_me: reactions.has(`${r.id}|${deviceHash}`)
      }));
    },
    async getReportById(id) {
      const r = reports.find((x) => x.id === id);
      return r ? { id: r.id, device_hash: r.device_hash, hidden: r.hidden, flag_count: r.flag_count } : null;
    },
    async insertReport(p) {
      seq++;
      const row: ReportRow = {
        id: crypto.randomUUID(),
        created_at: new Date(1766000000000 + seq * 1000).toISOString(),
        author_name: p.authorName,
        kind: p.kind,
        title: p.title,
        body: p.body,
        stats: p.stats,
        tags: p.tags,
        device_hash: p.deviceHash,
        flag_count: 0,
        hidden: false,
        like_count: 0,
        liked_by_me: false
      };
      reports.push(row);
      return row;
    },
    async toggleLike({ reportId, deviceHash }) {
      const key = `${reportId}|${deviceHash}`;
      let liked = false;
      if (reactions.has(key)) reactions.delete(key);
      else {
        reactions.add(key);
        liked = true;
      }
      const likeCount = [...reactions].filter((k) => k.startsWith(`${reportId}|`)).length;
      return { liked, likeCount };
    },
    async addFlag({ reportId, deviceHash, autoHideAt }) {
      const r = reports.find((x) => x.id === reportId)!;
      const key = `${reportId}|${deviceHash}`;
      const alreadyFlagged = flags.has(key);
      if (!alreadyFlagged) flags.add(key);
      const count = [...flags].filter((k) => k.startsWith(`${reportId}|`)).length;
      r.flag_count = count;
      if (count >= autoHideAt) r.hidden = true;
      return { alreadyFlagged, flagCount: count, hidden: r.hidden };
    },
    async deleteReport(id) {
      const idx = reports.findIndex((x) => x.id === id);
      if (idx < 0) return false;
      reports.splice(idx, 1);
      return true;
    },
    async adminListReports(limit) {
      return reports.slice(0, limit).map((r) => ({
        ...r,
        like_count: [...reactions].filter((k) => k.startsWith(`${r.id}|`)).length,
        liked_by_me: false,
        device_blocked: blocked.has(r.device_hash)
      }));
    },
    async adminSetHidden(id, hidden) {
      const r = reports.find((x) => x.id === id);
      if (!r) return false;
      r.hidden = hidden;
      return true;
    },
    async adminBlockDevice(deviceHash) {
      blocked.add(deviceHash);
    },
    async adminUnblockDevice(deviceHash) {
      blocked.delete(deviceHash);
    }
  };
}

describe("Reports characterization tests (legacy fixture)", () => {
  it("matches legacy parseAmt and fmtC outputs exactly", () => {
    for (const c of fixture.parseAmtCases) {
      expect(parseAmt(c.input), `parseAmt(${c.input})`).toBe(c.expected);
    }
    for (const c of fixture.fmtCCases) {
      expect(fmtC(c.input), `fmtC(${c.input})`).toBe(c.expected);
    }
  });

  it("matches legacy K/D trade analysis & power gap outputs exactly", () => {
    for (const c of fixture.kdCases) {
      const got = computeKdAnalysis(c.input);
      expect(got.totalCas).toBe(c.expected.totalCas);
      expect(Number(got.killPct.toFixed(4))).toBe(c.expected.killPct);
      expect(got.kdTxt).toBe(c.expected.kdTxt);
      expect(got.verdict).toBe(c.expected.verdict);
      expect(got.pwrGapTxt).toBe(c.expected.pwrGapTxt);
      expect(got.takeaway.startsWith("Upset win!")).toBe(c.expected.upset);
    }
  });

  it("matches legacy Power Tracker growth outputs exactly", () => {
    for (const c of fixture.powerCases) {
      const got = computePowerGrowth(c.rows);
      expect(got.latest, c.name).toBe(c.expected.latest);
      expect(got.gain, c.name).toBe(c.expected.gain);
      expect(got.days, c.name).toBe(c.expected.days);
      expect(Number(got.perDay.toFixed(2)), c.name).toBe(c.expected.perDay);
      expect(fmtPct(got.pct), c.name).toBe(c.expected.pctFormatted);
      expect(got.killsGain, c.name).toBe(c.expected.killsGain);
    }
  });

  it("matches legacy Battle KPIs exactly", () => {
    const got = computeBattleKpis(fixture.battleKpisCase.input);
    expect(got.count).toBe(fixture.battleKpisCase.expected.count);
    expect(got.wins).toBe(fixture.battleKpisCase.expected.wins);
    expect(got.losses).toBe(fixture.battleKpisCase.expected.losses);
    expect(got.myLoss).toBe(fixture.battleKpisCase.expected.myLoss);
    expect(got.enLoss).toBe(fixture.battleKpisCase.expected.enLoss);
    expect(got.myInj).toBe(fixture.battleKpisCase.expected.myInj);
    expect(got.kd).toBe(fixture.battleKpisCase.expected.kd);
    expect(got.winRate).toBe(fixture.battleKpisCase.expected.winRate);
  });

  it("computes alliance stats & deltas accurately", () => {
    const evA = {
      target: 50000,
      rows: [
        { player: "Alex", score: 80000, kills: 1000, power: 1000000, rank: 1, note: "" },
        { player: "Sam", score: 20000, kills: 0, power: 0, rank: 2, note: "" }
      ]
    };
    const evB = {
      target: 50000,
      rows: [
        { player: "Alex", score: 95000, kills: 1200, power: 1000000, rank: 1, note: "" },
        { player: "Nova", score: 60000, kills: 800, power: 900000, rank: 2, note: "" }
      ]
    };
    const st = computeAllianceStats(evA);
    expect(st.total).toBe(100000);
    expect(st.hit).toBe(1);
    expect(st.median).toBe(50000);
    const diff = compareAllianceEvents(evA, evB);
    expect(diff.find((d) => d.name === "Nova")?.tag).toBe("New");
    expect(diff.find((d) => d.name === "Sam")?.tag).toBe("Missed");
    expect(diff.find((d) => d.name === "Alex")?.diff).toBe(15000);
  });
});

describe("Reports validation (zod)", () => {
  const good = {
    authorName: "WardenAlex",
    kind: "win",
    title: "Fortress Hold vs Rivals",
    body: "Great reinforcement timing saved the wall!",
    stats: { kills: 142500, losses: 51200, power: 64200000, kd: 2.78 },
    tags: ["S248", "Rally", "T11"]
  };

  it("accepts valid input", () => {
    const parsed = createReportSchema.safeParse(good);
    expect(parsed.success).toBe(true);
  });

  it("rejects HTML, URLs, Discord invites, unknown keys, bad tags, and oversized fields", () => {
    expect(createReportSchema.safeParse({ ...good, title: "<script>alert(1)</script>" }).success).toBe(false);
    expect(createReportSchema.safeParse({ ...good, body: "Join https://example.com now" }).success).toBe(false);
    expect(createReportSchema.safeParse({ ...good, body: "discord.gg/myserver" }).success).toBe(false);
    expect(createReportSchema.safeParse({ ...good, authorName: "A".repeat(25) }).success).toBe(false);
    expect(createReportSchema.safeParse({ ...good, body: "x".repeat(801) }).success).toBe(false);
    expect(createReportSchema.safeParse({ ...good, extraField: 1 }).success).toBe(false);
    expect(createReportSchema.safeParse({ ...good, stats: { kills: 1, hacked: 2 } }).success).toBe(false);
    expect(createReportSchema.safeParse({ ...good, stats: { kills: -5 } }).success).toBe(false);
    expect(createReportSchema.safeParse({ ...good, tags: ["NotAllowedTag"] }).success).toBe(false);
  });
});

describe("Reports shared service & security tests (fake DB)", () => {
  const goodBody = {
    authorName: "Tester",
    kind: "win" as const,
    title: "Clean Rally",
    body: "Held the line",
    stats: { kills: 10000, losses: 4000, kd: 2.5 },
    tags: ["S248"] as const
  };
  const devA = "a".repeat(64);
  const devB = "b".repeat(64);
  const devC = "c".repeat(64);
  const ip1 = "1".repeat(64);
  const ip2 = "2".repeat(64);
  const ip3 = "3".repeat(64);
  const adminSecret = "super-secret-admin-key-1234";

  it("enforces post rate limits (5/hour & 20/day per device and ip_hash)", async () => {
    const repo = createFakeRepo();
    const baseMs = Date.parse("2026-12-26T12:00:00Z");

    for (let i = 0; i < RATE_LIMITS.postPerHour; i++) {
      const res = await createReportService(repo, {
        body: goodBody,
        deviceHash: devA,
        ipHash: ip1,
        nowMs: baseMs + i * 1000
      });
      expect(res.ok).toBe(true);
    }
    const overHr = await createReportService(repo, {
      body: goodBody,
      deviceHash: devA,
      ipHash: ip1,
      nowMs: baseMs + 60_000
    });
    expect(overHr.ok).toBe(false);
    if (!overHr.ok) expect(overHr.status).toBe(429);

    // Different device on SAME IP is still blocked by per-IP hourly limit
    const overIpHr = await createReportService(repo, {
      body: goodBody,
      deviceHash: devB,
      ipHash: ip1,
      nowMs: baseMs + 60_000
    });
    expect(overIpHr.ok).toBe(false);
    if (!overIpHr.ok) expect(overIpHr.status).toBe(429);

    // Spread 20 posts over 5 hours -> 21st within 24h returns 429
    const repoDay = createFakeRepo();
    for (let i = 0; i < RATE_LIMITS.postPerDay; i++) {
      const res = await createReportService(repoDay, {
        body: goodBody,
        deviceHash: devA,
        ipHash: ip1,
        nowMs: baseMs + i * 15 * 60_000 // every 15m -> max 4/hr
      });
      expect(res.ok, `post ${i}`).toBe(true);
    }
    const overDay = await createReportService(repoDay, {
      body: goodBody,
      deviceHash: devA,
      ipHash: ip1,
      nowMs: baseMs + 6 * 3600_000
    });
    expect(overDay.ok).toBe(false);
    if (!overDay.ok) expect(overDay.status).toBe(429);
  });

  it("toggles likes and enforces 60 likes/hour rate limit", async () => {
    const repo = createFakeRepo();
    const created = await createReportService(repo, { body: goodBody, deviceHash: devA, ipHash: ip1 });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const id = created.body.item.id;

    const l1 = await toggleLikeService(repo, { reportId: id, deviceHash: devB, ipHash: ip2 });
    expect(l1.ok && l1.body.liked && l1.body.likeCount === 1).toBe(true);

    const l2 = await toggleLikeService(repo, { reportId: id, deviceHash: devB, ipHash: ip2 });
    expect(l2.ok && !l2.body.liked && l2.body.likeCount === 0).toBe(true);

    const repoRate = createFakeRepo();
    const cr = await createReportService(repoRate, { body: goodBody, deviceHash: devA, ipHash: ip1 });
    if (!cr.ok) return;
    const baseMs = Date.parse("2026-12-26T12:00:00Z");
    for (let i = 0; i < RATE_LIMITS.likePerHour; i++) {
      const r = await toggleLikeService(repoRate, {
        reportId: cr.body.item.id,
        deviceHash: devB,
        ipHash: ip2,
        nowMs: baseMs + i * 10
      });
      expect(r.ok).toBe(true);
    }
    const overLike = await toggleLikeService(repoRate, {
      reportId: cr.body.item.id,
      deviceHash: devB,
      ipHash: ip2,
      nowMs: baseMs + 10_000
    });
    expect(overLike.ok).toBe(false);
    if (!overLike.ok) expect(overLike.status).toBe(429);
  });

  it("auto-hides reports at 3 flags from distinct devices and ignores duplicate device flags", async () => {
    const repo = createFakeRepo();
    const cr = await createReportService(repo, { body: goodBody, deviceHash: devA, ipHash: ip1 });
    if (!cr.ok) return;
    const id = cr.body.item.id;

    await flagReportService(repo, { reportId: id, deviceHash: devA, ipHash: ip1 });
    // Same device flagging again does NOT increment
    const dup = await flagReportService(repo, { reportId: id, deviceHash: devA, ipHash: ip1 });
    expect(dup.ok && dup.body.flagCount === 1 && !dup.body.hidden).toBe(true);

    const f2 = await flagReportService(repo, { reportId: id, deviceHash: devB, ipHash: ip2 });
    expect(f2.ok && f2.body.flagCount === 2 && !f2.body.hidden).toBe(true);

    const f3 = await flagReportService(repo, { reportId: id, deviceHash: devC, ipHash: ip3 });
    expect(f3.ok && f3.body.flagCount === AUTO_HIDE_FLAGS && f3.body.hidden).toBe(true);

    // Hidden report disappears from public list
    const list = await listReportsService(repo, { deviceHash: devA });
    expect(list.ok && list.body.items.length === 0).toBe(true);
  });

  it("enforces author-only delete", async () => {
    const repo = createFakeRepo();
    const cr = await createReportService(repo, { body: goodBody, deviceHash: devA, ipHash: ip1 });
    if (!cr.ok) return;
    const id = cr.body.item.id;

    const wrong = await deleteOwnReportService(repo, { reportId: id, deviceHash: devB });
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.status).toBe(403);

    const right = await deleteOwnReportService(repo, { reportId: id, deviceHash: devA });
    expect(right.ok).toBe(true);
  });

  it("enforces admin auth (missing, wrong, right) and block/unhide/delete actions", async () => {
    const repo = createFakeRepo();
    const cr = await createReportService(repo, { body: goodBody, deviceHash: devA, ipHash: ip1 });
    if (!cr.ok) return;
    const id = cr.body.item.id;

    expect((await adminListReportsService(repo, null, adminSecret)).status).toBe(401);
    expect((await adminListReportsService(repo, "Bearer wrong-secret", adminSecret)).status).toBe(401);
    expect(verifyAdminAuthorization(`Bearer ${adminSecret}`, adminSecret)).toBe(true);

    const listOk = await adminListReportsService(repo, `Bearer ${adminSecret}`, adminSecret);
    expect(listOk.ok && listOk.body.items.length === 1).toBe(true);

    const hide = await adminPatchReportService(repo, `Bearer ${adminSecret}`, adminSecret, {
      id,
      hidden: true,
      blockDeviceHash: devA,
      reason: "spam"
    });
    expect(hide.ok).toBe(true);

    // Blocked device cannot post
    const blockedPost = await createReportService(repo, { body: goodBody, deviceHash: devA, ipHash: ip1 });
    expect(blockedPost.ok).toBe(false);
    if (!blockedPost.ok) expect(blockedPost.status).toBe(403);

    // Unhide works
    const unhide = await adminPatchReportService(repo, `Bearer ${adminSecret}`, adminSecret, {
      id,
      hidden: false,
      unblockDeviceHash: devA
    });
    expect(unhide.ok).toBe(true);

    // Delete works
    const del = await adminDeleteReportService(repo, `Bearer ${adminSecret}`, adminSecret, id);
    expect(del.ok).toBe(true);
  });

  it("signs/verifies cookies, rejects tampering, and hashes device/IP safely", () => {
    const sid = crypto.randomUUID();
    const secret = "test-session-secret-0123456789";
    const signed = signSessionCookie(sid, secret);
    expect(verifySessionCookie(signed, secret)).toBe(sid);

    // Tamper signature or session ID
    const tamperedSig = signed.slice(0, -1) + (signed.endsWith("a") ? "b" : "a");
    expect(verifySessionCookie(tamperedSig, secret)).toBeNull();
    expect(verifySessionCookie(signed, "other-secret")).toBeNull();
    expect(verifySessionCookie("not-a-valid-cookie", secret)).toBeNull();

    const dh = hashDeviceId(sid, secret);
    expect(dh).not.toContain(sid);
    expect(dh).toMatch(/^[a-f0-9]{64}$/);

    const ih = hashIpAddress("203.0.113.10", "my-random-salt");
    expect(ih).not.toContain("203.0.113.10");
    expect(ih).toMatch(/^[a-f0-9]{64}$/);
  });

  it("checks same-origin and 10 KB JSON body bounds", async () => {
    const sameReq = new Request("https://s248.example/api/reports", {
      method: "POST",
      headers: { host: "s248.example", origin: "https://s248.example" }
    });
    expect(checkSameOrigin(sameReq)).toBe(true);

    const crossReq = new Request("https://s248.example/api/reports", {
      method: "POST",
      headers: { host: "s248.example", origin: "https://evil.example" }
    });
    expect(checkSameOrigin(crossReq)).toBe(false);

    const bigReq = new Request("https://s248.example/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: "x".repeat(11_000) })
    });
    const bigRes = await readJsonBodyBounded(bigReq);
    expect(bigRes.ok).toBe(false);
    if (!bigRes.ok) expect(bigRes.status).toBe(413);

    const textReq = new Request("https://s248.example/api/reports", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "hello"
    });
    const textRes = await readJsonBodyBounded(textReq);
    expect(textRes.ok).toBe(false);
    if (!textRes.ok) expect(textRes.status).toBe(415);
  });

  it("includes required post privacy notice and avoids HTML injection in components", () => {
    expect(REPORTS_COPY.banners.postPrivacyNotice).toBe(
      "Only enter in-game names and battle numbers. No real names, contact details or screenshots with personal info."
    );
    expect(REPORTS_COPY.banners.sharedUnavailable).toBe(
      "Shared feed unavailable, showing this browser's reports"
    );
    for (const rel of ["lib/reports/validation.ts", "lib/reports/security.ts"]) {
      const src = fs.readFileSync(path.resolve(rel), "utf8");
      expect(src).not.toContain("dangerouslySetInnerHTML");
    }
  });
});
