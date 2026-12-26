import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "loj_sid";
export const MAX_JSON_BODY_BYTES = 10 * 1024; // 10 KB

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Compare against itself to avoid leaking length timing trivially
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Signs an anonymous session ID as `<id>.<hmac_hex>`.
 */
export function signSessionCookie(sid: string, secret: string): string {
  const sig = crypto.createHmac("sha256", secret).update(sid).digest("hex");
  return `${sid}.${sig}`;
}

/**
 * Verifies a signed cookie value and returns the raw session ID, or null if tampered/invalid.
 */
export function verifySessionCookie(rawValue: string | undefined | null, secret: string): string | null {
  if (!rawValue || !secret) return null;
  const dot = rawValue.indexOf(".");
  if (dot <= 0) return null;
  const sid = rawValue.slice(0, dot);
  const sig = rawValue.slice(dot + 1);
  if (!/^[a-f0-9-]{36}$/i.test(sid) || !/^[a-f0-9]{64}$/.test(sig)) return null;
  const expected = crypto.createHmac("sha256", secret).update(sid).digest("hex");
  return timingSafeEqualStr(sig, expected) ? sid : null;
}

export function hashDeviceId(sid: string, secret: string): string {
  return crypto.createHash("sha256").update(`dev:${sid}:${secret}`).digest("hex");
}

export function hashIpAddress(ip: string, salt: string): string {
  return crypto.createHash("sha256").update(`${ip || "unknown"}${salt}`).digest("hex");
}

export function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function buildSessionSetCookie(
  signedValue: string,
  options?: { secure?: boolean; maxAge?: number }
): string {
  const secure = options?.secure ?? process.env.NODE_ENV === "production";
  const maxAge = options?.maxAge ?? 60 * 60 * 24 * 365;
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(signedValue)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

/**
 * Verifies ADMIN_SECRET passed in the Authorization header (`Bearer <secret>`).
 * Uses constant-time comparison and never leaks the expected value.
 */
export function verifyAdminAuthorization(
  authHeader: string | null | undefined,
  adminSecret: string | undefined | null
): boolean {
  if (!authHeader || !adminSecret || adminSecret.length < 8) return false;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const provided = match ? match[1].trim() : authHeader.trim();
  if (!provided) return false;
  return timingSafeEqualStr(provided, adminSecret);
}

/**
 * Enforces same-origin requests for mutating endpoints.
 */
export function checkSameOrigin(req: Request): boolean {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!host) return false;
  const cleanHost = host.split(",")[0].trim().toLowerCase();

  const origin = req.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === cleanHost;
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === cleanHost;
    } catch {
      return false;
    }
  }

  // Non-browser or same-origin curl without Origin/Referer: reject on browser fetch sites
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }
  return false;
}

export function extractClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}

/**
 * Enforces JSON content type and a strict 10 KB body limit.
 */
export async function readJsonBodyBounded(
  req: Request,
  maxBytes = MAX_JSON_BODY_BYTES
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const ct = (req.headers.get("content-type") || "").toLowerCase();
  if (!ct.includes("application/json")) {
    return { ok: false, status: 415, error: "Content-Type must be application/json." };
  }

  const declaredLen = req.headers.get("content-length");
  if (declaredLen && Number(declaredLen) > maxBytes) {
    return { ok: false, status: 413, error: "Request body exceeds the 10 KB limit." };
  }

  const text = await req.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    return { ok: false, status: 413, error: "Request body exceeds the 10 KB limit." };
  }

  if (!text.trim()) {
    return { ok: false, status: 400, error: "Request body is empty." };
  }

  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON body." };
  }
}

export function resolveSessionIdentity(
  req: Request,
  sessionSecret: string,
  ipSalt: string
): {
  sid: string;
  deviceHash: string;
  ipHash: string;
  setCookieHeader: string | null;
} {
  const rawCookie = parseCookieHeader(req.headers.get("cookie"), SESSION_COOKIE_NAME);
  const existing = verifySessionCookie(rawCookie, sessionSecret);
  const sid = existing || crypto.randomUUID();
  const isSecure =
    process.env.NODE_ENV === "production" ||
    (req.headers.get("x-forwarded-proto") || "").includes("https") ||
    req.url.startsWith("https://");

  return {
    sid,
    deviceHash: hashDeviceId(sid, sessionSecret),
    ipHash: hashIpAddress(extractClientIp(req), ipSalt),
    setCookieHeader: existing ? null : buildSessionSetCookie(signSessionCookie(sid, sessionSecret), { secure: isSecure })
  };
}
