import { execFileSync } from "node:child_process";

const IMG_EXT = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;

function main() {
  let staged = "";
  try {
    staged = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR"], {
      encoding: "utf8"
    });
  } catch (err) {
    console.error("Could not inspect staged files:", err instanceof Error ? err.message : err);
    process.exit(1);
  }

  const bad = staged
    .split(/\r?\n/)
    .map((s) => s.trim().replace(/\\/g, "/"))
    .filter((f) => f.startsWith("ocr-lab/") && IMG_EXT.test(f));

  if (bad.length > 0) {
    console.error("PRIVACY BLOCK: Refusing to commit image files under ocr-lab/:");
    for (const f of bad) console.error(`  - ${f}`);
    console.error("Unstage them with: git reset HEAD -- <file>");
    process.exit(1);
  }

  console.log("OCR privacy check passed: no images under ocr-lab/ are staged.");
}

main();
