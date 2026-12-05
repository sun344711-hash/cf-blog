/**
 * 스토리지 어댑터 (우선순위: Cloudflare R2 -> Cloudflare KV -> 테스트용 메모리)
 * - R2(STUDIO_BUCKET): 월 10GB 무료, 대용량 이미지/PDF 영구 저장에 최적
 * - KV(STUDIO_KV): 결제 카드 등록 없이 무료 1GB 영구 저장 가능 (값당 최대 25MB)
 * - Memory: 로컬 테스트 전용 폴백
 */

export class MemoryStorage {
  constructor() {
    this.map = new Map();
    this.persistent = false;
    this.kind = "memory";
    this.label = "임시 메모리";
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

export class KvStorage {
  constructor(kvNamespace) {
    this.kv = kvNamespace;
    this.persistent = true;
    this.kind = "kv";
    this.label = "Cloudflare KV (영구)";
  }

  async getText(key) {
    const val = await this.kv.get(key, { type: "text" });
    return val === null ? null : val;
  }

  async putText(key, text, contentType = "text/plain; charset=utf-8") {
    await this.kv.put(key, String(text), { metadata: { contentType } });
  }

  async getBytes(key) {
    const res = await this.kv.getWithMetadata(key, { type: "arrayBuffer" });
    if (!res || res.value === null) return null;
    return {
      bytes: new Uint8Array(res.value),
      contentType: res.metadata?.contentType || "application/octet-stream"
    };
  }

  async putBytes(key, bytes, contentType = "application/octet-stream") {
    const u8 = new Uint8Array(bytes);
    await this.kv.put(key, u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength), {
      metadata: { contentType }
    });
  }

  async listKeys(prefix = "") {
    const keys = [];
    let cursor;
    do {
      const page = await this.kv.list({ prefix, cursor });
      for (const item of page.keys || []) {
        keys.push(item.name);
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    return keys.sort();
  }
}

export class R2Storage {
  constructor(bucket) {
    this.bucket = bucket;
    this.persistent = true;
    this.kind = "r2";
    this.label = "Cloudflare R2 (영구)";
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
  if (env && env.STUDIO_KV) {
    return new KvStorage(env.STUDIO_KV);
  }
  return fallbackMemory;
}
