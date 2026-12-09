import { createImageAdapter } from "../../_studio/adapters/index.js";
import {
  addCharacterRef,
  deleteCharacterRef,
  getCharacter,
  setCharacterRefApproval
} from "../../_studio/characters.js";
import { getEstimatedCostPerImage, loadConfig } from "../../_studio/config.js";
import { appendLedgerEvent, checkMonthlyBudget, savePromptByHash } from "../../_studio/ledger.js";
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

function base64ToBytes(b64) {
  const cleaned = String(b64 || "").replace(/^data:[^;]+;base64,/, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const action = String(body.action || "upload");
    const charId = String(body.charId || "").trim();
    if (!charId) return json({ ok: false, error: "charId가 필요합니다." }, 400);

    const storage = getStorage(env);
    const { config } = await loadConfig(storage);
    const series = config.studio.default_series;
    const episode = config.studio.default_episode;

    if (action === "upload") {
      const mimeType = body.mimeType === "image/png" ? "image/png" : "image/jpeg";
      const bytes = base64ToBytes(body.base64);
      if (bytes.length > 8 * 1024 * 1024) {
        return json({ ok: false, error: "참조 이미지는 8MB 이하만 업로드할 수 있습니다." }, 400);
      }
      const approved = Boolean(body.approved);
      const { character, ref } = await addCharacterRef(storage, {
        charId,
        refId: body.refId,
        label: body.label || "참조 시트",
        tags: body.tags || ["sheet"],
        mimeType,
        bytes,
        approved
      });

      await appendLedgerEvent(storage, {
        series,
        episode,
        event: {
          event: approved ? "approve_character" : "upload_character_ref",
          character_id: character.id,
          ref_id: ref.id,
          asset_key: ref.key,
          by: "human"
        }
      });

      return json({ ok: true, character, ref }, 201);
    }

    if (action === "approve" || action === "unapprove") {
      const approved = action === "approve";
      const { character, ref } = await setCharacterRefApproval(storage, {
        charId,
        refId: body.refId,
        approved
      });
      await appendLedgerEvent(storage, {
        series,
        episode,
        event: {
          event: approved ? "approve_character" : "unapprove_character",
          character_id: character.id,
          ref_id: ref.id,
          by: "human"
        }
      });
      return json({ ok: true, character, ref });
    }

    if (action === "delete") {
      const character = await deleteCharacterRef(storage, {
        charId,
        refId: body.refId
      });
      await appendLedgerEvent(storage, {
        series,
        episode,
        event: {
          event: "delete_character_ref",
          character_id: character.id,
          ref_id: body.refId,
          by: "human"
        }
      });
      return json({ ok: true, character });
    }

    if (action === "generate") {
      const ch = await getCharacter(storage, charId);
      if (!ch) return json({ ok: false, error: `캐릭터를 찾을 수 없습니다: ${charId}` }, 404);

      const provider = body.provider || config.studio.default_provider;
      const model =
        body.model || (provider === "mock" ? "mock-png-v1" : config.models.image_primary);
      const expectedCost = provider === "mock" ? 0 : getEstimatedCostPerImage(config, model);
      const budget = await checkMonthlyBudget(storage, config, expectedCost);
      if (provider !== "mock" && budget.exceeded) {
        return json({ ok: false, error: `월 예산 상한($${budget.limitUsd}) 초과로 차단되었습니다.`, budget }, 402);
      }

      const outfitDesc = body.outfit ? ch.outfits?.[body.outfit] || body.outfit : "";
      const prompt = [
        `[작품 화풍] ${config.generation.default_style}`,
        `[캐릭터 설정 시트] ${ch.name}(${ch.id}) — ${ch.look}`,
        outfitDesc ? `[의상] ${outfitDesc}` : "",
        body.extraPrompt ? `[추가 지시] ${body.extraPrompt}` : "정면·측면 전신과 대표 표정 3종, 단색 크림 배경",
        "[글자 금지] 이미지 안에 텍스트나 워터마크를 그리지 않는다."
      ]
        .filter(Boolean)
        .join("\n");

      const { hash: promptHash, key: promptKey } = await savePromptByHash(storage, prompt);
      const adapter = createImageAdapter(provider, { apiKey: env?.GEMINI_API_KEY, config });
      const res = await adapter.generate({
        panelId: `char_${ch.id}`,
        prompt,
        model,
        prebuiltPrompt: true,
        seed: Date.now()
      });

      if (res.safetyBlocked) {
        await appendLedgerEvent(storage, {
          series,
          episode,
          event: {
            event: "safety_blocked",
            character_id: ch.id,
            provider: res.provider,
            model: res.model,
            prompt_hash: promptHash,
            reason: res.safetyReason || "SAFETY",
            cost_usd: 0,
            by: "ai"
          }
        });
        return json({ ok: false, safetyBlocked: true, error: "안전 필터에 의해 차단되었습니다. 표현을 수정해 주세요." }, 422);
      }

      // AI가 생성한 시트는 사람이 승인하기 전까지 approved: false로 저장합니다.
      const { character, ref } = await addCharacterRef(storage, {
        charId: ch.id,
        refId: `ai_${Date.now().toString(36).slice(-5)}`,
        label: body.label || "AI 생성 시트 (승인 대기)",
        tags: ["sheet", body.outfit || "default"].filter(Boolean),
        mimeType: res.mimeType,
        bytes: res.imageBytes,
        approved: false
      });

      await appendLedgerEvent(storage, {
        series,
        episode,
        event: {
          event: "generate_character_ref",
          character_id: ch.id,
          ref_id: ref.id,
          provider: res.provider,
          model: res.model,
          prompt_hash: promptHash,
          prompt_key: promptKey,
          asset_key: ref.key,
          cost_usd: res.estimatedCostUsd,
          by: "ai"
        }
      });

      return json({ ok: true, character, ref }, 201);
    }

    return json({ ok: false, error: `지원하지 않는 action입니다: ${action}` }, 400);
  } catch (err) {
    return json({ ok: false, error: err?.message || "참조 이미지 처리 오류" }, 500);
  }
}
