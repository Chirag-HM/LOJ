import { NextResponse } from "next/server";
import { checkSameOrigin, resolveSessionIdentity } from "./security";
import { getDefaultRepo } from "./service";

export function jsonResponse<T>(body: T, status: number, setCookieHeader?: string | null): NextResponse {
  const res = NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
  if (setCookieHeader) {
    res.headers.set("Set-Cookie", setCookieHeader);
  }
  return res;
}

export function getPublicApiContext(req: Request):
  | {
      ok: true;
      repo: NonNullable<ReturnType<typeof getDefaultRepo>>;
      deviceHash: string;
      ipHash: string;
      setCookieHeader: string | null;
    }
  | { ok: false; response: NextResponse } {
  const repo = getDefaultRepo();
  const sessionSecret = process.env.SESSION_SECRET;
  const ipSalt = process.env.IP_SALT;
  if (!repo || !sessionSecret || !ipSalt) {
    return {
      ok: false,
      response: jsonResponse(
        { error: "Shared report feed is not configured on this server." },
        503
      )
    };
  }
  const identity = resolveSessionIdentity(req, sessionSecret, ipSalt);
  return {
    ok: true,
    repo,
    deviceHash: identity.deviceHash,
    ipHash: identity.ipHash,
    setCookieHeader: identity.setCookieHeader
  };
}

export function requireSameOrigin(req: Request): NextResponse | null {
  if (!checkSameOrigin(req)) {
    return jsonResponse({ error: "Cross-origin requests are not allowed." }, 403);
  }
  return null;
}
