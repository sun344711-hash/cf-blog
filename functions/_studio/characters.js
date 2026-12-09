/**
 * 2단계 캐릭터 설정 시트 관리 및 참조 이미지(refs) 승인 모듈
 * - 승인(approved: true)된 참조 이미지만 컷 생성에 투입합니다.
 * - 기본 주인공 '김경자(kyungja)' 시드를 내장해 바로 편집·승인해 사용할 수 있습니다.
 */

export const DEFAULT_KYUNGJA_CHARACTER = {
  id: "kyungja",
  name: "김경자",
  age_feel: "60대 중반 여성, 겉모습은 할머니지만 늙음을 인정하지 않고 제 멋에 사는 인물",
  look:
    "키가 크고 마른 체형의 60대 중반 한국인 여성, 은발이 자연스럽게 섞인 깔끔하고 세련된 짧은 커트머리(숏컷), 얇고 세련된 테의 안경 착용, 자연스러운 주름이 있지만 자세가 꼿꼿하고 시크한 분위기",
  personality:
    "말수가 적고 목소리가 작으며 낯가림이 심함. 남들 앞에선 조용하고 과묵하지만 속으로는 자기 관리와 스타일에 대단한 자부심을 가진 은근한 잘난척 성격",
  speech: "겉 대사는 극도로 짧고 조용함('…네.', '…수고하세요.'), 생각 말풍선에서 자기애 넘치는 본심 폭발",
  vehicle: "깔끔한 소형 SUV 자차 (조수석엔 항상 운동·사우나 가방)",
  outfits: {
    workout:
      "머스타드 옐로우 집업 트레이닝 재킷, 흰 티셔츠, 차콜 슬림 조거팬츠, 흰 운동화, 스마트워치, 목에 두른 베이지 스포츠 타월",
    sauna_lounge: "편안한 베이지 찜질복, 머리에 접어 올린 수건, 발그레한 볼, 하얗게 김 서린 안경",
    everyday_chic:
      "키 크고 마른 체형이 돋보이는 카멜·올리브 롱 트렌치코트, 블랙 터틀넥, 패턴 실크 스카프, 테일러드 슬랙스, 가죽 로퍼, 가죽 토트백"
  },
  refs: []
};

const INDEX_KEY = "characters/_index.json";

export function sanitizeId(id) {
  return String(id || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
}

export function characterToYaml(c) {
  const outfitsLines = Object.entries(c.outfits || {})
    .map(([k, v]) => `  ${k}: ${JSON.stringify(String(v || ""))}`)
    .join("\n");
  const refsLines = (c.refs || [])
    .filter((r) => r.approved)
    .map((r) => `  - {id: ${JSON.stringify(r.id)}, key: ${JSON.stringify(r.key)}, label: ${JSON.stringify(r.label || "")}}`)
    .join("\n");

  return [
    `id: ${c.id}`,
    `name: ${JSON.stringify(c.name || "")}`,
    `age_feel: ${JSON.stringify(c.age_feel || "")}`,
    `look: ${JSON.stringify(c.look || "")}`,
    `personality: ${JSON.stringify(c.personality || "")}`,
    `speech: ${JSON.stringify(c.speech || "")}`,
    `vehicle: ${JSON.stringify(c.vehicle || "")}`,
    `outfits:`,
    outfitsLines || `  default: ""`,
    `approved_refs:`,
    refsLines || `  []`
  ].join("\n");
}

async function readIndex(storage) {
  const raw = await storage.getText(INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeIndex(storage, ids) {
  const unique = Array.from(new Set(ids.filter(Boolean))).sort();
  await storage.putText(INDEX_KEY, JSON.stringify(unique), "application/json; charset=utf-8");
  return unique;
}

export async function saveCharacter(storage, charInput) {
  const id = sanitizeId(charInput.id);
  if (!id) throw new Error("캐릭터 ID는 영문 소문자·숫자·하이픈만 사용할 수 있습니다.");
  if (!String(charInput.name || "").trim()) throw new Error("캐릭터 이름을 입력해 주세요.");
  if (!String(charInput.look || "").trim()) throw new Error("캐릭터 고정 외형(look)을 입력해 주세요.");

  const existing = await getCharacter(storage, id);
  const merged = {
    id,
    name: String(charInput.name).trim(),
    age_feel: String(charInput.age_feel || "").trim(),
    look: String(charInput.look).trim(),
    personality: String(charInput.personality || "").trim(),
    speech: String(charInput.speech || "").trim(),
    vehicle: String(charInput.vehicle || "").trim(),
    outfits: charInput.outfits && typeof charInput.outfits === "object"
      ? charInput.outfits
      : existing?.outfits || { default: "" },
    refs: Array.isArray(charInput.refs) ? charInput.refs : existing?.refs || [],
    updatedAt: new Date().toISOString()
  };

  await storage.putText(
    `characters/${id}/character.json`,
    JSON.stringify(merged, null, 2),
    "application/json; charset=utf-8"
  );
  await storage.putText(
    `characters/${id}/character.yaml`,
    characterToYaml(merged),
    "text/yaml; charset=utf-8"
  );

  const ids = await readIndex(storage);
  if (!ids.includes(id)) {
    await writeIndex(storage, [...ids, id]);
  }
  return merged;
}

export async function getCharacter(storage, id) {
  const safe = sanitizeId(id);
  if (!safe) return null;
  const raw = await storage.getText(`characters/${safe}/character.json`);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function listCharacters(storage, { seedDefault = true } = {}) {
  let ids = await readIndex(storage);
  if (ids.length === 0 && seedDefault) {
    await saveCharacter(storage, DEFAULT_KYUNGJA_CHARACTER);
    ids = ["kyungja"];
  }

  const list = [];
  for (const id of ids) {
    const ch = await getCharacter(storage, id);
    if (ch) list.push(ch);
  }
  return list;
}

export async function addCharacterRef(
  storage,
  { charId, refId, label = "참조 시트", tags = [], mimeType = "image/jpeg", bytes, approved = false }
) {
  const ch = await getCharacter(storage, charId);
  if (!ch) throw new Error(`캐릭터를 찾을 수 없습니다: ${charId}`);
  if (!bytes || bytes.length === 0) throw new Error("참조 이미지 데이터가 비어 있습니다.");

  const safeRefId = sanitizeId(refId) || `ref_${Date.now().toString(36)}`;
  const ext = mimeType === "image/png" ? "png" : "jpg";
  const key = `characters/${ch.id}/refs/${safeRefId}.${ext}`;
  await storage.putBytes(key, bytes, mimeType);

  const refMeta = {
    id: safeRefId,
    label: String(label || safeRefId).trim(),
    tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean) : [],
    mimeType,
    key,
    approved: Boolean(approved),
    createdAt: new Date().toISOString()
  };

  const nextRefs = (ch.refs || []).filter((r) => r.id !== safeRefId);
  nextRefs.push(refMeta);
  const updated = await saveCharacter(storage, { ...ch, refs: nextRefs });
  return { character: updated, ref: refMeta };
}

export async function setCharacterRefApproval(storage, { charId, refId, approved }) {
  const ch = await getCharacter(storage, charId);
  if (!ch) throw new Error(`캐릭터를 찾을 수 없습니다: ${charId}`);

  let found = null;
  const nextRefs = (ch.refs || []).map((r) => {
    if (r.id === refId) {
      found = { ...r, approved: Boolean(approved) };
      return found;
    }
    return r;
  });
  if (!found) throw new Error(`참조 이미지를 찾을 수 없습니다: ${refId}`);

  const updated = await saveCharacter(storage, { ...ch, refs: nextRefs });
  return { character: updated, ref: found };
}

export async function deleteCharacterRef(storage, { charId, refId }) {
  const ch = await getCharacter(storage, charId);
  if (!ch) throw new Error(`캐릭터를 찾을 수 없습니다: ${charId}`);
  const nextRefs = (ch.refs || []).filter((r) => r.id !== refId);
  return await saveCharacter(storage, { ...ch, refs: nextRefs });
}

/**
 * 컷에 등장하는 캐릭터들의 승인된(approved: true) 참조 이미지를
 * 모델 상한(maxRefs, 기본 14장) 이내로 우선순위에 따라 선별합니다.
 */
export function selectApprovedRefsForPanel(characterEntries, maxRefs = 14) {
  const scored = [];
  const guaranteedFirst = [];

  for (const entry of characterEntries) {
    const ch = entry.character;
    if (!ch) continue;
    const approved = (ch.refs || []).filter((r) => r.approved);
    if (approved.length === 0) continue;

    const wantTags = new Set(
      [entry.outfit, entry.expression, "sheet", "front"]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase())
    );

    const ranked = approved
      .map((ref, idx) => {
        let score = 0;
        const refTags = (ref.tags || []).map((t) => String(t).toLowerCase());
        const lbl = String(ref.label || "").toLowerCase();
        for (const wt of wantTags) {
          if (refTags.includes(wt) || lbl.includes(wt)) score += 10;
        }
        if (refTags.includes("sheet") || lbl.includes("시트")) score += 5;
        return { charId: ch.id, ref, score, idx };
      })
      .sort((a, b) => b.score - a.score || a.idx - b.idx);

    // 2인 이상 컷에서 각 캐릭터당 최소 1장은 최우선 보장
    guaranteedFirst.push(ranked[0]);
    for (let i = 1; i < ranked.length; i++) {
      scored.push(ranked[i]);
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const combined = [...guaranteedFirst, ...scored];
  return combined.slice(0, Math.max(1, maxRefs));
}
