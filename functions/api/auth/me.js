import { authenticateRequest } from "../../_studio/auth.js";

export async function onRequestGet({ request, env }) {
  const auth = await authenticateRequest(request, env);

  // 민감한 키/이메일 값은 절대 노출하지 않고 설정 완료 여부(boolean)만 반환합니다.
  const setupStatus = {
    googleOAuthConfigured: Boolean(env?.GOOGLE_CLIENT_ID && env?.GOOGLE_CLIENT_SECRET),
    sessionConfigured: Boolean(env?.SESSION_SECRET && env?.ADMIN_EMAIL),
    geminiKeyConfigured: Boolean(env?.GEMINI_API_KEY),
    r2BucketConfigured: Boolean(env?.STUDIO_BUCKET)
  };

  const body = auth.ok
    ? { authenticated: true, user: auth.user, setupStatus }
    : { authenticated: false, error: auth.error, setupStatus };

  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
