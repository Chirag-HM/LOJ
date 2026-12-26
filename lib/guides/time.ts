export type TimeDisplayMode = "utc" | "local";

export interface FormatUtcSlotOptions {
  mode: TimeDisplayMode;
  /** IANA timezone name (e.g. "America/New_York"). Defaults to visitor's runtime timezone. */
  timeZone?: string;
  /** Reference date used so DST offset matches the real calendar date of the event. */
  referenceDate?: Date;
  /** Include short timezone suffix (e.g. "UTC", "EST", "EDT", "BST"). */
  showZone?: boolean;
  /** Optional locale override for deterministic tests. */
  locale?: string;
}

/**
 * Formats a UTC "HH:MM" slot into either "HH:MM UTC" or the visitor's local time
 * via Intl.DateTimeFormat (properly accounting for daylight saving time on referenceDate).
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

/** Returns the visitor's detected IANA timezone name (e.g., "Asia/Kolkata", "America/New_York"). */
export function getLocalTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}
