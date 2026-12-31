/**
 * Centralized storage keys — kept 100% identical to the original HTML suite
 * so existing players never lose saved data when migrating to Next.js.
 */
export const KEYS = {
  PROFILE: "loj-s248-profile",
  ARCADE_HI: "loj-s248-arcade-hi",
  ARCADE_SEEN: "loj-s248-arcade-seen",
  SETUP_HIDE: "loj-s248-setup-hide",
  OFFICIAL_CAL: "loj-s248-official-cal-v1",
  ADMIN_PIN: "loj-s248-admin-pin",
  OWNED_HEROES: "loj-s248-owned-heroes",
  HEROES_CUSTOM: "loj-s248-heroes-v1",
  TEAMS: "loj-s248-teams-v1",
  TEAMS_ADMIN: "loj-s248-teams-admin-v1",
  FORTICLAD: "loj-s248-fort-v1",
  PLAN: "loj-plan",
  CHECKLIST: "loj-checklist",
  BAG: "loj-s248-bag-v1",
  EVENT_POINTS: "loj-s248-evpts-v1",
  SCORES: "loj-s248-scores-v1",
  GUIDE: "loj-guide-v1",
  REPORTS: "loj-report-analyzer-v1",
  WAR_ROOM: "loj-s248-warroom-v1",
  MAPS: "loj-s248-maps-v1",
  ACADEMY: "loj-s248-academy-v1",
  SERVER_HUB: "loj-s248-serverhub-v1",
  HUB_EXTRAS: "loj-s248-hub-extras-v1",
  STORY_DONE: "loj-s248-story-done",
  // IndexedDB database names
  IDB_REPORT_MEDIA: "loj-reports-media",
  IDB_GUIDE_COVERS: "loj-guide-covers"
} as const;

export function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or private browsing — fail silently
  }
}

export function readString(key: string, fallback = ""): string {
  if (typeof window === "undefined") return fallback;
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeString(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors
  }
}
