/**
 * Local Bag Scanner OCR evaluation harness (NOT part of the website bundle).
 * Run with: npm run ocr:eval -- --mode=baseline|improved
 * Compares pipeline output against ocr-lab/truth.json across train / val / test splits.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { createWorker } from "tesseract.js";
import { blurTopBanner } from "./ocr-blur.mjs";

const SAMPLES_DIR = path.resolve("ocr-lab/samples");
const TRUTH_PATH = path.resolve("ocr-lab/truth.json");
const SPLITS_PATH = path.resolve("ocr-lab/splits.json");
const OUT_DIR = path.resolve("ocr-lab/out");
const FAIL_DIR = path.join(OUT_DIR, "failures");
const REFS_PATH = path.resolve("ocr-lab/refs/icon-refs.json");
const TESS_DIR = path.resolve("public/tesseract");

const modeArg = process.argv.find((a) => a.startsWith("--mode="));
const MODE = modeArg ? modeArg.split("=")[1] : "baseline";

const ALL_BAG_KEYS = [
  "Forticlad Cores", "Advanced Cores", "Hyperalloy",
  "Hero Shards", "Diamonds", "VIP Points",
  "Data Disks", "Planet Coins", "Gears", "Magnets", "Bolts", "Potential Coils",
  "Common coins", "Rare coins", "Precious coins", "Legendary coins",
  "Seal of Wisdom", "Seal of Knowledge", "Lightning Card", "Blue Battery", "Green Battery",
  "Food", "Wood", "Steel", "Gasoline", "Gold Card"
];

// In-game label aliases (mirrors lib/bag-ocr.ts)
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
  { key: "Bolts", patterns: [/equipment\s*part/i, /bolts?/i] },
  { key: "Diamonds", patterns: [/diamonds?/i] }
];

function parseAmt(s) {
  const m = String(s ?? "")
    .trim()
    .replace(/,/g, "")
    .replace(/[\s]+/g, "")
    .match(/^(\d*\.?\d+)([kmb])?$/i);
  if (!m) return 0;
  const mult = { k: 1e3, m: 1e6, b: 1e9 };
  return Math.round(parseFloat(m[1]) * (mult[(m[2] || "").toLowerCase()] || 1));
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

async function runBaseline(worker, filePath) {
  const t0 = Date.now();
  const buf = fs.readFileSync(filePath);
  const meta = await sharp(buf).metadata();
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(meta.width || 1, meta.height || 1));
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

/** Improved pipeline helpers (mirrors browser lib/bag-ocr.ts) */
function computeNcc(a, b) {
  let sumA = 0, sumB = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { sumA += a[i]; sumB += b[i]; }
  const meanA = sumA / n;
  const meanB = sumB / n;
  let num = 0, denA = 0, denB = 0;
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

function parseCellCount(raw) {
  const cleaned = String(raw || "")
    .toUpperCase()
    .replace(/[^0-9,KM.]/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/,+/g, ",");
  const m = cleaned.match(/(\d[\d,]*)(?:\.(\d+))?\s*([KM])?/);
  if (!m) return null;
  const numStr = m[1].replace(/,/g, "") + (m[2] ? `.${m[2]}` : "");
  const val = parseFloat(numStr);
  if (!Number.isFinite(val) || val <= 0) return null;
  if (m[3] === "K") return Math.round(val * 1000);
  if (m[3] === "M") return Math.round(val * 1e6);
  return Math.round(val);
}

/**
 * Detects visible 4-column inventory tile cells inside a screenshot using row/column
 * background-contrast projection (ignores header, tabs, and bottom detail drawer).
 */
async function detectGridCells(buf) {
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const ch = info.channels;

  // Grid region starts below Inventory+tabs (~16% of height) and ends above bottom drawer (~82% of height)
  const yStart = Math.round(h * 0.16);
  const yEnd = Math.round(h * 0.84);
  const rowActive = new Uint8Array(h);

  for (let y = yStart; y < yEnd; y++) {
    let bright = 0;
    for (let x = Math.round(w * 0.06); x < Math.round(w * 0.94); x += 3) {
      const idx = (y * w + x) * ch;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      // Background charcoal is ~(40,40,40) to ~(55,55,55) with low saturation
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (maxC > 95 || (maxC - minC) > 25) bright++;
    }
    const samples = Math.floor((w * 0.88) / 3);
    if (bright / Math.max(1, samples) > 0.25) rowActive[y] = 1;
  }

  // Group contiguous active row bands into tile rows
  const bands = [];
  let inBand = false;
  let b0 = 0;
  for (let y = yStart; y < yEnd; y++) {
    if (rowActive[y] && !inBand) { inBand = true; b0 = y; }
    else if (!rowActive[y] && inBand) {
      inBand = false;
      if (y - b0 >= Math.round(w * 0.12) && y - b0 <= Math.round(w * 0.28)) {
        bands.push([b0, y]);
      }
    }
  }
  if (inBand && yEnd - b0 >= Math.round(w * 0.12) && yEnd - b0 <= Math.round(w * 0.28)) {
    bands.push([b0, yEnd]);
  }

  // Detect 4 horizontal column spans using vertical active profile across detected bands
  if (!bands.length) return [];
  const colCount = new Float32Array(w);
  for (const [ry0, ry1] of bands) {
    for (let y = ry0; y < ry1; y += 2) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * ch;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        if (maxC > 95 || (maxC - minC) > 25) colCount[x]++;
      }
    }
  }
  const maxCol = Math.max(...colCount) || 1;
  const cols = [];
  inBand = false;
  for (let x = Math.round(w * 0.04); x < Math.round(w * 0.96); x++) {
    const active = colCount[x] / maxCol > 0.35;
    if (active && !inBand) { inBand = true; b0 = x; }
    else if (!active && inBand) {
      inBand = false;
      if (x - b0 >= Math.round(w * 0.14) && x - b0 <= Math.round(w * 0.26)) {
        cols.push([b0, x]);
      }
    }
  }
  if (inBand && Math.round(w * 0.96) - b0 >= Math.round(w * 0.14)) {
    cols.push([b0, Math.round(w * 0.96)]);
  }
  if (cols.length !== 4) return [];

  const cells = [];
  for (let rIdx = 0; rIdx < bands.length; rIdx++) {
    const [y0, y1] = bands[rIdx];
    for (let cIdx = 0; cIdx < cols.length; cIdx++) {
      const [x0, x1] = cols[cIdx];
      // Verify cell actually contains an item (not empty trailing slot)
      let nonBg = 0, total = 0;
      for (let y = y0 + 8; y < y1 - 8; y += 6) {
        for (let x = x0 + 8; x < x1 - 8; x += 6) {
          const idx = (y * w + x) * ch;
          const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
          const minC = Math.min(data[idx], data[idx + 1], data[idx + 2]);
          if (maxC > 90 || (maxC - minC) > 22) nonBg++;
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

/**
 * Extracts a normalized 24x24 RGB center fingerprint (skips top badge + bottom count)
 * so icon matching handles identical item art across any rarity/scroll position.
 */
async function extractCellVector(buf, cell) {
  const insetX = Math.round(cell.w * 0.12);
  const topY = Math.round(cell.h * 0.18);
  const botH = Math.round(cell.h * 0.56);
  const raw = await sharp(buf)
    .extract({
      left: Math.max(0, cell.x + insetX),
      top: Math.max(0, cell.y + topY),
      width: Math.max(8, cell.w - insetX * 2),
      height: Math.max(8, botH)
    })
    .resize(24, 24, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer();
  return Array.from(raw);
}

/**
 * Preprocesses a cell's bottom-right count region specifically for bold white
 * outlined game digits: crops tightly, isolates bright white ink (optionally
 * verifying dark stroke neighbors to remove white lids/glow orbs), inverts to
 * crisp black-on-white, upscales 3x, sets 300 DPI, and pads with white border.
 */
async function preprocessCountCrop(buf, cell, variant = "outlined_white") {
  const cw = cell.w;
  const ch = cell.h;
  const left = Math.max(0, Math.round(cell.x + cw * 0.08));
  const top = Math.max(0, Math.round(cell.y + ch * 0.70));
  const width = Math.max(12, Math.round(cw * 0.88));
  const height = Math.max(12, Math.round(ch * 0.27));

  const scale = 3;
  const { data, info } = await sharp(buf)
    .extract({ left, top, width, height })
    .resize(width * scale, height * scale, { kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const iw = info.width;
  const ih = info.height;
  const chn = info.channels;
  const out = Buffer.alloc(iw * ih, 255);

  if (variant === "outlined_white") {
    // 1. Find dark black stroke pixels surrounding every true digit
    const isDark = new Uint8Array(iw * ih);
    for (let i = 0; i < iw * ih; i++) {
      const r = data[i * chn], g = data[i * chn + 1], b = data[i * chn + 2];
      if (Math.max(r, g, b) < 88) isDark[i] = 1;
    }
    // 2. Keep bright neutral white pixels that have a dark outline pixel within ~10px
    const rad = 10;
    for (let y = 0; y < ih; y++) {
      for (let x = 0; x < iw; x++) {
        const i = y * iw + x;
        const r = data[i * chn], g = data[i * chn + 1], b = data[i * chn + 2];
        const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
        if (minC > 180 && maxC - minC < 48) {
          let nearDark = false;
          const y0 = Math.max(0, y - rad), y1 = Math.min(ih - 1, y + rad);
          const x0 = Math.max(0, x - rad), x1 = Math.min(iw - 1, x + rad);
          for (let yy = y0; yy <= y1 && !nearDark; yy += 2) {
            if (isDark[yy * iw + x]) nearDark = true;
          }
          for (let xx = x0; xx <= x1 && !nearDark; xx += 2) {
            if (isDark[y * iw + xx]) nearDark = true;
          }
          if (nearDark) out[i] = 0;
        }
      }
    }
  } else {
    for (let i = 0; i < iw * ih; i++) {
      const r = data[i * chn], g = data[i * chn + 1], b = data[i * chn + 2];
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC - minC;
      if (variant === "white_iso") {
        out[i] = minC > 188 && sat < 45 ? 0 : 255;
      } else {
        out[i] = minC > 160 && sat < 62 ? 0 : 255;
      }
    }
  }

  return sharp(out, { raw: { width: iw, height: ih, channels: 1 } })
    .extend({ top: 18, bottom: 18, left: 22, right: 22, background: { r: 255, g: 255, b: 255 } })
    .withMetadata({ density: 300 })
    .png()
    .toBuffer();
}

async function readDigitCrop(digitWorker, buf, cell) {
  let best = { value: null, conf: 0, text: "" };
  const attempts = [
    { variant: "white_iso", psm: "7" },
    { variant: "white_soft", psm: "7" },
    { variant: "outlined_white", psm: "7" },
    { variant: "outlined_white", psm: "8" },
    { variant: "white_soft", psm: "13" }
  ];
  for (const att of attempts) {
    await digitWorker.setParameters({
      tessedit_char_whitelist: "0123456789,KM.",
      tessedit_pageseg_mode: att.psm
    });
    const crop = await preprocessCountCrop(buf, cell, att.variant);
    const res = await digitWorker.recognize(crop);
    const text = (res.data.text || "").trim();
    const val = parseCellCount(text);
    const conf = Math.round(res.data.confidence || 0);
    if (val !== null && conf > best.conf) {
      best = { value: val, conf, text };
    }
    if (best.value !== null && best.conf >= 88) break;
  }
  return best;
}

async function runImproved(textWorker, digitWorker, iconRefs, filePath) {
  const t0 = Date.now();
  const buf = fs.readFileSync(filePath);
  const meta = await sharp(buf).metadata();
  const w = meta.width || 0;
  const h = meta.height || 0;

  const pred = {};
  const conf = {};

  // 1. Grid cells + icon matching + digit-only OCR
  if (iconRefs.length > 0) {
    const cells = await detectGridCells(buf);
    const sums = {};
    const minConf = {};
    for (const cell of cells) {
      const vec = await extractCellVector(buf, cell);
      let bestRef = null;
      let bestSim = -1;
      for (const ref of iconRefs) {
        const sim = computeNcc(vec, ref.vec);
        if (sim > bestSim) {
          bestSim = sim;
          bestRef = ref;
        }
      }
      if (!bestRef || bestSim < 0.87) continue;

      const rd = await readDigitCrop(digitWorker, buf, cell);
      if (rd.value === null) continue;
      const weighted = rd.value * (bestRef.mult || 1);
      sums[bestRef.key] = (sums[bestRef.key] || 0) + weighted;
      const effConf = Math.min(rd.conf, Math.round(bestSim * 100));
      minConf[bestRef.key] = minConf[bestRef.key] === undefined ? effConf : Math.min(minConf[bestRef.key], effConf);
    }
    for (const [k, v] of Object.entries(sums)) {
      pred[k] = v;
      conf[k] = minConf[k] ?? 0;
    }
  }

  // 2. Bottom detail drawer fallback/boost for single-item exact Owned: <digits>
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
        // Don't overwrite a multi-pack total (Diamonds, Bolts) with a single stack count
        if (!(alias.key in pred) && !["Diamonds", "Bolts", "Food", "Wood", "Steel", "Gasoline", "Gold Card"].includes(alias.key)) {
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
  let totalFields = 0;
  let exactFields = 0;
  let totalImages = rows.length;
  let exactImages = 0;
  let falsePositives = 0;
  let totalMs = 0;
  const perField = {};
  const lowConf = [];
  const confusion = {};

  for (const r of rows) {
    totalMs += r.ms;
    const tKeys = Object.keys(r.truth);
    const pKeys = Object.keys(r.pred);
    let imgOk = true;

    for (const pk of pKeys) {
      if (!(pk in r.truth)) {
        falsePositives++;
        imgOk = false;
      }
    }

    for (const k of tKeys) {
      totalFields++;
      perField[k] = perField[k] || { ok: 0, total: 0 };
      perField[k].total++;
      const tv = r.truth[k];
      const pv = r.pred[k];
      if (pv === tv) {
        exactFields++;
        perField[k].ok++;
      } else {
        imgOk = false;
        if (pv !== undefined) updateConfusionMatrix(confusion, tv, pv);
      }
      if (r.conf[k] !== undefined && r.conf[k] < 85) {
        lowConf.push({ file: r.file, field: k, conf: r.conf[k], truth: tv, pred: pv ?? null });
      }
    }

    if (imgOk && tKeys.length === pKeys.length) exactImages++;
  }

  return {
    totalImages,
    exactImages,
    totalFields,
    exactFields,
    fieldAcc: totalFields ? exactFields / totalFields : 1,
    imageAcc: totalImages ? exactImages / totalImages : 1,
    falsePositives,
    avgMs: totalImages ? Math.round(totalMs / totalImages) : 0,
    perField,
    lowConf,
    confusion
  };
}

async function main() {
  if (!fs.existsSync(TRUTH_PATH) || !fs.existsSync(SPLITS_PATH)) {
    console.error("Missing ocr-lab/truth.json or ocr-lab/splits.json");
    process.exit(1);
  }
  fs.mkdirSync(FAIL_DIR, { recursive: true });

  const truth = JSON.parse(fs.readFileSync(TRUTH_PATH, "utf8"));
  const splits = JSON.parse(fs.readFileSync(SPLITS_PATH, "utf8"));
  const iconRefs =
    MODE === "improved" && fs.existsSync(REFS_PATH)
      ? JSON.parse(fs.readFileSync(REFS_PATH, "utf8"))
      : [];

  const textWorker = await createWorker("eng", 1, { langPath: TESS_DIR, gzip: true });
  const digitWorker =
    MODE === "improved"
      ? await createWorker("eng", 1, { langPath: TESS_DIR, gzip: true })
      : null;

  if (digitWorker) {
    await digitWorker.setParameters({
      tessedit_char_whitelist: "0123456789,KM.",
      tessedit_pageseg_mode: "7"
    });
  }

  const allRows = [];
  try {
    for (const splitName of ["train", "val", "test"]) {
      const files = splits[splitName] || [];
      const rows = [];
      for (const f of files) {
        const fp = path.join(SAMPLES_DIR, f);
        if (!fs.existsSync(fp)) continue;
        const t = truth[f] || {};
        const out =
          MODE === "improved"
            ? await runImproved(textWorker, digitWorker, iconRefs, fp)
            : await runBaseline(textWorker, fp);
        const row = { split: splitName, file: f, truth: t, ...out };
        rows.push(row);
        allRows.push(row);

        // Save blurred failure preview for worst misses
        const hasMiss =
          Object.entries(t).some(([k, v]) => out.pred[k] !== v) ||
          Object.keys(out.pred).some((k) => !(k in t));
        if (hasMiss && fs.readdirSync(FAIL_DIR).length < 12) {
          const blurred = await blurTopBanner(fs.readFileSync(fp));
          fs.writeFileSync(path.join(FAIL_DIR, `${MODE}-${f.replace(/\W+/g, "_")}.png`), blurred);
        }
      }
      const s = summarize(rows);
      console.log(`\n=== ${MODE.toUpperCase()} · ${splitName.toUpperCase()} (${s.totalImages} imgs) ===`);
      console.log(`Field exact-match: ${s.exactFields}/${s.totalFields} (${(s.fieldAcc * 100).toFixed(1)}%)`);
      console.log(`Image exact-match: ${s.exactImages}/${s.totalImages} (${(s.imageAcc * 100).toFixed(1)}%)`);
      console.log(`False positives: ${s.falsePositives} | Avg time: ${s.avgMs} ms/img`);
      for (const [k, pf] of Object.entries(s.perField).sort()) {
        console.log(`  - ${k.padEnd(18)} ${pf.ok}/${pf.total} (${((pf.ok / pf.total) * 100).toFixed(1)}%)`);
      }
      if (Object.keys(s.confusion).length) {
        console.log("  Digit confusions:", JSON.stringify(s.confusion));
      }
    }
  } finally {
    await textWorker.terminate();
    if (digitWorker) await digitWorker.terminate();
  }

  const report = { mode: MODE, at: new Date().toISOString(), rows: allRows };
  fs.writeFileSync(path.join(OUT_DIR, `eval-${MODE}.json`), JSON.stringify(report, null, 2));
  console.log(`\nSaved report -> ocr-lab/out/eval-${MODE}.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
