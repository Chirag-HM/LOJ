import { describe, expect, it } from "vitest";
import { verifyAdminAuthorization } from "@/lib/reports/security";
import { teamsAdminOverridesSchema } from "@/lib/teams/recommended";

describe("Shared recommended teams validation & auth", () => {
  it("accepts valid recommended mode overrides", () => {
    const payload = {
      gorilla: {
        rank: {
          Shield: ["tyronn", "kane", "otto"],
          Bomber: ["worrell", "alph"],
          Shooter: ["rex", "nolan"]
        },
        ratio: { Shield: 0, Bomber: 20, Shooter: 80 }
      },
      cage: {
        rank: {
          Shield: ["kane"],
          Bomber: ["flameborne"],
          Shooter: ["rex"]
        },
        ratio: { Shield: 10, Bomber: 30, Shooter: 60 },
        cageJoiners: ["drake", "vivian"]
      }
    };
    expect(teamsAdminOverridesSchema.safeParse(payload).success).toBe(true);
  });

  it("rejects unknown keys, invalid hero IDs, and out-of-range ratios", () => {
    expect(
      teamsAdminOverridesSchema.safeParse({ unknown_mode: {} }).success
    ).toBe(false);

    expect(
      teamsAdminOverridesSchema.safeParse({
        solo: {
          rank: { Shield: ["<script>alert(1)</script>"], Bomber: [], Shooter: [] },
          ratio: { Shield: 35, Bomber: 20, Shooter: 45 }
        }
      }).success
    ).toBe(false);

    expect(
      teamsAdminOverridesSchema.safeParse({
        solo: {
          rank: { Shield: ["kane"], Bomber: [], Shooter: [] },
          ratio: { Shield: 120, Bomber: 0, Shooter: 0 }
        }
      }).success
    ).toBe(false);
  });

  it("requires valid ADMIN_SECRET via constant-time bearer auth", () => {
    expect(verifyAdminAuthorization(null, "super-secret-key")).toBe(false);
    expect(verifyAdminAuthorization("Bearer wrong", "super-secret-key")).toBe(false);
    expect(verifyAdminAuthorization("Bearer super-secret-key", "")).toBe(false);
    expect(verifyAdminAuthorization("Bearer super-secret-key", "super-secret-key")).toBe(true);
  });
});
