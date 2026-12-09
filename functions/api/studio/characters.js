import { listCharacters, saveCharacter } from "../../_studio/characters.js";
import { loadConfig } from "../../_studio/config.js";
import { appendLedgerEvent } from "../../_studio/ledger.js";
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

export async function onRequestGet({ env }) {
  const storage = getStorage(env);
  const characters = await listCharacters(storage, { seedDefault: true });
  return json({
    ok: true,
    characters,
    storage: { kind: storage.kind, persistent: storage.persistent, label: storage.label }
  });
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const storage = getStorage(env);
    const { config } = await loadConfig(storage);
    const saved = await saveCharacter(storage, body);

    await appendLedgerEvent(storage, {
      series: config.studio.default_series,
      episode: config.studio.default_episode,
      event: {
        event: "save_character",
        character_id: saved.id,
        character_name: saved.name,
        by: "human"
      }
    });

    return json({ ok: true, character: saved }, 201);
  } catch (err) {
    return json({ ok: false, error: err?.message || "캐릭터 저장 실패" }, 400);
  }
}
