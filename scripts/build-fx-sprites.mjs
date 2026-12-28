#!/usr/bin/env node
/**
 * Generates procedural fBM monochrome fire sprite sheet + 3 irregular smoke plume sprites:
 *  - public/story/fire-sheet.webp (512x256, 4 tall teardrop flame frames, <= 40 KB)
 *  - public/story/smoke-1.webp    (256x320, elongated turbulent plume, <= 20 KB)
 *  - public/story/smoke-2.webp    (256x320, elongated turbulent plume, <= 20 KB)
 *  - public/story/smoke-3.webp    (256x320, elongated turbulent plume, <= 20 KB)
 *
 * Uses built-in zlib PNG encoding + ffmpeg libwebp (zero npm dependencies).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "public/story");
const TMP_DIR = path.join(ROOT, "screenshots/.fx-tmp");
const FFMPEG = fs.existsSync("C:\\Program Files\\KeyShot12\\bin\\ffmpeg.exe")
  ? "C:\\Program Files\\KeyShot12\\bin\\ffmpeg.exe"
  : "ffmpeg";

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function writePngRgba(filePath, w, h, rgba) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    rgba.copy(raw, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw, { level: 6 })),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
  fs.writeFileSync(filePath, png);
}

function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(x * freq, y * freq, seed + o * 31) * amp;
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum / norm;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function encodeWebp(pngPath, webpPath, maxBytes, qualities = [82, 72, 62, 52, 42, 32]) {
  for (const q of qualities) {
    execFileSync(
      FFMPEG,
      [
        "-y",
        "-i",
        pngPath,
        "-frames:v",
        "1",
        "-c:v",
        "libwebp",
        "-quality",
        String(q),
        "-compression_level",
        "6",
        "-preset",
        "picture",
        webpPath
      ],
      { stdio: "ignore" }
    );
    const sz = fs.statSync(webpPath).size;
    if (sz <= maxBytes) {
      console.log(`OK   ${path.basename(webpPath).padEnd(20)} ${(sz / 1024).toFixed(1).padStart(5)} KB  q=${q}`);
      return sz;
    }
  }
  throw new Error(`Could not compress ${webpPath} under ${maxBytes} bytes`);
}

function buildFireSheet() {
  const frames = 4;
  const fw = 128;
  const fh = 256;
  const W = fw * frames;
  const H = fh;
  const rgba = Buffer.alloc(W * H * 4);

  for (let f = 0; f < frames; f++) {
    const seed = 910 + f * 73;
    const swayPhase = f * 1.57;
    for (let y = 0; y < fh; y++) {
      // v = 0 at bottom (hot base), 1 at top (sharp flickering tip)
      const v = 1 - y / (fh - 1);
      for (let x = 0; x < fw; x++) {
        const u = (x - fw * 0.5) / (fw * 0.5); // -1 .. +1
        // Narrow tall teardrop silhouette with natural flickering wind sway
        const sway = Math.sin(v * 5.8 + swayPhase) * 0.14 * v * v;
        const nWarp = (fbm(u * 2.6 + 5, v * 4.8 - f * 0.9, seed, 4) - 0.5) * 0.55;
        const nDetail = fbm(u * 6.2 + 12, v * 8.5 + f * 1.3, seed + 17, 3);

        const halfWidth = 0.58 * Math.pow(clamp01(1 - v), 0.72) * Math.pow(clamp01(v / 0.16), 0.42) + 0.04;
        const dist = Math.abs(u - sway - nWarp * (0.28 + v * 0.55)) / Math.max(0.05, halfWidth);

        // Tall vertical flame tongue energy
        let heat = clamp01(1 - dist) * clamp01((1 - v) * 1.15);
        heat = clamp01(heat + (nDetail - 0.5) * 0.34 * heat);
        // Carve crisp flickering wisps into upper flame smoothly (no seam)
        const wispMix = clamp01((v - 0.22) / 0.34);
        if (wispMix > 0) {
          const wisp = fbm((u - sway) * 5.4 + 2, v * 6.2, seed + 99, 3);
          const wispMask = clamp01((wisp - 0.22) * 1.9 + (1 - v) * 0.8);
          heat *= 1 - wispMix + wispMix * wispMask;
        }
        const alpha = clamp01(Math.pow(heat, 1.08) * 1.25);
        // Pure white incandescent core fading to cool silver-grey edges
        const lum = Math.round(135 + 120 * clamp01(Math.pow(heat, 0.58)));

        const idx = (y * W + (f * fw + x)) * 4;
        rgba[idx] = lum;
        rgba[idx + 1] = lum;
        rgba[idx + 2] = Math.min(255, lum + (lum < 230 ? 3 : 0));
        rgba[idx + 3] = Math.round(alpha * 255);
      }
    }
  }

  const pngPath = path.join(TMP_DIR, "fire-sheet.png");
  const outPath = path.join(OUT_DIR, "fire-sheet.webp");
  writePngRgba(pngPath, W, H, rgba);
  encodeWebp(pngPath, outPath, 40 * 1024);
}

function buildSmokeSprite(index) {
  const W = 256;
  const H = 320;
  const rgba = Buffer.alloc(W * H * 4);
  const seed = 4200 + index * 311;

  for (let y = 0; y < H; y++) {
    const ny = (y / (H - 1)) * 2 - 1; // -1..1
    const v = 1 - y / (H - 1);
    for (let x = 0; x < W; x++) {
      const nx = (x / (W - 1)) * 2 - 1;
      // Domain-warped elongated turbulent plume (NOT a round circle!)
      const lean = (index - 2) * 0.22 * ny;
      const wx = nx - lean + (fbm(nx * 2.2 + 3, ny * 2.4 + 7, seed + 5, 3) - 0.5) * 0.65;
      const wy = ny * 0.86 + (fbm(nx * 2.4 + 11, ny * 2.1 + 1, seed + 19, 3) - 0.5) * 0.52;

      const radDist = Math.hypot(wx * 1.28, wy * 0.96);
      const mask = clamp01(1 - Math.pow(radDist, 1.55));
      const billow = fbm(wx * 3.1 + 4, wy * 3.6 + 8, seed + 53, 5);
      const shred = fbm(wx * 6.4 + 9, wy * 5.2 + 3, seed + 101, 3);

      let density = mask * clamp01((billow - 0.26) * 1.9);
      density = clamp01(density * (0.68 + shred * 0.62));
      // Softly fade base & top so plumes stack seamlessly
      density *= clamp01(Math.sin(clamp01(v) * Math.PI) * 1.35);

      // Rich mid-to-light monochrome ash/smoke shading (lit ridge edges, darker belly)
      const lum = Math.round(118 + billow * 92 + v * 28);
      const idx = (y * W + x) * 4;
      rgba[idx] = Math.min(255, lum);
      rgba[idx + 1] = Math.min(255, lum + 2);
      rgba[idx + 2] = Math.min(255, lum + 5);
      rgba[idx + 3] = Math.round(clamp01(density * 0.92) * 255);
    }
  }

  const pngPath = path.join(TMP_DIR, `smoke-${index}.png`);
  const outPath = path.join(OUT_DIR, `smoke-${index}.webp`);
  writePngRgba(pngPath, W, H, rgba);
  encodeWebp(pngPath, outPath, 20 * 1024);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

buildFireSheet();
buildSmokeSprite(1);
buildSmokeSprite(2);
buildSmokeSprite(3);

fs.rmSync(TMP_DIR, { recursive: true, force: true });
