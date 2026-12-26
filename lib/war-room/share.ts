import crystalClashData from "@/data/war-room/crystal-clash.json";
import sandseaRoutesData from "@/data/war-room/sandsea-routes.json";
import type { MapsState, MapSubTab, SandseaSquad } from "./types";

export const MAX_SHARE_HASH_LEN = 2000;
export const MAX_DECOMPRESSED_BYTES = 8192;
export const SHARE_LIMITS = {
  maxServerIdLen: 6,
  maxRules: 20,
  maxRuleLen: 300,
  maxPlayers: 60,
  maxPlayerNameLen: 32,
  maxSquadMembers: 60,
  maxSrSquads: 6,
  maxRouteNodes: 24,
  maxNoteLen: 300
} as const;

const HASH_PREFIX = "#plan=";
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SERVER_ID_RE = /^[A-Za-z0-9]{0,6}$/;
const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const VALID_SUBS = new Set<string>(["prison", "crystal", "routes"]);
const VALID_AXIS = new Set<string>(["h", "v"]);
const VALID_PRISON_SIDE = new Set<string>(["a", "b"]);
const VALID_LEGION = new Set<string>(["1", "2"]);
const VALID_CC_SIDE = new Set<string>(["left", "right"]);
const VALID_CC_PHASE = new Set<string>(["early", "late"]);
const VALID_SR_SIDE = new Set<string>(["A", "B", "C"]);

const VALID_CC_SQUAD_IDS = new Set<string>(crystalClashData.squads.map((s) => s.id));
const VALID_CC_ROSTER_KEYS = new Set<string>([
  ...crystalClashData.squads.map((s) => s.id),
  crystalClashData.reserves.id
]);
const VALID_CC_NODE_IDS = new Set<string>(crystalClashData.nodes.map((n) => n.id));
const VALID_SR_NODE_IDS = new Set<string>(sandseaRoutesData.nodes.map((n) => n.id));
const VALID_SR_SQUAD_IDS = new Set<string>(sandseaRoutesData.squadIds);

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

export type DecodePlanResult =
  | { ok: true; state: MapsState }
  | { ok: false; reason: string };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function hasOnlyKeys(obj: Record<string, unknown>, allowed: readonly string[]): boolean {
  const allowedSet = new Set(allowed);
  const keys = Object.keys(obj);
  for (const k of keys) {
    if (DANGEROUS_KEYS.has(k) || !allowedSet.has(k)) return false;
  }
  return true;
}

function isBoundedString(v: unknown, maxLen: number, minLen = 0): v is string {
  return typeof v === "string" && v.length >= minLen && v.length <= maxLen;
}

/**
 * Strictly validates a parsed JSON value against the v1 compact plan schema.
 * Rejects unknown/dangerous keys, oversized arrays/strings, invalid IDs/enums,
 * and wrong value types. Returns a fresh MapsState built only from validated fields.
 */
export function validatePlanPayload(raw: unknown): DecodePlanResult {
  if (!isPlainObject(raw)) {
    return { ok: false, reason: "Invalid plan structure." };
  }
  if (!hasOnlyKeys(raw, ["v", "u", "p", "c", "r"])) {
    return { ok: false, reason: "Plan contains unrecognized fields." };
  }
  if (raw.v !== 1) {
    return { ok: false, reason: "Unsupported plan version." };
  }
  if (typeof raw.u !== "string" || !VALID_SUBS.has(raw.u)) {
    return { ok: false, reason: "Invalid map tab in share link." };
  }

  // Validate Supreme Prison (p)
  if (!isPlainObject(raw.p) || !hasOnlyKeys(raw.p, ["a", "s", "o", "t", "n", "r"])) {
    return { ok: false, reason: "Invalid Supreme Prison plan data." };
  }
  const { a, s: spSide, o, t, n: noAtk, r: rules } = raw.p;
  if (typeof a !== "string" || !VALID_AXIS.has(a)) {
    return { ok: false, reason: "Invalid split axis." };
  }
  if (typeof spSide !== "string" || !VALID_PRISON_SIDE.has(spSide)) {
    return { ok: false, reason: "Invalid side selection." };
  }
  if (typeof o !== "string" || !SERVER_ID_RE.test(o) || typeof t !== "string" || !SERVER_ID_RE.test(t)) {
    return { ok: false, reason: "Invalid server ID in share link." };
  }
  if (typeof noAtk !== "boolean") {
    return { ok: false, reason: "Invalid no-attack setting." };
  }
  if (!Array.isArray(rules) || rules.length > SHARE_LIMITS.maxRules) {
    return { ok: false, reason: "Too many rules in share link." };
  }
  const cleanRules: string[] = [];
  for (const rule of rules) {
    if (!isBoundedString(rule, SHARE_LIMITS.maxRuleLen)) {
      return { ok: false, reason: "Invalid rule text in share link." };
    }
    cleanRules.push(rule);
  }

  // Validate Crystal Clash (c)
  if (!isPlainObject(raw.c) || !hasOnlyKeys(raw.c, ["l", "s", "p", "k", "as", "pl", "sq"])) {
    return { ok: false, reason: "Invalid Crystal Clash plan data." };
  }
  const { l: legion, s: ccSide, p: phase, k: activeSq, as: assignRaw, pl: playersRaw, sq: squadsRaw } = raw.c;
  if (typeof legion !== "string" || !VALID_LEGION.has(legion)) {
    return { ok: false, reason: "Invalid legion selection." };
  }
  if (typeof ccSide !== "string" || !VALID_CC_SIDE.has(ccSide)) {
    return { ok: false, reason: "Invalid Crystal Clash base side." };
  }
  if (typeof phase !== "string" || !VALID_CC_PHASE.has(phase)) {
    return { ok: false, reason: "Invalid Crystal Clash phase." };
  }
  if (typeof activeSq !== "string" || !VALID_CC_SQUAD_IDS.has(activeSq)) {
    return { ok: false, reason: "Invalid active squad in Crystal Clash." };
  }
  if (!isPlainObject(assignRaw)) {
    return { ok: false, reason: "Invalid Crystal Clash assignments." };
  }
  const cleanAssign: Record<string, string[]> = {};
  for (const nodeId of Object.keys(assignRaw)) {
    if (DANGEROUS_KEYS.has(nodeId) || !VALID_CC_NODE_IDS.has(nodeId)) {
      return { ok: false, reason: "Unknown objective node in Crystal Clash." };
    }
    const val = assignRaw[nodeId];
    if (!Array.isArray(val) || val.length > VALID_CC_SQUAD_IDS.size) {
      return { ok: false, reason: "Invalid objective squad list." };
    }
    const list: string[] = [];
    for (const sid of val) {
      if (typeof sid !== "string" || !VALID_CC_SQUAD_IDS.has(sid)) {
        return { ok: false, reason: "Unknown squad ID in objective assignment." };
      }
      list.push(sid);
    }
    cleanAssign[nodeId] = list;
  }

  if (!Array.isArray(playersRaw) || playersRaw.length > SHARE_LIMITS.maxPlayers) {
    return { ok: false, reason: "Invalid or oversized player roster." };
  }
  const cleanPlayers: string[] = [];
  for (const p of playersRaw) {
    if (!isBoundedString(p, SHARE_LIMITS.maxPlayerNameLen, 1)) {
      return { ok: false, reason: "Invalid player name in share link." };
    }
    cleanPlayers.push(p);
  }

  if (!isPlainObject(squadsRaw)) {
    return { ok: false, reason: "Invalid Crystal Clash squads." };
  }
  const cleanCcSquads: Record<string, string[]> = {};
  for (const key of VALID_CC_ROSTER_KEYS) {
    cleanCcSquads[key] = [];
  }
  for (const key of Object.keys(squadsRaw)) {
    if (DANGEROUS_KEYS.has(key) || !VALID_CC_ROSTER_KEYS.has(key)) {
      return { ok: false, reason: "Unknown squad key in Crystal Clash roster." };
    }
    const val = squadsRaw[key];
    if (!Array.isArray(val) || val.length > SHARE_LIMITS.maxSquadMembers) {
      return { ok: false, reason: "Oversized squad roster." };
    }
    const members: string[] = [];
    for (const m of val) {
      if (!isBoundedString(m, SHARE_LIMITS.maxPlayerNameLen, 1)) {
        return { ok: false, reason: "Invalid squad member name." };
      }
      members.push(m);
    }
    cleanCcSquads[key] = members;
  }

  // Validate Sandsea Routes (r)
  if (!isPlainObject(raw.r) || !hasOnlyKeys(raw.r, ["s", "k", "n", "sq"])) {
    return { ok: false, reason: "Invalid Sandsea Routes plan data." };
  }
  const { s: srSide, k: srActive, n: srNote, sq: srSquadsRaw } = raw.r;
  if (typeof srSide !== "string" || !VALID_SR_SIDE.has(srSide)) {
    return { ok: false, reason: "Invalid Sandsea starting side." };
  }
  if (
    typeof srActive !== "number" ||
    !Number.isInteger(srActive) ||
    srActive < 0 ||
    srActive >= SHARE_LIMITS.maxSrSquads
  ) {
    return { ok: false, reason: "Invalid active Sandsea squad index." };
  }
  if (!isBoundedString(srNote, SHARE_LIMITS.maxNoteLen)) {
    return { ok: false, reason: "Invalid Sandsea match note." };
  }
  if (!Array.isArray(srSquadsRaw) || srSquadsRaw.length > SHARE_LIMITS.maxSrSquads) {
    return { ok: false, reason: "Too many Sandsea squads in share link." };
  }
  const cleanSrSquads: SandseaSquad[] = [];
  for (const sq of srSquadsRaw) {
    if (!isPlainObject(sq) || !hasOnlyKeys(sq, ["i", "c", "n", "t"])) {
      return { ok: false, reason: "Invalid Sandsea squad entry." };
    }
    if (typeof sq.i !== "string" || !VALID_SR_SQUAD_IDS.has(sq.i)) {
      return { ok: false, reason: "Invalid Sandsea squad ID." };
    }
    if (typeof sq.c !== "string" || !HEX_COLOR_RE.test(sq.c)) {
      return { ok: false, reason: "Invalid Sandsea squad color." };
    }
    if (!Array.isArray(sq.n) || sq.n.length > SHARE_LIMITS.maxRouteNodes) {
      return { ok: false, reason: "Route exceeds maximum node limit." };
    }
    const cleanNodes: string[] = [];
    for (const nid of sq.n) {
      if (typeof nid !== "string" || !VALID_SR_NODE_IDS.has(nid)) {
        return { ok: false, reason: "Unknown Sandsea route node." };
      }
      cleanNodes.push(nid);
    }
    if (!isBoundedString(sq.t, SHARE_LIMITS.maxNoteLen)) {
      return { ok: false, reason: "Invalid Sandsea squad note." };
    }
    cleanSrSquads.push({
      id: sq.i,
      color: sq.c,
      nodes: cleanNodes,
      note: sq.t
    });
  }

  return {
    ok: true,
    state: {
      sub: raw.u as MapSubTab,
      sp: {
        axis: a as "h" | "v",
        side: spSide as "a" | "b",
        ours: o,
        them: t,
        noAtk,
        rules: cleanRules
      },
      cc: {
        legion: legion as "1" | "2",
        side: ccSide as "left" | "right",
        phase: phase as "early" | "late",
        active: activeSq,
        assign: cleanAssign,
        players: cleanPlayers,
        squads: cleanCcSquads
      },
      sr: {
        side: srSide as "A" | "B" | "C",
        active: srActive,
        note: srNote,
        squads: cleanSrSquads
      }
    }
  };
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

function base64UrlToBytes(b64url: string): Uint8Array | null {
  if (!/^[A-Za-z0-9\-_]+$/.test(b64url)) return null;
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  try {
    if (typeof atob === "function") {
      const binary = atob(b64);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(b64, "base64"));
  } catch {
    return null;
  }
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

async function inflateBytesBounded(
  input: Uint8Array,
  maxBytes: number
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; reason: string }> {
  if (typeof DecompressionStream === "undefined") {
    return { ok: false, reason: "This browser cannot decompress share links." };
  }
  try {
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    const writePromise = writer
      .write(new Uint8Array(input))
      .then(() => writer.close())
      .catch(() => undefined);
    const reader = ds.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          await writePromise;
          return { ok: false, reason: "Share link data exceeds safe size limit." };
        }
        chunks.push(value);
      }
    }
    await writePromise;

    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, bytes: out };
  } catch {
    return { ok: false, reason: "Share link is corrupted or incomplete." };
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
 * Decodes and strictly validates a #plan=... URL hash, returning a detailed result
 * so the UI can show a visible error banner for broken or tampered share links.
 */
export async function decodePlanHashResult(hash: string): Promise<DecodePlanResult> {
  if (!hasPlanHash(hash)) {
    return { ok: false, reason: "Missing #plan= prefix." };
  }
  if (hash.length > MAX_SHARE_HASH_LEN) {
    return { ok: false, reason: "Share link exceeds the 2,000-character limit." };
  }
  const payload = hash.slice(HASH_PREFIX.length);
  if (!payload) {
    return { ok: false, reason: "Share link is empty." };
  }

  let rawBytes: Uint8Array | null = null;
  if (payload.startsWith("z.")) {
    const compressed = base64UrlToBytes(payload.slice(2));
    if (!compressed) {
      return { ok: false, reason: "Share link contains invalid characters." };
    }
    const inflated = await inflateBytesBounded(compressed, MAX_DECOMPRESSED_BYTES);
    if (!inflated.ok) return inflated;
    rawBytes = inflated.bytes;
  } else if (payload.startsWith("j.")) {
    const plain = base64UrlToBytes(payload.slice(2));
    if (!plain) {
      return { ok: false, reason: "Share link contains invalid characters." };
    }
    if (plain.byteLength > MAX_DECOMPRESSED_BYTES) {
      return { ok: false, reason: "Share link data exceeds safe size limit." };
    }
    rawBytes = plain;
  } else {
    return { ok: false, reason: "Unrecognized share link format." };
  }

  let parsed: unknown;
  try {
    const text = new TextDecoder().decode(rawBytes);
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: "Share link JSON is malformed." };
  }

  return validatePlanPayload(parsed);
}

/**
 * Convenience wrapper returning MapsState or null for invalid/broken share hashes.
 */
export async function decodePlanHash(hash: string): Promise<MapsState | null> {
  const res = await decodePlanHashResult(hash);
  return res.ok ? res.state : null;
}
