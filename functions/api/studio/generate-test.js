import { createImageAdapter } from "../../_studio/adapters/index.js";
import { getEstimatedCostPerImage, loadConfig } from "../../_studio/config.js";
import { appendLedgerEvent, checkMonthlyBudget, savePromptByHash } from "../../_studio/ledger.js";
import { getStorage } from "../../_studio/storage.js";

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const prompt = String(body.prompt || "").trim();
    if (!prompt) {
      return json({ ok: false, error: "프롬프트를 입력해 주세요." }, 400);
    }

    const storage = getStorage(env);
    const { config } = await loadConfig(storage);

    const provider = body.provider || config.studio.default_provider;
    const model =
      body.model ||
      (provider === "mock" ? "mock-png-v1" : config.models.image_primary);
    const series = String(body.series || config.studio.default_series).replace(/[^a-zA-Z0-9_-]/g, "") || "demo";
    const episode = Math.max(1, Number(body.episode) || config.studio.default_episode || 1);
    const panelId = String(body.panelId || "p01").replace(/[^a-zA-Z0-9_-]/g, "") || "p01";

    const expectedCost = provider === "mock" ? 0 : getEstimatedCostPerImage(config, model);
    const budgetCheck = await checkMonthlyBudget(storage, config, expectedCost);
    if (provider !== "mock" && budgetCheck.exceeded) {
      return json(
        {
          ok: false,
          error: `월 예산 상한($${budgetCheck.limitUsd})을 초과하여 생성이 차단되었습니다.`,
          budget: budgetCheck
        },
        402
      );
    }

    const { hash: promptHash, key: promptKey } = await savePromptByHash(storage, prompt);
    const adapter = createImageAdapter(provider, {
      apiKey: env?.GEMINI_API_KEY,
      config
    });

    const result = await adapter.generate({
      panelId,
      prompt,
      model,
      seed: Date.now()
    });

    if (result.safetyBlocked) {
      const { record } = await appendLedgerEvent(storage, {
        series,
        episode,
        event: {
          event: "safety_blocked",
          panel: panelId,
          provider: result.provider,
          model: result.model,
          prompt_hash: promptHash,
          reason: result.safetyReason || "SAFETY",
          cost_usd: 0,
          by: "ai"
        }
      });
      return json(
        {
          ok: false,
          safetyBlocked: true,
          error: "API 안전 필터에 의해 생성이 거절되었습니다. 필터를 우회하지 않고 표현을 수정해 다시 시도해 주세요.",
          reason: result.safetyReason,
          ledgerRecord: record
        },
        422
      );
    }

    const ext = result.mimeType === "image/jpeg" ? "jpg" : "png";
    const candId = `c${Date.now().toString(36).slice(-4)}`;
    const epStr = String(episode).padStart(2, "0");
    const assetKey = `series/${series}/ep${epStr}/candidates/${panelId}_${candId}.${ext}`;
    await storage.putBytes(assetKey, result.imageBytes, result.mimeType);

    const { record } = await appendLedgerEvent(storage, {
      series,
      episode,
      event: {
        event: "generate",
        panel: panelId,
        provider: result.provider,
        model: result.model,
        prompt_hash: promptHash,
        prompt_key: promptKey,
        candidates: [candId],
        asset_key: assetKey,
        cost_usd: result.estimatedCostUsd,
        by: "ai"
      }
    });

    const updatedBudget = await checkMonthlyBudget(storage, config, 0);
    const imageDataUrl = `data:${result.mimeType};base64,${bytesToBase64(result.imageBytes)}`;

    return json({
      ok: true,
      candidateId: candId,
      assetKey,
      promptHash,
      provider: result.provider,
      model: result.model,
      imageDataUrl,
      ledgerRecord: record,
      budget: updatedBudget,
      storage: { kind: storage.kind, persistent: storage.persistent }
    });
  } catch (err) {
    return json({ ok: false, error: err?.message || "이미지 생성 중 오류가 발생했습니다." }, 500);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
