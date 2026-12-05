import { authenticateRequest } from "../../_studio/auth.js";

/**
 * 모든 /api/studio/* 요청에 대해 Google 로그인 관리자 세션을 강제 검증합니다.
 */
export async function onRequest(context) {
  const auth = await authenticateRequest(context.request, context.env);
  if (!auth.ok) {
    return new Response(JSON.stringify({ ok: false, error: auth.error }), {
      status: auth.status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
  }

  context.data.user = auth.user;
  return await context.next();
}
