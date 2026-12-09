/**
 * Gemini 유료 등급 이미지 생성 API 어댑터 (GeminiImageAdapter)
 * - API 키는 서버 환경변수(GEMINI_API_KEY)에서만 주입하며 URL 쿼리가 아닌 헤더(x-goog-api-key)로 전달합니다.
 * - API 안전 필터를 우회하거나 비활성화하는 설정을 절대 넣지 않습니다.
 * - 모델명과 참조 이미지 상한은 config.yaml에서 읽습니다.
 */

import { getEstimatedCostPerImage } from "../config.js";

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export class GeminiImageAdapter {
  constructor({ apiKey, config, fetchImpl } = {}) {
    this.provider = "gemini";
    this.apiKey = String(apiKey || "").trim();
    this.config = config;
    this.fetchImpl = fetchImpl || null;
  }

  buildPayload(req) {
    const maxRefs = this.config?.models?.max_reference_images || 14;
    const refs = req.referenceImages || [];
    if (refs.length > maxRefs) {
      throw new Error(
        `참조 이미지 개수(${refs.length})가 모델 상한(${maxRefs}장)을 초과했습니다.`
      );
    }

    const parts = [];
    for (const ref of refs) {
      parts.push({
        inlineData: {
          mimeType: ref.mimeType || "image/png",
          data: ref.base64
        }
      });
    }

    let fullPrompt;
    if (req.prebuiltPrompt) {
      fullPrompt = String(req.prompt || "");
    } else {
      const style = this.config?.generation?.default_style || "";
      const noTextRule = this.config?.generation?.forbid_text_in_image
        ? "Do not draw any text, speech bubbles, captions, letters, or watermarks inside the image."
        : "";
      fullPrompt = [style ? `Style: ${style}` : "", req.prompt, noTextRule]
        .filter(Boolean)
        .join("\n");
    }

    parts.push({ text: fullPrompt });

    // 안전 필터를 비활성화하거나 우회하는 safetySettings를 절대 포함하지 않습니다.
    return {
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseModalities: ["IMAGE", "TEXT"]
      }
    };
  }

  async generate(req) {
    if (!this.apiKey) {
      throw new Error("GEMINI_API_KEY 환경변수가 설정되지 않았습니다.");
    }

    const model = req.model || this.config?.models?.image_primary;
    if (!model) {
      throw new Error("이미지 생성 모델명이 config에 지정되지 않았습니다.");
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;
    const payload = this.buildPayload(req);

    const doFetch = this.fetchImpl
      ? (u, opts) => this.fetchImpl(u, opts)
      : (u, opts) => globalThis.fetch(u, opts);

    const res = await doFetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.apiKey
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || `HTTP ${res.status}`;
      throw new Error(`Gemini API 오류: ${msg}`);
    }

    const blockReason = data?.promptFeedback?.blockReason;
    const candidate = data?.candidates?.[0];
    if (blockReason || candidate?.finishReason === "SAFETY") {
      return {
        provider: "gemini",
        model,
        mimeType: "image/png",
        imageBytes: new Uint8Array(0),
        estimatedCostUsd: 0,
        safetyBlocked: true,
        safetyReason: blockReason || candidate?.finishReason || "SAFETY"
      };
    }

    const parts = candidate?.content?.parts || [];
    const imagePart = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
    if (!imagePart) {
      throw new Error("Gemini 응답에 이미지 데이터가 포함되지 않았습니다.");
    }

    const inline = imagePart.inlineData || imagePart.inline_data;
    const mimeType = inline.mimeType || inline.mime_type || "image/png";
    const imageBytes = base64ToBytes(inline.data);

    return {
      provider: "gemini",
      model,
      mimeType,
      imageBytes,
      estimatedCostUsd: getEstimatedCostPerImage(this.config, model),
      safetyBlocked: false
    };
  }
}
