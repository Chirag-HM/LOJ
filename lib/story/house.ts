export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface NormalizedWindowRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HouseProfileAnchors {
  width: number;
  height: number;
  horizonY: number;
  roofPeak?: NormalizedPoint;
  houseBounds?: { x: number; y: number; w: number; h: number };
  wingRidge?: { x1: number; x2: number; y: number; eaveY: number };
  roofIgnition: NormalizedPoint;
  chimneyTop: NormalizedPoint;
  porchLantern: NormalizedPoint;
  windows: NormalizedWindowRect[];
}

export interface StoryHouseData {
  desktop: HouseProfileAnchors;
  mobile: HouseProfileAnchors;
  plates: string[];
}

const inUnit = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;

function validateProfile(label: string, raw: unknown, errors: string[]) {
  if (!raw || typeof raw !== "object") {
    errors.push(`${label}: must be an object`);
    return;
  }
  const p = raw as Partial<HouseProfileAnchors>;
  if (typeof p.width !== "number" || p.width <= 0) errors.push(`${label}.width invalid`);
  if (typeof p.height !== "number" || p.height <= 0) errors.push(`${label}.height invalid`);
  if (!inUnit(p.horizonY)) errors.push(`${label}.horizonY must be in [0, 1]`);

  for (const key of ["roofIgnition", "chimneyTop", "porchLantern"] as const) {
    const pt = p[key];
    if (!pt || !inUnit(pt.x) || !inUnit(pt.y)) {
      errors.push(`${label}.${key} must have x,y in [0, 1]`);
    }
  }

  if (!Array.isArray(p.windows) || p.windows.length < 5) {
    errors.push(`${label}.windows must have at least 5 window rects`);
    return;
  }
  p.windows.forEach((win, i) => {
    if (!win || typeof win.id !== "string" || !inUnit(win.x) || !inUnit(win.y) || !inUnit(win.w) || !inUnit(win.h)) {
      errors.push(`${label}.windows[${i}] has invalid coordinates`);
    } else if (win.x + win.w > 1 || win.y + win.h > 1) {
      errors.push(`${label}.windows[${i}] extends beyond [0, 1] bounds`);
    }
  });
}

export function validateStoryHouseData(raw: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") return { ok: false, errors: ["story-house must be an object"] };
  const d = raw as Partial<StoryHouseData>;
  validateProfile("desktop", d.desktop, errors);
  validateProfile("mobile", d.mobile, errors);
  if (!Array.isArray(d.plates) || d.plates.length !== 9) {
    errors.push("plates must list all 9 house plate names");
  }
  return { ok: errors.length === 0, errors };
}
