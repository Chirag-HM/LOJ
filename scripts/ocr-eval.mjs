/**
 * Local Bag Scanner OCR evaluation harness (NOT part of the website bundle).
 * Run with:
 *   npm run ocr:eval -- --mode=baseline|improved [--refs=public/ocr/icon-refs.v1.bin]
 *
 * Uses the EXACT SAME pure-RGBA grid detector, box-area downsampler, bilinear crop
 * upscaler, binarizer, rightmost-cluster trimmer, and badge matcher as the browser.
 * Also evaluates ocr-lab/fresh/ separately when populated (never used for tuning).
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { createWorker } from "tesseract.js";
import { blurTopBanner } from "./ocr-blur.mjs";

const SAMPLES_DIR = path.resolve("ocr-lab/samples");
const FRESH_DIR = path.resolve("ocr-lab/fresh");
const TRUTH_PATH = path.resolve("ocr-lab/truth.json");
const SPLITS_PATH = path.resolve("ocr-lab/splits.json");
const OUT_DIR = path.resolve("ocr-lab/out");
const FAIL_DIR = path.join(OUT_DIR, "failures");
const DEFAULT_REFS_PATH = path.resolve("public/ocr/icon-refs.v1.bin");
const TESS_DIR = path.resolve("public/tesseract");

const argVal = (prefix, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
};
const MODE = argVal("--mode=", "baseline");
const REFS_PATH = path.resolve(argVal("--refs=", DEFAULT_REFS_PATH));

const ALL_BAG_KEYS = [
  "Forticlad Cores", "Advanced Cores", "Hyperalloy",
  "Hero Shards", "Diamonds", "VIP Points",
  "Data Disks", "Planet Coins", "Gears", "Magnets", "Bolts", "Potential Coils",
  "Common coins", "Rare coins", "Precious coins", "Legendary coins",
  "Seal of Wisdom", "Seal of Knowledge", "Lightning Card", "Blue Battery", "Green Battery",
  "Food", "Wood", "Steel", "Gasoline", "Gold Card", "Stamina"
];

const BAG_ALIASES = [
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
  { key: "Gears", patterns: [/precision\s*gears?/i, /gears?/i] },
  { key: "Magnets", patterns: [/magnets?/i] },
  { key: "Potential Coils", patterns: [/potential\s*coils?/i] },
  { key: "VIP Points", patterns: [/vip\s*points?/i] },
  { key: "Bolts", patterns: [/equipment\s*part/i, /bolts?/i] },
  { key: "Stamina", patterns: [/stamina/i] },
  { key: "Diamonds", patterns: [/diamonds?/i] }
];

const MULTI_PACK_KEYS = new Set([
  "Diamonds", "VIP Points", "Bolts", "Food", "Wood", "Steel", "Gasoline", "Gold Card", "Stamina"
]);

function detectTopPillScreen(text) {
  if (!text) return null;
  if (/satellite\s*list/i.test(text)) return "Data Disks";
  if (/power\s*armor\s*hangar/i.test(text)) return "Lightning Card";
  return null;
}

function parseAmt(s) {
  const m = String(s ?? "").trim().replace(/,/g, "").replace(/[\s]+/g, "").match(/^(\d*\.?\d+)([kmb])?$/i);
  if (!m) return 0;
  const mult = { k: 1e3, m: 1e6, b: 1e9 };
  return Math.round(parseFloat(m[1]) * (mult[(m[2] || "").toLowerCase()] || 1));
}

function parseCellCount(raw) {
  const cleaned = String(raw || "")
    .toUpperCase()
    .replace(/\+/g, "")
    .replace(/[^0-9,KM.]/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/,+/g, ",");
  const m = cleaned.match(/(\d[\d,]*)(?:\.(\d+))?\s*([KM])?/);
  if (!m) return null;
  const val = parseFloat(m[1].replace(/,/g, "") + (m[2] ? `.${m[2]}` : ""));
  if (!Number.isFinite(val) || val <= 0) return null;
  if (m[3] === "K") return Math.round(val * 1000);
  if (m[3] === "M") return Math.round(val * 1e6);
  return Math.round(val);
}

function baselineExtract(text) {
  const found = {};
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

function updateConfusionMatrix(matrix, truthVal, predVal) {
  const t = String(Math.round(truthVal));
  const p = String(Math.round(predVal));
  const len = Math.max(t.length, p.length);
  const ts = t.padStart(len, "_");
  const ps = p.padStart(len, "_");
  for (let i = 0; i < len; i++) {
    if (ts[i] !== ps[i]) {
      const k = `${ts[i]}→${ps[i]}`;
      matrix[k] = (matrix[k] || 0) + 1;
    }
  }
}

/** Decode compact binary `ICNR` v1 refs (matches lib/bag-ocr-grid.ts). */
function loadBinaryRefs(filePath) {
  const bytes = fs.readFileSync(filePath);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = bytes.subarray(0, 4).toString("ascii");
  if (magic !== "ICNR") throw new Error(`Invalid magic ${magic} in ${filePath}`);
  const version = bytes[4];
  const vecSize = bytes[5];
  const badgeW = bytes[6];
  const badgeH = bytes[7];
  const itemCount = bytes[8];
  const refCount = dv.getUint16(9, true);
  let pos = 11;
  const items = [];
  for (let i = 0; i < itemCount; i++) {
    const len = bytes[pos++];
    items.push(bytes.subarray(pos, pos + len).toString("utf8"));
    pos += len;
  }
  const vecBytes = vecSize * vecSize * 3;
  const badgeBytes = badgeW * badgeH;
  const refs = [];
  for (let i = 0; i < refCount; i++) {
    const itemIdx = bytes[pos++];
    const mult = dv.getUint32(pos, true);
    pos += 4;
    const hasBadge = bytes[pos++];
    const vec = bytes.subarray(pos, pos + vecBytes);
    pos += vecBytes;
    let badgeVec;
    if (hasBadge === 1) {
      badgeVec = bytes.subarray(pos, pos + badgeBytes);
      pos += badgeBytes;
    }
    refs.push({ key: items[itemIdx], mult, vec, badgeVec });
  }
  return { version, vecSize, badgeW, badgeH, items, refs };
}

function rgbToGray(rgb) {
  const n = Math.floor(rgb.length / 3);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
  return out;
}

function ncc(a, b) {
  const n = Math.min(a.length, b.length);
  if (!n) return 0;
  let sA = 0, sB = 0;
  for (let i = 0; i < n; i++) { sA += a[i]; sB += b[i]; }
  const mA = sA / n, mB = sB / n;
  let num = 0, dA = 0, dB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - mA, db = b[i] - mB;
    num += da * db; dA += da * da; dB += db * db;
  }
  const den = Math.sqrt(dA * dB);
  return den === 0 ? 0 : num / den;
}

function areaSampleRect(data, srcW, srcH, ch, rect, dstW, dstH, grayscale) {
  const out = new Uint8Array(dstW * dstH * (grayscale ? 1 : 3));
  const x0Base = Math.max(0, Math.min(srcW - 1, rect.left));
  const y0Base = Math.max(0, Math.min(srcH - 1, rect.top));
  const rw = Math.max(1, Math.min(srcW - x0Base, rect.width));
  const rh = Math.max(1, Math.min(srcH - y0Base, rect.height));
  const stepX = rw / dstW, stepY = rh / dstH;
  for (let dy = 0; dy < dstH; dy++) {
    const sy0 = y0Base + dy * stepY, sy1 = Math.min(srcH, y0Base + (dy + 1) * stepY);
    const iy0 = Math.floor(sy0), iy1 = Math.max(iy0 + 1, Math.ceil(sy1));
    for (let dx = 0; dx < dstW; dx++) {
      const sx0 = x0Base + dx * stepX, sx1 = Math.min(srcW, x0Base + (dx + 1) * stepX);
      const ix0 = Math.floor(sx0), ix1 = Math.max(ix0 + 1, Math.ceil(sx1));
      let sR = 0, sG = 0, sB = 0, wSum = 0;
      for (let sy = iy0; sy < iy1; sy++) {
        const wy = Math.min(sy1, sy + 1) - Math.max(sy0, sy);
        if (wy <= 0) continue;
        const off = sy * srcW;
        for (let sx = ix0; sx < ix1; sx++) {
          const wx = Math.min(sx1, sx + 1) - Math.max(sx0, sx);
          if (wx <= 0) continue;
          const wt = wx * wy, idx = (off + sx) * ch;
          sR += data[idx] * wt; sG += data[idx + 1] * wt; sB += data[idx + 2] * wt; wSum += wt;
        }
      }
      const inv = wSum > 0 ? 1 / wSum : 1;
      const r = Math.round(sR * inv), g = Math.round(sG * inv), b = Math.round(sB * inv);
      if (grayscale) out[dy * dstW + dx] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      else {
        const o = (dy * dstW + dx) * 3;
        out[o] = r; out[o + 1] = g; out[o + 2] = b;
      }
    }
  }
  return out;
}

function bilinearUpscaleCrop(data, srcW, srcH, ch, rect, scale) {
  const dstW = Math.max(1, Math.round(rect.width * scale));
  const dstH = Math.max(1, Math.round(rect.height * scale));
  const out = new Uint8Array(dstW * dstH * 3);
  const rx = Math.max(0, rect.left), ry = Math.max(0, rect.top);
  for (let dy = 0; dy < dstH; dy++) {
    const sy = Math.min(srcH - 1, Math.max(0, ry + (dy + 0.5) / scale - 0.5));
    const y0 = Math.floor(sy), y1 = Math.min(srcH - 1, y0 + 1);
    const fy = sy - y0, wy0 = 1 - fy;
    for (let dx = 0; dx < dstW; dx++) {
      const sx = Math.min(srcW - 1, Math.max(0, rx + (dx + 0.5) / scale - 0.5));
      const x0 = Math.floor(sx), x1 = Math.min(srcW - 1, x0 + 1);
      const fx = sx - x0, wx0 = 1 - fx;
      const i00 = (y0 * srcW + x0) * ch, i10 = (y0 * srcW + x1) * ch;
      const i01 = (y1 * srcW + x0) * ch, i11 = (y1 * srcW + x1) * ch;
      const o = (dy * dstW + dx) * 3;
      for (let c = 0; c < 3; c++) {
        out[o + c] = Math.round((data[i00 + c] * wx0 + data[i10 + c] * fx) * wy0 + (data[i01 + c] * wx0 + data[i11 + c] * fx) * fy);
      }
    }
  }
  return { rgba: out, width: dstW, height: dstH };
}

function detectGridCells(data, w, h, ch) {
  let yStart = Math.round(h * 0.16);
  let lastTabLineY = -1;
  for (let y = Math.round(h * 0.1); y < Math.round(h * 0.28); y++) {
    let white = 0, samples = 0;
    for (let x = Math.round(w * 0.08); x < Math.round(w * 0.92); x += 3) {
      const idx = (y * w + x) * ch;
      const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
      const minC = Math.min(data[idx], data[idx + 1], data[idx + 2]);
      if (minC > 195 && maxC - minC < 28) white++;
      samples++;
    }
    if (samples > 0 && white / samples > 0.82) lastTabLineY = y;
  }
  if (lastTabLineY > 0) yStart = lastTabLineY + 4;

  const yEnd = Math.round(h * 0.99);
  const rowActive = new Uint8Array(h);
  for (let y = yStart; y < yEnd; y++) {
    let bright = 0, samples = 0;
    for (let x = Math.round(w * 0.06); x < Math.round(w * 0.94); x += 3) {
      const idx = (y * w + x) * ch;
      const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
      const minC = Math.min(data[idx], data[idx + 1], data[idx + 2]);
      if (maxC > 95 || maxC - minC > 25) bright++;
      samples++;
    }
    if (samples > 0 && bright / samples > 0.14) rowActive[y] = 1;
  }
  const minH = Math.round(w * 0.145), maxH = Math.round(w * 0.24);
  const rawBands = [];
  let inB = false, b0 = 0;
  for (let y = yStart; y < yEnd; y++) {
    if (rowActive[y] && !inB) { inB = true; b0 = y; }
    else if (!rowActive[y] && inB) { inB = false; if (y - b0 >= minH && y - b0 <= maxH) rawBands.push([b0, y]); }
  }
  if (inB && yEnd - b0 >= minH && yEnd - b0 <= maxH) rawBands.push([b0, yEnd]);
  if (!rawBands.length) return [];

  let bands = rawBands;
  if (rawBands.length >= 3) {
    const pitches = rawBands.slice(1).map((b, i) => b[0] - rawBands[i][0]).sort((a, b) => a - b);
    const mp = pitches[Math.floor(pitches.length / 2)];
    if (mp > 0) {
      bands = [rawBands[0]];
      for (let i = 1; i < rawBands.length; i++) {
        if (i >= 2 && rawBands[i][0] - rawBands[i - 1][0] > mp * 1.12) break;
        bands.push(rawBands[i]);
      }
    }
  }

  const colCount = new Float32Array(w);
  for (const [ry0, ry1] of bands) {
    for (let y = ry0; y < ry1; y += 2) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * ch;
        const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
        const minC = Math.min(data[idx], data[idx + 1], data[idx + 2]);
        if (maxC > 95 || maxC - minC > 25) colCount[x]++;
      }
    }
  }
  const maxCol = Math.max(...colCount) || 1;
  const cols = [];
  inB = false;
  for (let x = Math.round(w * 0.04); x < Math.round(w * 0.96); x++) {
    const active = colCount[x] / maxCol > 0.35;
    if (active && !inB) { inB = true; b0 = x; }
    else if (!active && inB) {
      inB = false;
      if (x - b0 >= Math.round(w * 0.14) && x - b0 <= Math.round(w * 0.26)) cols.push([b0, x]);
    }
  }
  if (inB && Math.round(w * 0.96) - b0 >= Math.round(w * 0.14)) cols.push([b0, Math.round(w * 0.96)]);
  if (cols.length !== 4) return [];

  const cells = [];
  for (let rIdx = 0; rIdx < bands.length; rIdx++) {
    const [y0, y1] = bands[rIdx];
    for (let cIdx = 0; cIdx < cols.length; cIdx++) {
      const [x0, x1] = cols[cIdx];
      let nonBg = 0, total = 0;
      for (let y = y0 + 8; y < y1 - 8; y += 6) {
        for (let x = x0 + 8; x < x1 - 8; x += 6) {
          const idx = (y * w + x) * ch;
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

function binarizeAndTrim(rgb, iw, ih, variant) {
  const out = new Uint8Array(iw * ih);
  out.fill(255);
  if (variant === "outlined_white") {
    const isDark = new Uint8Array(iw * ih);
    for (let i = 0; i < iw * ih; i++) {
      if (Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]) < 88) isDark[i] = 1;
    }
    const rad = Math.max(2, Math.min(10, Math.round(Math.min(iw, ih) * 0.14)));
    for (let y = 0; y < ih; y++) {
      for (let x = 0; x < iw; x++) {
        const i = y * iw + x;
        const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
        const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
        if (minC > 180 && maxC - minC < 48) {
          let nearDark = false;
          for (let yy = Math.max(0, y - rad); yy <= Math.min(ih - 1, y + rad) && !nearDark; yy++) {
            if (isDark[yy * iw + x]) nearDark = true;
          }
          for (let xx = Math.max(0, x - rad); xx <= Math.min(iw - 1, x + rad) && !nearDark; xx++) {
            if (isDark[y * iw + xx]) nearDark = true;
          }
          if (nearDark) out[i] = 0;
        }
      }
    }
  } else {
    for (let i = 0; i < iw * ih; i++) {
      const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC - minC;
      out[i] = variant === "white_iso"
        ? (minC > 188 && sat < 45 ? 0 : 255)
        : (minC > 160 && sat < 62 ? 0 : 255);
    }
  }
  const colInk = new Uint16Array(iw);
  let lastInkX = -1;
  for (let x = 0; x < iw; x++) {
    let cnt = 0;
    for (let y = 0; y < ih; y++) if (out[y * iw + x] === 0) cnt++;
    colInk[x] = cnt;
    if (cnt > 0) lastInkX = x;
  }
  if (lastInkX >= 0) {
    const maxGap = Math.max(18, Math.round(iw * 0.085));
    let gap = 0, cutX = 0;
    for (let x = lastInkX; x >= 0; x--) {
      if (colInk[x] === 0) { gap++; if (gap >= maxGap) { cutX = x + gap; break; } }
      else gap = 0;
    }
    if (cutX > 0) {
      for (let y = 0; y < ih; y++) for (let x = 0; x < cutX; x++) out[y * iw + x] = 255;
    }
  }
  return out;
}

async function readDigitCrop(digitWorker, data, srcW, srcH, ch, cell) {
  const rect = {
    left: Math.max(0, Math.round(cell.x + cell.w * 0.08)),
    top: Math.max(0, Math.round(cell.y + cell.h * 0.7)),
    width: Math.max(12, Math.round(cell.w * 0.88)),
    height: Math.max(12, Math.round(cell.h * 0.27))
  };
  const up = bilinearUpscaleCrop(data, srcW, srcH, ch, rect, 3);
  const attempts = [
    { variant: "white_iso", psm: "7" },
    { variant: "white_soft", psm: "7" },
    { variant: "outlined_white", psm: "7" },
    { variant: "outlined_white", psm: "8" },
    { variant: "white_soft", psm: "13" }
  ];
  let best = { value: null, conf: 0, text: "" };
  for (const att of attempts) {
    await digitWorker.setParameters({
      tessedit_char_whitelist: "0123456789,KM.+",
      tessedit_pageseg_mode: att.psm
    });
    const mask = binarizeAndTrim(up.rgba, up.width, up.height, att.variant);
    const png = await sharp(Buffer.from(mask), { raw: { width: up.width, height: up.height, channels: 1 } })
      .extend({ top: 18, bottom: 18, left: 22, right: 22, background: { r: 255, g: 255, b: 255 } })
      .withMetadata({ density: 300 })
      .png()
      .toBuffer();
    const res = await digitWorker.recognize(png);
    const text = (res.data.text || "").trim();
    const val = parseCellCount(text);
    const conf = Math.round(res.data.confidence || 0);
    if (val !== null && conf > best.conf) best = { value: val, conf, text };
    if (best.value !== null && best.conf >= 88) break;
  }
  return best;
}

async function runBaseline(worker, filePath) {
  const t0 = Date.now();
  const buf = fs.readFileSync(filePath);
  const meta = await sharp(buf).metadata();
  const scale = Math.min(1, 1600 / Math.max(meta.width || 1, meta.height || 1));
  const shrunk = await sharp(buf)
    .resize(Math.round((meta.width || 1) * scale), Math.round((meta.height || 1) * scale))
    .png()
    .toBuffer();
  const res = await worker.recognize(shrunk);
  const pred = baselineExtract(res.data.text || "");
  const conf = {};
  for (const k of Object.keys(pred)) conf[k] = Math.round(res.data.confidence || 0);
  return { pred, conf, ms: Date.now() - t0 };
}

export async function runImprovedBuffer(textWorker, digitWorker, refSet, buf) {
  const t0 = Date.now();
  const { data, info } = await sharp(buf).toColorspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, ch = info.channels;

  const pred = {};
  const conf = {};

  // 0. Top-pill screens (Satellite List -> Data Disks, Power Armor Hangar -> Lightning Card)
  const titleCrop = await sharp(buf)
    .extract({
      left: Math.max(0, Math.round(w * 0.11)),
      top: Math.max(0, Math.round(h * 0.045)),
      width: Math.max(20, Math.round(w * 0.56)),
      height: Math.max(16, Math.round(h * 0.065))
    })
    .resize(Math.round(w * 0.56) * 2, Math.round(h * 0.065) * 2, { kernel: "lanczos3" })
    .grayscale()
    .normalise()
    .png()
    .toBuffer();
  const titleRes = await textWorker.recognize(titleCrop);
  const pillKey = detectTopPillScreen(titleRes.data.text || "");
  if (pillKey) {
    const pRect = {
      left: Math.max(0, Math.round(w * 0.72)),
      top: Math.max(0, Math.round(h * 0.056)),
      width: Math.max(20, Math.round(w * 0.19)),
      height: Math.max(16, Math.round(h * 0.038))
    };
    const up = bilinearUpscaleCrop(data, w, h, ch, pRect, 3);
    const out = new Uint8Array(up.width * up.height);
    for (let i = 0; i < up.width * up.height; i++) {
      const r = up.rgba[i * 3], g = up.rgba[i * 3 + 1], b = up.rgba[i * 3 + 2];
      out[i] = Math.min(r, g, b) > 190 && Math.max(r, g, b) - Math.min(r, g, b) < 40 ? 0 : 255;
    }
    const pillPng = await sharp(Buffer.from(out), { raw: { width: up.width, height: up.height, channels: 1 } })
      .extend({ top: 18, bottom: 18, left: 22, right: 22, background: { r: 255, g: 255, b: 255 } })
      .withMetadata({ density: 300 })
      .png()
      .toBuffer();
    await digitWorker.setParameters({ tessedit_char_whitelist: "0123456789,KM.+", tessedit_pageseg_mode: "7" });
    const pRes = await digitWorker.recognize(pillPng);
    const val = parseCellCount(pRes.data.text || "");
    if (val !== null) {
      pred[pillKey] = val;
      conf[pillKey] = Math.round(pRes.data.confidence || 0);
    }
    return { pred, conf, ms: Date.now() - t0 };
  }

  // 1. Visual grid scanning with deterministic box-area resampling
  if (refSet && refSet.refs.length > 0) {
    const cells = detectGridCells(data, w, h, ch);
    const sums = {};
    const minConf = {};
    for (const cell of cells) {
      const insetX = Math.round(cell.w * 0.12);
      const topY = Math.round(cell.h * 0.18);
      const botH = Math.round(cell.h * 0.56);
      const vec = areaSampleRect(
        data, w, h, ch,
        { left: Math.max(0, cell.x + insetX), top: Math.max(0, cell.y + topY), width: Math.max(8, cell.w - insetX * 2), height: Math.max(8, botH) },
        refSet.vecSize, refSet.vecSize, false
      );
      const vecGray = rgbToGray(vec);
      let badgeVec = null;
      let bestRef = null;
      let bestScore = -1;
      for (const ref of refSet.refs) {
        const iconSim = ncc(vec, ref.vec);
        if (iconSim < 0.87) continue;
        if (ncc(vecGray, rgbToGray(ref.vec)) < 0.72) continue;
        let score = iconSim;
        if (ref.badgeVec) {
          if (!badgeVec) {
            badgeVec = areaSampleRect(
              data, w, h, ch,
              { left: Math.max(0, Math.round(cell.x + cell.w * 0.2)), top: Math.max(0, Math.round(cell.y + cell.h * 0.015)), width: Math.max(8, Math.round(cell.w * 0.6)), height: Math.max(8, Math.round(cell.h * 0.165)) },
              refSet.badgeW, refSet.badgeH, true
            );
          }
          const badgeSim = ncc(badgeVec, ref.badgeVec);
          if (badgeSim < 0.7) continue;
          score = iconSim * 0.65 + badgeSim * 0.35;
        }
        if (score > bestScore) { bestScore = score; bestRef = ref; }
      }
      if (!bestRef || bestScore < 0.87) continue;

      const rd = await readDigitCrop(digitWorker, data, w, h, ch, cell);
      if (rd.value === null) continue;
      sums[bestRef.key] = (sums[bestRef.key] || 0) + rd.value * (bestRef.mult || 1);
      const effConf = Math.min(rd.conf, Math.round(bestScore * 100));
      minConf[bestRef.key] = minConf[bestRef.key] === undefined ? effConf : Math.min(minConf[bestRef.key], effConf);
    }
    for (const [k, v] of Object.entries(sums)) {
      pred[k] = v;
      conf[k] = minConf[k] ?? 0;
    }
  }

  // 2. Bottom detail drawer fallback for single-item exact Owned: <digits>
  const drawerTop = Math.round(h * 0.82);
  const drawerCrop = await sharp(buf)
    .extract({ left: 0, top: drawerTop, width: w, height: h - drawerTop })
    .grayscale()
    .normalise()
    .png()
    .toBuffer();
  const dRes = await textWorker.recognize(drawerCrop);
  const dText = dRes.data.text || "";
  const ownedM = dText.match(/owned\s*[:;]?\s*(\d[\d,]*)/i);
  if (ownedM) {
    const ownedVal = parseAmt(ownedM[1]);
    for (const alias of BAG_ALIASES) {
      if (alias.patterns.some((p) => p.test(dText))) {
        if (!(alias.key in pred) && !MULTI_PACK_KEYS.has(alias.key)) {
          pred[alias.key] = ownedVal;
          conf[alias.key] = Math.round(dRes.data.confidence || 0);
        }
        break;
      }
    }
  }

  return { pred, conf, ms: Date.now() - t0 };
}

function summarize(rows) {
  let totalFields = 0, exactFields = 0, exactImages = 0, falsePositives = 0, totalMs = 0;
  const perField = {};
  const fpPerField = {};
  const confusion = {};
  const misses = [];

  for (const r of rows) {
    totalMs += r.ms;
    const tKeys = Object.keys(r.truth);
    const pKeys = Object.keys(r.pred);
    let imgOk = true;
    for (const pk of pKeys) {
      if (!(pk in r.truth)) {
        falsePositives++;
        fpPerField[pk] = (fpPerField[pk] || 0) + 1;
        imgOk = false;
      }
    }
    for (const k of tKeys) {
      totalFields++;
      perField[k] = perField[k] || { ok: 0, total: 0 };
      perField[k].total++;
      const tv = r.truth[k], pv = r.pred[k];
      if (pv === tv) { exactFields++; perField[k].ok++; }
      else {
        imgOk = false;
        misses.push({ file: r.file, field: k, truth: tv, pred: pv ?? null, conf: r.conf[k] ?? null });
        if (pv !== undefined) updateConfusionMatrix(confusion, tv, pv);
      }
    }
    if (imgOk && tKeys.length === pKeys.length) exactImages++;
  }
  return {
    totalImages: rows.length,
    exactImages,
    totalFields,
    exactFields,
    fieldAcc: totalFields ? exactFields / totalFields : 1,
    imageAcc: rows.length ? exactImages / rows.length : 1,
    falsePositives,
    fpPerField,
    avgMs: rows.length ? Math.round(totalMs / rows.length) : 0,
    perField,
    confusion,
    misses
  };
}

function printSummary(label, s, showMisses = false) {
  console.log(`\n=== ${label} (${s.totalImages} imgs) ===`);
  console.log(`Field exact-match: ${s.exactFields}/${s.totalFields} (${(s.fieldAcc * 100).toFixed(1)}%)`);
  console.log(`Image exact-match: ${s.exactImages}/${s.totalImages} (${(s.imageAcc * 100).toFixed(1)}%)`);
  console.log(`False positives: ${s.falsePositives} ${Object.keys(s.fpPerField).length ? JSON.stringify(s.fpPerField) : ""} | Avg time: ${s.avgMs} ms/img`);
  for (const [k, pf] of Object.entries(s.perField).sort()) {
    console.log(`  - ${k.padEnd(18)} ${pf.ok}/${pf.total} (${((pf.ok / pf.total) * 100).toFixed(1)}%)`);
  }
  if (Object.keys(s.confusion).length) console.log("  Digit confusions:", JSON.stringify(s.confusion));
  if (showMisses && s.misses.length) {
    console.log("  Misses:");
    for (const m of s.misses) console.log(`    - ${m.file}: ${m.field} truth=${m.truth} pred=${m.pred ?? "MISSING"} conf=${m.conf ?? "-"}`);
  }
}

async function main() {
  if (!fs.existsSync(TRUTH_PATH) || !fs.existsSync(SPLITS_PATH)) {
    console.error("Missing ocr-lab/truth.json or ocr-lab/splits.json");
    process.exit(1);
  }
  fs.mkdirSync(FAIL_DIR, { recursive: true });

  const truth = JSON.parse(fs.readFileSync(TRUTH_PATH, "utf8"));
  const splits = JSON.parse(fs.readFileSync(SPLITS_PATH, "utf8"));
  const refSet = MODE === "improved" && fs.existsSync(REFS_PATH) ? loadBinaryRefs(REFS_PATH) : null;
  if (refSet) console.log(`Loaded refs: ${REFS_PATH} (${refSet.vecSize}x${refSet.vecSize}, badge=${refSet.badgeW}x${refSet.badgeH}, ${refSet.refs.length} entries)`);

  const textWorker = await createWorker("eng", 1, { langPath: TESS_DIR, gzip: true });
  const digitWorker = MODE === "improved" ? await createWorker("eng", 1, { langPath: TESS_DIR, gzip: true }) : null;

  const allRows = [];
  const summaryBySplit = {};
  try {
    for (const splitName of ["train", "val", "test"]) {
      const files = splits[splitName] || [];
      const rows = [];
      for (const f of files) {
        const fp = path.join(SAMPLES_DIR, f);
        if (!fs.existsSync(fp)) continue;
        const buf = fs.readFileSync(fp);
        const t = truth[f] || {};
        const out = MODE === "improved"
          ? await runImprovedBuffer(textWorker, digitWorker, refSet, buf)
          : await runBaseline(textWorker, fp);
        const row = { split: splitName, file: f, truth: t, ...out };
        rows.push(row);
        allRows.push(row);

        const hasMiss = Object.entries(t).some(([k, v]) => out.pred[k] !== v) || Object.keys(out.pred).some((k) => !(k in t));
        if (hasMiss && fs.readdirSync(FAIL_DIR).length < 12) {
          const blurred = await blurTopBanner(buf);
          fs.writeFileSync(path.join(FAIL_DIR, `${MODE}-${f.replace(/\W+/g, "_")}.png`), blurred);
        }
      }
      const s = summarize(rows);
      summaryBySplit[splitName] = s;
      printSummary(`${MODE.toUpperCase()} · ${splitName.toUpperCase()}`, s, false);
    }

    // Held-out fresh check (ocr-lab/fresh/) — never tuned on!
    const freshTruthPath = path.join(FRESH_DIR, "truth.json");
    const freshFiles = fs.existsSync(FRESH_DIR)
      ? fs.readdirSync(FRESH_DIR).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort()
      : [];
    if (freshFiles.length > 0 && fs.existsSync(freshTruthPath)) {
      const freshTruth = JSON.parse(fs.readFileSync(freshTruthPath, "utf8"));
      const freshRows = [];
      for (const f of freshFiles) {
        const buf = fs.readFileSync(path.join(FRESH_DIR, f));
        const out = MODE === "improved"
          ? await runImprovedBuffer(textWorker, digitWorker, refSet, buf)
          : await runBaseline(textWorker, path.join(FRESH_DIR, f));
        const row = { split: "fresh", file: f, truth: freshTruth[f] || {}, ...out };
        freshRows.push(row);
        allRows.push(row);
      }
      const s = summarize(freshRows);
      summaryBySplit.fresh = s;
      printSummary(`${MODE.toUpperCase()} · FRESH (HELD-OUT)`, s, true);
    } else {
      console.log(`\n=== ${MODE.toUpperCase()} · FRESH (HELD-OUT) ===`);
      console.log("ocr-lab/fresh/ has no labelled screenshots yet — skipped.");
    }
  } finally {
    await textWorker.terminate();
    if (digitWorker) await digitWorker.terminate();
  }

  const outTag = argVal("--out=", path.join(OUT_DIR, `eval-${MODE}.json`));
  fs.mkdirSync(path.dirname(outTag), { recursive: true });
  fs.writeFileSync(outTag, JSON.stringify({ mode: MODE, refs: REFS_PATH, at: new Date().toISOString(), summaryBySplit, rows: allRows }, null, 2));
  console.log(`\nSaved report -> ${outTag}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
