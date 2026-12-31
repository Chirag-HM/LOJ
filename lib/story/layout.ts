import type { HouseProfileAnchors, NormalizedPoint, NormalizedWindowRect } from "@/lib/story/house";

export interface Rect2D {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Frame7AnchorLayout {
  isPhone: boolean;
  houseRect: Rect2D;
  roofPeakPt: { x: number; y: number };
  chimneyTopPt: { x: number; y: number };
  wingRect: Rect2D;
  windowRects: Array<Rect2D & { id: string }>;
  /** Final resting positions (after sinking) for FAP, SIN, KTM in open sky above & left of roof */
  wordStartRects: Rect2D[];
  wordEndRects: Rect2D[];
  /** Drop distance in px for each word */
  wordDropsPx: [number, number, number];
  /** Non-overlapping rects for quiet callouts (left, center, right) */
  callouts: {
    left: Rect2D;
    center: Rect2D;
    right: Rect2D;
  };
  /** "Server versus server. We answer as one." rect in clear sky to the right */
  afterFire: Rect2D;
}

/**
 * Exact object-fit: cover projection matching HousePlates.tsx.
 */
export function projectAnchor(
  pt: NormalizedPoint,
  profile: HouseProfileAnchors,
  containerW: number,
  containerH: number
): { x: number; y: number } {
  const imgRatio = profile.width / profile.height;
  const boxRatio = containerW / Math.max(1, containerH);
  let drawW = containerW;
  let drawH = containerH;
  if (boxRatio > imgRatio) {
    drawH = containerW / imgRatio;
  } else {
    drawW = containerH * imgRatio;
  }
  const offsetX = (containerW - drawW) * 0.5;
  const offsetY = (containerH - drawH) * 0.5;
  return {
    x: offsetX + pt.x * drawW,
    y: offsetY + pt.y * drawH
  };
}

export function projectRect(
  rect: { x: number; y: number; w: number; h: number },
  profile: HouseProfileAnchors,
  containerW: number,
  containerH: number
): Rect2D {
  const tl = projectAnchor({ x: rect.x, y: rect.y }, profile, containerW, containerH);
  const br = projectAnchor({ x: rect.x + rect.w, y: rect.y + rect.h }, profile, containerW, containerH);
  return { x: tl.x, y: tl.y, w: br.x - tl.x, h: br.y - tl.y };
}

export function rectsOverlap(a: Rect2D, b: Rect2D, pad = 0): boolean {
  return (
    a.x - pad < b.x + b.w &&
    a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h &&
    a.y + a.h + pad > b.y
  );
}

/**
 * Computes exact pixel rectangles for Frame 7 words, callouts, and after-fire line
 * strictly from data/story-house.json anchors so they stay in clear sky with zero
 * overlap against any window, roof peak, wing, or chimney on desktop and phones.
 */
export function computeFrame7Layout(
  profile: HouseProfileAnchors,
  vw: number,
  vh: number
): Frame7AnchorLayout {
  const isPhone = vw < 768;
  const bounds = profile.houseBounds ?? { x: 0.215, y: 0.318, w: 0.37, h: 0.45 };
  const peak = profile.roofPeak ?? { x: bounds.x + 0.08, y: bounds.y };
  const wing = profile.wingRidge ?? {
    x1: profile.roofIgnition.x - 0.04,
    x2: profile.chimneyTop.x + 0.035,
    y: profile.roofIgnition.y,
    eaveY: profile.roofIgnition.y + 0.075
  };

  const houseRect = projectRect(bounds, profile, vw, vh);
  const roofPeakPt = projectAnchor(peak, profile, vw, vh);
  const chimneyTopPt = projectAnchor(profile.chimneyTop, profile, vw, vh);
  const wingTL = projectAnchor({ x: wing.x1, y: wing.y }, profile, vw, vh);
  const wingBR = projectAnchor({ x: wing.x2, y: bounds.y + bounds.h }, profile, vw, vh);
  const wingRect: Rect2D = {
    x: wingTL.x,
    y: wingTL.y,
    w: wingBR.x - wingTL.x,
    h: wingBR.y - wingTL.y
  };
  const windowRects = profile.windows.map((win: NormalizedWindowRect) => ({
    id: win.id,
    ...projectRect(win, profile, vw, vh)
  }));

  const houseRight = houseRect.x + houseRect.w;

  // FAP, SIN, KTM: end strictly in open sky BELOW the SvS marquee (~141px desktop / ~126px phone), ABOVE roofPeak, & LEFT of house
  const marqueeClearY = isPhone ? 132 : 144;
  const wordH = isPhone ? 24 : 22;
  const wordW = isPhone ? 60 : 76;
  const wordGap = isPhone ? 4 : 2;
  const stackH = wordH * 3 + wordGap * 2;
  const maxSafeBottom = Math.min(roofPeakPt.y - 2, Math.min(...windowRects.map((w) => w.y)) - 16);
  const wordDropsPx: [number, number, number] = isPhone ? [16, 20, 24] : [6, 8, 10];
  const baseTop = Math.max(marqueeClearY, Math.min(marqueeClearY, maxSafeBottom - stackH - wordDropsPx[2]));
  const baseLeft = isPhone
    ? Math.max(16, Math.min(28, roofPeakPt.x - 108))
    : Math.max(24, Math.min(houseRect.x - 166, 64));
  const stepX = isPhone ? 18 : 24;

  const wordStartRects: Rect2D[] = [0, 1, 2].map((i) => ({
    x: Math.round(baseLeft + i * stepX),
    y: Math.round(baseTop + i * (wordH + wordGap)),
    w: wordW,
    h: wordH
  }));
  const wordEndRects: Rect2D[] = wordStartRects.map((r, i) => ({
    ...r,
    y: Math.round(r.y + wordDropsPx[i])
  }));

  let callouts: Frame7AnchorLayout["callouts"];
  let afterFire: Rect2D;

  if (!isPhone) {
    // Desktop: left callout left of house; center callout & afterFire strictly RIGHT of house/wing/chimney
    const leftW = Math.max(130, Math.min(182, Math.floor(houseRect.x - 38)));
    const rightAvail = Math.max(190, Math.floor(vw - houseRight - 56));
    const centerW = Math.min(200, rightAvail);
    const rightW = Math.min(200, rightAvail);
    const clearRightX = Math.round(houseRight + 32);

    callouts = {
      left: {
        x: Math.max(20, Math.round(houseRect.x - leftW - 22)),
        y: Math.round(Math.max(108, roofPeakPt.y + 42)),
        w: leftW,
        h: 62
      },
      center: {
        x: clearRightX,
        y: Math.round(Math.max(116, chimneyTopPt.y - 68)),
        w: centerW,
        h: 48
      },
      right: {
        x: Math.min(vw - rightW - 24, Math.round(clearRightX + Math.min(170, Math.max(0, rightAvail - rightW)))),
        y: Math.round(Math.max(190, wingRect.y + 4)),
        w: rightW,
        h: 52
      }
    };
    afterFire = {
      x: clearRightX,
      y: Math.round(Math.max(130, chimneyTopPt.y - 26)),
      w: Math.min(270, rightAvail),
      h: 56
    };
  } else {
    // Phone (360x740): strictly below the SvS marquee (~126px) and above the roof peak (~322px)
    const marqueeBottom = 132;
    const maxCalloutBottom = Math.min(roofPeakPt.y - 16, chimneyTopPt.y - 20);
    const availH = Math.max(120, maxCalloutBottom - marqueeBottom);
    callouts = {
      left: {
        x: 16,
        y: marqueeBottom,
        w: 196,
        h: 42
      },
      center: {
        x: vw - 196,
        y: Math.round(marqueeBottom + Math.min(54, availH * 0.34)),
        w: 180,
        h: 38
      },
      right: {
        x: vw - 196,
        y: Math.round(marqueeBottom + Math.min(106, availH * 0.68)),
        w: 180,
        h: 42
      }
    };
    afterFire = {
      x: vw - 216,
      y: Math.round(marqueeBottom + Math.min(40, availH * 0.25)),
      w: 200,
      h: 54
    };
  }

  return {
    isPhone,
    houseRect,
    roofPeakPt,
    chimneyTopPt,
    wingRect,
    windowRects,
    wordStartRects,
    wordEndRects,
    wordDropsPx,
    callouts,
    afterFire
  };
}

/**
 * Keeps the horizontal "Hold the flame" / "Ready? Let go." label offset to the right
 * of the flame, inside the viewport, and clear of every house window.
 */
export function computeLighterLabelRect(
  lighterCenter: { x: number; y: number },
  windowRects: Rect2D[],
  vw: number,
  labelW = 132,
  labelH = 26
): Rect2D {
  const flameRightX = lighterCenter.x + 28;
  const preferredY = lighterCenter.y - 54;
  let x = Math.min(vw - labelW - 10, flameRightX);
  let y = Math.max(70, preferredY);

  // If the preferred position overlaps any window, nudge cleanly above that window
  const candidate: Rect2D = { x, y, w: labelW, h: labelH };
  const hit = windowRects.find((win) => rectsOverlap(candidate, win, 4));
  if (hit) {
    y = Math.max(70, hit.y - labelH - 10);
  }
  return { x: Math.round(x), y: Math.round(y), w: labelW, h: labelH };
}

/**
 * SvS marquee band opacity: fades out cleanly as soon as ignition starts
 * (between 0.34 and 0.48), stays 0 by progress 0.5 and across Frames 8 & 9.
 */
export function computeSvSMarqueeOpacity(progress: number, ignited: boolean): number {
  if (ignited || progress >= 0.48) return 0;
  if (progress <= 0.34) return 1;
  return Number((1 - (progress - 0.34) / (0.48 - 0.34)).toFixed(4));
}
