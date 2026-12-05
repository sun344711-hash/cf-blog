import {
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  buildCookieHeader,
  cleanEnv,
  exchangeGoogleCode,
  isAllowedAdminEmail,
  parseCookies,
  signSessionToken
} from "../../_studio/auth.js";

const ADMIN_UI_PATH = "/studio-m9x4k/";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const isHttps = url.protocol === "https:";
  const clearStateCookie = buildCookieHeader(OAUTH_STATE_COOKIE_NAME, "", {
    maxAge: 0,
    secure: isHttps
  });

  const failRedirect = (reason) => {
    const headers = new Headers({
      Location: `${url.origin}${ADMIN_UI_PATH}?auth_error=${encodeURIComponent(reason)}`,
      "Cache-Control": "no-store"
    });
    headers.append("Set-Cookie", clearStateCookie);
    return new Response(null, { status: 302, headers });
  };

  if (url.searchParams.get("error")) {
    return failRedirect("oauth_cancelled");
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookies = parseCookies(request.headers.get("Cookie"));
  const expectedState = cookies[OAUTH_STATE_COOKIE_NAME];

  if (!code || !state || !expectedState || state !== expectedState) {
    return failRedirect("invalid_state");
  }

  try {
    const redirectUri = `${url.origin}/api/auth/callback`;
    const user = await exchangeGoogleCode({
      code,
      clientId: cleanEnv(env?.GOOGLE_CLIENT_ID),
      clientSecret: cleanEnv(env?.GOOGLE_CLIENT_SECRET),
      redirectUri
    });

    if (!isAllowedAdminEmail(user.email, env?.ADMIN_EMAIL)) {
      return failRedirect("forbidden_account");
    }

    const token = await signSessionToken(user, cleanEnv(env?.SESSION_SECRET));
    const headers = new Headers({
      Location: `${url.origin}${ADMIN_UI_PATH}`,
      "Cache-Control": "no-store"
    });
    headers.append("Set-Cookie", clearStateCookie);
    headers.append("Set-Cookie", buildCookieHeader(SESSION_COOKIE_NAME, token, { secure: isHttps }));

    return new Response(null, { status: 302, headers });
  } catch (err) {
    const safeCode = typeof err?.code === "string" ? err.code : "exchange_failed";
    return failRedirect(safeCode);
  }
}
