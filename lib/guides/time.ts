export type TimeDisplayMode = "utc" | "st" | "local";
export type ClockMode = "st" | "local";

/**
 * Server Time (ST) offset relative to UTC:
 *   00:00 ST = 07:30 AM IST (UTC+05:30) = 02:00 UTC
 *   Therefore ST = UTC - 2 hours (-120 minutes).
 */
export const SERVER_TIME_OFFSET_MINUTES = -120;
export const SERVER_RESET_UTC_HOUR = 2; // 02:00 UTC === 00:00 ST === 07:30 AM IST
export const CLOCK_MODE_KEY = "loj-s248-time-mode";
export const CLOCK_MODE_EVENT = "s248:time-mode";

export interface FormatUtcSlotOptions {
  mode: TimeDisplayMode;
  /** IANA timezone name (e.g. "America/New_York"). Defaults to visitor's runtime timezone. */
  timeZone?: string;
  /** Reference date used so DST offset matches the real calendar date of the event. */
  referenceDate?: Date;
  /** Include short timezone suffix (e.g. "UTC", "ST", "EST", "EDT", "BST", "IST"). */
  showZone?: boolean;
  /** Optional locale override for deterministic tests. */
  locale?: string;
}

/** Shifts a UTC HH:MM string to Server Time (ST = UTC - 2h, so 02:00 UTC = 00:00 ST = 07:30 IST). */
function shiftMinutesToSt(hour: number, minute: number): { hh: string; mm: string } {
  const total = ((hour * 60 + minute + SERVER_TIME_OFFSET_MINUTES) % 1440 + 1440) % 1440;
  return {
    hh: String(Math.floor(total / 60)).padStart(2, "0"),
    mm: String(total % 60).padStart(2, "0")
  };
}

/**
 * Formats a UTC "HH:MM" slot into:
 * - "st":    "HH:MM ST" (00:00 ST = 02:00 UTC = 07:30 AM IST)
 * - "utc":   "HH:MM UTC"
 * - "local": visitor's local time via Intl.DateTimeFormat (DST-aware)
 */
export function formatUtcSlot(utcTime: string, options: FormatUtcSlotOptions): string {
  const match = /^(\d{2}):(\d{2})$/.exec(String(utcTime || "").trim());
  if (!match) return String(utcTime || "");

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return String(utcTime);

  if (options.mode === "utc") {
    return `${match[1]}:${match[2]} UTC`;
  }

  if (options.mode === "st") {
    const st = shiftMinutesToSt(hour, minute);
    return options.showZone === false ? `${st.hh}:${st.mm}` : `${st.hh}:${st.mm} ST`;
  }

  const ref = options.referenceDate ?? new Date();
  const instant = new Date(
    Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate(), hour, minute, 0, 0)
  );

  const fmtOptions: Intl.DateTimeFormatOptions = {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    ...(options.timeZone ? { timeZone: options.timeZone } : {}),
    ...(options.showZone ? { timeZoneName: "short" } : {})
  };

  try {
    const parts = new Intl.DateTimeFormat(options.locale ?? "en-GB", fmtOptions).formatToParts(instant);
    const hh = parts.find((p) => p.type === "hour")?.value ?? match[1];
    const mm = parts.find((p) => p.type === "minute")?.value ?? match[2];
    const fixedHour = hh === "24" ? "00" : hh;
    const tz = options.showZone ? parts.find((p) => p.type === "timeZoneName")?.value : undefined;
    return tz ? `${fixedHour}:${mm} ${tz}` : `${fixedHour}:${mm}`;
  } catch {
    return `${match[1]}:${match[2]} UTC`;
  }
}

/** Formats a live Date instant into "HH:MM:SS" in either Server Time (ST) or visitor's Local Time. */
export function formatLiveClock(
  date: Date,
  mode: ClockMode,
  options?: { timeZone?: string; locale?: string }
): { time: string; zone: string } {
  if (mode === "st") {
    const stMs = date.getTime() + SERVER_TIME_OFFSET_MINUTES * 60_000;
    const st = new Date(stMs);
    const hh = String(st.getUTCHours()).padStart(2, "0");
    const mm = String(st.getUTCMinutes()).padStart(2, "0");
    const ss = String(st.getUTCSeconds()).padStart(2, "0");
    return { time: `${hh}:${mm}:${ss}`, zone: "ST" };
  }

  try {
    const fmt = new Intl.DateTimeFormat(options?.locale ?? "en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      ...(options?.timeZone ? { timeZone: options.timeZone } : {}),
      timeZoneName: "short"
    });
    const parts = fmt.formatToParts(date);
    const rawH = parts.find((p) => p.type === "hour")?.value ?? "00";
    const hh = rawH === "24" ? "00" : rawH;
    const mm = parts.find((p) => p.type === "minute")?.value ?? "00";
    const ss = parts.find((p) => p.type === "second")?.value ?? "00";
    const tz = parts.find((p) => p.type === "timeZoneName")?.value ?? "LOC";
    return { time: `${hh}:${mm}:${ss}`, zone: tz === "GMT+5:30" ? "IST" : tz };
  } catch {
    return {
      time: date.toISOString().slice(11, 19),
      zone: "UTC"
    };
  }
}

/**
 * Returns the "HH:MM:SS" countdown until the next Server Time daily reset
 * (00:00 ST = 02:00 UTC = 07:30 AM IST).
 */
export function getNextServerResetCountdown(date: Date = new Date()): string {
  const nextReset = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    SERVER_RESET_UTC_HOUR,
    0,
    0,
    0
  );
  const target = nextReset > date.getTime() ? nextReset : nextReset + 86_400_000;
  const s = Math.max(0, Math.floor((target - date.getTime()) / 1000));
  const hh = String(Math.floor(s / 3600)).padStart(2, "0");
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

/** Returns a short label showing when daily reset (00:00 ST) happens in the active mode. */
export function getResetTimeLabel(
  mode: ClockMode,
  options?: { timeZone?: string; referenceDate?: Date; locale?: string }
): string {
  if (mode === "st") return "00:00 ST";
  const formatted = formatUtcSlot("02:00", {
    mode: "local",
    timeZone: options?.timeZone,
    referenceDate: options?.referenceDate,
    showZone: true,
    locale: options?.locale
  });
  return formatted.replace("GMT+5:30", "IST");
}

/** Returns the visitor's detected IANA timezone name (e.g., "Asia/Kolkata", "America/New_York"). */
export function getLocalTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Reads the saved global clock mode ("st" | "local"), defaulting to "st". */
export function readClockMode(): ClockMode {
  if (typeof window === "undefined") return "st";
  try {
    return window.localStorage.getItem(CLOCK_MODE_KEY) === "local" ? "local" : "st";
  } catch {
    return "st";
  }
}

/** Saves and broadcasts the global clock mode across all mounted components. */
export function writeClockMode(mode: ClockMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CLOCK_MODE_KEY, mode);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent<ClockMode>(CLOCK_MODE_EVENT, { detail: mode }));
}
