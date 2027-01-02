import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { ALL_BAG_KEYS } from "@/lib/bag";
import {
  areaSampleRect,
  BADGE_AMBIGUOUS_GAP,
  decodeIconRefsBinary,
  ICON_REFS_MAGIC,
  ICON_REFS_VERSION,
  matchCellAgainstRefs,
  trimRightmostCluster
} from "@/lib/bag-ocr-grid";

const REFS_PATH = path.resolve("public/ocr/icon-refs.v1.bin");
const MAX_GZIP_BYTES = 40 * 1024;

describe("Compact icon-refs.v1.bin security, budget & decoder", () => {
  it("exists, is under 40 KB gzipped, and has no image magic headers", () => {
    expect(fs.existsSync(REFS_PATH)).toBe(true);
    const buf = fs.readFileSync(REFS_PATH);
    const gz = zlib.gzipSync(buf, { level: 9 });
    expect(gz.length).toBeLessThanOrEqual(MAX_GZIP_BYTES);

    // Must start with ICNR magic, never PNG/JPEG/GIF/WebP
    expect(buf.subarray(0, 4).toString("ascii")).toBe(ICON_REFS_MAGIC);
    const hexHead = buf.subarray(0, 4).toString("hex");
    expect(hexHead).not.toBe("89504e47"); // PNG
    expect(hexHead.startsWith("ffd8ff")).toBe(false); // JPEG
    expect(buf.subarray(0, 4).toString("ascii")).not.toBe("RIFF"); // WebP
    expect(buf.subarray(0, 3).toString("ascii")).not.toBe("GIF"); // GIF

    // Ensure no embedded PNG/JPEG/RIFF signatures anywhere inside the file
    expect(buf.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(-1);
    expect(buf.indexOf(Buffer.from("JFIF", "ascii"))).toBe(-1);
    expect(buf.indexOf(Buffer.from("WEBP", "ascii"))).toBe(-1);
  });

  it("decodes cleanly and contains only canonical ALL_BAG_KEYS item strings (no paths/names/UI text)", () => {
    const buf = fs.readFileSync(REFS_PATH);
    const parsed = decodeIconRefsBinary(buf);
    expect(parsed.version).toBe(ICON_REFS_VERSION);
    expect(parsed.vecSize).toBe(16);
    expect(parsed.refs.length).toBeGreaterThan(20);

    const allowed = new Set(ALL_BAG_KEYS);
    for (const item of parsed.items) {
      expect(allowed.has(item)).toBe(true);
      expect(item).not.toMatch(/[/\\]|\.jpg|\.png|\.webp|ocr-lab|owned|inventory|users/i);
    }

    // Verify header bytes before entry vectors contain zero non-item strings
    let pos = 11;
    const headerItems: string[] = [];
    for (let i = 0; i < buf[8]; i++) {
      const len = buf[pos++];
      headerItems.push(buf.subarray(pos, pos + len).toString("utf8"));
      pos += len;
    }
    expect(headerItems).toEqual(parsed.items);
    // Remaining byte length must match exact numeric entry layout (zero trailing metadata/strings)
    const vecBytes = parsed.vecSize * parsed.vecSize * 3;
    const badgeBytes = parsed.badgeW * parsed.badgeH;
    let expectedPos = pos;
    for (const r of parsed.refs) {
      expectedPos += 6 + vecBytes + (r.badgeVec ? badgeBytes : 0);
    }
    expect(expectedPos).toBe(buf.length);
  });

  it("areaSampleRect and matchCellAgainstRefs flag ambiguous multi-pack badges", () => {
    const rgba = new Uint8Array(8 * 8 * 4);
    for (let i = 0; i < 8 * 8; i++) {
      rgba[i * 4] = 100;
      rgba[i * 4 + 1] = 150;
      rgba[i * 4 + 2] = 200;
      rgba[i * 4 + 3] = 255;
    }
    const rgb = areaSampleRect(rgba, 8, 8, 4, { left: 0, top: 0, width: 8, height: 8 }, 2, 2, false);
    expect(Array.from(rgb.slice(0, 3))).toEqual([100, 150, 200]);

    const icon = new Uint8Array([10, 40, 200, 120, 50, 250]);
    const badgeA = new Uint8Array([20, 20, 200, 200, 30, 30]);
    const badgeAlmostSame = new Uint8Array([21, 20, 199, 200, 30, 31]);
    const res = matchCellAgainstRefs(
      icon,
      badgeA,
      [
        { key: "Food", mult: 10000, vec: icon, badgeVec: badgeA },
        { key: "Food", mult: 100000, vec: icon, badgeVec: badgeAlmostSame }
      ],
      0.87,
      0.7
    );
    expect(BADGE_AMBIGUOUS_GAP).toBe(0.04);
    expect(res.ambiguousBadge).toBe(true);
  });

  it("trimRightmostCluster strips stray left-side ink separated by a wide gap", () => {
    const w = 80;
    const h = 10;
    const mask = new Uint8Array(w * h).fill(255);
    // Left stray glint at x=2..5
    for (let y = 2; y < 6; y++) for (let x = 2; x <= 5; x++) mask[y * w + x] = 0;
    // Right digit at x=60..68
    for (let y = 2; y < 8; y++) for (let x = 60; x <= 68; x++) mask[y * w + x] = 0;
    const kept = trimRightmostCluster(mask, w, h);
    expect(kept).toBeGreaterThan(0);
    expect(mask[3 * w + 3]).toBe(255); // left glint removed
    expect(mask[3 * w + 62]).toBe(0); // right digit kept
  });
});
