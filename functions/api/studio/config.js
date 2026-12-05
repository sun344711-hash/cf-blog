import { loadConfig } from "../../_studio/config.js";
import { checkMonthlyBudget } from "../../_studio/ledger.js";
import { getStorage } from "../../_studio/storage.js";

export async function onRequestGet({ env }) {
  const storage = getStorage(env);
  const { config, source, rawYaml } = await loadConfig(storage);
  const budget = await checkMonthlyBudget(storage, config, 0);

  return new Response(
    JSON.stringify({
      ok: true,
      source,
      storage: { kind: storage.kind, persistent: storage.persistent, label: storage.label },
      geminiKeyConfigured: Boolean(String(env?.GEMINI_API_KEY || "").trim()),
      config,
      rawYaml,
      budget
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      }
    }
  );
}
