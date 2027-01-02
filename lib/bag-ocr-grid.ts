/**
 * Shared pure-RGBA grid scanning, deterministic box-area resampling,
 * icon-ref binary decoding, and multi-pack badge matching.
 *
 * Used identically by Node (scripts/build-icon-refs.mjs, scripts/ocr-eval.mjs)
 * and browser (lazy-imported only when the user clicks "Run OCR Scan").
 * Zero external dependencies and zero platform colorspace/resampling drift.
 */

export const ICON_REFS_MAGIC = "ICNR";
export const ICON_REFS_VERSION = 1;
export const ICON_REF_MIN_SIM = 0.87;
export const ICON_GRAY_MIN_SIM = 0.72;
export const BADGE_MIN_SIM = 0.7;
export const BADGE_AMBIGUOUS_GAP = 0.04;
export const UNRECOGNISED_COUNT_MIN_INK = 18;

export interface BinaryIconRef {
  key: string;
  mult: number;
  vec: Uint8Array;
  badgeVec?: Uint8Array;
}

export interface BinaryIconRefSet {
  version: number;
  vecSize: number;
  badgeW: number;
  badgeH: number;
  items: string[];
  refs: BinaryIconRef[];
}

export interface PixelRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CellLike {
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  col: number;
}

/** Multi-pack resources whose top denomination badge multiplies the tile count. */
export const GRID_MULTI_PACK_KEYS = new Set<string>([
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

/** Pure deterministic box-area downsampler over raw RGB/RGBA pixels (identical in Node & Chrome). */
export function areaSampleRect(
  data: Uint8Array | Uint8ClampedArray,
  srcW: number,
  srcH: number,
  channels: number,
  rect: PixelRect,
  dstW: number,
  dstH: number,
  grayscale: boolean
): Uint8Array {
  const out = new Uint8Array(dstW * dstH * (grayscale ? 1 : 3));
  const x0Base = Math.max(0, Math.min(srcW - 1, rect.left));
  const y0Base = Math.max(0, Math.min(srcH - 1, rect.top));
  const rw = Math.max(1, Math.min(srcW - x0Base, rect.width));
  const rh = Math.max(1, Math.min(srcH - y0Base, rect.height));
  const stepX = rw / dstW;
  const stepY = rh / dstH;

  for (let dy = 0; dy < dstH; dy++) {
    const syStart = y0Base + dy * stepY;
    const syEnd = Math.min(srcH, y0Base + (dy + 1) * stepY);
    const iy0 = Math.floor(syStart);
    const iy1 = Math.max(iy0 + 1, Math.ceil(syEnd));

    for (let dx = 0; dx < dstW; dx++) {
      const sxStart = x0Base + dx * stepX;
      const sxEnd = Math.min(srcW, x0Base + (dx + 1) * stepX);
      const ix0 = Math.floor(sxStart);
      const ix1 = Math.max(ix0 + 1, Math.ceil(sxEnd));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let weight = 0;

      for (let sy = iy0; sy < iy1; sy++) {
        const wy = Math.min(syEnd, sy + 1) - Math.max(syStart, sy);
        if (wy <= 0) continue;
        const rowOff = sy * srcW;
        for (let sx = ix0; sx < ix1; sx++) {
          const wx = Math.min(sxEnd, sx + 1) - Math.max(sxStart, sx);
          if (wx <= 0) continue;
          const wt = wx * wy;
          const idx = (rowOff + sx) * channels;
          sumR += data[idx] * wt;
          sumG += data[idx + 1] * wt;
          sumB += data[idx + 2] * wt;
          weight += wt;
        }
      }

      const inv = weight > 0 ? 1 / weight : 1;
      const r = Math.round(sumR * inv);
      const g = Math.round(sumG * inv);
      const b = Math.round(sumB * inv);
      if (grayscale) {
        out[dy * dstW + dx] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      } else {
        const oIdx = (dy * dstW + dx) * 3;
        out[oIdx] = r;
        out[oIdx + 1] = g;
        out[oIdx + 2] = b;
      }
    }
  }
  return out;
}

/** Deterministic center icon crop vector (skips top badge + bottom count). */
export function extractCellVectorRgba(
  data: Uint8Array | Uint8ClampedArray,
  srcW: number,
  srcH: number,
  channels: number,
  cell: CellLike,
  vecSize: number
): Uint8Array {
  const insetX = Math.round(cell.w * 0.12);
  const topY = Math.round(cell.h * 0.18);
  const botH = Math.round(cell.h * 0.56);
  return areaSampleRect(
    data,
    srcW,
    srcH,
    channels,
    {
      left: Math.max(0, cell.x + insetX),
      top: Math.max(0, cell.y + topY),
      width: Math.max(8, cell.w - insetX * 2),
      height: Math.max(8, botH)
    },
    vecSize,
    vecSize,
    false
  );
}

/** Deterministic center-top denomination badge vector (immune to top-right red dots). */
export function extractBadgeVectorRgba(
  data: Uint8Array | Uint8ClampedArray,
  srcW: number,
  srcH: number,
  channels: number,
  cell: CellLike,
  badgeW: number,
  badgeH: number
): Uint8Array {
  return areaSampleRect(
    data,
    srcW,
    srcH,
    channels,
    {
      left: Math.max(0, Math.round(cell.x + cell.w * 0.2)),
      top: Math.max(0, Math.round(cell.y + cell.h * 0.015)),
      width: Math.max(8, Math.round(cell.w * 0.6)),
      height: Math.max(8, Math.round(cell.h * 0.165))
    },
    badgeW,
    badgeH,
    true
  );
}

/** Normalized cross-correlation (NCC) in [-1, 1]. */
export function nccScore(a: ArrayLike<number>, b: ArrayLike<number>): number {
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

export interface CellMatchResult {
  ref: BinaryIconRef | null;
  iconSim: number;
  badgeSim: number;
  score: number;
  ambiguousBadge: boolean;
}

function rgbToGray(rgb: Uint8Array): Float32Array {
  const n = Math.floor(rgb.length / 3);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
  }
  return out;
}

/**
 * Matches a single grid cell against compact binary icon refs.
 * Enforces grayscale shape NCC (>= 0.72) so flat same-color tiles (e.g. gold coins/tickets)
 * never masquerade as another orange icon (e.g. Hero Shards), and flags ambiguous badges.
 */
export function matchCellAgainstRefs(
  vec: Uint8Array,
  badgeVec: Uint8Array | null,
  refs: BinaryIconRef[],
  iconMinSim = ICON_REF_MIN_SIM,
  badgeMinSim = BADGE_MIN_SIM
): CellMatchResult {
  let bestRef: BinaryIconRef | null = null;
  let bestScore = -1;
  let bestIconSim = -1;
  let bestBadgeSim = 1;
  let secondSameKeyScore = -1;
  let secondSameKeyMult = -1;
  const vecGray = rgbToGray(vec);

  for (const ref of refs) {
    const iconSim = nccScore(vec, ref.vec);
    if (iconSim < iconMinSim) continue;
    const graySim = nccScore(vecGray, rgbToGray(ref.vec));
    if (graySim < ICON_GRAY_MIN_SIM) continue;
    let score = iconSim;
    let bSim = 1;
    if (ref.badgeVec && badgeVec) {
      bSim = nccScore(badgeVec, ref.badgeVec);
      if (bSim < badgeMinSim) continue;
      score = iconSim * 0.65 + bSim * 0.35;
    }
    if (score > bestScore) {
      if (bestRef && bestRef.key === ref.key && bestRef.mult !== ref.mult) {
        secondSameKeyScore = bestScore;
        secondSameKeyMult = bestRef.mult;
      }
      bestScore = score;
      bestIconSim = iconSim;
      bestBadgeSim = bSim;
      bestRef = ref;
    } else if (bestRef && bestRef.key === ref.key && bestRef.mult !== ref.mult && score > secondSameKeyScore) {
      secondSameKeyScore = score;
      secondSameKeyMult = ref.mult;
    }
  }

  if (!bestRef || bestScore < iconMinSim) {
    return { ref: null, iconSim: bestIconSim, badgeSim: bestBadgeSim, score: bestScore, ambiguousBadge: false };
  }

  const ambiguousBadge = Boolean(
    bestRef.badgeVec &&
      secondSameKeyMult !== -1 &&
      bestScore - secondSameKeyScore < BADGE_AMBIGUOUS_GAP
  );

  return {
    ref: bestRef,
    iconSim: bestIconSim,
    badgeSim: bestBadgeSim,
    score: bestScore,
    ambiguousBadge
  };
}

/** Deterministic bilinear RGB crop+upscale over raw RGBA pixels (shared between Node & Chrome). */
export function bilinearUpscaleCropRgba(
  data: Uint8Array | Uint8ClampedArray,
  srcW: number,
  srcH: number,
  channels: number,
  rect: PixelRect,
  scale: number
): { rgba: Uint8Array; width: number; height: number } {
  const dstW = Math.max(1, Math.round(rect.width * scale));
  const dstH = Math.max(1, Math.round(rect.height * scale));
  const out = new Uint8Array(dstW * dstH * 3);
  const rx = Math.max(0, rect.left);
  const ry = Math.max(0, rect.top);

  for (let dy = 0; dy < dstH; dy++) {
    const sy = Math.min(srcH - 1, Math.max(0, ry + (dy + 0.5) / scale - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = sy - y0;
    const wy0 = 1 - fy;

    for (let dx = 0; dx < dstW; dx++) {
      const sx = Math.min(srcW - 1, Math.max(0, rx + (dx + 0.5) / scale - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = sx - x0;
      const wx0 = 1 - fx;

      const i00 = (y0 * srcW + x0) * channels;
      const i10 = (y0 * srcW + x1) * channels;
      const i01 = (y1 * srcW + x0) * channels;
      const i11 = (y1 * srcW + x1) * channels;

      const o = (dy * dstW + dx) * 3;
      for (let c = 0; c < 3; c++) {
        const top = data[i00 + c] * wx0 + data[i10 + c] * fx;
        const bot = data[i01 + c] * wx0 + data[i11 + c] * fx;
        out[o + c] = Math.round(top * wy0 + bot * fy);
      }
    }
  }
  return { rgba: out, width: dstW, height: dstH };
}

/** Strips stray left-side icon glints by keeping the rightmost ink cluster separated by a wide gap. */
export function trimRightmostCluster(gray: Uint8Array, w: number, h: number): number {
  const colInk = new Uint16Array(w);
  let lastInkX = -1;
  let totalInk = 0;
  for (let x = 0; x < w; x++) {
    let cnt = 0;
    for (let y = 0; y < h; y++) {
      if (gray[y * w + x] === 0) cnt++;
    }
    colInk[x] = cnt;
    totalInk += cnt;
    if (cnt > 0) lastInkX = x;
  }
  if (lastInkX < 0) return 0;

  const maxGap = Math.max(18, Math.round(w * 0.085));
  let gap = 0;
  let cutX = 0;
  for (let x = lastInkX; x >= 0; x--) {
    if (colInk[x] === 0) {
      gap++;
      if (gap >= maxGap) {
        cutX = x + gap;
        break;
      }
    } else {
      gap = 0;
    }
  }
  if (cutX > 0) {
    for (let y = 0; y < h; y++) {
      const off = y * w;
      for (let x = 0; x < cutX; x++) {
        if (gray[off + x] === 0) totalInk--;
        gray[off + x] = 255;
      }
    }
  }
  return totalInk;
}

/** Pads a binarized grayscale mask with a clean white margin for Tesseract LSTM. */
export function padGrayscaleMask(
  gray: Uint8Array,
  w: number,
  h: number,
  padX = 22,
  padY = 18
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const pw = w + padX * 2;
  const ph = h + padY * 2;
  const rgba = new Uint8ClampedArray(pw * ph * 4);
  rgba.fill(255);
  for (let y = 0; y < h; y++) {
    const srcOff = y * w;
    const dstOff = (y + padY) * pw + padX;
    for (let x = 0; x < w; x++) {
      const v = gray[srcOff + x];
      const d = (dstOff + x) * 4;
      rgba[d] = v;
      rgba[d + 1] = v;
      rgba[d + 2] = v;
      rgba[d + 3] = 255;
    }
  }
  return { rgba, width: pw, height: ph };
}

/**
 * Decodes compact binary icon-ref format (`ICNR` v1).
 * Contains only numeric vectors, multipliers, and canonical item names.
 */
export function decodeIconRefsBinary(buf: ArrayBuffer | Uint8Array): BinaryIconRefSet {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 11) throw new Error("Invalid icon-refs binary: too short");
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== ICON_REFS_MAGIC) throw new Error(`Invalid icon-refs magic: ${magic}`);
  const version = bytes[4];
  if (version !== ICON_REFS_VERSION) throw new Error(`Unsupported icon-refs version: ${version}`);
  const vecSize = bytes[5];
  const badgeW = bytes[6];
  const badgeH = bytes[7];
  const itemCount = bytes[8];
  const refCount = dv.getUint16(9, true);

  let pos = 11;
  const decoder = new TextDecoder();
  const items: string[] = [];
  for (let i = 0; i < itemCount; i++) {
    const len = bytes[pos++];
    items.push(decoder.decode(bytes.subarray(pos, pos + len)));
    pos += len;
  }

  const vecBytes = vecSize * vecSize * 3;
  const badgeBytes = badgeW * badgeH;
  const refs: BinaryIconRef[] = [];
  for (let i = 0; i < refCount; i++) {
    const itemIdx = bytes[pos++];
    const mult = dv.getUint32(pos, true);
    pos += 4;
    const hasBadge = bytes[pos++];
    const vec = bytes.slice(pos, pos + vecBytes);
    pos += vecBytes;
    let badgeVec: Uint8Array | undefined;
    if (hasBadge === 1) {
      badgeVec = bytes.slice(pos, pos + badgeBytes);
      pos += badgeBytes;
    }
    const key = items[itemIdx];
    if (!key) throw new Error(`Corrupt icon-refs item index: ${itemIdx}`);
    refs.push({ key, mult, vec, badgeVec });
  }
  return { version, vecSize, badgeW, badgeH, items, refs };
}
