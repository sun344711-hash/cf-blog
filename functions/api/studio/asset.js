import { getStorage } from "../../_studio/storage.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const key = String(url.searchParams.get("key") || "");

  if (
    !key ||
    key.includes("..") ||
    !(key.startsWith("series/") || key.startsWith("characters/"))
  ) {
    return new Response("Invalid asset key", { status: 400 });
  }

  const storage = getStorage(env);
  const found = await storage.getBytes(key);
  if (!found) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(found.bytes, {
    status: 200,
    headers: {
      "Content-Type": found.contentType,
      "Cache-Control": "private, no-store"
    }
  });
}
