import { z } from "zod";

export const RECOMMENDED_CONFIG_KEY = "teams_recommended_v1";

const heroIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .regex(/^[a-z0-9-]+$/i, "Invalid hero ID format.");

const ratioSchema = z
  .object({
    Shield: z.number().int().min(0).max(100),
    Bomber: z.number().int().min(0).max(100),
    Shooter: z.number().int().min(0).max(100)
  })
  .strict();

const modeOverrideSchema = z
  .object({
    rank: z
      .object({
        Shield: z.array(heroIdSchema).max(40),
        Bomber: z.array(heroIdSchema).max(40),
        Shooter: z.array(heroIdSchema).max(40)
      })
      .strict(),
    ratio: ratioSchema,
    cageJoiners: z.array(heroIdSchema).max(20).optional()
  })
  .strict();

export const teamsAdminOverridesSchema = z
  .object({
    gorilla: modeOverrideSchema.optional(),
    cage: modeOverrideSchema.optional(),
    solo: modeOverrideSchema.optional(),
    rally_atk: modeOverrideSchema.optional(),
    rally_def: modeOverrideSchema.optional()
  })
  .strict();

export type ValidatedTeamsAdminOverrides = z.infer<typeof teamsAdminOverridesSchema>;
export type ConfigHistoryAction = "publish" | "reset" | "restore";

export interface PublicHistoryEntry {
  id: number;
  action: ConfigHistoryAction;
  createdAt: string;
  modes: string[];
}

export const adminPostBodySchema = z
  .object({
    action: z.enum(["verify", "history", "restore"]).default("verify"),
    historyId: z.number().int().positive().optional()
  })
  .strict();

/**
 * Strictly validates an API payload and drops any hero IDs not present in `validHeroIds`
 * (from data/heroes.json). Returns `{ valid: false, overrides: {} }` on malformed input
 * so the client always falls back safely to built-in defaults.
 */
export function sanitizeRecommendedOverrides(
  raw: unknown,
  validHeroIds: Set<string>
): { valid: boolean; overrides: ValidatedTeamsAdminOverrides } {
  const parsed = teamsAdminOverridesSchema.safeParse(raw);
  if (!parsed.success) return { valid: false, overrides: {} };

  const filterIds = (ids: string[]): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const id of ids) {
      if (validHeroIds.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  };

  const out: ValidatedTeamsAdminOverrides = {};
  const modes: Array<keyof ValidatedTeamsAdminOverrides> = [
    "gorilla",
    "cage",
    "solo",
    "rally_atk",
    "rally_def"
  ];

  for (const mode of modes) {
    const entry = parsed.data[mode];
    if (!entry) continue;
    out[mode] = {
      rank: {
        Shield: filterIds(entry.rank.Shield),
        Bomber: filterIds(entry.rank.Bomber),
        Shooter: filterIds(entry.rank.Shooter)
      },
      ratio: { ...entry.ratio },
      ...(entry.cageJoiners ? { cageJoiners: filterIds(entry.cageJoiners) } : {})
    };
  }

  return { valid: true, overrides: out };
}
