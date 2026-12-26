import { z } from "zod";

export const ALLOWED_TAGS = [
  "S248",
  "SvS",
  "Rally",
  "Defense",
  "Battle",
  "Scout",
  "Alliance",
  "Fortress",
  "Sandsea",
  "CrystalClash",
  "F2P",
  "T11",
  "Gorilla",
  "Cage",
  "Event"
] as const;

export const ALLOWED_KINDS = ["win", "loss", "alliance"] as const;

// Control characters (except tab/newline where allowed) & HTML tags
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HTML_TAG_RE = /<[^>]*>/g;
const HTML_ANGLE_RE = /[<>]/;
const URL_OR_INVITE_RE =
  /(?:https?:\/\/|www\.|discord\.gg\/|discord(?:app)?\.com\/invite\/|t\.me\/|bit\.ly\/|tinyurl\.com\/|\b[a-z0-9-]+\.(?:com|net|org|io|gg|dev|me|xyz|ru|co|app|info)\b)/i;

export function stripControlAndHtml(s: string): string {
  return s.replace(CONTROL_CHARS_RE, "").replace(HTML_TAG_RE, "").trim();
}

export function containsHtml(s: string): boolean {
  return HTML_ANGLE_RE.test(s);
}

export function containsUrlOrInvite(s: string): boolean {
  return URL_OR_INVITE_RE.test(s);
}

function safeTextField(minLen: number, maxLen: number, label: string) {
  return z
    .string()
    .refine((v) => !containsHtml(v), { message: `${label} cannot contain HTML tags or angle brackets.` })
    .transform((v) => v.replace(CONTROL_CHARS_RE, "").trim())
    .refine((v) => v.length >= minLen, {
      message: minLen > 0 ? `${label} must be at least ${minLen} character(s).` : `${label} is invalid.`
    })
    .refine((v) => v.length <= maxLen, { message: `${label} must be ${maxLen} characters or fewer.` })
    .refine((v) => !containsUrlOrInvite(v), {
      message: `${label} cannot contain links or Discord invites.`
    });
}

export const statsSchema = z
  .object({
    kills: z.number().finite().min(0).max(1e12).optional(),
    losses: z.number().finite().min(0).max(1e12).optional(),
    power: z.number().finite().min(0).max(1e12).optional(),
    kd: z.number().finite().min(0).max(1e6).optional()
  })
  .strict();

export const createReportSchema = z
  .object({
    authorName: safeTextField(1, 24, "Author name"),
    kind: z.enum(ALLOWED_KINDS),
    title: safeTextField(1, 120, "Title"),
    body: safeTextField(0, 800, "Body").default(""),
    stats: statsSchema.default({}),
    tags: z.array(z.enum(ALLOWED_TAGS)).max(6).default([])
  })
  .strict();

export type CreateReportInput = z.infer<typeof createReportSchema>;

export const uuidSchema = z.string().uuid("Invalid report ID.");

export const cursorSchema = z
  .string()
  .max(200)
  .refine(
    (c) => {
      const [ts, id] = c.split("|");
      if (!ts || !id) return false;
      if (Number.isNaN(Date.parse(ts))) return false;
      return uuidSchema.safeParse(id).success;
    },
    { message: "Invalid pagination cursor." }
  );

export const adminPatchSchema = z
  .object({
    id: uuidSchema.optional(),
    hidden: z.boolean().optional(),
    blockDeviceHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/, "Invalid device hash.")
      .optional(),
    unblockDeviceHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/, "Invalid device hash.")
      .optional(),
    reason: safeTextField(0, 160, "Reason").optional()
  })
  .strict()
  .refine(
    (v) =>
      (v.id !== undefined && v.hidden !== undefined) ||
      v.blockDeviceHash !== undefined ||
      v.unblockDeviceHash !== undefined,
    { message: "Provide id + hidden, blockDeviceHash, or unblockDeviceHash." }
  );

export type AdminPatchInput = z.infer<typeof adminPatchSchema>;
