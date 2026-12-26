#!/usr/bin/env node
/**
 * npm run covers
 *
 * Converts PNG/JPG images placed in covers-src/ into 1200×630 WebP files
 * under 80 KB in public/images/guides/, and updates coverImage in data/guides.json.
 *
 * Zero heavy npm dependencies — uses ffmpeg (from FFMPEG_PATH, PATH, or KeyShot12).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "covers-src");
const OUT_DIR = path.join(ROOT, "public", "images", "guides");
const GUIDES_JSON = path.join(ROOT, "data", "guides.json");

const TARGET_W = 1200;
const TARGET_H = 630;
const MAX_BYTES = 80 * 1024; // 80 KB
const QUALITIES = [82, 74, 66, 58, 50, 42, 34, 26, 18, 12, 8];
const ALLOWED_EXTS = new Set([".png", ".jpg", ".jpeg"]);

const GUIDE_SLUGS = [
  "cage",
  "turmoil-surge",
  "svs-prep",
  "svs-war",
  "crystal-clash",
  "sandsea-conquest",
  "gorilla-legion",
  "alliance-duel",
  "prestige-warden",
  "moving-servers"
];
const SLUG_SET = new Set(GUIDE_SLUGS);

function findFfmpeg() {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  const candidates = [
    "ffmpeg",
    "C:\\Program Files\\KeyShot12\\bin\\ffmpeg.exe",
    "C:\\ffmpeg\\bin\\ffmpeg.exe"
  ];
  for (const bin of candidates) {
    try {
      execFileSync(bin, ["-version"], { stdio: "ignore" });
      return bin;
    } catch {
      // try next candidate
    }
  }
  return null;
}

function convertToWebp(ffmpeg, inputPath, outputPath) {
  const vf = `scale=${TARGET_W}:${TARGET_H}:force_original_aspect_ratio=increase,crop=${TARGET_W}:${TARGET_H}`;
  let bestSize = Infinity;
  let bestQuality = QUALITIES[QUALITIES.length - 1];

  for (const q of QUALITIES) {
    execFileSync(
      ffmpeg,
      [
        "-y",
        "-i",
        inputPath,
        "-vf",
        vf,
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
        outputPath
      ],
      { stdio: "ignore" }
    );
    const size = fs.statSync(outputPath).size;
    if (size < bestSize) {
      bestSize = size;
      bestQuality = q;
    }
    if (size <= MAX_BYTES) {
      return { ok: true, size, quality: q };
    }
  }
  return { ok: false, size: bestSize, quality: bestQuality };
}

function main() {
  if (!fs.existsSync(SRC_DIR)) {
    fs.mkdirSync(SRC_DIR, { recursive: true });
    console.log(`Created ${path.relative(ROOT, SRC_DIR)}/.`);
    console.log(`Add PNG/JPG files named after the 10 guides (${GUIDE_SLUGS.join(", ")}), then re-run npm run covers.`);
    return;
  }

  const entries = fs.readdirSync(SRC_DIR, { withFileTypes: true }).filter((d) => d.isFile());
  if (!entries.length) {
    console.log("covers-src/ is empty. Nothing to convert.");
    console.log(`Expected filenames (.png / .jpg / .jpeg): ${GUIDE_SLUGS.join(", ")}`);
    return;
  }

  const ffmpeg = findFfmpeg();
  if (!ffmpeg) {
    console.error("Error: ffmpeg not found. Install ffmpeg or set FFMPEG_PATH to its binary path.");
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const guides = JSON.parse(fs.readFileSync(GUIDES_JSON, "utf8"));
  const eventCards = guides?.CARDS?.events || [];

  let converted = 0;
  let updatedJson = false;
  const overLimit = [];
  const skipped = [];

  for (const entry of entries) {
    const ext = path.extname(entry.name).toLowerCase();
    const slug = path.basename(entry.name, path.extname(entry.name)).toLowerCase();
    if (!ALLOWED_EXTS.has(ext) || !SLUG_SET.has(slug)) {
      skipped.push(entry.name);
      continue;
    }

    const inputPath = path.join(SRC_DIR, entry.name);
    const outName = `${slug}.webp`;
    const outputPath = path.join(OUT_DIR, outName);

    const res = convertToWebp(ffmpeg, inputPath, outputPath);
    const kb = (res.size / 1024).toFixed(1);

    if (res.ok) {
      console.log(`OK   ${entry.name} -> public/images/guides/${outName} (${TARGET_W}x${TARGET_H}, ${kb} KB, q=${res.quality})`);
      converted++;
      const card = eventCards.find((c) => c.slug === slug || c.id === `ev-${slug}`);
      if (card) {
        const expectedPath = `/images/guides/${outName}`;
        if (card.coverImage !== expectedPath) {
          card.coverImage = expectedPath;
          updatedJson = true;
        }
      }
    } else {
      overLimit.push({ name: entry.name, outName, kb, quality: res.quality });
      console.warn(`WARN ${entry.name} could NOT reach 80 KB (smallest: ${kb} KB at q=${res.quality}). Kept unlinked in data/guides.json.`);
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    }
  }

  if (updatedJson) {
    fs.writeFileSync(GUIDES_JSON, JSON.stringify(guides, null, 2) + "\n");
    console.log("Updated data/guides.json coverImage paths.");
  }

  if (skipped.length) {
    console.log(`Skipped unrecognized file(s): ${skipped.join(", ")}`);
  }

  console.log(`\nSummary: ${converted} converted under 80 KB, ${overLimit.length} over 80 KB, ${skipped.length} skipped.`);
  if (overLimit.length) {
    console.log("Files that could NOT reach 80 KB:");
    for (const item of overLimit) {
      console.log(`  - ${item.name} (${item.kb} KB at minimum q=${item.quality})`);
    }
    process.exitCode = 1;
  }
}

main();
