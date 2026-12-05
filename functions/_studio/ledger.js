/**
 * 작업 기록(ledger.jsonl) 및 프롬프트 해시 저장소
 * - 추가 전용(append-only): 기존 기록을 절대 삭제·수정하지 않습니다.
 * - 프롬프트 원문은 prompts/<sha256>.txt에 분리 저장하고 ledger에는 해시만 남깁니다.
 * - 사람의 창작적 기여(by: "human")와 AI 생성(by: "ai")을 명확히 구분 기록합니다.
 */

const encoder = new TextEncoder();

export async function sha256Hex(text) {
  const hashBuf = await crypto.subtle.digest("SHA-256", encoder.encode(String(text)));
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function formatKstTimestamp(date = new Date()) {
  const kstMs = date.getTime() + 9 * 60 * 60 * 1000;
  const d = new Date(kstMs);
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+09:00`
  );
}

export function ledgerKey(series, episode) {
  const safeSeries = String(series || "demo").replace(/[^a-zA-Z0-9_-]/g, "");
  const ep = String(Number(episode) || 1).padStart(2, "0");
  return `series/${safeSeries}/ep${ep}/ledger.jsonl`;
}

export async function savePromptByHash(storage, promptText) {
  const hex = await sha256Hex(promptText);
  const key = `prompts/${hex}.txt`;
  const existing = await storage.getText(key);
  if (existing === null) {
    await storage.putText(key, String(promptText), "text/plain; charset=utf-8");
  }
  return { hash: `sha256:${hex}`, key };
}

export async function appendLedgerEvent(storage, { series, episode, event }) {
  if (!event || !event.event) {
    throw new Error("Ledger event must include an 'event' field");
  }
  if (event.by !== "human" && event.by !== "ai") {
    throw new Error("Ledger event 'by' must be either 'human' or 'ai'");
  }

  const record = {
    ts: event.ts || formatKstTimestamp(),
    ...event
  };

  const key = ledgerKey(series, episode);
  const existing = (await storage.getText(key)) || "";
  const prefix = existing && !existing.endsWith("\n") ? `${existing}\n` : existing;
  const nextContent = `${prefix}${JSON.stringify(record)}\n`;
  await storage.putText(key, nextContent, "application/x-ndjson; charset=utf-8");
  return { key, record };
}

export async function readLedger(storage, { series, episode }) {
  const key = ledgerKey(series, episode);
  const text = (await storage.getText(key)) || "";
  const events = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  let totalCostUsd = 0;
  let humanEvents = 0;
  let aiEvents = 0;
  for (const ev of events) {
    if (typeof ev.cost_usd === "number") totalCostUsd += ev.cost_usd;
    if (ev.by === "human") humanEvents++;
    if (ev.by === "ai") aiEvents++;
  }

  return {
    key,
    events,
    totalCostUsd: Number(totalCostUsd.toFixed(6)),
    humanEvents,
    aiEvents
  };
}

export async function checkMonthlyBudget(storage, config, additionalCostUsd = 0) {
  const monthPrefix = formatKstTimestamp().slice(0, 7); // YYYY-MM
  const keys = await storage.listKeys("series/");
  let spentUsd = 0;

  for (const key of keys) {
    if (!key.endsWith("/ledger.jsonl")) continue;
    const text = (await storage.getText(key)) || "";
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      try {
        const ev = JSON.parse(line);
        if (String(ev.ts || "").startsWith(monthPrefix) && typeof ev.cost_usd === "number") {
          spentUsd += ev.cost_usd;
        }
      } catch {
        // skip malformed lines
      }
    }
  }

  const limit = config.budget.monthly_limit_usd;
  const projected = spentUsd + additionalCostUsd;
  const ratio = limit > 0 ? projected / limit : 0;

  return {
    month: monthPrefix,
    spentUsd: Number(spentUsd.toFixed(6)),
    projectedUsd: Number(projected.toFixed(6)),
    limitUsd: limit,
    warning: ratio >= config.budget.warn_threshold_ratio,
    exceeded: projected > limit
  };
}
