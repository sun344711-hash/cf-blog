/**
 * Google OAuth 2.0 + HMAC-SHA256 HttpOnly 서명 세션 쿠키 인증 모듈
 * - 허용된 관리자 이메일(ADMIN_EMAIL) 외에는 절대 세션을 발급하지 않습니다.
 * - 모든 서명 비교는 상수 시간(constant-time)으로 수행합니다.
 */

export const SESSION_COOKIE_NAME = "cf_studio_session";
export const OAUTH_STATE_COOKIE_NAME = "cf_studio_oauth_state";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function hmacSign(message, secret) {
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET must be set and at least 16 characters long");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return new Uint8Array(sig);
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

export function isAllowedAdminEmail(email, adminEmailEnv) {
  if (!email || !adminEmailEnv) return false;
  const target = String(email).trim().toLowerCase();
  const allowed = String(adminEmailEnv)
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(target);
}

export async function signSessionToken(user, secret, nowSec = Math.floor(Date.now() / 1000)) {
  const payload = {
    email: String(user.email).toLowerCase(),
    name: user.name || user.email,
    picture: user.picture || "",
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS
  };
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = await hmacSign(payloadB64, secret);
  return `${payloadB64}.${toBase64Url(sig)}`;
}

export async function verifySessionToken(token, secret, nowSec = Math.floor(Date.now() / 1000)) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  let providedSig;
  try {
    providedSig = fromBase64Url(sigB64);
  } catch {
    return null;
  }

  let expectedSig;
  try {
    expectedSig = await hmacSign(payloadB64, secret);
  } catch {
    return null;
  }

  if (!constantTimeEqual(providedSig, expectedSig)) return null;

  try {
    const payload = JSON.parse(decoder.decode(fromBase64Url(payloadB64)));
    if (!payload || !payload.email || typeof payload.exp !== "number") return null;
    if (payload.exp <= nowSec) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function authenticateRequest(request, env) {
  if (!env?.SESSION_SECRET || !env?.ADMIN_EMAIL) {
    return {
      ok: false,
      status: 503,
      error: "관리자 인증 환경변수(ADMIN_EMAIL, SESSION_SECRET)가 아직 설정되지 않았습니다."
    };
  }
  const cookies = parseCookies(request.headers.get("Cookie"));
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) {
    return { ok: false, status: 401, error: "Google 로그인이 필요합니다." };
  }
  const session = await verifySessionToken(token, env.SESSION_SECRET);
  if (!session) {
    return { ok: false, status: 401, error: "세션이 만료되었거나 유효하지 않습니다." };
  }
  if (!isAllowedAdminEmail(session.email, env.ADMIN_EMAIL)) {
    return { ok: false, status: 403, error: "허용되지 않은 관리자 계정입니다." };
  }
  return { ok: true, status: 200, user: session };
}

export function generateRandomState() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export function buildCookieHeader(name, value, { maxAge = SESSION_TTL_SECONDS, secure = true } = {}) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${maxAge}`
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function buildGoogleOAuthUrl({ clientId, redirectUri, state }) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

export async function exchangeGoogleCode({ code, clientId, clientSecret, redirectUri, fetchImpl = fetch }) {
  const tokenRes = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code"
    })
  });

  if (!tokenRes.ok) {
    const detail = await tokenRes.text().catch(() => "");
    throw new Error(`Google token exchange failed (${tokenRes.status}): ${detail.slice(0, 200)}`);
  }

  const tokenData = await tokenRes.json();
  const userRes = await fetchImpl("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` }
  });

  if (!userRes.ok) {
    throw new Error(`Google userinfo fetch failed (${userRes.status})`);
  }

  const profile = await userRes.json();
  if (!profile.email || profile.email_verified !== true) {
    throw new Error("이메일 인증이 완료된 Google 계정만 사용할 수 있습니다.");
  }

  return {
    email: profile.email,
    name: profile.name || profile.email,
    picture: profile.picture || ""
  };
}
