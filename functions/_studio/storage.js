/**
 * 스토리지 어댑터 (Cloudflare R2 및 테스트/로컬용 메모리 폴백)
 */

export class MemoryStorage {
  constructor() {
    this.map = new Map();
    this.persistent = false;
    this.kind = "memory";
  }

  async getText(key) {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (typeof entry.data === "string") return entry.data;
    return new TextDecoder().decode(entry.data);
  }

  async putText(key, text, contentType = "text/plain; charset=utf-8") {
    this.map.set(key, { data: String(text), contentType });
  }

  async getBytes(key) {
    const entry = this.map.get(key);
    if (!entry) return null;
    const bytes =
      typeof entry.data === "string" ? new TextEncoder().encode(entry.data) : entry.data;
    return { bytes, contentType: entry.contentType };
  }

  async putBytes(key, bytes, contentType = "application/octet-stream") {
    this.map.set(key, { data: new Uint8Array(bytes), contentType });
  }

  async listKeys(prefix = "") {
    return Array.from(this.map.keys())
      .filter((k) => k.startsWith(prefix))
      .sort();
  }
}

export class R2Storage {
  constructor(bucket) {
    this.bucket = bucket;
    this.persistent = true;
    this.kind = "r2";
  }

  async getText(key) {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return await obj.text();
  }

  async putText(key, text, contentType = "text/plain; charset=utf-8") {
    await this.bucket.put(key, text, { httpMetadata: { contentType } });
  }

  async getBytes(key) {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    const buf = await obj.arrayBuffer();
    return {
      bytes: new Uint8Array(buf),
      contentType: obj.httpMetadata?.contentType || "application/octet-stream"
    };
  }

  async putBytes(key, bytes, contentType = "application/octet-stream") {
    await this.bucket.put(key, bytes, { httpMetadata: { contentType } });
  }

  async listKeys(prefix = "") {
    const listed = await this.bucket.list({ prefix });
    return (listed.objects || []).map((o) => o.key).sort();
  }
}

const fallbackMemory = new MemoryStorage();

export function getStorage(env) {
  if (env && env.STUDIO_BUCKET) {
    return new R2Storage(env.STUDIO_BUCKET);
  }
  return fallbackMemory;
}
