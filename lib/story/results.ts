import type { ServerResultEntry, ServerResultsFile } from "./types";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateServerResults(raw: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") {
    return { ok: false, errors: ["Server results must be an object."] };
  }
  const obj = raw as Partial<ServerResultsFile>;
  if (!Array.isArray(obj.results) || obj.results.length === 0) {
    errors.push("results must be a non-empty array.");
    return { ok: false, errors };
  }

  obj.results.forEach((item, idx) => {
    const r = item as Partial<ServerResultEntry>;
    if (!r || typeof r !== "object") {
      errors.push(`results[${idx}] must be an object.`);
      return;
    }
    if (typeof r.winner !== "string" || !/^\d{1,5}$/.test(r.winner)) {
      errors.push(`results[${idx}].winner must be a numeric server string.`);
    }
    if (typeof r.opponentServer !== "string" || !/^\d{1,5}$/.test(r.opponentServer)) {
      errors.push(`results[${idx}].opponentServer must be a numeric server string.`);
    }
    if (r.type !== "war" && r.type !== "prep") {
      errors.push(`results[${idx}].type must be "war" or "prep".`);
    }
    if (typeof r.date !== "string" || !ISO_DATE_RE.test(r.date)) {
      errors.push(`results[${idx}].date must use YYYY-MM-DD format.`);
    }
  });

  return { ok: errors.length === 0, errors };
}
