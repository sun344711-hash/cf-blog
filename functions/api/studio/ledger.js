import { loadConfig } from "../../_studio/config.js";
import { appendLedgerEvent, checkMonthlyBudget, readLedger } from "../../_studio/ledger.js";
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

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const storage = getStorage(env);
  const { config } = await loadConfig(storage);
  const series = url.searchParams.get("series") || config.studio.default_series;
  const episode = Number(url.searchParams.get("episode")) || config.studio.default_episode;

  const summary = await readLedger(storage, { series, episode });
  const budget = await checkMonthlyBudget(storage, config, 0);

  return json({
    ok: true,
    ...summary,
    budget,
    storage: { kind: storage.kind, persistent: storage.persistent }
  });
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const storage = getStorage(env);
    const { config } = await loadConfig(storage);
    const series = body.series || config.studio.default_series;
    const episode = Number(body.episode) || config.studio.default_episode;
    const eventType = String(body.event || "").trim();

    if (!["select", "edit", "note", "approve_character"].includes(eventType)) {
      return json({ ok: false, error: `허용되지 않은 사람 기록 이벤트입니다: ${eventType}` }, 400);
    }

    const { record } = await appendLedgerEvent(storage, {
      series,
      episode,
      event: {
        event: eventType,
        panel: body.panel || undefined,
        chosen: body.chosen || undefined,
        instruction: body.instruction || undefined,
        note: body.note || undefined,
        by: "human"
      }
    });

    return json({ ok: true, ledgerRecord: record }, 201);
  } catch (err) {
    return json({ ok: false, error: err?.message || "기록 저장 실패" }, 500);
  }
}
