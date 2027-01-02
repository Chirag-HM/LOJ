/**
 * Browser vs Node OCR parity check + 4x CPU throttled mobile (360x740) timing.
 * Run with: npm run ocr:parity (requires a production build via `npm run build`).
 *
 * Drives local Chrome/Edge directly over CDP using Node 24 built-in WebSocket
 * (zero extra npm dependencies). Exits non-zero if browser accuracy is > 3 pp worse than Node.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import sharp from "sharp";
import { createWorker } from "tesseract.js";
import { runImprovedBuffer } from "./ocr-eval.mjs";

const SAMPLES_DIR = path.resolve("ocr-lab/samples");
const TRUTH_PATH = path.resolve("ocr-lab/truth.json");
const REFS_PATH = path.resolve("public/ocr/icon-refs.v1.bin");
const TESS_DIR = path.resolve("public/tesseract");
const PORT = 3487;
const CDP_PORT = 9322;

// Representative parity set covering both resolutions, grid tabs, multi-packs, top-pill & negative
const PARITY_FILES = [
  "Forticlad Core.jpg",
  "6294dad2-b772-4361-b266-4a28a80e12ea.jpg",
  "Gear.jpg",
  "planet coin.jpg",
  "common trove.jpg",
  "Wisdom Tome.jpg",
  "data disk (79879).jpg",
  "50k Hero Exp.jpg",
  "0098db29-ebc5-451d-ba44-5f8ce89ced0c.jpg"
];

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium"
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function loadBinaryRefs(filePath) {
  const bytes = fs.readFileSync(filePath);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const vecSize = bytes[5], badgeW = bytes[6], badgeH = bytes[7], itemCount = bytes[8];
  const refCount = dv.getUint16(9, true);
  let pos = 11;
  const items = [];
  for (let i = 0; i < itemCount; i++) {
    const len = bytes[pos++];
    items.push(bytes.subarray(pos, pos + len).toString("utf8"));
    pos += len;
  }
  const vecBytes = vecSize * vecSize * 3, badgeBytes = badgeW * badgeH;
  const refs = [];
  for (let i = 0; i < refCount; i++) {
    const itemIdx = bytes[pos++];
    const mult = dv.getUint32(pos, true); pos += 4;
    const hasBadge = bytes[pos++];
    const vec = bytes.subarray(pos, pos + vecBytes); pos += vecBytes;
    const badgeVec = hasBadge === 1 ? bytes.subarray(pos, pos + badgeBytes) : undefined;
    if (hasBadge === 1) pos += badgeBytes;
    refs.push({ key: items[itemIdx], mult, vec, badgeVec });
  }
  return { version: bytes[4], vecSize, badgeW, badgeH, items, refs };
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || "Browser eval error");
    return r.result?.value;
  }
}

async function waitForHttp(url, timeoutMs = 20000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const chromePath = findChrome();
  if (!chromePath) {
    console.error("Chrome/Edge not found. Set CHROME_PATH and retry.");
    process.exit(1);
  }
  const truth = JSON.parse(fs.readFileSync(TRUTH_PATH, "utf8"));
  const refSet = loadBinaryRefs(REFS_PATH);
  const files = PARITY_FILES.filter((f) => fs.existsSync(path.join(SAMPLES_DIR, f)));

  // 1. Run Node pipeline first
  const textWorker = await createWorker("eng", 1, { langPath: TESS_DIR, gzip: true });
  const digitWorker = await createWorker("eng", 1, { langPath: TESS_DIR, gzip: true });
  const nodeResults = {};
  try {
    for (const f of files) {
      const buf = fs.readFileSync(path.join(SAMPLES_DIR, f));
      nodeResults[f] = await runImprovedBuffer(textWorker, digitWorker, refSet, buf);
    }
  } finally {
    await textWorker.terminate();
    await digitWorker.terminate();
  }

  // 2. Start production server + headless Chrome (360x740 @ 4x CPU throttling)
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
    stdio: "ignore",
    shell: process.platform === "win32"
  });
  const tmpProfile = path.resolve("ocr-lab/out/.chrome-parity");
  fs.rmSync(tmpProfile, { recursive: true, force: true });
  fs.mkdirSync(tmpProfile, { recursive: true });
  const chrome = spawn(
    chromePath,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${tmpProfile}`,
      "about:blank"
    ],
    { stdio: "ignore" }
  );

  try {
    await waitForHttp(`http://127.0.0.1:${PORT}/bag-scan`);
    await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/version`);
    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === "page");
    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r));
    const cdp = new CdpClient(ws);

    await cdp.send("Page.enable");
    await cdp.send("DOM.enable");
    await cdp.send("Network.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 360, height: 740, deviceScaleFactor: 2, mobile: true
    });
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/bag-scan` });
    await new Promise((r) => setTimeout(r, 1500));

    // Confirm icon-refs.v1.bin was NOT eagerly requested before clicking Run OCR Scan
    const eagerRefs = cdp.events.some(
      (e) => e.method === "Network.requestWillBeSent" && e.params.request.url.includes("icon-refs.v1.bin")
    );
    console.log(`Lazy-load check (icon-refs NOT fetched on initial load): ${!eagerRefs ? "PASS" : "FAIL"}`);

    // Enable 4x CPU throttling for realistic mobile timing
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    let totalFields = 0, nodeExact = 0, browserExact = 0, agreeFields = 0;
    const browserTimes = [];
    const perFieldStats = {};

    for (const f of files) {
      const absPath = path.join(SAMPLES_DIR, f);
      const doc = await cdp.send("DOM.getDocument", { depth: -1 });
      const inp = await cdp.send("DOM.querySelector", { nodeId: doc.root.nodeId, selector: 'input[type="file"][accept="image/*"]' });
      await cdp.send("DOM.setFileInputFiles", { nodeId: inp.nodeId, files: [absPath] });
      await new Promise((r) => setTimeout(r, 350));

      const t0 = Date.now();
      await cdp.eval(`
        (() => {
          const btn = Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Run OCR Scan"));
          if (!btn || btn.disabled) throw new Error("Run OCR Scan button unavailable");
          btn.click();
          return true;
        })()
      `);

      // Wait until button finishes ("Scanning…" -> "Run OCR Scan")
      let done = false;
      const deadline = Date.now() + 90000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 350));
        const txt = await cdp.eval(`
          Array.from(document.querySelectorAll("button")).some(b => b.textContent.includes("Scanning…"))
        `);
        if (!txt) { done = true; break; }
      }
      if (!done) throw new Error(`Timed out waiting for OCR on ${f}`);
      const elapsedMs = Date.now() - t0;
      browserTimes.push({ file: f, ms: elapsedMs });

      const browserPred = await cdp.eval(`
        (() => {
          const out = {};
          for (const el of document.querySelectorAll('input[id^="rev-"]')) {
            const key = el.id.slice(4);
            const n = Number(String(el.value).replace(/,/g, ""));
            if (Number.isFinite(n) && n > 0) out[key] = n;
          }
          return out;
        })()
      `);

      const t = truth[f] || {};
      const nPred = nodeResults[f].pred;
      const allKeys = Array.from(new Set([...Object.keys(t), ...Object.keys(nPred), ...Object.keys(browserPred)]));

      for (const k of allKeys) {
        const tv = t[k];
        const nv = nPred[k];
        const bv = browserPred[k];
        perFieldStats[k] = perFieldStats[k] || { agree: 0, total: 0, nodeOk: 0, brOk: 0 };
        perFieldStats[k].total++;
        if (nv === bv) { agreeFields++; perFieldStats[k].agree++; }
        if (tv !== undefined) {
          totalFields++;
          if (nv === tv) { nodeExact++; perFieldStats[k].nodeOk++; }
          if (bv === tv) { browserExact++; perFieldStats[k].brOk++; }
        }
      }
      console.log(`  ${f.padEnd(44)} browser=${elapsedMs}ms | node=${Object.keys(nPred).length} | br=${Object.keys(browserPred).length}`);
    }

    const totalCompared = Object.values(perFieldStats).reduce((s, x) => s + x.total, 0);
    const nodeAcc = totalFields ? (nodeExact / totalFields) * 100 : 100;
    const brAcc = totalFields ? (browserExact / totalFields) * 100 : 100;
    const agreePct = totalCompared ? (agreeFields / totalCompared) * 100 : 100;
    const avgBrMs = Math.round(browserTimes.reduce((s, x) => s + x.ms, 0) / browserTimes.length);
    const deltaPp = nodeAcc - brAcc;

    console.log(`\n=== BROWSER vs NODE PARITY (360x740 @ 4x CPU) ===`);
    console.log(`Node exact-match:    ${nodeExact}/${totalFields} (${nodeAcc.toFixed(1)}%)`);
    console.log(`Browser exact-match: ${browserExact}/${totalFields} (${brAcc.toFixed(1)}%)`);
    console.log(`Agreement:           ${agreeFields}/${totalCompared} (${agreePct.toFixed(1)}%) | Gap: ${deltaPp.toFixed(1)} pp`);
    console.log(`Avg browser time (4x CPU): ${avgBrMs} ms/img`);
    console.log(`Per-field agreement:`);
    for (const [k, st] of Object.entries(perFieldStats).sort()) {
      console.log(`  - ${k.padEnd(18)} agree ${st.agree}/${st.total} | node=${st.nodeOk} br=${st.brOk}`);
    }

    fs.mkdirSync(path.resolve("ocr-lab/out"), { recursive: true });
    fs.writeFileSync(
      path.resolve("ocr-lab/out/parity.json"),
      JSON.stringify({ at: new Date().toISOString(), eagerRefs, nodeAcc, brAcc, agreePct, deltaPp, avgBrMs, browserTimes, perFieldStats }, null, 2)
    );

    ws.close();
    if (eagerRefs) {
      console.error("FAIL: icon-refs.v1.bin was fetched eagerly before clicking Run OCR Scan.");
      process.exitCode = 1;
    }
    if (deltaPp > 3) {
      console.error(`FAIL: Browser accuracy is ${deltaPp.toFixed(1)} pp worse than Node (limit: 3.0 pp).`);
      process.exitCode = 1;
    }
  } finally {
    chrome.kill();
    server.kill();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
