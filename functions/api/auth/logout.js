import { SESSION_COOKIE_NAME, buildCookieHeader } from "../../_studio/auth.js";

export async function onRequestPost({ request }) {
  const url = new URL(request.url);
  const isHttps = url.protocol === "https:";
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  headers.append(
    "Set-Cookie",
    buildCookieHeader(SESSION_COOKIE_NAME, "", { maxAge: 0, secure: isHttps })
  );
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}
