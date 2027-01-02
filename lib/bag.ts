/**
 * Bag Scanner schema & helpers.
 * Storage key: loj-s248-bag-v1 -> { inv: Record<string, number>, snaps: BagSnapshot[] }
 * Every resource name in BAG_GROUPS MUST match the Growth Planner's calculator resource keys verbatim.
 */

export interface BagGroup {
  title: string;
  items: string[];
}

export interface BagSnapshot {
  id: string;
  date: string;
  inv: Record<string, number>;
}

export interface BagStore {
  inv: Record<string, number>;
  snaps: BagSnapshot[];
}

export interface PlanItem {
  title: string;
  items: [string, number][];
}

export const BAG_GROUPS: BagGroup[] = [
  { title: "Cores & FC Lab", items: ["Forticlad Cores", "Advanced Cores", "Hyperalloy"] },
  { title: "Heroes & VIP", items: ["Hero Shards", "Diamonds", "VIP Points"] },
  {
    title: "Satellites & Equipment",
    items: ["Data Disks", "Planet Coins", "Gears", "Magnets", "Bolts", "Potential Coils"]
  },
  {
    title: "Collection, Tomes & Armor",
    items: [
      "Common coins",
      "Rare coins",
      "Precious coins",
      "Legendary coins",
      "Seal of Wisdom",
      "Seal of Knowledge",
      "Lightning Card",
      "Blue Battery",
      "Green Battery"
    ]
  },
  { title: "Base Resources", items: ["Food", "Wood", "Steel", "Gasoline", "Gold Card", "Stamina"] }
];

export const ALL_BAG_KEYS: string[] = BAG_GROUPS.flatMap((g) => g.items);

export function parseAmt(s: string | number | undefined | null): number {
  const m = String(s ?? "")
    .trim()
    .replace(/,/g, "")
    .match(/^(\d*\.?\d+)\s*([kmb])?$/i);
  if (!m) return 0;
  const mult: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };
  const suffix = (m[2] || "").toLowerCase();
  return parseFloat(m[1]) * (mult[suffix] || 1);
}

export const fmtN = (n: number): string => Math.round(n || 0).toLocaleString("en-US");

export const fmtC = (n: number): string => {
  const a = Math.abs(n || 0);
  const t = (x: number, d: number) => String(+x.toFixed(d));
  return a >= 1e9
    ? `${t(n / 1e9, 2)}B`
    : a >= 1e6
      ? `${t(n / 1e6, 2)}M`
      : a >= 1e3
        ? `${t(n / 1e3, 1)}K`
        : String(Math.round(n || 0));
};

export function extractBagMatches(text: string): Record<string, number> {
  const found: Record<string, number> = {};
  for (const key of ALL_BAG_KEYS) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const pat = new RegExp(`${escaped}[^0-9]{0,16}([0-9][0-9.,]*[ \\t]*[kmbKMB]?)(?![a-zA-Z])`, "i");
    const m = text.match(pat);
    if (m) {
      const val = parseAmt(m[1]);
      if (val > 0) found[key] = val;
    }
  }
  return found;
}

/**
 * Downscale a screenshot in browser memory before OCR so recognition runs faster
 * and uses less memory on phones. The original image never leaves the device.
 */
export async function shrinkImageForOcr(file: File, maxDim = 1600): Promise<Blob> {
  if (typeof document === "undefined") return file;
  const bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image"));
    };
    img.src = url;
  });

  const w = bitmap.naturalWidth || bitmap.width;
  const h = bitmap.naturalHeight || bitmap.height;
  if (!w || !h) return file;

  const scale = Math.min(1, maxDim / Math.max(w, h));
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);

  return new Promise<Blob>((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve(blob || file);
      },
      "image/png",
      0.92
    );
  });
}

export function normalizeImportedBag(
  raw: unknown,
  current: BagStore
): BagStore | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const nextInv: Record<string, number> = { ...current.inv };
  if (obj.inv && typeof obj.inv === "object" && !Array.isArray(obj.inv)) {
    for (const [k, v] of Object.entries(obj.inv as Record<string, unknown>)) {
      if (ALL_BAG_KEYS.includes(k)) {
        const parsed = typeof v === "number" ? Math.max(0, v) : parseAmt(String(v ?? ""));
        nextInv[k] = Number.isFinite(parsed) ? parsed : 0;
      }
    }
  }
  const nextSnaps = Array.isArray(obj.snaps)
    ? ([...(obj.snaps as BagSnapshot[]), ...current.snaps] as BagSnapshot[])
    : current.snaps;
  return { inv: nextInv, snaps: nextSnaps };
}
