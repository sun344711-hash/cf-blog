import {
  OAUTH_STATE_COOKIE_NAME,
  buildCookieHeader,
  buildGoogleOAuthUrl,
  cleanEnv,
  generateRandomState
} from "../../_studio/auth.js";

const ADMIN_UI_PATH = "/studio-m9x4k/";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const clientId = cleanEnv(env?.GOOGLE_CLIENT_ID);
  const clientSecret = cleanEnv(env?.GOOGLE_CLIENT_SECRET);
  const sessionSecret = cleanEnv(env?.SESSION_SECRET);
  const adminEmail = cleanEnv(env?.ADMIN_EMAIL);

  if (!clientId || !clientSecret || !sessionSecret || !adminEmail) {
    return Response.redirect(`${url.origin}${ADMIN_UI_PATH}?auth_error=not_configured`, 302);
  }

  const state = generateRandomState();
  const redirectUri = `${url.origin}/api/auth/callback`;
  const authUrl = buildGoogleOAuthUrl({
    clientId,
    redirectUri,
    state
  });

  const isHttps = url.protocol === "https:";
  const headers = new Headers({
    Location: authUrl,
    "Cache-Control": "no-store"
  });
  headers.append(
    "Set-Cookie",
    buildCookieHeader(OAUTH_STATE_COOKIE_NAME, state, { maxAge: 600, secure: isHttps })
  );

  return new Response(null, { status: 302, headers });
}
