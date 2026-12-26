/**
 * Single source of truth for shared Reports rate limits, moderation thresholds,
 * payload bounds, and data retention windows.
 */
export const REPORTS_CONFIG = {
  pageSize: 20,
  autoHideFlags: 3,
  maxJsonBodyBytes: 10 * 1024, // 10 KB

  rateLimits: {
    postPerHourDevice: 5,
    postPerDayDevice: 20,
    postPerHourIp: 30,
    postPerDayIp: 100,

    likePerHourDevice: 60,
    likePerHourIp: 100,

    flagPerDayDevice: 10,
    flagPerDayIp: 50,

    adminFailMax: 5,
    adminFailWindowMinutes: 15
  },

  retention: {
    rateEventsDays: 7,
    flagsDays: 90
  }
} as const;

export function isApprovalRequired(): boolean {
  return String(process.env.REPORTS_REQUIRE_APPROVAL || "").toLowerCase() === "true";
}
