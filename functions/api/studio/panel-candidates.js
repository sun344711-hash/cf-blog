import { createImageAdapter } from "../../_studio/adapters/index.js";
import { getCharacter, selectApprovedRefsForPanel } from "../../_studio/characters.js";
import { getEstimatedCostPerImage, loadConfig } from "../../_studio/config.js";
import { appendLedgerEvent, checkMonthlyBudget, savePromptByHash } from "../../_studio/ledger.js";
import { buildPanelPrompt } from "../../_studio/prompt-builder.js";
import { getStorage } from "../../_studio/storage.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function runWithConcurrency(tasks, maxConcurrency) {
  const limit = Math.max(1, Number(maxConcurrency) || 2);
  const results = new Array(tasks.length);
  let cursor = 0;

  async function worker() {
    while (cursor < tasks.length) {
      const idx = cursor++;
      results[idx] = await tasks[idx]();
    }
  }

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

/**
 * POST /api/studio/panel-candidates
 * 2단계 핵심: 승인된 캐릭터 참조 이미지 + 단일 프롬프트 조립 규칙으로 컷 1개의 후보 N장(기본 3장)을 생성합니다.
 */
export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const storage = getStorage(env);
    const { config } = await loadConfig(storage);

    const series =
      String(body.series || config.studio.default_series).replace(/[^a-zA-Z0-9_-]/g, "") || "demo";
    const episode = Math.max(1, Number(body.episode) || config.studio.default_episode || 1);
    const panelId =
      String(body.panelId || "p01").replace(/[^a-zA-Z0-9_-]/g, "") || "p01";
    const provider = body.provider || config.studio.default_provider;
    const model =
      body.model || (provider === "mock" ? "mock-png-v1" : config.models.image_primary);

    const requestedCount = Number(body.candidateCount) || config.generation.candidates_per_panel || 3;
    const candidateCount = Math.min(5, Math.max(1, requestedCount));

    const unitCost = provider === "mock" ? 0 : getEstimatedCostPerImage(config, model);
    const totalExpectedCost = Number((unitCost * candidateCount).toFixed(6));
    const budgetCheck = await checkMonthlyBudget(storage, config, totalExpectedCost);
    if (provider !== "mock" && budgetCheck.exceeded) {
      return json(
        {
          ok: false,
          error: `월 예산 상한($${budgetCheck.limitUsd})을 초과하여 후보 ${candidateCount}장 생성이 차단되었습니다.`,
          budget: budgetCheck
        },
        402
      );
    }

    // 1) 등장 캐릭터 조회 & 승인된 참조 이미지 선별 (최대 max_reference_images장)
    const rawChars = Array.isArray(body.characters) ? body.characters : [];
    const characterEntries = [];
    for (const item of rawChars) {
      const ch = await getCharacter(storage, item.id);
      if (ch) {
        characterEntries.push({
          character: ch,
          outfit: item.outfit || Object.keys(ch.outfits || {})[0] || "default",
          expression: item.expression || "",
          action: item.action || "",
          position: item.position || ""
        });
      }
    }

    const selectedRefsMeta = selectApprovedRefsForPanel(
      characterEntries,
      config.models.max_reference_images || 14
    );

    const referenceImages = [];
    for (const entry of selectedRefsMeta) {
      const imgObj = await storage.getBytes(entry.ref.key);
      if (imgObj && imgObj.bytes.length > 0) {
        referenceImages.push({
          id: `${entry.charId}:${entry.ref.id}`,
          mimeType: imgObj.contentType || entry.ref.mimeType || "image/jpeg",
          base64: bytesToBase64(imgObj.bytes)
        });
      }
    }

    // 2) 단일 프롬프트 조립 규칙 실행
    const assembledPrompt = buildPanelPrompt({
      config,
      panel: {
        shot: body.shot || "medium",
        angle: body.angle || "eye",
        scene: body.scene || "",
        style: body.style || "",
        dialogue: Array.isArray(body.dialogue) ? body.dialogue : []
      },
      characterEntries
    });

    if (!String(body.scene || "").trim() && characterEntries.length === 0) {
      return json({ ok: false, error: "장면 묘사 또는 등장 캐릭터를 입력해 주세요." }, 400);
    }

    const { hash: promptHash, key: promptKey } = await savePromptByHash(storage, assembledPrompt);
    const adapter = createImageAdapter(provider, { apiKey: env?.GEMINI_API_KEY, config });
    const epStr = String(episode).padStart(2, "0");
    const batchTag = Date.now().toString(36).slice(-4);

    // 3) 동시 요청 제한(max_concurrency) 준수하며 후보 N장 생성
    const tasks = Array.from({ length: candidateCount }, (_, idx) => async () => {
      const candId = `c${idx + 1}_${batchTag}`;
      const res = await adapter.generate({
        panelId,
        prompt: assembledPrompt,
        model,
        prebuiltPrompt: true,
        referenceImages,
        seed: Date.now() + idx * 997
      });

      if (res.safetyBlocked) {
        return {
          candidateId: candId,
          safetyBlocked: true,
          safetyReason: res.safetyReason || "SAFETY",
          costUsd: 0
        };
      }

      const ext = res.mimeType === "image/jpeg" ? "jpg" : "png";
      const assetKey = `series/${series}/ep${epStr}/candidates/${panelId}_${candId}.${ext}`;
      await storage.putBytes(assetKey, res.imageBytes, res.mimeType);

      return {
        candidateId: candId,
        safetyBlocked: false,
        assetKey,
        mimeType: res.mimeType,
        costUsd: res.estimatedCostUsd,
        imageDataUrl: `data:${res.mimeType};base64,${bytesToBase64(res.imageBytes)}`
      };
    });

    const candidates = await runWithConcurrency(tasks, config.generation.max_concurrency || 2);
    const totalCostUsd = Number(
      candidates.reduce((sum, c) => sum + (c.costUsd || 0), 0).toFixed(6)
    );
    const succeededIds = candidates.filter((c) => !c.safetyBlocked).map((c) => c.candidateId);
    const blockedCount = candidates.filter((c) => c.safetyBlocked).length;

    const { record } = await appendLedgerEvent(storage, {
      series,
      episode,
      event: {
        event: succeededIds.length > 0 ? "generate_candidates" : "safety_blocked",
        panel: panelId,
        provider,
        model,
        prompt_hash: promptHash,
        prompt_key: promptKey,
        candidates: succeededIds,
        blocked_count: blockedCount,
        ref_ids: referenceImages.map((r) => r.id),
        cost_usd: totalCostUsd,
        by: "ai"
      }
    });

    const updatedBudget = await checkMonthlyBudget(storage, config, 0);

    return json({
      ok: true,
      series,
      episode,
      panelId,
      provider,
      model,
      assembledPrompt,
      promptHash,
      usedRefIds: referenceImages.map((r) => r.id),
      candidates,
      totalCostUsd,
      ledgerRecord: record,
      budget: updatedBudget
    });
  } catch (err) {
    return json({ ok: false, error: err?.message || "후보 컷 생성 중 오류가 발생했습니다." }, 500);
  }
}

/**
 * PUT /api/studio/panel-candidates
 * 사람이 고른 후보 1장을 selected/<panelId>.<ext>로 확정하고 ledger.jsonl에 by: "human"을 기록합니다.
 */
export async function onRequestPut({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const storage = getStorage(env);
    const { config } = await loadConfig(storage);

    const series =
      String(body.series || config.studio.default_series).replace(/[^a-zA-Z0-9_-]/g, "") || "demo";
    const episode = Math.max(1, Number(body.episode) || config.studio.default_episode || 1);
    const panelId =
      String(body.panelId || "p01").replace(/[^a-zA-Z0-9_-]/g, "") || "p01";
    const chosen = String(body.chosen || "").trim();
    const assetKey = String(body.assetKey || "").trim();

    if (!chosen || !assetKey || !assetKey.startsWith("series/") || assetKey.includes("..")) {
      return json({ ok: false, error: "유효한 후보 ID와 assetKey가 필요합니다." }, 400);
    }

    const found = await storage.getBytes(assetKey);
    if (!found) {
      return json({ ok: false, error: "선택한 후보 이미지를 스토리지에서 찾을 수 없습니다." }, 404);
    }

    const ext = found.contentType === "image/jpeg" ? "jpg" : "png";
    const epStr = String(episode).padStart(2, "0");
    const selectedKey = `series/${series}/ep${epStr}/selected/${panelId}.${ext}`;
    await storage.putBytes(selectedKey, found.bytes, found.contentType);

    const { record } = await appendLedgerEvent(storage, {
      series,
      episode,
      event: {
        event: "select",
        panel: panelId,
        chosen,
        source_asset_key: assetKey,
        selected_key: selectedKey,
        consistency_pass: typeof body.consistencyPass === "boolean" ? body.consistencyPass : undefined,
        by: "human"
      }
    });

    return json({
      ok: true,
      selectedKey,
      ledgerRecord: record
    });
  } catch (err) {
    return json({ ok: false, error: err?.message || "후보 확정 실패" }, 500);
  }
}
