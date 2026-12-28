#!/usr/bin/env node
/**
 * Builds all 18 original monochrome layered cottage WebP plates into public/story/house/
 * strictly aligned to normalized anchors in data/story-house.json.
 *
 * Uses headless Chrome for crisp transparent SVG rasterization + ffmpeg libwebp encoding.
 * Enforces <= 60 KB per plate and <= 300 KB total across all 18 plates.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/story-house.json"), "utf8"));
const OUT_DIR = path.join(ROOT, "public/story/house");
const TMP_DIR = path.join(ROOT, "screenshots/.plates-tmp");
const FFMPEG = fs.existsSync("C:\\Program Files\\KeyShot12\\bin\\ffmpeg.exe")
  ? "C:\\Program Files\\KeyShot12\\bin\\ffmpeg.exe"
  : "ffmpeg";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_SINGLE = 60 * 1024;
const MAX_TOTAL = 300 * 1024;

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildSvg(plate, profile, variant) {
  const W = profile.width;
  const H = profile.height;
  const hy = profile.horizonY * H;
  const rng = seeded(variant === "desktop" ? 24801 : 24802);

  // Derive exact house silhouette coordinates from normalized anchors
  const gLeft = profile.windows.find((w) => w.id === "ground-left");
  const gRight = profile.windows.find((w) => w.id === "ground-right");
  const pLeft = profile.windows.find((w) => w.id === "porch-left");
  const pRight = profile.windows.find((w) => w.id === "porch-right");
  const gableWin = profile.windows.find((w) => w.id === "gable-main");
  const roundWin = profile.windows.find((w) => w.id === "attic-round");
  const wingWin = profile.windows.find((w) => w.id === "wing-window");

  const mainX1 = profile.houseBounds.x * W;
  const mainX2 = (gRight.x + gRight.w + 0.016) * W;
  const mainPeakX = profile.roofPeak.x * W;
  const mainPeakY = profile.roofPeak.y * H;
  const mainEaveY = (gableWin.y + gableWin.h + 0.008) * H;
  const baseY = (profile.houseBounds.y + profile.houseBounds.h) * H;

  const porchX1 = mainX2 - 4;
  const porchX2 = (pRight.x + pRight.w + 0.008) * W;
  const porchRoofY = (pLeft.y - 0.032) * H;
  const porchFloorY = baseY - H * 0.008;
  const railTopY = baseY - H * 0.042;

  // Lower right wing: exactly 60% of main gable height with pitched roof & chimney on its ridge
  const wingX1 = profile.wingRidge.x1 * W;
  const wingX2 = profile.wingRidge.x2 * W;
  const wingRidgeY = profile.wingRidge.y * H;
  const wingEaveY = profile.wingRidge.eaveY * H;

  const chimW = (variant === "desktop" ? 0.022 : 0.034) * W;
  const chimX = profile.chimneyTop.x * W - chimW * 0.5;
  const chimTopY = profile.chimneyTop.y * H;

  const shedX1 = wingX2 - 4;
  const shedX2 = (profile.houseBounds.x + profile.houseBounds.w) * W;
  const shedTopY = wingEaveY + H * 0.048;
  const shedEaveY = wingEaveY + H * 0.088;

  // Purely visual porch door centered neatly between porch windows (no anchor stored)
  const doorCx = (pLeft.x + pLeft.w + pRight.x) * 0.5 * W;
  const doorW = (variant === "desktop" ? 0.016 : 0.022) * W;
  const doorH = H * 0.066;
  const doorTopY = porchFloorY - doorH;

  const lanX = profile.porchLantern.x * W;
  const lanY = profile.porchLantern.y * H;

  // Common defs (subtle film grain filter, soft vignette, bloom)
  const header = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  const footer = `</svg>`;

  if (plate === "sky") {
    let stars = "";
    const count = variant === "desktop" ? 68 : 48;
    for (let i = 0; i < count; i++) {
      const sx = Math.round(rng() * W);
      const sy = Math.round(rng() * hy * 0.85);
      const sr = (0.9 + rng() * 1.9).toFixed(1);
      const so = (0.25 + rng() * 0.65).toFixed(2);
      stars += `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="#e6e6e6" opacity="${so}"/>`;
    }
    return `${header}
      <defs>
        <linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#050506"/>
          <stop offset="56%" stop-color="#141416"/>
          <stop offset="86%" stop-color="#28282b"/>
          <stop offset="100%" stop-color="#171719"/>
        </linearGradient>
        <radialGradient id="vig" cx="50%" cy="46%" r="68%">
          <stop offset="48%" stop-color="rgba(0,0,0,0)"/>
          <stop offset="100%" stop-color="rgba(0,0,0,0.72)"/>
        </radialGradient>
        <filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope="0.09"/></feComponentTransfer></filter>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#skyG)"/>
      <ellipse cx="${mainPeakX}" cy="${hy * 0.92}" rx="${W * 0.34}" ry="${H * 0.16}" fill="#323236" opacity="0.28"/>
      ${stars}
      <rect width="${W}" height="${H}" filter="url(#g)"/>
      <rect width="${W}" height="${H}" fill="url(#vig)"/>
    ${footer}`;
  }

  if (plate === "treeline-and-fog") {
    let ridge = `M0,${H}`;
    let ridge2 = `M0,${H}`;
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * W;
      const pine = (rng() * 0.08 + (i % 3 === 0 ? 0.03 : 0)) * H;
      const y = hy - H * 0.015 - pine * (0.45 + 0.55 * Math.sin(i * 0.42 + 0.7) ** 2);
      ridge += ` L${x.toFixed(1)},${y.toFixed(1)}`;
      const y2 = hy - H * 0.005 - rng() * 0.055 * H;
      ridge2 += ` L${x.toFixed(1)},${y2.toFixed(1)}`;
    }
    ridge += ` L${W},${H} Z`;
    ridge2 += ` L${W},${H} Z`;
    return `${header}
      <defs>
        <linearGradient id="fog1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#8b8b90" stop-opacity="0"/>
          <stop offset="45%" stop-color="#a8a8ad" stop-opacity="0.26"/>
          <stop offset="100%" stop-color="#2c2c30" stop-opacity="0"/>
        </linearGradient>
        <filter id="fb"><feGaussianBlur stdDeviation="16"/></filter>
      </defs>
      <path d="${ridge}" fill="#17171a"/>
      <ellipse cx="${W * 0.25}" cy="${hy - H * 0.01}" rx="${W * 0.36}" ry="${H * 0.065}" fill="#b8b8bc" opacity="0.16" filter="url(#fb)"/>
      <ellipse cx="${W * 0.78}" cy="${hy - H * 0.018}" rx="${W * 0.32}" ry="${H * 0.055}" fill="#c6c6ca" opacity="0.14" filter="url(#fb)"/>
      <path d="${ridge2}" fill="#0c0c0e"/>
      <rect x="0" y="${hy - H * 0.08}" width="${W}" height="${H * 0.16}" fill="url(#fog1)"/>
    ${footer}`;
  }

  if (plate === "field") {
    let blades = "";
    const bladeCount = variant === "desktop" ? 420 : 280;
    for (let i = 0; i < bladeCount; i++) {
      const bx = rng() * W;
      const by = hy + rng() * (H - hy);
      const bh = (0.018 + rng() * 0.045) * H * (0.5 + ((by - hy) / (H - hy)) * 1.1);
      const lean = (rng() - 0.5) * bh * 0.65;
      const tone = Math.round(28 + rng() * 52);
      blades += `<path d="M${bx.toFixed(1)},${by.toFixed(1)} Q${(bx + lean * 0.5).toFixed(1)},${(by - bh * 0.55).toFixed(1)} ${(bx + lean).toFixed(1)},${(by - bh).toFixed(1)}" stroke="rgb(${tone},${tone},${tone})" stroke-width="${(1.4 + rng() * 2.2).toFixed(1)}" stroke-linecap="round" fill="none" opacity="0.65"/>`;
    }
    return `${header}
      <defs>
        <linearGradient id="fldG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#19191c"/>
          <stop offset="30%" stop-color="#101012"/>
          <stop offset="100%" stop-color="#050506"/>
        </linearGradient>
      </defs>
      <path d="M0,${hy} Q${W * 0.3},${hy - H * 0.012} ${W * 0.55},${hy + H * 0.005} T${W},${hy - H * 0.008} L${W},${H} L0,${H} Z" fill="url(#fldG)"/>
      ${blades}
      <path d="M0,${hy} Q${W * 0.3},${hy - H * 0.012} ${W * 0.55},${hy + H * 0.005} T${W},${hy - H * 0.008}" stroke="rgba(180,180,184,0.18)" stroke-width="2" fill="none"/>
    ${footer}`;
  }

  if (plate === "house-body") {
    // Detailed clapboards
    let clapboards = "";
    for (let y = mainEaveY + 12; y < baseY; y += H * 0.014) {
      clapboards += `<line x1="${mainX1}" y1="${y.toFixed(1)}" x2="${mainX2}" y2="${y.toFixed(1)}" stroke="rgba(210,210,214,0.08)" stroke-width="1.2"/>`;
    }
    for (let y = wingEaveY + 12; y < baseY; y += H * 0.014) {
      clapboards += `<line x1="${wingX1}" y1="${y.toFixed(1)}" x2="${wingX2}" y2="${y.toFixed(1)}" stroke="rgba(210,210,214,0.07)" stroke-width="1.2"/>`;
    }
    // Roof shingle courses on central steep gable + right wing
    let shingles = "";
    for (let r = 0; r < 10; r++) {
      const f = r / 10;
      const y = mainPeakY + f * (mainEaveY - mainPeakY);
      const half = f * ((mainX2 - mainX1) * 0.56);
      shingles += `<line x1="${(mainPeakX - half).toFixed(1)}" y1="${y.toFixed(1)}" x2="${(mainPeakX + half).toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(220,220,224,0.09)" stroke-width="1.4"/>`;
    }
    // Stone chimney masonry (down to pitched wing ridge)
    let stones = "";
    for (let sy = chimTopY + 12; sy < wingRidgeY + H * 0.025; sy += H * 0.014) {
      const off = (Math.floor(sy) % 2) * (chimW * 0.25);
      stones += `<line x1="${chimX}" y1="${sy.toFixed(1)}" x2="${chimX + chimW}" y2="${sy.toFixed(1)}" stroke="rgba(215,215,220,0.22)" stroke-width="1.2"/>`;
      stones += `<line x1="${chimX + chimW * 0.48 - off * 0.4}" y1="${sy.toFixed(1)}" x2="${chimX + chimW * 0.48 - off * 0.4}" y2="${(sy + H * 0.016).toFixed(1)}" stroke="rgba(215,215,220,0.18)" stroke-width="1.2"/>`;
    }
    // Porch railings & balusters
    let balusters = "";
    const bStep = Math.max(12, (porchX2 - porchX1) / 14);
    for (let bx = porchX1 + 14; bx < porchX2 - 10; bx += bStep) {
      if (Math.abs(bx - doorCx) < doorW * 0.85) continue;
      balusters += `<line x1="${bx.toFixed(1)}" y1="${railTopY}" x2="${bx.toFixed(1)}" y2="${porchFloorY}" stroke="#4e4e52" stroke-width="3"/>`;
    }
    // Window cross mullions drawn cleanly over dark recesses
    let winFrames = "";
    for (const win of profile.windows) {
      const wx = win.x * W, wy = win.y * H, ww = win.w * W, wh = win.h * H;
      if (win.id === "attic-round") {
        const cx = wx + ww / 2, cy = wy + wh / 2, rad = Math.min(ww, wh) / 2;
        winFrames += `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="#0c0c0e" stroke="#6c6c70" stroke-width="3.2"/>`;
        winFrames += `<line x1="${cx - rad}" y1="${cy}" x2="${cx + rad}" y2="${cy}" stroke="#121215" stroke-width="2.6"/>`;
        winFrames += `<line x1="${cx}" y1="${cy - rad}" x2="${cx}" y2="${cy + rad}" stroke="#121215" stroke-width="2.6"/>`;
      } else {
        winFrames += `<rect x="${wx - 3}" y="${wy - 3}" width="${ww + 6}" height="${wh + 6}" fill="#0b0b0d" stroke="#5e5e62" stroke-width="2.8"/>`;
        winFrames += `<rect x="${wx - 5}" y="${wy + wh}" width="${ww + 10}" height="6" fill="#46464a"/>`;
        winFrames += `<line x1="${wx + ww / 2}" y1="${wy}" x2="${wx + ww / 2}" y2="${wy + wh}" stroke="#141417" stroke-width="3"/>`;
        winFrames += `<line x1="${wx}" y1="${wy + wh / 2}" x2="${wx + ww}" y2="${wy + wh / 2}" stroke="#141417" stroke-width="3"/>`;
      }
    }
    return `${header}
      <defs>
        <linearGradient id="wallG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#222225"/>
          <stop offset="100%" stop-color="#111113"/>
        </linearGradient>
        <linearGradient id="roofG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2d2d31"/>
          <stop offset="100%" stop-color="#141417"/>
        </linearGradient>
      </defs>
      <!-- Stone chimney rising directly from the pitched wing ridge -->
      <rect x="${chimX}" y="${chimTopY}" width="${chimW}" height="${wingRidgeY - chimTopY + H * 0.035}" fill="#2b2b2f" stroke="#626266" stroke-width="2"/>
      <rect x="${chimX - 6}" y="${chimTopY - 8}" width="${chimW + 12}" height="12" fill="#3a3a3f" stroke="#76767b" stroke-width="1.8"/>
      ${stones}
      <!-- Lean-to shed on far right -->
      <polygon points="${shedX1},${shedTopY} ${shedX2},${shedEaveY} ${shedX2},${baseY} ${shedX1},${baseY}" fill="#17171a" stroke="#525256" stroke-width="2"/>
      <line x1="${shedX1 - 4}" y1="${shedTopY - 4}" x2="${shedX2 + 12}" y2="${shedEaveY + 4}" stroke="#727277" stroke-width="6" stroke-linecap="round"/>
      <!-- Lower right wing (~60% height of main gable) with pitched roof & shingle lines -->
      <polygon points="${wingX1 - 10},${wingRidgeY} ${wingX2 + 10},${wingRidgeY} ${wingX2 + 18},${wingEaveY} ${wingX1 - 14},${wingEaveY}" fill="url(#roofG)" stroke="#727278" stroke-width="2.6" stroke-linejoin="round"/>
      <line x1="${wingX1 - 10}" y1="${wingRidgeY}" x2="${wingX2 + 10}" y2="${wingRidgeY}" stroke="#8d8d94" stroke-width="2.8"/>
      <line x1="${wingX1 - 11}" y1="${wingRidgeY + (wingEaveY - wingRidgeY) * 0.34}" x2="${wingX2 + 13}" y2="${wingRidgeY + (wingEaveY - wingRidgeY) * 0.34}" stroke="rgba(220,220,224,0.12)" stroke-width="1.4"/>
      <line x1="${wingX1 - 12}" y1="${wingRidgeY + (wingEaveY - wingRidgeY) * 0.67}" x2="${wingX2 + 15}" y2="${wingRidgeY + (wingEaveY - wingRidgeY) * 0.67}" stroke="rgba(220,220,224,0.12)" stroke-width="1.4"/>
      <rect x="${wingX1}" y="${wingEaveY}" width="${wingX2 - wingX1}" height="${baseY - wingEaveY}" fill="url(#wallG)" stroke="#555559" stroke-width="2"/>
      <!-- Covered front porch wall & pitched roof -->
      <rect x="${porchX1}" y="${porchRoofY + 12}" width="${porchX2 - porchX1}" height="${baseY - porchRoofY - 12}" fill="#18181b" stroke="#505054" stroke-width="1.8"/>
      <polygon points="${porchX1 - 12},${porchRoofY - 16} ${porchX2 + 14},${porchRoofY + 8} ${porchX2 + 18},${porchRoofY + 20} ${porchX1 - 12},${porchRoofY + 12}" fill="#2b2b2f" stroke="#727276" stroke-width="2"/>
      <!-- Porch door frame -->
      <rect x="${doorCx - doorW / 2}" y="${doorTopY}" width="${doorW}" height="${doorH}" fill="#242428" stroke="#747479" stroke-width="2.4"/>
      <rect x="${doorCx - doorW * 0.34}" y="${doorTopY + 10}" width="${doorW * 0.68}" height="${doorH * 0.38}" fill="none" stroke="#525256" stroke-width="1.8"/>
      <circle cx="${doorCx + doorW * 0.28}" cy="${doorTopY + doorH * 0.56}" r="3.5" fill="#d0d0d4"/>
      <!-- Porch columns & railings -->
      <rect x="${porchX1 + 2}" y="${porchRoofY + 12}" width="9" height="${porchFloorY - porchRoofY - 12}" fill="#454549"/>
      <rect x="${porchX2 - 11}" y="${porchRoofY + 12}" width="9" height="${porchFloorY - porchRoofY - 12}" fill="#454549"/>
      <line x1="${porchX1}" y1="${railTopY}" x2="${doorCx - doorW * 0.72}" y2="${railTopY}" stroke="#6c6c70" stroke-width="5"/>
      <line x1="${doorCx + doorW * 0.72}" y1="${railTopY}" x2="${porchX2}" y2="${railTopY}" stroke="#6c6c70" stroke-width="5"/>
      ${balusters}
      <rect x="${porchX1 - 8}" y="${porchFloorY}" width="${porchX2 - porchX1 + 16}" height="10" fill="#3a3a3e"/>
      <!-- Main two-storey farmhouse body & steep central gable -->
      <rect x="${mainX1}" y="${mainEaveY}" width="${mainX2 - mainX1}" height="${baseY - mainEaveY}" fill="url(#wallG)" stroke="#5c5c61" stroke-width="2"/>
      <polygon points="${mainX1 - 24},${mainEaveY + 14} ${mainPeakX},${mainPeakY} ${mainX2 + 24},${mainEaveY + 14}" fill="url(#roofG)" stroke="#7c7c82" stroke-width="3.5" stroke-linejoin="round"/>
      ${clapboards}
      ${shingles}
      <!-- Corner trim -->
      <rect x="${mainX1}" y="${mainEaveY}" width="10" height="${baseY - mainEaveY}" fill="#323236"/>
      <rect x="${mainX2 - 10}" y="${mainEaveY}" width="10" height="${baseY - mainEaveY}" fill="#323236"/>
      ${winFrames}
    ${footer}`;
  }

  if (plate === "windows-lit" || plate === "windows-blowout") {
    const isBlow = plate === "windows-blowout";
    let shapes = "";
    let glows = "";
    for (const win of profile.windows) {
      const wx = win.x * W, wy = win.y * H, ww = win.w * W, wh = win.h * H;
      if (win.id === "attic-round") {
        const cx = wx + ww / 2, cy = wy + wh / 2, rad = Math.min(ww, wh) / 2 - 2;
        glows += `<circle cx="${cx}" cy="${cy}" r="${rad * (isBlow ? 2.1 : 1.7)}" fill="${isBlow ? "#ffffff" : "#dcdce0"}" opacity="${isBlow ? 0.18 : 0.1}"/>`;
        glows += `<circle cx="${cx}" cy="${cy}" r="${rad * (isBlow ? 1.55 : 1.32)}" fill="${isBlow ? "#ffffff" : "#dcdce0"}" opacity="${isBlow ? 0.34 : 0.2}"/>`;
        shapes += `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${isBlow ? "#ffffff" : "#cfd0d4"}"/>`;
        shapes += `<line x1="${cx - rad}" y1="${cy}" x2="${cx + rad}" y2="${cy}" stroke="#121215" stroke-width="2.6"/>`;
        shapes += `<line x1="${cx}" y1="${cy - rad}" x2="${cx}" y2="${cy + rad}" stroke="#121215" stroke-width="2.6"/>`;
      } else {
        glows += `<rect x="${wx - 18}" y="${wy - 18}" width="${ww + 36}" height="${wh + 36}" rx="12" fill="${isBlow ? "#ffffff" : "#d4d5d9"}" opacity="${isBlow ? 0.16 : 0.1}"/>`;
        glows += `<rect x="${wx - 8}" y="${wy - 8}" width="${ww + 16}" height="${wh + 16}" rx="6" fill="${isBlow ? "#ffffff" : "#d4d5d9"}" opacity="${isBlow ? 0.34 : 0.2}"/>`;
        shapes += `<rect x="${wx + 2}" y="${wy + 2}" width="${ww - 4}" height="${wh - 4}" fill="${isBlow ? "#ffffff" : "#cfd0d4"}"/>`;
        shapes += `<line x1="${wx + ww / 2}" y1="${wy}" x2="${wx + ww / 2}" y2="${wy + wh}" stroke="#141417" stroke-width="3"/>`;
        shapes += `<line x1="${wx}" y1="${wy + wh / 2}" x2="${wx + ww}" y2="${wy + wh / 2}" stroke="#141417" stroke-width="3"/>`;
      }
    }
    return `${header}
      ${glows}
      ${shapes}
    ${footer}`;
  }

  if (plate === "tree") {
    const tx = mainX1 - (variant === "desktop" ? 0.085 : 0.065) * W;
    const ty = baseY + H * 0.01;
    const s = variant === "desktop" ? 1 : 0.72;
    return `${header}
      <g stroke="#111114" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M${tx},${ty} C${tx - 8 * s},${ty - 140 * s} ${tx + 12 * s},${ty - 260 * s} ${tx - 16 * s},${ty - 390 * s}" stroke-width="${28 * s}"/>
        <path d="M${tx - 2 * s},${ty - 210 * s} C${tx - 60 * s},${ty - 265 * s} ${tx - 120 * s},${ty - 295 * s} ${tx - 180 * s},${ty - 355 * s}" stroke-width="${14 * s}"/>
        <path d="M${tx - 4 * s},${ty - 260 * s} C${tx + 58 * s},${ty - 305 * s} ${tx + 110 * s},${ty - 335 * s} ${tx + 150 * s},${ty - 410 * s}" stroke-width="${12 * s}"/>
        <path d="M${tx - 12 * s},${ty - 340 * s} C${tx - 60 * s},${ty - 405 * s} ${tx - 95 * s},${ty - 445 * s} ${tx - 125 * s},${ty - 505 * s}" stroke-width="${9 * s}"/>
        <path d="M${tx - 14 * s},${ty - 375 * s} C${tx + 18 * s},${ty - 430 * s} ${tx + 38 * s},${ty - 465 * s} ${tx + 56 * s},${ty - 525 * s}" stroke-width="${8 * s}"/>
        <path d="M${tx - 115 * s},${ty - 292 * s} L${tx - 168 * s},${ty - 270 * s} M${tx - 140 * s},${ty - 320 * s} L${tx - 148 * s},${ty - 390 * s}" stroke-width="${5 * s}"/>
        <path d="M${tx + 96 * s},${ty - 330 * s} L${tx + 152 * s},${ty - 318 * s} M${tx + 118 * s},${ty - 365 * s} L${tx + 114 * s},${ty - 430 * s}" stroke-width="${5 * s}"/>
      </g>
      <g stroke="rgba(160,160,168,0.16)" stroke-width="2" fill="none">
        <path d="M${tx - 6 * s},${ty - 20} L${tx - 10 * s},${ty - 360 * s}"/>
      </g>
    ${footer}`;
  }

  if (plate === "fence") {
    const fY = baseY + H * 0.008;
    const fH = H * 0.048;
    let posts = "";
    const segments = [
      [mainX1 - W * 0.19, mainX1 - W * 0.02],
      [shedX2 + W * 0.025, Math.min(W - 40, shedX2 + W * 0.24)]
    ];
    for (const [x1, x2] of segments) {
      if (x2 <= x1 + 30) continue;
      posts += `<line x1="${x1}" y1="${fY - fH * 0.72}" x2="${x2}" y2="${fY - fH * 0.68}" stroke="#3a3a3f" stroke-width="6"/>`;
      posts += `<line x1="${x1}" y1="${fY - fH * 0.34}" x2="${x2}" y2="${fY - fH * 0.32}" stroke="#303034" stroke-width="5"/>`;
      const step = (x2 - x1) / Math.max(3, Math.round((x2 - x1) / (variant === "desktop" ? 76 : 64)));
      for (let x = x1; x <= x2 + 2; x += step) {
        const tilt = (rng() - 0.5) * 6;
        posts += `<line x1="${x.toFixed(1)}" y1="${fY + 6}" x2="${(x + tilt).toFixed(1)}" y2="${(fY - fH - rng() * 8).toFixed(1)}" stroke="#4a4a50" stroke-width="8" stroke-linecap="round"/>`;
      }
    }
    return `${header}${posts}${footer}`;
  }

  if (plate === "porch-lantern") {
    return `${header}
      <defs>
        <radialGradient id="lg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.9"/>
          <stop offset="28%" stop-color="#dcdce0" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#808086" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="${lanX}" cy="${lanY}" r="${variant === "desktop" ? 74 : 58}" fill="url(#lg)"/>
      <line x1="${lanX}" y1="${porchRoofY + 14}" x2="${lanX}" y2="${lanY - 12}" stroke="#6c6c70" stroke-width="2.5"/>
      <path d="M${lanX - 9},${lanY - 10} L${lanX + 9},${lanY - 10} L${lanX + 12},${lanY + 10} L${lanX - 12},${lanY + 10} Z" fill="#f5f5f2" stroke="#222225" stroke-width="2"/>
      <path d="M${lanX - 12},${lanY - 11} L${lanX},${lanY - 18} L${lanX + 12},${lanY - 11} Z" fill="#3a3a3f"/>
    ${footer}`;
  }

  throw new Error(`Unknown plate: ${plate}`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });

  const chrome = spawn(
    CHROME,
    ["--headless=new", "--no-sandbox", "--disable-gpu", "--remote-debugging-port=9399", "about:blank"],
    { stdio: "ignore" }
  );
  let wsUrl;
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9399/json/list")).json();
      const page = list.find((t) => t.type === "page");
      if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch {}
    await sleep(200);
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 1;
  const map = new Map();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && map.has(m.id)) { map.get(m.id)(m); map.delete(m.id); }
  });
  const send = (method, params = {}) =>
    new Promise((r) => { const i = id++; map.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  let totalBytes = 0;
  for (const variant of ["desktop", "mobile"]) {
    const profile = DATA[variant];
    await send("Emulation.setDeviceMetricsOverride", {
      width: profile.width,
      height: profile.height,
      deviceScaleFactor: 1,
      mobile: false
    });
    for (const plate of DATA.plates) {
      const transparent = plate !== "sky";
      await send("Emulation.setDefaultBackgroundColorOverride", {
        color: transparent ? { r: 0, g: 0, b: 0, a: 0 } : { r: 5, g: 5, b: 6, a: 1 }
      });
      const svg = buildSvg(plate, profile, variant);
      const htmlPath = path.join(TMP_DIR, `${plate}-${variant}.html`);
      const pngPath = path.join(TMP_DIR, `${plate}-${variant}.png`);
      const outName = variant === "desktop" ? `${plate}.webp` : `${plate}-mobile.webp`;
      const outPath = path.join(OUT_DIR, outName);

      fs.writeFileSync(
        htmlPath,
        `<!doctype html><style>html,body{margin:0;padding:0;width:${profile.width}px;height:${profile.height}px;overflow:hidden;background:transparent}</style>${svg}`
      );
      await send("Page.navigate", { url: "file:///" + htmlPath.replace(/\\/g, "/") });
      await sleep(90);
      const shot = await send("Page.captureScreenshot", { format: "png", omitBackground: transparent });
      fs.writeFileSync(pngPath, Buffer.from(shot.result.data, "base64"));

      // Encode grayscale alpha WebP: target <= 24 KB for soft glow/fog plates so total << 300 KB
      const plateBudget =
        plate === "treeline-and-fog" ? 24 * 1024 : MAX_SINGLE;
      let ok = false;
      for (const q of [72, 56, 40, 28, 18, 10]) {
        const args = [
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
          outPath
        ];
        execFileSync(FFMPEG, args, { stdio: "ignore" });
        const sz = fs.statSync(outPath).size;
        if (sz <= plateBudget) {
          totalBytes += sz;
          console.log(`OK   ${outName.padEnd(32)} ${profile.width}x${profile.height}  ${(sz / 1024).toFixed(1).padStart(5)} KB  q=${q}`);
          ok = true;
          break;
        }
      }
      if (!ok) throw new Error(`Could not compress ${outName} under 60 KB`);
    }
  }

  ws.close();
  chrome.kill();
  fs.rmSync(TMP_DIR, { recursive: true, force: true });

  console.log(`\nTOTAL (18 plates): ${(totalBytes / 1024).toFixed(1)} KB / ${(MAX_TOTAL / 1024).toFixed(0)} KB budget`);
  if (totalBytes > MAX_TOTAL) {
    process.exitCode = 1;
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
