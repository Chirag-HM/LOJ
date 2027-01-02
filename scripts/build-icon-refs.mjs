/**
 * Generates compact binary icon reference fingerprints (public/ocr/icon-refs.v1.bin)
 * strictly from TRAIN-split screenshots in ocr-lab/samples/ (never val/test/fresh!).
 *
 * Usage:
 *   node scripts/build-icon-refs.mjs [--size=16|24] [--badge=20x10] [--out=public/ocr/icon-refs.v1.bin]
 *
 * Format (`ICNR` v1):
 *   4B magic "ICNR", 1B version, 1B vecSize, 1B badgeW, 1B badgeH, 1B itemCount, 2B uint16LE refCount
 *   itemCount * [1B len, UTF-8 canonical item name]
 *   refCount  * [1B itemIdx, 4B uint32LE mult, 1B hasBadge, vecSize*vecSize*3 RGB bytes, optional badgeW*badgeH gray bytes]
 *
 * Privacy guarantee: contains ONLY numeric icon vectors, multipliers, and canonical ALL_BAG_KEYS names.
 * No images, no player names, no UI text, no file paths.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import sharp from "sharp";

const SAMPLES_DIR = path.resolve("ocr-lab/samples");
const SPLITS_PATH = path.resolve("ocr-lab/splits.json");

const argVal = (prefix, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
};

const VEC_SIZE = Number(argVal("--size=", "16"));
const [BADGE_W, BADGE_H] = argVal("--badge=", "20x10").split("x").map(Number);
const OUT_PATH = path.resolve(argVal("--out=", "public/ocr/icon-refs.v1.bin"));

const MULTI_PACK_KEYS = new Set([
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

// Canonical train-split cell positions (strictly verified in train split only).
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
      { row: 3, col: 0, key: "Stamina", mult: 10 },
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
      { row: 3, col: 1, key: "Hero Shards", mult: 1 },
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

/** Exact same pure box-area downsampler used in lib/bag-ocr-grid.ts (no sharp/canvas drift). */
function areaSampleRect(data, srcW, srcH, channels, rect, dstW, dstH, grayscale) {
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

      let sumR = 0, sumG = 0, sumB = 0, weight = 0;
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
  const maxBandH = Math.round(w * 0.24);
  const rawBands = [];
  let inBand = false, b0 = 0;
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

function encodeBinary(refs, vecSize, badgeW, badgeH) {
  const items = Array.from(new Set(refs.map((r) => r.key))).sort();
  const itemIdxMap = new Map(items.map((k, i) => [k, i]));
  const enc = new TextEncoder();

  const headerParts = [Buffer.from("ICNR", "ascii")];
  const meta = Buffer.alloc(7);
  meta[0] = 1; // version
  meta[1] = vecSize;
  meta[2] = badgeW;
  meta[3] = badgeH;
  meta[4] = items.length;
  meta.writeUInt16LE(refs.length, 5);
  headerParts.push(meta);

  for (const name of items) {
    const nb = Buffer.from(enc.encode(name));
    headerParts.push(Buffer.from([nb.length]), nb);
  }

  for (const r of refs) {
    const entryMeta = Buffer.alloc(6);
    entryMeta[0] = itemIdxMap.get(r.key);
    entryMeta.writeUInt32LE(r.mult, 1);
    entryMeta[5] = r.badgeVec ? 1 : 0;
    headerParts.push(entryMeta, Buffer.from(r.vec));
    if (r.badgeVec) headerParts.push(Buffer.from(r.badgeVec));
  }

  return { buf: Buffer.concat(headerParts), items };
}

async function main() {
  if (!Number.isFinite(VEC_SIZE) || VEC_SIZE < 8 || VEC_SIZE > 32) {
    throw new Error(`Invalid --size=${VEC_SIZE} (use 8..32)`);
  }
  const splits = JSON.parse(fs.readFileSync(SPLITS_PATH, "utf8"));
  const trainSet = new Set(splits.train || []);

  const refs = [];
  for (const tpl of TRAIN_TEMPLATES) {
    if (!trainSet.has(tpl.file)) {
      throw new Error(`Refusing to extract icon ref from non-train file: ${tpl.file}`);
    }
    const { data, info } = await sharp(fs.readFileSync(path.join(SAMPLES_DIR, tpl.file)))
      .toColorspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });
    const cells = detectGridCells(data, info.width, info.height, info.channels);
    for (const item of tpl.items) {
      const cell = cells.find((c) => c.row === item.row && c.col === item.col);
      if (!cell) throw new Error(`Missing cell r${item.row}c${item.col} in ${tpl.file} for ${item.key}`);
      const insetX = Math.round(cell.w * 0.12);
      const topY = Math.round(cell.h * 0.18);
      const botH = Math.round(cell.h * 0.56);
      const vec = areaSampleRect(
        data,
        info.width,
        info.height,
        info.channels,
        {
          left: Math.max(0, cell.x + insetX),
          top: Math.max(0, cell.y + topY),
          width: Math.max(8, cell.w - insetX * 2),
          height: Math.max(8, botH)
        },
        VEC_SIZE,
        VEC_SIZE,
        false
      );
      const badgeVec = MULTI_PACK_KEYS.has(item.key)
        ? areaSampleRect(
            data,
            info.width,
            info.height,
            info.channels,
            {
              left: Math.max(0, Math.round(cell.x + cell.w * 0.2)),
              top: Math.max(0, Math.round(cell.y + cell.h * 0.015)),
              width: Math.max(8, Math.round(cell.w * 0.6)),
              height: Math.max(8, Math.round(cell.h * 0.165))
            },
            BADGE_W,
            BADGE_H,
            true
          )
        : undefined;
      refs.push({ key: item.key, mult: item.mult, vec, badgeVec });
    }
  }

  const { buf, items } = encodeBinary(refs, VEC_SIZE, BADGE_W, BADGE_H);
  const gz = zlib.gzipSync(buf, { level: 9 });

  // Also compare equivalent compact JSON gzipped size so we always ship the smaller format
  const jsonBuf = Buffer.from(
    JSON.stringify({
      v: 1,
      s: VEC_SIZE,
      bw: BADGE_W,
      bh: BADGE_H,
      items,
      refs: refs.map((r) => [
        items.indexOf(r.key),
        r.mult,
        Buffer.from(r.vec).toString("base64"),
        r.badgeVec ? Buffer.from(r.badgeVec).toString("base64") : null
      ])
    })
  );
  const jsonGz = zlib.gzipSync(jsonBuf, { level: 9 });

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, buf);

  console.log(`Built ${OUT_PATH}`);
  console.log(`  vecSize=${VEC_SIZE}x${VEC_SIZE}, badge=${BADGE_W}x${BADGE_H}, items=${items.length}, refs=${refs.length}`);
  console.log(`  BIN:  ${buf.length} B raw | ${gz.length} B gzipped (${(gz.length / 1024).toFixed(2)} KB gz)`);
  console.log(`  JSON: ${jsonBuf.length} B raw | ${jsonGz.length} B gzipped (${(jsonGz.length / 1024).toFixed(2)} KB gz)`);
  if (gz.length > 40 * 1024) {
    console.warn(`  WARN: exceeds 40 KB gzipped budget!`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
