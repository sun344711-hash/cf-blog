import { MockImageAdapter } from "./mock-adapter.js";
import { GeminiImageAdapter } from "./gemini-adapter.js";

export function createImageAdapter(provider, { apiKey, config, fetchImpl } = {}) {
  const chosen = provider || config?.studio?.default_provider || "mock";
  if (chosen === "mock") {
    return new MockImageAdapter();
  }
  if (chosen === "gemini") {
    return new GeminiImageAdapter({ apiKey, config, fetchImpl });
  }
  throw new Error(`지원하지 않는 이미지 어댑터입니다: ${chosen}`);
}
