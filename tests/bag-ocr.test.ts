import { describe, expect, it } from "vitest";
import {
  applyDigitWhitelist,
  BAG_MULTI_PACK_KEYS,
  binarizeCountRgba,
  computeNcc,
  detectGridCellsFromRgba,
  detectTopPillScreen,
  DIGIT_WHITELIST,
  DIGIT_WHITELIST_WITH_PLUS,
  extractBagMatchesWithConfidence,
  extractDrawerMatch,
  getCountCropRect,
  getTopPillTitleRect,
  getTopPillValueRect,
  isLowConfidence,
  LOW_CONF_THRESHOLD,
  matchIconVector,
  OCR_ATTEMPTS,
  parseCountDetail,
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

  it("handles capped 999,999+ counts, 1M packs, Precision Gear, and VIP Points multi-pack", () => {
    expect(DIGIT_WHITELIST_WITH_PLUS).toBe("0123456789,KM.+");
    expect(parseCountDetail("999,999+")).toEqual({ value: 999999, capped: true });
    expect(parseCountDetail("1,482")).toEqual({ value: 1482, capped: false });
    expect(parseCountWithSuffix("999,999+")).toBe(999999);
    expect(parseCountWithSuffix("1M")).toBe(1_000_000);

    expect(extractDrawerMatch("Precision Gear Owned: 7880")).toEqual({
      key: "Gears",
      value: 7880,
      isMultiPack: false
    });
    expect(extractDrawerMatch("Seal of Wisdom Tome Owned: 2257")).toEqual({
      key: "Seal of Wisdom",
      value: 2257,
      isMultiPack: false
    });
    expect(extractDrawerMatch("Seal of Knowledge Tome Owned: 1905")).toEqual({
      key: "Seal of Knowledge",
      value: 1905,
      isMultiPack: false
    });
    expect(BAG_MULTI_PACK_KEYS.has("VIP Points")).toBe(true);
    expect(extractDrawerMatch("10 VIP Points Owned: 40")?.isMultiPack).toBe(true);
    expect(extractBagMatchesWithConfidence("10 VIP Points Owned: 40", 94)["VIP Points"]).toBeUndefined();
  });

  it("detectTopPillScreen identifies Satellite List and Power Armor Hangar with bounded crops", () => {
    expect(detectTopPillScreen("Satellite List")).toBe("Data Disks");
    expect(detectTopPillScreen("Power Armor Hangar")).toBe("Lightning Card");
    expect(detectTopPillScreen("Inventory")).toBeNull();

    const titleRect = getTopPillTitleRect(726, 1600);
    const valRect = getTopPillValueRect(726, 1600);
    expect(titleRect.left + titleRect.width).toBeLessThanOrEqual(valRect.left);
    expect(valRect.left + valRect.width).toBeLessThan(726);
    expect(valRect.top + valRect.height).toBeLessThan(200);
  });

  it("detectGridCellsFromRgba keeps 1-item trailing row on 645x1398 and drops pitch-jumped drawer icon", () => {
    const w = 645;
    const h = 1398;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      data[i * 4] = 42;
      data[i * 4 + 1] = 42;
      data[i * 4 + 2] = 42;
      data[i * 4 + 3] = 255;
    }

    const colW = 122;
    const rowH = 115;
    const gapX = 20;
    const pitchY = 143;
    const startX = 48;
    const startY = 269;

    const paintTile = (x0: number, y0: number, r = 240, g = 145, b = 48) => {
      for (let y = y0; y < y0 + rowH; y++) {
        for (let x = x0; x < x0 + colW; x++) {
          const idx = (y * w + x) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
    };

    // 3 full rows + red dot on row 0 col 1
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        paintTile(startX + c * (colW + gapX), startY + r * pitchY);
      }
    }
    paintTile(startX + (colW + gapX) + colW - 14, startY, 230, 40, 40);

    // 1-item trailing row (e.g., 100 Bolts) at regular pitch
    paintTile(startX, startY + 3 * pitchY);

    // Drawer preview icon further down (pitch jump > 1.12x)
    paintTile(startX, startY + 3 * pitchY + 195);

    const cells = detectGridCellsFromRgba(data, w, h, 4);
    expect(cells).toHaveLength(13); // 12 full + 1 trailing; drawer icon dropped!
    expect(cells.filter((c) => c.row === 3)).toHaveLength(1);
    expect(cells.some((c) => c.row === 4)).toBe(false);
  });

  it("detectGridCellsFromRgba skips bright tab bar and keeps bottom row on wider 953x1599 no-drawer screens", () => {
    const w = 953;
    const h = 1599;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      data[i * 4] = 42;
      data[i * 4 + 1] = 42;
      data[i * 4 + 2] = 42;
      data[i * 4 + 3] = 255;
    }

    // Active white tab bar & full-width underline ending at y=330
    for (let y = 255; y <= 330; y++) {
      for (let x = 20; x < w - 20; x++) {
        const idx = (y * w + x) * 4;
        data[idx] = 235;
        data[idx + 1] = 235;
        data[idx + 2] = 235;
      }
    }

    // 6 full rows of tiles extending down past 0.84h (no bottom drawer)
    const colW = 172;
    const rowH = 172;
    const gapX = 39;
    const pitchY = 211;
    const startX = 68;
    const startY = 348;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        const x0 = startX + c * (colW + gapX);
        const y0 = startY + r * pitchY;
        for (let y = y0; y < Math.min(h, y0 + rowH); y++) {
          for (let x = x0; x < x0 + colW; x++) {
            const idx = (y * w + x) * 4;
            data[idx] = 240;
            data[idx + 1] = 145;
            data[idx + 2] = 48;
          }
        }
      }
    }

    const cells = detectGridCellsFromRgba(data, w, h, 4);
    expect(cells).toHaveLength(24);
  });
});
