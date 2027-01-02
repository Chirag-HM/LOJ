/**
 * Builds local icon reference fingerprints ONLY from TRAIN-split screenshots
 * so val and test remain strictly untouched for honest evaluation.
 * Saves to ocr-lab/refs/icon-refs.json (gitignored — real game pixels stay local).
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SAMPLES_DIR = path.resolve("ocr-lab/samples");
const SPLITS_PATH = path.resolve("ocr-lab/splits.json");
const REFS_DIR = path.resolve("ocr-lab/refs");
const REFS_PATH = path.join(REFS_DIR, "icon-refs.json");

// Known train-split cell positions (row, col) and their denomination multiplier.
// Strictly derived from train-split images only (no val/test images touched!).
const TRAIN_TEMPLATES = [
  {
    file: "Forticlad Core.jpg",
    items: [
      { row: 0, col: 0, key: "Diamonds", mult: 1 },
      { row: 0, col: 1, key: "Diamonds", mult: 10 },
      { row: 0, col: 2, key: "Diamonds", mult: 50 },
      { row: 0, col: 3, key: "Diamonds", mult: 100 },
      { row: 1, col: 0, key: "Diamonds", mult: 1000 },
      { row: 1, col: 1, key: "Advanced Cores", mult: 1 },
      { row: 1, col: 2, key: "Hyperalloy", mult: 1 },
      { row: 1, col: 3, key: "Forticlad Cores", mult: 1 },
      { row: 4, col: 2, key: "Food", mult: 1000 },
      { row: 4, col: 3, key: "Food", mult: 10000 },
      { row: 5, col: 0, key: "Wood", mult: 1000 },
      { row: 5, col: 1, key: "Wood", mult: 10000 },
      { row: 5, col: 2, key: "Wood", mult: 100000 }
    ]
  },
  {
    file: "359e36d5-696d-4745-a31f-3c4e801af3df.jpg",
    items: [
      { row: 4, col: 2, key: "Food", mult: 100000 },
      { row: 4, col: 3, key: "Food", mult: 1000000 }
    ]
  },
  {
    file: "6294dad2-b772-4361-b266-4a28a80e12ea.jpg",
    items: [
      { row: 1, col: 2, key: "Steel", mult: 100 },
      { row: 1, col: 3, key: "Steel", mult: 1000 },
      { row: 2, col: 0, key: "Steel", mult: 10000 },
      { row: 2, col: 1, key: "Gasoline", mult: 100 },
      { row: 2, col: 2, key: "Gasoline", mult: 1000 },
      { row: 2, col: 3, key: "Gasoline", mult: 10000 },
      { row: 3, col: 0, key: "Gasoline", mult: 100000 },
      { row: 3, col: 1, key: "Gasoline", mult: 1000000 },
      { row: 3, col: 2, key: "VIP Points", mult: 10 },
      { row: 3, col: 3, key: "Bolts", mult: 10 },
      { row: 4, col: 0, key: "Bolts", mult: 100 }
    ]
  },
  {
    file: "Gear.jpg",
    items: [
      { row: 0, col: 1, key: "Gears", mult: 1 },
      { row: 0, col: 2, key: "Magnets", mult: 1 },
      { row: 0, col: 3, key: "Potential Coils", mult: 1 }
    ]
  },
  {
    file: "planet coin.jpg",
    items: [
      { row: 0, col: 2, key: "Blue Battery", mult: 1 },
      { row: 0, col: 3, key: "Green Battery", mult: 1 },
      { row: 3, col: 2, key: "Planet Coins", mult: 1 }
    ]
  },
  {
    file: "common trove.jpg",
    items: [
      { row: 1, col: 3, key: "Common coins", mult: 1 },
      { row: 2, col: 0, key: "Rare coins", mult: 1 },
      { row: 2, col: 1, key: "Precious coins", mult: 1 },
      { row: 2, col: 2, key: "Legendary coins", mult: 1 }
    ]
  },
  {
    file: "Wisdom Tome.jpg",
    items: [
      { row: 2, col: 3, key: "Seal of Knowledge", mult: 1 },
      { row: 3, col: 0, key: "Seal of Wisdom", mult: 1 }
    ]
  }
];

async function detectGridCells(buf) {
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const ch = info.channels;
  const yStart = Math.round(h * 0.16);
  const yEnd = Math.round(h * 0.84);
  const rowActive = new Uint8Array(h);

  for (let y = yStart; y < yEnd; y++) {
    let bright = 0;
    let samples = 0;
    for (let x = Math.round(w * 0.06); x < Math.round(w * 0.94); x += 3) {
      const idx = (y * w + x) * ch;
      const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
      const minC = Math.min(data[idx], data[idx + 1], data[idx + 2]);
      if (maxC > 95 || maxC - minC > 25) bright++;
      samples++;
    }
    if (samples > 0 && bright / samples > 0.14) rowActive[y] = 1;
  }

  const minBandH = Math.round(w * 0.145);
  const maxBandH = Math.round(w * 0.28);
  const rawBands = [];
  let inBand = false;
  let b0 = 0;
  for (let y = yStart; y < yEnd; y++) {
    if (rowActive[y] && !inBand) { inBand = true; b0 = y; }
    else if (!rowActive[y] && inBand) {
      inBand = false;
      if (y - b0 >= minBandH && y - b0 <= maxBandH) rawBands.push([b0, y]);
    }
  }
  if (inBand && yEnd - b0 >= minBandH && yEnd - b0 <= maxBandH) rawBands.push([b0, yEnd]);
  if (!rawBands.length) return [];

  let bands = rawBands;
  if (rawBands.length >= 3) {
    const pitches = [];
    for (let i = 1; i < rawBands.length; i++) pitches.push(rawBands[i][0] - rawBands[i - 1][0]);
    const sorted = [...pitches].sort((a, b) => a - b);
    const medianPitch = sorted[Math.floor(sorted.length / 2)];
    if (medianPitch > 0) {
      bands = [rawBands[0]];
      for (let i = 1; i < rawBands.length; i++) {
        if (rawBands[i][0] - rawBands[i - 1][0] <= medianPitch * 1.12) bands.push(rawBands[i]);
        else break;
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
  inBand = false;
  for (let x = Math.round(w * 0.04); x < Math.round(w * 0.96); x++) {
    const active = colCount[x] / maxCol > 0.35;
    if (active && !inBand) { inBand = true; b0 = x; }
    else if (!active && inBand) {
      inBand = false;
      if (x - b0 >= Math.round(w * 0.14) && x - b0 <= Math.round(w * 0.26)) cols.push([b0, x]);
    }
  }
  if (inBand && Math.round(w * 0.96) - b0 >= Math.round(w * 0.14)) cols.push([b0, Math.round(w * 0.96)]);
  if (cols.length !== 4) return [];

  const cells = [];
  for (let rIdx = 0; rIdx < bands.length; rIdx++) {
    const [y0, y1] = bands[rIdx];
    for (let cIdx = 0; cIdx < cols.length; cIdx++) {
      const [x0, x1] = cols[cIdx];
      cells.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, row: rIdx, col: cIdx });
    }
  }
  return cells;
}

const MULTI_PACK_KEYS = new Set([
  "Diamonds", "VIP Points", "Bolts", "Food", "Wood", "Steel", "Gasoline", "Gold Card"
]);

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

/** Center-top denomination badge fingerprint (immune to top-right red notification dots). */
async function extractBadgeVector(buf, cell) {
  const left = Math.max(0, Math.round(cell.x + cell.w * 0.2));
  const top = Math.max(0, Math.round(cell.y + cell.h * 0.015));
  const width = Math.max(8, Math.round(cell.w * 0.6));
  const height = Math.max(8, Math.round(cell.h * 0.165));
  const raw = await sharp(buf)
    .extract({ left, top, width, height })
    .resize(28, 12, { fit: "fill" })
    .grayscale()
    .raw()
    .toBuffer();
  return Array.from(raw);
}

async function main() {
  const splits = JSON.parse(fs.readFileSync(SPLITS_PATH, "utf8"));
  const trainSet = new Set(splits.train || []);
  fs.mkdirSync(REFS_DIR, { recursive: true });

  const refs = [];
  for (const tpl of TRAIN_TEMPLATES) {
    if (!trainSet.has(tpl.file)) {
      throw new Error(`Refusing to extract icon ref from non-train file: ${tpl.file}`);
    }
    const buf = fs.readFileSync(path.join(SAMPLES_DIR, tpl.file));
    const cells = await detectGridCells(buf);
    console.log(`${tpl.file}: detected ${cells.length} grid slots (${Math.round(cells.length / 4)} rows)`);
    for (const item of tpl.items) {
      const cell = cells.find((c) => c.row === item.row && c.col === item.col);
      if (!cell) {
        console.warn(`  WARN: missing cell r${item.row} c${item.col} for ${item.key}`);
        continue;
      }
      const vec = await extractCellVector(buf, cell);
      const badgeVec = MULTI_PACK_KEYS.has(item.key) ? await extractBadgeVector(buf, cell) : undefined;
      refs.push({
        key: item.key,
        mult: item.mult,
        label: `${item.key}×${item.mult}`,
        vec,
        ...(badgeVec ? { badgeVec } : {})
      });
    }
  }

  fs.writeFileSync(REFS_PATH, JSON.stringify(refs));
  console.log(`Saved ${refs.length} icon refs -> ${REFS_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
