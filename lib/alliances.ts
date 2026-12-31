import alliancesJson from "@/data/alliances.json";

export interface AllianceEvent {
  slug: "cage" | "crystal-clash" | "sandsea" | "turmoil-surge" | string;
  name: string;
  icon: string;
  color: string;
  startUtc: string;
  endUtc: string;
  cadence: string;
  rules: string[];
}

export interface AllianceRecruitingDefault {
  minPow: string;
  tz: string;
  lang: string;
  contact: string;
  pitch: string;
}

export interface ActiveAlliance {
  tag: string;
  slug: string;
  name: string;
  heading: string;
  tagline: string;
  accent: string;
  orbitAngleDeg: number;
  status: "active";
  recruiting: AllianceRecruitingDefault;
  events: AllianceEvent[];
}

export interface MergedAlliance {
  tag: string;
  slug: string;
  name: string;
  status: "merged";
  mention: string;
}

export type AllianceRecord = ActiveAlliance | MergedAlliance;

export interface AlliancesFile {
  timeZone: string;
  alliances: AllianceRecord[];
}

export const ALLIANCES_DATA = alliancesJson as AlliancesFile;

export const ACTIVE_ALLIANCES: ActiveAlliance[] = ALLIANCES_DATA.alliances.filter(
  (a): a is ActiveAlliance => a.status === "active"
);

export const MERGED_ALLIANCES: MergedAlliance[] = ALLIANCES_DATA.alliances.filter(
  (a): a is MergedAlliance => a.status === "merged"
);

export const GBK_MENTION: string =
  MERGED_ALLIANCES.find((a) => a.tag === "GBK")?.mention || "Honorable mention to GBK";

export function getActiveAllianceBySlug(slug: string): ActiveAlliance | undefined {
  const clean = slug.toLowerCase();
  return ACTIVE_ALLIANCES.find((a) => a.slug === clean);
}

/**
 * Validates the shared data/alliances.json file:
 * - active alliances: FAP, SIN, KTM (4 events each with valid UTC times and rules)
 * - merged alliance: GBK (plain mention only, no events/route)
 */
export function validateAlliancesData(raw: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") {
    return { ok: false, errors: ["alliances.json must be an object."] };
  }
  const d = raw as Partial<AlliancesFile>;
  if (d.timeZone !== "UTC") {
    errors.push("timeZone must be UTC.");
  }
  if (!Array.isArray(d.alliances)) {
    return { ok: false, errors: ["alliances must be an array."] };
  }

  const active = d.alliances.filter((a): a is ActiveAlliance => a?.status === "active");
  const merged = d.alliances.filter((a): a is MergedAlliance => a?.status === "merged");

  const expectedActive = ["FAP", "SIN", "KTM"];
  if (active.length !== expectedActive.length) {
    errors.push(`Expected exactly ${expectedActive.length} active alliances (FAP, SIN, KTM).`);
  }

  const expectedEvents = ["cage", "crystal-clash", "sandsea", "turmoil-surge"];
  const hhmmRe = /^([01]\d|2[0-3]):[0-5]\d$/;

  for (const tag of expectedActive) {
    const found = active.find((a) => a.tag === tag);
    if (!found) {
      errors.push(`Missing active alliance ${tag}.`);
      continue;
    }
    if (!Array.isArray(found.events) || found.events.length !== 4) {
      errors.push(`Active alliance ${tag} must have exactly 4 events.`);
      continue;
    }
    for (const slug of expectedEvents) {
      const ev = found.events.find((e) => e.slug === slug);
      if (!ev) {
        errors.push(`Active alliance ${tag} missing event ${slug}.`);
        continue;
      }
      if (!hhmmRe.test(ev.startUtc) || !hhmmRe.test(ev.endUtc)) {
        errors.push(`Active alliance ${tag} event ${slug} has invalid UTC time.`);
      }
      if (!Array.isArray(ev.rules) || ev.rules.length === 0) {
        errors.push(`Active alliance ${tag} event ${slug} must include at least one rule.`);
      }
    }
  }

  const gbk = merged.find((a) => a.tag === "GBK");
  if (!gbk) {
    errors.push("Expected GBK listed with status 'merged'.");
  } else if (!gbk.mention || typeof gbk.mention !== "string") {
    errors.push("Merged alliance GBK must include a plain-text mention.");
  }

  if (active.some((a) => a.tag === "GBK")) {
    errors.push("GBK must be merged, never active.");
  }

  return { ok: errors.length === 0, errors };
}
