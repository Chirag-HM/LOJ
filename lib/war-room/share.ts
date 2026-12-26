import type { MapsState, MapSubTab } from "./types";

export const MAX_SHARE_HASH_LEN = 2000;
const HASH_PREFIX = "#plan=";

interface CompactPlanPayload {
  v: 1;
  u: MapSubTab;
  p: {
    a: "h" | "v";
    s: "a" | "b";
    o: string;
    t: string;
    n: boolean;
    r: string[];
  };
  c: {
    l: "1" | "2";
    s: "left" | "right";
    p: "early" | "late";
    k: string;
    as: Record<string, string[]>;
    pl: string[];
    sq: Record<string, string[]>;
  };
  r: {
    s: "A" | "B" | "C";
    k: number;
    n: string;
    sq: Array<{ i: string; c: string; n: string[]; t: string }>;
  };
}

export interface EncodePlanResult {
  ok: boolean;
  hash: string;
  length: number;
  compressed: boolean;
  reason?: "too_long";
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  if (typeof atob === "function") {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

function packPlan(state: MapsState): CompactPlanPayload {
  return {
    v: 1,
    u: state.sub,
    p: {
      a: state.sp.axis,
      s: state.sp.side,
      o: state.sp.ours,
      t: state.sp.them,
      n: state.sp.noAtk,
      r: state.sp.rules
    },
    c: {
      l: state.cc.legion,
      s: state.cc.side,
      p: state.cc.phase,
      k: state.cc.active,
      as: state.cc.assign,
      pl: state.cc.players,
      sq: state.cc.squads
    },
    r: {
      s: state.sr.side,
      k: state.sr.active,
      n: state.sr.note,
      sq: state.sr.squads.map((sq) => ({
        i: sq.id,
        c: sq.color,
        n: sq.nodes,
        t: sq.note
      }))
    }
  };
}

function unpackPlan(raw: unknown): MapsState | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<CompactPlanPayload> & Partial<MapsState>;

  // Accept compact v1 format
  if (d.v === 1 && d.p && d.c && d.r) {
    const sub: MapSubTab = d.u === "crystal" || d.u === "routes" || d.u === "prison" ? d.u : "prison";
    return {
      sub,
      sp: {
        axis: d.p.a === "v" ? "v" : "h",
        side: d.p.s === "a" ? "a" : "b",
        ours: String(d.p.o ?? "248").slice(0, 6),
        them: String(d.p.t ?? "280").slice(0, 6),
        noAtk: Boolean(d.p.n),
        rules: Array.isArray(d.p.r) ? d.p.r.map((x) => String(x)) : []
      },
      cc: {
        legion: d.c.l === "2" ? "2" : "1",
        side: d.c.s === "right" ? "right" : "left",
        phase: d.c.p === "late" ? "late" : "early",
        active: String(d.c.k ?? "1"),
        assign: d.c.as && typeof d.c.as === "object" ? d.c.as : {},
        players: Array.isArray(d.c.pl) ? d.c.pl.map((x) => String(x)) : [],
        squads: d.c.sq && typeof d.c.sq === "object" ? d.c.sq : { "1": [], "2": [], "3": [], "4": [], E: [], R: [] }
      },
      sr: {
        side: d.r.s === "A" || d.r.s === "B" || d.r.s === "C" ? d.r.s : "C",
        active: Number.isFinite(d.r.k) ? Math.max(0, Number(d.r.k)) : 0,
        note: String(d.r.n ?? ""),
        squads: Array.isArray(d.r.sq)
          ? d.r.sq.map((sq) => ({
              id: String(sq.i ?? "A"),
              color: String(sq.c ?? "#ff5c5c"),
              nodes: Array.isArray(sq.n) ? sq.n.map((x) => String(x)) : [],
              note: String(sq.t ?? "")
            }))
          : []
      }
    };
  }

  return null;
}

async function deflateBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const cs = new CompressionStream("deflate-raw");
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function inflateBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === "undefined") return null;
  try {
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

/**
 * Encodes the full Tactical Maps plan into a compact URL hash (#plan=...).
 * Uses native deflate-raw compression via CompressionStream when available,
 * falling back to plain base64url JSON. Enforces the 2,000-character limit.
 */
export async function encodePlanHash(state: MapsState): Promise<EncodePlanResult> {
  const json = JSON.stringify(packPlan(state));
  const rawBytes = new TextEncoder().encode(json);
  const deflated = await deflateBytes(rawBytes);

  let hash: string;
  let compressed = false;
  if (deflated && deflated.length < rawBytes.length) {
    hash = `${HASH_PREFIX}z.${bytesToBase64Url(deflated)}`;
    compressed = true;
  } else {
    hash = `${HASH_PREFIX}j.${bytesToBase64Url(rawBytes)}`;
  }

  if (hash.length >= MAX_SHARE_HASH_LEN) {
    return { ok: false, hash, length: hash.length, compressed, reason: "too_long" };
  }
  return { ok: true, hash, length: hash.length, compressed };
}

/**
 * Checks if a URL hash string contains a shareable War Room plan.
 */
export function hasPlanHash(hash: string): boolean {
  return hash.startsWith(HASH_PREFIX);
}

/**
 * Decodes a #plan=... URL hash back into a validated MapsState, or null if invalid.
 */
export async function decodePlanHash(hash: string): Promise<MapsState | null> {
  if (!hasPlanHash(hash)) return null;
  const payload = hash.slice(HASH_PREFIX.length);
  if (!payload || payload.length > MAX_SHARE_HASH_LEN) return null;

  try {
    let bytes: Uint8Array | null = null;
    if (payload.startsWith("z.")) {
      const compressed = base64UrlToBytes(payload.slice(2));
      bytes = await inflateBytes(compressed);
    } else if (payload.startsWith("j.")) {
      bytes = base64UrlToBytes(payload.slice(2));
    } else {
      return null;
    }
    if (!bytes) return null;
    const text = new TextDecoder().decode(bytes);
    return unpackPlan(JSON.parse(text));
  } catch {
    return null;
  }
}
