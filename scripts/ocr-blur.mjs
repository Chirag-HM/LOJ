/**
 * Privacy helper: blurs the top banner (potential player name / status bar)
 * and optional name strip before saving any local debug crops under ocr-lab/out/.
 * Real screenshots stay local only and are gitignored.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SAMPLES_DIR = path.resolve("ocr-lab/samples");
const OUT_DIR = path.resolve("ocr-lab/out/blurred");

export async function blurTopBanner(inputBuffer, regions = null) {
  const img = sharp(inputBuffer);
  const meta = await img.metadata();
  const w = meta.width || 0;
  const h = meta.height || 0;
  if (!w || !h) return inputBuffer;

  const boxes = regions ?? [
    // Top status bar + Inventory header banner (covers names/IDs on any aspect ratio)
    { left: 0, top: 0, width: w, height: Math.max(1, Math.round(h * 0.11)) }
  ];

  const overlays = [];
  for (const b of boxes) {
    const left = Math.max(0, Math.min(w - 1, Math.round(b.left)));
    const top = Math.max(0, Math.min(h - 1, Math.round(b.top)));
    const width = Math.max(1, Math.min(w - left, Math.round(b.width)));
    const height = Math.max(1, Math.min(h - top, Math.round(b.height)));
    const patch = await sharp(inputBuffer)
      .extract({ left, top, width, height })
      .blur(18)
      .toBuffer();
    overlays.push({ input: patch, left, top });
  }

  return sharp(inputBuffer).composite(overlays).png().toBuffer();
}

async function main() {
  if (!fs.existsSync(SAMPLES_DIR)) {
    console.error("Missing ocr-lab/samples/ directory.");
    process.exit(1);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const files = fs
    .readdirSync(SAMPLES_DIR)
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f));

  for (const f of files) {
    const buf = fs.readFileSync(path.join(SAMPLES_DIR, f));
    const blurred = await blurTopBanner(buf);
    const outName = f.replace(/\.(jpe?g|webp|png)$/i, ".png");
    fs.writeFileSync(path.join(OUT_DIR, outName), blurred);
  }
  console.log(`Blurred ${files.length} sample(s) -> ocr-lab/out/blurred/`);
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
