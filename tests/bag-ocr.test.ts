import { describe, expect, it } from "vitest";
import {
  applyDigitWhitelist,
  binarizeCountRgba,
  computeNcc,
  detectGridCellsFromRgba,
  DIGIT_WHITELIST,
  extractBagMatchesWithConfidence,
  extractDrawerMatch,
  getCountCropRect,
  isLowConfidence,
  LOW_CONF_THRESHOLD,
  matchIconVector,
  OCR_ATTEMPTS,
  parseCountWithSuffix,
  sanityCheckValue
} from "@/lib/bag-ocr";

/** Generates a synthetic 4-column inventory screenshot RGBA buffer in code. */
function makeSyntheticBagRgba(w = 400, h = 880, rows = 3) {
  const data = new Uint8ClampedArray(w * h * 4);
  // Dark charcoal background ~(42,42,42)
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = 42;
    data[i * 4 + 1] = 42;
    data[i * 4 + 2] = 42;
    data[i * 4 + 3] = 255;
  }

  // Draw bright rounded-square tiles in 4 columns inside y=[0.18h..0.80h]
  const colW = 76;
  const rowH = 76;
  const gapX = 14;
  const gapY = 14;
  const startX = 27;
  const startY = 165;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < 4; c++) {
      const x0 = startX + c * (colW + gapX);
      const y0 = startY + r * (rowH + gapY);
      for (let y = y0; y < y0 + rowH; y++) {
        for (let x = x0; x < x0 + colW; x++) {
          const idx = (y * w + x) * 4;
          data[idx] = 240;
          data[idx + 1] = 145;
          data[idx + 2] = 48;
          data[idx + 3] = 255;
        }
      }
    }
  }
  return { data, w, h };
}

describe("Bag Scanner OCR helpers (synthetic images)", () => {
  it("detectGridCellsFromRgba finds all 4-column tiles in a synthetic bag image", () => {
    const { data, w, h } = makeSyntheticBagRgba(400, 880, 3);
    const cells = detectGridCellsFromRgba(data, w, h, 4);
    expect(cells).toHaveLength(12);
    expect(cells.map((c) => c.row)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2]);
    expect(cells.map((c) => c.col)).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3]);
  });

  it("getCountCropRect focuses strictly on the bottom-right count zone", () => {
    const rect = getCountCropRect({ x: 100, y: 200, w: 150, h: 150, row: 0, col: 0 });
    expect(rect.left).toBeGreaterThanOrEqual(100);
    expect(rect.top).toBeGreaterThan(290);
    expect(rect.left + rect.width).toBeLessThanOrEqual(250);
    expect(rect.top + rect.height).toBeLessThanOrEqual(350);
  });

  it("binarizeCountRgba isolates white ink and outlined_white strips bright glow far from dark stroke", () => {
    const w = 24;
    const h = 24;
    const rgba = new Uint8ClampedArray(w * h * 4);
    // Orange-yellow mid-bright background
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = 230;
      rgba[i * 4 + 1] = 170;
      rgba[i * 4 + 2] = 60;
      rgba[i * 4 + 3] = 255;
    }
    // Bright white glow patch with NO dark border (top-left)
    rgba[(2 * w + 2) * 4] = 252;
    rgba[(2 * w + 2) * 4 + 1] = 252;
    rgba[(2 * w + 2) * 4 + 2] = 252;

    // White digit pixel surrounded by dark stroke pixel (bottom-right)
    const strokeIdx = (15 * w + 15) * 4;
    rgba[strokeIdx] = 10;
    rgba[strokeIdx + 1] = 10;
    rgba[strokeIdx + 2] = 10;
    const digitIdx = (15 * w + 17) * 4;
    rgba[digitIdx] = 255;
    rgba[digitIdx + 1] = 255;
    rgba[digitIdx + 2] = 255;

    const iso = binarizeCountRgba(rgba, w * h, "white_iso", 4);
    expect(iso[15 * w + 17]).toBe(0); // white digit -> black ink
    expect(iso[0]).toBe(255); // orange bg -> white bg

    const outlined = binarizeCountRgba(rgba, w * h, "outlined_white", 4, w, h);
    expect(outlined[15 * w + 17]).toBe(0); // digit near stroke -> kept
    expect(outlined[2 * w + 2]).toBe(255); // stray bright glow -> stripped
  });

  it("parseCountWithSuffix parses commas, K/M/B suffixes, and ambiguous OCR chars", () => {
    expect(parseCountWithSuffix("20,317")).toBe(20317);
    expect(parseCountWithSuffix("888,804")).toBe(888804);
    expect(parseCountWithSuffix("1.5K")).toBe(1500);
    expect(parseCountWithSuffix("2.4M")).toBe(2400000);
    expect(parseCountWithSuffix("O8")).toBe(8);
    expect(parseCountWithSuffix("I7")).toBe(17);
    expect(parseCountWithSuffix("l5")).toBe(15);
    expect(parseCountWithSuffix("no digits")).toBeNull();
  });

  it("applyDigitWhitelist keeps only digits, comma, K, M, and dot", () => {
    expect(DIGIT_WHITELIST).toBe("0123456789,KM.");
    expect(applyDigitWhitelist("Owned: 20,317 pcs!")).toBe("20,317");
    expect(applyDigitWhitelist("1.2k?")).toBe("1.2K");
  });

  it("extractDrawerMatch maps real in-game aliases including glued labels", () => {
    expect(extractDrawerMatch("Forticlad Core Owned: 20317")).toEqual({
      key: "Forticlad Cores",
      value: 20317,
      isMultiPack: false
    });
    expect(extractDrawerMatch("Advanced Forticlad Core Owned: 407")).toEqual({
      key: "Advanced Cores",
      value: 407,
      isMultiPack: false
    });
    expect(extractDrawerMatch("Power Module Owned: 589")).toEqual({
      key: "Blue Battery",
      value: 589,
      isMultiPack: false
    });
    expect(extractDrawerMatch("Advanced Power Module Owned: 52")).toEqual({
      key: "Green Battery",
      value: 52,
      isMultiPack: false
    });
    expect(extractDrawerMatch("Common Trove Souvenir CoinOwned: 888804")).toEqual({
      key: "Common coins",
      value: 888804,
      isMultiPack: false
    });
    expect(extractDrawerMatch("1K Diamonds Owned: 18")?.isMultiPack).toBe(true);
  });

  it("extractBagMatchesWithConfidence attaches confidence and skips multi-pack drawer clobber", () => {
    const out = extractBagMatchesWithConfidence("Power Module Owned: 589", 92);
    expect(out["Blue Battery"]).toEqual({ value: 589, confidence: 92, source: "drawer" });
    const mp = extractBagMatchesWithConfidence("1K Diamonds Owned: 18", 95);
    expect(mp["Diamonds"]).toBeUndefined();
  });

  it("computeNcc and matchIconVector score identical vectors at 1.0 and reject noise", () => {
    const a = [10, 40, 200, 120, 50, 250];
    const b = [12, 42, 198, 118, 52, 248];
    const noise = [250, 10, 30, 200, 240, 15];
    expect(computeNcc(a, a)).toBeCloseTo(1, 5);
    expect(matchIconVector(b, [{ key: "Hyperalloy", mult: 1, vec: a }], 0.87)?.ref.key).toBe("Hyperalloy");
    expect(matchIconVector(noise, [{ key: "Hyperalloy", mult: 1, vec: a }], 0.87)).toBeNull();
  });

  it("sanityCheckValue and isLowConfidence enforce bounds and 85% threshold", () => {
    expect(LOW_CONF_THRESHOLD).toBe(85);
    expect(OCR_ATTEMPTS.map((a) => a.psm)).toContain("7");
    expect(OCR_ATTEMPTS.map((a) => a.psm)).toContain("8");
    expect(OCR_ATTEMPTS.map((a) => a.psm)).toContain("13");

    expect(sanityCheckValue("Diamonds", 44280, 40000)).toEqual({ ok: true });
    expect(sanityCheckValue("Diamonds", 0)).toMatchObject({ ok: false });
    expect(sanityCheckValue("Advanced Cores", 9999999)).toMatchObject({ ok: false });
    expect(sanityCheckValue("Hyperalloy", 200000, 3000)).toMatchObject({ ok: false });

    expect(isLowConfidence(84)).toBe(true);
    expect(isLowConfidence(85)).toBe(false);
    expect(isLowConfidence(95, "Over 25× higher than saved")).toBe(true);
  });
});
