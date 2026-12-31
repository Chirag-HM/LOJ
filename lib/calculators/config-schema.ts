import { z } from "zod";

export const PLANNER_CONFIG_KEY = "planner_config_v1";
export const MAX_PLANNER_BODY_BYTES = 256 * 1024; // 256 KB (supports embedded 128px WebP icons)

export const PLANNER_DATASET_KEYS = [
  "forticlad",
  "satellites",
  "fc-lab",
  "collection",
  "armor",
  "equipment",
  "hero-equip",
  "hero-star",
  "tome",
  "vip",
  "speedups",
  "checklist"
] as const;

export type PlannerDatasetKey = (typeof PLANNER_DATASET_KEYS)[number];

const safeIconSchema = z
  .string()
  .max(48_000)
  .refine(
    (s) =>
      s === "" ||
      s.startsWith("/assets/") ||
      s.startsWith("/images/") ||
      s.startsWith("data:image/webp;base64,") ||
      s.startsWith("data:image/jpeg;base64,") ||
      s.startsWith("data:image/png;base64,"),
    "Icon must be a local path or uploaded WebP/JPEG/PNG image."
  )
  .nullable()
  .optional();

export const toolOverrideSchema = z
  .object({
    title: z.string().trim().min(1).max(40).optional(),
    tabLabel: z.string().trim().min(1).max(24).optional(),
    desc: z.string().trim().max(120).optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-f]{3,8}$/i)
      .optional(),
    icon: safeIconSchema
  })
  .strict();

export const customLevelSchema = z
  .object({
    id: z.string().trim().min(1).max(48),
    label: z.string().trim().min(1).max(60),
    costs: z
      .array(
        z
          .object({
            resource: z.string().trim().min(1).max(48),
            amount: z.number().finite().min(0).max(1_000_000_000_000)
          })
          .strict()
      )
      .max(12),
    note: z.string().trim().max(240).optional()
  })
  .strict();

export const plannerConfigSchema = z
  .object({
    toolOverrides: z.record(z.string().max(24), toolOverrideSchema).optional(),
    customLevels: z.record(z.string().max(24), z.array(customLevelSchema).max(60)).optional(),
    datasets: z.record(z.string().max(32), z.unknown()).optional()
  })
  .strict();

export type ToolOverride = z.infer<typeof toolOverrideSchema>;
export type CustomPlannerLevel = z.infer<typeof customLevelSchema>;
export type PlannerConfig = z.infer<typeof plannerConfigSchema>;

export interface PlannerHistoryEntry {
  id: number;
  action: "publish" | "reset" | "restore";
  createdAt: string;
}

export function sanitizePlannerConfig(raw: unknown): { valid: boolean; config: PlannerConfig } {
  const parsed = plannerConfigSchema.safeParse(raw);
  if (!parsed.success) return { valid: false, config: {} };
  return { valid: true, config: parsed.data };
}
