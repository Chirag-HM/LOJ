/**
 * Bag Scanner OCR helpers:
 * - In-game label aliases for all known Lands of Jail inventory names
 * - Grid cell detector & count-region preprocessor (pure RGBA functions for tests)
 * - Digit/suffix parser with ambiguous OCR cleanup
 * - Normalized cross-correlation (NCC) icon matching
 * - Confidence threshold & sanity checks
 *
 * Keeps ALL_BAG_KEYS and loj-s248-bag-v1 shape 100% unchanged.
 */
import { ALL_BAG_KEYS, parseAmt } from "@/lib/bag";

export const LOW_CONF_THRESHOLD = 85;

/** Resources displayed as multiple denomination tiles in the bag grid (must be summed). */
export const BAG_MULTI_PACK_KEYS = new Set<string>([
  "Diamonds",
  "VIP Points",
  "Food",
  "Wood",
  "Steel",
  "Gasoline",
  "Gold Card",
  "Bolts",
  "Stamina"
]);

export const CAPPED_COUNT_WARNING = "Capped display (999,999+) — actual total is higher.";

export interface BagAliasEntry {
  key: string;
  patterns: RegExp[];
}

/** Exact in-game detail drawer labels mapped to canonical ALL_BAG_KEYS. */
export const BAG_ALIASES: BagAliasEntry[] = [
  { key: "Advanced Cores", patterns: [/advanced\s*forticlad\s*core/i, /advanced\s*core/i] },
  { key: "Forticlad Cores", patterns: [/forticlad\s*cores?/i] },
  { key: "Hyperalloy", patterns: [/hyperalloy/i] },
  { key: "Planet Coins", patterns: [/planet\s*coins?/i] },
  { key: "Green Battery", patterns: [/advanced\s*power\s*module/i, /green\s*battery/i] },
  { key: "Blue Battery", patterns: [/power\s*module/i, /blue\s*battery/i] },
  { key: "Common coins", patterns: [/common\s*trove\s*souvenir\s*coin/i, /common\s*coins?/i] },
  { key: "Rare coins", patterns: [/rare\s*trove\s*souvenir\s*coin/i, /rare\s*coins?/i] },
  { key: "Precious coins", patterns: [/precious\s*trove\s*souvenir\s*coin/i, /precious\s*coins?/i] },
  { key: "Legendary coins", patterns: [/legendary\s*trove\s*souvenir\s*coin/i, /legendary\s*coins?/i] },
  { key: "Seal of Wisdom", patterns: [/seal\s*of\s*wisdom/i] },
  { key: "Seal of Knowledge", patterns: [/seal\s*of\s*knowledge/i] },
  { key: "Lightning Card", patterns: [/lightning\s*card/i] },
  { key: "Data Disks", patterns: [/data\s*disks?/i] },
  { key: "Gears", patterns: [/precision\s*gears?/i, /gears?/i] },
  { key: "Magnets", patterns: [/magnets?/i] },
  { key: "Potential Coils", patterns: [/potential\s*coils?/i] },
  { key: "VIP Points", patterns: [/vip\s*points?/i] },
  { key: "Hero Shards", patterns: [/legendary\s*hero\s*shards?/i, /hero\s*shards?/i] },
  { key: "Bolts", patterns: [/equipment\s*part/i, /bolts?/i] },
  { key: "Diamonds", patterns: [/diamonds?/i] },
  { key: "Gold Card", patterns: [/gold\s*cards?/i] },
  { key: "Stamina", patterns: [/stamina/i] },
  { key: "Gasoline", patterns: [/gasoline/i] },
  { key: "Steel", patterns: [/steel/i] },
  { key: "Wood", patterns: [/wood/i] },
  { key: "Food", patterns: [/food/i] }
];

export interface GridCell {
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  col: number;
}

export interface IconRef {
  key: string;
  mult: number;
  label?: string;
  vec: number[];
}

export interface OcrFieldReading {
  value: number;
  confidence: number;
  source: "drawer" | "grid" | "text";
  warning?: string;
}

export type PreprocessVariant = "white_iso" | "white_soft" | "outlined_white" | "contrast_norm";

/** Winning attempt order validated on ocr-lab val split (100.0% exact-match). */
export const OCR_ATTEMPTS: ReadonlyArray<{ variant: PreprocessVariant; psm: "7" | "8" | "13" }> = [
  { variant: "white_iso", psm: "7" },
  { variant: "white_soft", psm: "7" },
  { variant: "outlined_white", psm: "7" },
  { variant: "outlined_white", psm: "8" },
  { variant: "white_soft", psm: "13" }
];

export interface ParsedCountDetail {
  value: number | null;
  capped: boolean;
}

/** Parses a digit count string, also flagging capped displays such as `999,999+`. */
export function parseCountDetail(raw: string): ParsedCountDetail {
  const base = String(raw ?? "").trim().toUpperCase();
  if (!/\d/.test(base)) return { value: null, capped: false };
  const capped = /\+\s*$/.test(base);

  const cleaned = base
    .replace(/\+/g, "")
    .replace(/[OQ]/g, "0")
    .replace(/[IL|]/g, "1")
    .replace(/\$/g, "5")
    .replace(/[^0-9,KM.B]/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/,+/g, ",");

  const m = cleaned.match(/^(\d[\d,]*)(?:\.(\d+))?([KMB])?$/);
  if (!m) {
    const inner = cleaned.match(/(\d[\d,]*)(?:\.(\d+))?([KMB])?/);
    if (!inner) return { value: null, capped: false };
    const val = parseFloat(inner[1].replace(/,/g, "") + (inner[2] ? `.${inner[2]}` : ""));
    if (!Number.isFinite(val) || val <= 0) return { value: null, capped: false };
    const mult = inner[3] === "K" ? 1e3 : inner[3] === "M" ? 1e6 : inner[3] === "B" ? 1e9 : 1;
    return { value: Math.round(val * mult), capped };
  }
  const val = parseFloat(m[1].replace(/,/g, "") + (m[2] ? `.${m[2]}` : ""));
  if (!Number.isFinite(val) || val <= 0) return { value: null, capped: false };
  const mult = m[3] === "K" ? 1e3 : m[3] === "M" ? 1e6 : m[3] === "B" ? 1e9 : 1;
  return { value: Math.round(val * mult), capped };
}

/** Permissive digit-only OCR parser with thousands separator, K/M/B suffix, and trailing `+`. */
export function parseCountWithSuffix(raw: string): number | null {
  return parseCountDetail(raw).value;
}

/** Keeps only allowed characters for Tesseract's digit-only whitelist. */
export const DIGIT_WHITELIST = "0123456789,KM.";
export const DIGIT_WHITELIST_WITH_PLUS = "0123456789,KM.+";

/** Detects non-inventory game screens whose balance lives in the top-right currency pill. */
export function detectTopPillScreen(text: string): "Data Disks" | "Lightning Card" | null {
  if (!text) return null;
  if (/satellite\s*list/i.test(text)) return "Data Disks";
  if (/power\s*armor\s*hangar/i.test(text)) return "Lightning Card";
  return null;
}

/** Crop rectangle for the top header screen title (left of currency pill). */
export function getTopPillTitleRect(w: number, h: number) {
  return {
    left: Math.max(0, Math.round(w * 0.11)),
    top: Math.max(0, Math.round(h * 0.045)),
    width: Math.max(20, Math.round(w * 0.56)),
    height: Math.max(16, Math.round(h * 0.065))
  };
}

/** Crop rectangle for the top-right currency pill numeric value (stops left of green `+`). */
export function getTopPillValueRect(w: number, h: number) {
  return {
    left: Math.max(0, Math.round(w * 0.72)),
    top: Math.max(0, Math.round(h * 0.056)),
    width: Math.max(20, Math.round(w * 0.19)),
    height: Math.max(16, Math.round(h * 0.038))
  };
}

export function applyDigitWhitelist(raw: string): string {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[^0-9,KM.]/g, "");
}

/** Extracts an item label + yellow `Owned: <digits>` value from the bottom detail drawer. */
export function extractDrawerMatch(
  text: string
): { key: string; value: number; isMultiPack: boolean } | null {
  if (!text) return null;
  const ownedMatch = text.match(/owned\s*[:;]?\s*(\d[\d,]*)/i);
  if (!ownedMatch) return null;
  const value = parseAmt(ownedMatch[1]);
  if (!Number.isFinite(value) || value <= 0) return null;

  for (const entry of BAG_ALIASES) {
    if (entry.patterns.some((p) => p.test(text))) {
      return {
        key: entry.key,
        value: Math.round(value),
        isMultiPack: BAG_MULTI_PACK_KEYS.has(entry.key)
      };
    }
  }
  return null;
}

/** Alias-aware full-text extractor with per-field confidence. */
export function extractBagMatchesWithConfidence(
  text: string,
  baseConfidence = 75
): Record<string, OcrFieldReading> {
  const out: Record<string, OcrFieldReading> = {};
  const drawer = extractDrawerMatch(text);
  if (drawer && !drawer.isMultiPack) {
    out[drawer.key] = {
      value: drawer.value,
      confidence: Math.max(0, Math.min(100, Math.round(baseConfidence))),
      source: "drawer"
    };
  }

  // Also check verbatim canonical keys + aliases followed directly by numbers
  for (const key of ALL_BAG_KEYS) {
    if (key in out) continue;
    // Never let a single-stack drawer (e.g. "1K Diamonds Owned: 18") clobber a multi-pack total
    if (drawer?.isMultiPack && drawer.key === key) continue;
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const pat = new RegExp(`${escaped}[^0-9]{0,16}([0-9][0-9.,]*[ \\t]*[kmbKMB]?)(?![a-zA-Z])`, "i");
    const m = text.match(pat);
    if (m) {
      const val = parseAmt(m[1]);
      if (val > 0) {
        out[key] = {
          value: Math.round(val),
          confidence: Math.max(0, Math.min(100, Math.round(baseConfidence))),
          source: "text"
        };
      }
    }
  }
  return out;
}

/** Normalized Cross-Correlation (NCC) in [-1, 1]. Higher means closer visual match. */
export function computeNcc(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < n; i++) {
    sumA += a[i];
    sumB += b[i];
  }
  const meanA = sumA / n;
  const meanB = sumB / n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const den = Math.sqrt(denA * denB);
  return den === 0 ? 0 : num / den;
}

export function matchIconVector(
  vec: ArrayLike<number>,
  refs: IconRef[],
  minSim = 0.82
): { ref: IconRef; sim: number } | null {
  let bestRef: IconRef | null = null;
  let bestSim = -1;
  for (const ref of refs) {
    const sim = computeNcc(vec, ref.vec);
    if (sim > bestSim) {
      bestSim = sim;
      bestRef = ref;
    }
  }
  if (!bestRef || bestSim < minSim) return null;
  return { ref: bestRef, sim: bestSim };
}

/**
 * Pure RGBA detector for the 4-column inventory grid.
 * Ignores dark charcoal header, tabs, and bottom detail drawer.
 */
export function detectGridCellsFromRgba(
  data: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  channels = 4
): GridCell[] {
  if (!w || !h || w < 100 || h < 100) return [];
  // Detect the full-width bright white/grey tab underline (handles phone & tablet aspect ratios)
  let yStart = Math.round(h * 0.16);
  const tabScanEnd = Math.round(h * 0.28);
  const tabXMin = Math.round(w * 0.08);
  const tabXMax = Math.round(w * 0.92);
  let lastTabLineY = -1;
  for (let y = Math.round(h * 0.1); y < tabScanEnd; y++) {
    let white = 0;
    let samples = 0;
    for (let x = tabXMin; x < tabXMax; x += 3) {
      const idx = (y * w + x) * channels;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (minC > 195 && maxC - minC < 28) white++;
      samples++;
    }
    if (samples > 0 && white / samples > 0.82) lastTabLineY = y;
  }
  if (lastTabLineY > 0) yStart = lastTabLineY + 4;

  // Scan down to 0.99h so full-grid screenshots without a bottom detail drawer never clip row N
  const yEnd = Math.round(h * 0.99);
  const rowActive = new Uint8Array(h);

  for (let y = yStart; y < yEnd; y++) {
    let bright = 0;
    const xMin = Math.round(w * 0.06);
    const xMax = Math.round(w * 0.94);
    let samples = 0;
    for (let x = xMin; x < xMax; x += 3) {
      const idx = (y * w + x) * channels;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (maxC > 95 || maxC - minC > 25) bright++;
      samples++;
    }
    if (samples > 0 && bright / samples > 0.14) rowActive[y] = 1;
  }

  const minBandH = Math.round(w * 0.145);
  const maxBandH = Math.round(w * 0.24);
  const rawBands: Array<[number, number]> = [];
  let inBand = false;
  let b0 = 0;
  for (let y = yStart; y < yEnd; y++) {
    if (rowActive[y] && !inBand) {
      inBand = true;
      b0 = y;
    } else if (!rowActive[y] && inBand) {
      inBand = false;
      if (y - b0 >= minBandH && y - b0 <= maxBandH) {
        rawBands.push([b0, y]);
      }
    }
  }
  if (inBand && yEnd - b0 >= minBandH && yEnd - b0 <= maxBandH) {
    rawBands.push([b0, yEnd]);
  }
  if (!rawBands.length) return [];

  // Drop trailing bottom-drawer preview icon when row pitch jumps noticeably above regular grid spacing
  let bands = rawBands;
  if (rawBands.length >= 3) {
    const pitches: number[] = [];
    for (let i = 1; i < rawBands.length; i++) {
      pitches.push(rawBands[i][0] - rawBands[i - 1][0]);
    }
    const sorted = [...pitches].sort((a, b) => a - b);
    const medianPitch = sorted[Math.floor(sorted.length / 2)];
    if (medianPitch > 0) {
      bands = [rawBands[0]];
      for (let i = 1; i < rawBands.length; i++) {
        if (i >= 2 && rawBands[i][0] - rawBands[i - 1][0] > medianPitch * 1.12) {
          break;
        }
        bands.push(rawBands[i]);
      }
    }
  }

  const colCount = new Float32Array(w);
  for (const [ry0, ry1] of bands) {
    for (let y = ry0; y < ry1; y += 2) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * channels;
        const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
        const minC = Math.min(data[idx], data[idx + 1], data[idx + 2]);
        if (maxC > 95 || maxC - minC > 25) colCount[x]++;
      }
    }
  }
  let maxCol = 1;
  for (let x = 0; x < w; x++) {
    if (colCount[x] > maxCol) maxCol = colCount[x];
  }

  const cols: Array<[number, number]> = [];
  inBand = false;
  const xStart = Math.round(w * 0.04);
  const xEnd = Math.round(w * 0.96);
  for (let x = xStart; x < xEnd; x++) {
    const active = colCount[x] / maxCol > 0.35;
    if (active && !inBand) {
      inBand = true;
      b0 = x;
    } else if (!active && inBand) {
      inBand = false;
      if (x - b0 >= Math.round(w * 0.14) && x - b0 <= Math.round(w * 0.26)) {
        cols.push([b0, x]);
      }
    }
  }
  if (inBand && xEnd - b0 >= Math.round(w * 0.14)) {
    cols.push([b0, xEnd]);
  }
  if (cols.length !== 4) return [];

  const cells: GridCell[] = [];
  for (let rIdx = 0; rIdx < bands.length; rIdx++) {
    const [y0, y1] = bands[rIdx];
    for (let cIdx = 0; cIdx < cols.length; cIdx++) {
      const [x0, x1] = cols[cIdx];
      let nonBg = 0;
      let total = 0;
      for (let y = y0 + 8; y < y1 - 8; y += 6) {
        for (let x = x0 + 8; x < x1 - 8; x += 6) {
          const idx = (y * w + x) * channels;
          const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
          const minC = Math.min(data[idx], data[idx + 1], data[idx + 2]);
          if (maxC > 90 || maxC - minC > 22) nonBg++;
          total++;
        }
      }
      if (total > 0 && nonBg / total > 0.35) {
        cells.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, row: rIdx, col: cIdx });
      }
    }
  }
  return cells;
}

/** Computes the tight bottom-right count box crop rectangle inside a grid cell. */
export function getCountCropRect(cell: GridCell): { left: number; top: number; width: number; height: number } {
  return {
    left: Math.max(0, Math.round(cell.x + cell.w * 0.1)),
    top: Math.max(0, Math.round(cell.y + cell.h * 0.72)),
    width: Math.max(12, Math.round(cell.w * 0.84)),
    height: Math.max(12, Math.round(cell.h * 0.25))
  };
}

/**
 * Pure pixel binarizer turning bold white outlined game digits into crisp
 * black-on-white grayscale bytes suitable for digit-only Tesseract LSTM.
 * When `width`/`height` are provided and variant === "outlined_white",
 * verifies each bright white pixel sits near a dark stroke pixel (strips glow orbs/lids).
 */
export function binarizeCountRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  pixelCount: number,
  variant: PreprocessVariant = "white_iso",
  channels = 4,
  width = 0,
  height = 0
): Uint8Array {
  const out = new Uint8Array(pixelCount);
  out.fill(255);

  if (variant === "outlined_white" && width > 0 && height > 0) {
    const isDark = new Uint8Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
      const r = rgba[i * channels];
      const g = rgba[i * channels + 1];
      const b = rgba[i * channels + 2];
      if (Math.max(r, g, b) < 88) isDark[i] = 1;
    }
    const rad = Math.max(2, Math.min(10, Math.round(Math.min(width, height) * 0.14)));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const r = rgba[i * channels];
        const g = rgba[i * channels + 1];
        const b = rgba[i * channels + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        if (minC > 180 && maxC - minC < 48) {
          let nearDark = false;
          const y0 = Math.max(0, y - rad);
          const y1 = Math.min(height - 1, y + rad);
          const x0 = Math.max(0, x - rad);
          const x1 = Math.min(width - 1, x + rad);
          for (let yy = y0; yy <= y1 && !nearDark; yy++) {
            if (isDark[yy * width + x]) nearDark = true;
          }
          for (let xx = x0; xx <= x1 && !nearDark; xx++) {
            if (isDark[y * width + xx]) nearDark = true;
          }
          if (nearDark) out[i] = 0;
        }
      }
    }
    return out;
  }

  for (let i = 0; i < pixelCount; i++) {
    const r = rgba[i * channels];
    const g = rgba[i * channels + 1];
    const b = rgba[i * channels + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    if (variant === "white_iso") {
      out[i] = minC > 188 && sat < 45 ? 0 : 255;
    } else if (variant === "white_soft") {
      out[i] = minC > 160 && sat < 62 ? 0 : 255;
    } else {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      out[i] = lum > 175 ? 0 : 255;
    }
  }
  return out;
}

/** Known plausible upper bounds per bag resource (catches stray merged digits). */
const MAX_FIELD_RANGE: Record<string, number> = {
  Diamonds: 50_000_000,
  "Forticlad Cores": 5_000_000,
  "Advanced Cores": 500_000,
  Hyperalloy: 2_000_000,
  "Planet Coins": 500_000,
  "Blue Battery": 500_000,
  "Green Battery": 500_000,
  "Common coins": 100_000_000,
  "Rare coins": 20_000_000,
  "Precious coins": 10_000_000,
  "Legendary coins": 5_000_000,
  Bolts: 5_000_000,
  Food: 50_000_000_000,
  Wood: 50_000_000_000,
  Steel: 50_000_000_000,
  Gasoline: 50_000_000_000,
  "Gold Card": 100_000_000,
  Stamina: 5_000_000
};

export interface SanityResult {
  ok: boolean;
  warning?: string;
}

/** Validates an OCR value against known resource bounds and previously saved bag. */
export function sanityCheckValue(
  key: string,
  value: number,
  savedPrev?: number
): SanityResult {
  if (!Number.isFinite(value) || value <= 0) {
    return { ok: false, warning: "Must be a positive number." };
  }
  const max = MAX_FIELD_RANGE[key] ?? 100_000_000_000;
  if (value > max) {
    return { ok: false, warning: `Unusually high value (>${max.toLocaleString("en-US")}). Please verify.` };
  }
  if (typeof savedPrev === "number" && savedPrev >= 50) {
    const ratio = value / savedPrev;
    if (ratio > 25) {
      return { ok: false, warning: `Over 25× higher than saved (${savedPrev.toLocaleString("en-US")}).` };
    }
    if (ratio < 0.04) {
      return { ok: false, warning: `Over 25× lower than saved (${savedPrev.toLocaleString("en-US")}).` };
    }
  }
  return { ok: true };
}

/** True when a field reading should be highlighted and blocked from auto-applying. */
export function isLowConfidence(confidence: number, warning?: string): boolean {
  return Boolean(warning) || confidence < LOW_CONF_THRESHOLD;
}
