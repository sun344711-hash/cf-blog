import { authenticateRequest, cleanEnv } from "../../_studio/auth.js";
import { getStorage } from "../../_studio/storage.js";

export async function onRequestGet({ request, env }) {
  const auth = await authenticateRequest(request, env);
  const storage = getStorage(env);

  // 민감한 키/이메일 값은 절대 노출하지 않고 설정 완료 여부(boolean)만 반환합니다.
  const setupStatus = {
    googleOAuthConfigured: Boolean(cleanEnv(env?.GOOGLE_CLIENT_ID) && cleanEnv(env?.GOOGLE_CLIENT_SECRET)),
    sessionConfigured: Boolean(cleanEnv(env?.SESSION_SECRET) && cleanEnv(env?.ADMIN_EMAIL)),
    geminiKeyConfigured: Boolean(cleanEnv(env?.GEMINI_API_KEY)),
    storagePersistent: storage.persistent,
    storageKind: storage.kind,
    storageLabel: storage.label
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
