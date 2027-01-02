/**
 * Browser-only visual Bag Scanner pipeline (lazy-imported on "Run OCR Scan").
 * Loads compact /ocr/icon-refs.v1.bin once per session from same origin,
 * uses the exact same pure-RGBA math as Node (scripts/ocr-eval.mjs),
 * and never uploads anything off-device.
 */
import {
  binarizeCountRgba,
  detectGridCellsFromRgba,
  detectTopPillScreen,
  DIGIT_WHITELIST_WITH_PLUS,
  extractBagMatchesWithConfidence,
  getTopPillTitleRect,
  getTopPillValueRect,
  parseCountDetail,
  type OcrFieldReading
} from "@/lib/bag-ocr";
import {
  BADGE_MIN_SIM,
  bilinearUpscaleCropRgba,
  decodeIconRefsBinary,
  extractBadgeVectorRgba,
  extractCellVectorRgba,
  ICON_REF_MIN_SIM,
  matchCellAgainstRefs,
  padGrayscaleMask,
  trimRightmostCluster,
  UNRECOGNISED_COUNT_MIN_INK,
  type BinaryIconRefSet,
  type CellLike
} from "@/lib/bag-ocr-grid";

export interface UnrecognisedGridItem {
  id: string;
  row: number;
  col: number;
  count: string;
  confidence: number;
  reason: "unknown_icon" | "ambiguous_badge";
  thumbUrl: string;
  selectedKey: string;
}

export interface BrowserScanResult {
  matches: Record<string, OcrFieldReading>;
  unrecognised: UnrecognisedGridItem[];
  rawText: string;
  detectedCells: number;
  matchedCells: number;
  elapsedMs: number;
}

export interface MinimalTessWorker {
  recognize: (img: Blob | HTMLCanvasElement | string) => Promise<{ data: { text: string; confidence?: number } }>;
  setParameters?: (params: Record<string, string>) => Promise<unknown>;
  terminate: () => Promise<unknown>;
}

const REFS_URL = "/ocr/icon-refs.v1.bin";
let cachedRefsPromise: Promise<BinaryIconRefSet | null> | null = null;

/** Lazy-loads and caches compact icon refs for the current browser session. */
export function loadIconRefsOnce(): Promise<BinaryIconRefSet | null> {
  if (!cachedRefsPromise) {
    cachedRefsPromise = fetch(REFS_URL, { credentials: "same-origin" })
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => (buf ? decodeIconRefsBinary(buf) : null))
      .catch(() => null);
  }
  return cachedRefsPromise;
}

function imageToSrgbPixels(img: HTMLImageElement): { data: Uint8ClampedArray; width: number; height: number } {
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true, colorSpace: "srgb" });
  if (!ctx) throw new Error("Canvas 2D unavailable");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, width, height);
  const imgData = ctx.getImageData(0, 0, width, height, { colorSpace: "srgb" });
  return { data: imgData.data, width, height };
}

function loadHtmlImage(src: File | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(src);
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
}

function rgbaToCanvas(rgba: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { colorSpace: "srgb" });
  if (ctx) {
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  }
  return canvas;
}

function makeCellThumb(srcData: Uint8ClampedArray, srcW: number, srcH: number, cell: CellLike): string {
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext("2d", { colorSpace: "srgb" });
  if (!ctx) return "";
  const full = rgbaToCanvas(srcData, srcW, srcH);
  ctx.drawImage(full, cell.x, cell.y, cell.w, cell.h, 0, 0, 48, 48);
  return canvas.toDataURL("image/jpeg", 0.72);
}

function makeCropCanvas(
  srcData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  rect: { left: number; top: number; width: number; height: number },
  scale: number,
  grayscaleContrast = false
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(rect.width * scale));
  canvas.height = Math.max(1, Math.round(rect.height * scale));
  const ctx = canvas.getContext("2d", { colorSpace: "srgb" });
  if (ctx) {
    if (grayscaleContrast) ctx.filter = "grayscale(1) contrast(1.45)";
    const full = rgbaToCanvas(srcData, srcW, srcH);
    ctx.drawImage(full, rect.left, rect.top, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

async function readDigitCell(
  worker: MinimalTessWorker,
  srcData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  cell: CellLike
): Promise<{ value: number | null; capped: boolean; conf: number; text: string; ink: number }> {
  const rect = {
    left: Math.max(0, Math.round(cell.x + cell.w * 0.08)),
    top: Math.max(0, Math.round(cell.y + cell.h * 0.7)),
    width: Math.max(12, Math.round(cell.w * 0.88)),
    height: Math.max(12, Math.round(cell.h * 0.27))
  };
  const up = bilinearUpscaleCropRgba(srcData, srcW, srcH, 4, rect, 3);
  const attempts: ReadonlyArray<{ variant: "white_iso" | "white_soft" | "outlined_white"; psm: "7" | "8" | "13" }> = [
    { variant: "white_iso", psm: "7" },
    { variant: "white_soft", psm: "7" },
    { variant: "outlined_white", psm: "7" },
    { variant: "outlined_white", psm: "8" },
    { variant: "white_soft", psm: "13" }
  ];
  let best = { value: null as number | null, capped: false, conf: 0, text: "", ink: 0 };
  for (const att of attempts) {
    const mask = binarizeCountRgba(up.rgba, up.width * up.height, att.variant, 3, up.width, up.height);
    const ink = trimRightmostCluster(mask, up.width, up.height);
    if (ink > best.ink) best.ink = ink;
    if (ink < UNRECOGNISED_COUNT_MIN_INK) continue;
    const padded = padGrayscaleMask(mask, up.width, up.height, 22, 18);
    const canvas = rgbaToCanvas(padded.rgba, padded.width, padded.height);
    await worker.setParameters?.({
      tessedit_char_whitelist: DIGIT_WHITELIST_WITH_PLUS,
      tessedit_pageseg_mode: att.psm
    });
    const res = await worker.recognize(canvas);
    const text = (res.data.text || "").trim();
    const parsed = parseCountDetail(text);
    const conf = Math.round(res.data.confidence || 0);
    if (parsed.value !== null && conf > best.conf) {
      best = { value: parsed.value, capped: parsed.capped, conf, text, ink };
    }
    if (best.value !== null && best.conf >= 88) break;
  }
  return best;
}

/**
 * Full browser visual scanner:
 * 1) Non-grid top-pill check (Satellite List -> Data Disks, Power Armor Hangar -> Lightning Card)
 * 2) 4-column visual icon + top-badge matcher (no text labels required)
 * 3) Bottom-drawer text fallback for items without icon references
 */
export async function scanScreenshotInBrowser(
  srcFile: File | Blob,
  worker: MinimalTessWorker,
  onStatus?: (msg: string) => void,
  refsOverride?: BinaryIconRefSet | null
): Promise<BrowserScanResult> {
  const t0 = performance.now();
  const img = await loadHtmlImage(srcFile);
  const { data, width, height } = imageToSrgbPixels(img);
  const matches: Record<string, OcrFieldReading> = {};
  const unrecognised: UnrecognisedGridItem[] = [];
  let rawText = "";
  let detectedCells = 0;
  let matchedCells = 0;

  // 1. Check non-inventory top-pill screens first
  onStatus?.("Checking screen header…");
  await worker.setParameters?.({ tessedit_char_whitelist: "", tessedit_pageseg_mode: "3" });
  const titleCanvas = makeCropCanvas(data, width, height, getTopPillTitleRect(width, height), 2, true);
  const tRes = await worker.recognize(titleCanvas);
  const tText = tRes.data.text || "";
  const pillKey = detectTopPillScreen(tText);
  if (pillKey) {
    onStatus?.(`Reading ${pillKey} balance…`);
    const pRect = getTopPillValueRect(width, height);
    const up = bilinearUpscaleCropRgba(data, width, height, 4, pRect, 3);
    const out = new Uint8Array(up.width * up.height);
    for (let i = 0; i < up.width * up.height; i++) {
      const r = up.rgba[i * 3];
      const g = up.rgba[i * 3 + 1];
      const b = up.rgba[i * 3 + 2];
      out[i] = Math.min(r, g, b) > 190 && Math.max(r, g, b) - Math.min(r, g, b) < 40 ? 0 : 255;
    }
    const padded = padGrayscaleMask(out, up.width, up.height, 22, 18);
    await worker.setParameters?.({
      tessedit_char_whitelist: DIGIT_WHITELIST_WITH_PLUS,
      tessedit_pageseg_mode: "7"
    });
    const pRes = await worker.recognize(rgbaToCanvas(padded.rgba, padded.width, padded.height));
    const pText = (pRes.data.text || "").trim();
    const parsed = parseCountDetail(pText);
    rawText = `${tText.trim()} | ${pText}`;
    if (parsed.value !== null) {
      matches[pillKey] = {
        value: parsed.value,
        confidence: Math.round(pRes.data.confidence || 0),
        source: "drawer",
        warning: parsed.capped ? "Capped display (999,999+) — actual total is higher." : undefined
      };
    }
    return { matches, unrecognised, rawText, detectedCells: 0, matchedCells: 0, elapsedMs: Math.round(performance.now() - t0) };
  }

  // 2. Visual 4-column grid scan (icon NCC + top denomination badge NCC)
  const refSet = refsOverride !== undefined ? refsOverride : await loadIconRefsOnce();
  if (refSet && refSet.refs.length > 0) {
    const cells = detectGridCellsFromRgba(data, width, height, 4);
    detectedCells = cells.length;
    const sums: Record<string, number> = {};
    const minConf: Record<string, number> = {};
    const warnings: Record<string, string | undefined> = {};
    const seenLabels: string[] = [];

    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      onStatus?.(`Scanning grid tile ${i + 1}/${cells.length}…`);
      const vec = extractCellVectorRgba(data, width, height, 4, cell, refSet.vecSize);
      const badgeVec = extractBadgeVectorRgba(data, width, height, 4, cell, refSet.badgeW, refSet.badgeH);
      const m = matchCellAgainstRefs(vec, badgeVec, refSet.refs, ICON_REF_MIN_SIM, BADGE_MIN_SIM);

      if (!m.ref || m.ambiguousBadge) {
        // Surface ambiguous badges (with OCR count) and near-miss bag icons (iconSim >= 0.72)
        // without wasting seconds running Tesseract on 20 unrelated chests/buffs.
        if (m.ambiguousBadge || m.iconSim >= 0.72) {
          const rd = await readDigitCell(worker, data, width, height, cell);
          if (rd.value !== null && rd.conf >= 45) {
            unrecognised.push({
              id: `u-${cell.row}-${cell.col}`,
              row: cell.row,
              col: cell.col,
              count: String(rd.value),
              confidence: rd.conf,
              reason: m.ambiguousBadge ? "ambiguous_badge" : "unknown_icon",
              thumbUrl: makeCellThumb(data, width, height, cell),
              selectedKey: m.ambiguousBadge && m.ref ? m.ref.key : ""
            });
          }
        }
        continue;
      }

      matchedCells++;
      const rd = await readDigitCell(worker, data, width, height, cell);
      if (rd.value === null) continue;
      const weighted = rd.value * (m.ref.mult || 1);
      sums[m.ref.key] = (sums[m.ref.key] || 0) + weighted;
      const effConf = Math.min(rd.conf, Math.round(m.score * 100));
      minConf[m.ref.key] = minConf[m.ref.key] === undefined ? effConf : Math.min(minConf[m.ref.key], effConf);
      if (rd.capped) {
        warnings[m.ref.key] = "Capped display (999,999+) — actual total is higher.";
      }
      seenLabels.push(`${m.ref.key}×${m.ref.mult}: ${rd.text || rd.value} (${effConf}%)`);
    }

    for (const [k, v] of Object.entries(sums)) {
      matches[k] = {
        value: v,
        confidence: minConf[k] ?? 0,
        source: "grid",
        warning: warnings[k]
      };
    }
    if (seenLabels.length) rawText = seenLabels.join("\n");
  }

  // 3. Bottom-drawer text fallback for items without icon references
  onStatus?.("Checking item detail panel…");
  await worker.setParameters?.({ tessedit_char_whitelist: "", tessedit_pageseg_mode: "3" });
  const drawerTop = Math.round(height * 0.8);
  const drawerCanvas = makeCropCanvas(data, width, height, { left: 0, top: drawerTop, width, height: height - drawerTop }, 1, true);
  const dRes = await worker.recognize(drawerCanvas);
  const dText = dRes.data.text || "";
  const dConf = Math.round(dRes.data.confidence || 0);
  const dMatches = extractBagMatchesWithConfidence(dText, dConf);
  for (const [k, reading] of Object.entries(dMatches)) {
    if (!(k in matches)) {
      matches[k] = reading;
      rawText = rawText ? `${rawText}\n---\n${dText.trim()}` : dText.trim();
    }
  }
  if (!rawText) rawText = dText.trim();

  return {
    matches,
    unrecognised,
    rawText,
    detectedCells,
    matchedCells,
    elapsedMs: Math.round(performance.now() - t0)
  };
}
