/**
 * Bootstrap labelling helper for new screenshots dropped into ocr-lab/samples/.
 * Runs the current OCR pipeline and writes predictions into ocr-lab/truth.json
 * ONLY for files not yet labelled (unless --overwrite is passed).
 */
import fs from "node:fs";
import path from "node:path";
import { createWorker } from "tesseract.js";

const SAMPLES_DIR = path.resolve("ocr-lab/samples");
const TRUTH_PATH = path.resolve("ocr-lab/truth.json");
const TESS_DIR = path.resolve("public/tesseract");
const overwrite = process.argv.includes("--overwrite");

// Mirrors ALL_BAG_KEYS in lib/bag.ts
const ALL_BAG_KEYS = [
  "Forticlad Cores", "Advanced Cores", "Hyperalloy",
  "Hero Shards", "Diamonds", "VIP Points",
  "Data Disks", "Planet Coins", "Gears", "Magnets", "Bolts", "Potential Coils",
  "Common coins", "Rare coins", "Precious coins", "Legendary coins",
  "Seal of Wisdom", "Seal of Knowledge", "Lightning Card", "Blue Battery", "Green Battery",
  "Food", "Wood", "Steel", "Gasoline", "Gold Card"
];

function parseAmt(s) {
  const m = String(s ?? "").trim().replace(/,/g, "").match(/^(\d*\.?\d+)\s*([kmb])?$/i);
  if (!m) return 0;
  const mult = { k: 1e3, m: 1e6, b: 1e9 };
  return parseFloat(m[1]) * (mult[(m[2] || "").toLowerCase()] || 1);
}

function extractBagMatches(text) {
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

async function main() {
  if (!fs.existsSync(SAMPLES_DIR)) {
    console.error("Missing ocr-lab/samples/ directory.");
    process.exit(1);
  }
  const truth = fs.existsSync(TRUTH_PATH)
    ? JSON.parse(fs.readFileSync(TRUTH_PATH, "utf8"))
    : {};

  const files = fs
    .readdirSync(SAMPLES_DIR)
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
    .sort();

  const todo = files.filter((f) => overwrite || !(f in truth));
  if (!todo.length) {
    console.log("All samples already exist in ocr-lab/truth.json (pass --overwrite to replace).");
    return;
  }

  const worker = await createWorker("eng", 1, { langPath: TESS_DIR, gzip: true });
  try {
    for (const f of todo) {
      const res = await worker.recognize(path.join(SAMPLES_DIR, f));
      truth[f] = extractBagMatches(res.data.text || "");
      console.log(`Bootstrapped ${f}: ${Object.keys(truth[f]).length} field(s)`);
    }
  } finally {
    await worker.terminate();
  }

  fs.writeFileSync(TRUTH_PATH, JSON.stringify(truth, null, 2) + "\n");
  console.log(`Saved ${TRUTH_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
