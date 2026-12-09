import test from "node:test";
import assert from "node:assert/strict";

import { MemoryStorage } from "../functions/_studio/storage.js";
import { loadConfig } from "../functions/_studio/config.js";
import {
  DEFAULT_KYUNGJA_CHARACTER,
  addCharacterRef,
  listCharacters,
  saveCharacter,
  selectApprovedRefsForPanel,
  setCharacterRefApproval
} from "../functions/_studio/characters.js";
import { buildBubbleHeadroomHint, buildPanelPrompt } from "../functions/_studio/prompt-builder.js";
import { readLedger } from "../functions/_studio/ledger.js";
import { onRequestGet as charsGet, onRequestPost as charsPost } from "../functions/api/studio/characters.js";
import { onRequestPost as charRefPost } from "../functions/api/studio/character-ref.js";
import {
  onRequestPost as panelGenPost,
  onRequestPut as panelSelectPut
} from "../functions/api/studio/panel-candidates.js";

function makeFakeR2(backing) {
  return {
    async get(k) {
      const b = await backing.getBytes(k);
      if (!b) return null;
      return {
        httpMetadata: { contentType: b.contentType },
        async text() {
          return new TextDecoder().decode(b.bytes);
        },
        async arrayBuffer() {
          return b.bytes.buffer.slice(b.bytes.byteOffset, b.bytes.byteOffset + b.bytes.byteLength);
        }
      };
    },
    async put(k, val, opts) {
      const ct = opts?.httpMetadata?.contentType || "application/octet-stream";
      if (typeof val === "string") await backing.putText(k, val, ct);
      else await backing.putBytes(k, val, ct);
    },
    async list({ prefix }) {
      const keys = await backing.listKeys(prefix);
      return { objects: keys.map((key) => ({ key })) };
    }
  };
}

test("1. 김경자 기본 시드 생성 및 미승인/승인 참조 이미지 선별 + 14장 상한 가드", async () => {
  const storage = new MemoryStorage();
  const list = await listCharacters(storage, { seedDefault: true });
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "kyungja");
  assert.equal(list[0].name, "김경자");
  assert.ok(list[0].outfits.workout);
  assert.ok(list[0].outfits.everyday_chic);

  // 미승인 참조 이미지는 컷 생성 선별에서 제외되어야 함
  await addCharacterRef(storage, {
    charId: "kyungja",
    refId: "draft_ref",
    label: "미승인 시안",
    tags: ["workout"],
    bytes: new Uint8Array([1, 2, 3]),
    approved: false
  });
  let [kyungja] = await listCharacters(storage, { seedDefault: false });
  assert.equal(selectApprovedRefsForPanel([{ character: kyungja, outfit: "workout" }], 14).length, 0);

  // 승인 후에는 선별 포함
  await setCharacterRefApproval(storage, { charId: "kyungja", refId: "draft_ref", approved: true });

  // 2인 캐릭터 합계 18장 승인 시 상한(14장) 준수 + 각 캐릭터 최소 1장 보장
  const friend = await saveCharacter(storage, {
    id: "friend",
    name: "단골 아주머니",
    look: "50대 후반 활달한 단발 여성",
    outfits: { default: "분홍 찜질복" }
  });
  for (let i = 0; i < 10; i++) {
    await addCharacterRef(storage, {
      charId: "kyungja",
      refId: `k${i}`,
      label: `김경자 ${i}`,
      tags: ["workout"],
      bytes: new Uint8Array([9, i]),
      approved: true
    });
  }
  for (let i = 0; i < 8; i++) {
    await addCharacterRef(storage, {
      charId: "friend",
      refId: `f${i}`,
      label: `단골 ${i}`,
      tags: ["default"],
      bytes: new Uint8Array([8, i]),
      approved: true
    });
  }

  const all = await listCharacters(storage, { seedDefault: false });
  const kObj = all.find((c) => c.id === "kyungja");
  const fObj = all.find((c) => c.id === "friend");
  const picked = selectApprovedRefsForPanel(
    [
      { character: kObj, outfit: "workout" },
      { character: fObj, outfit: "default" }
    ],
    14
  );
  assert.equal(picked.length, 14);
  assert.ok(picked.some((p) => p.charId === "kyungja"));
  assert.ok(picked.some((p) => p.charId === "friend"));
});

test("2. 프롬프트 조립 단일 모듈: 1인/2인 위치 명시, 대사 여백, 글자 금지 규칙 검증", async () => {
  const { config } = await loadConfig(new MemoryStorage());

  assert.match(buildBubbleHeadroomHint([]), /15%/);
  assert.match(buildBubbleHeadroomHint([{ text: "…네." }]), /25%/);
  assert.match(
    buildBubbleHeadroomHint([{ text: "후후, 60대에 이 자세로 러닝머신 걷는 사람 흔치 않다고." }]),
    /35%/
  );

  const prompt2p = buildPanelPrompt({
    config,
    panel: {
      shot: "wide",
      angle: "eye",
      scene: "사우나 로비 입구",
      dialogue: [{ speaker: "kyungja", text: "…수고하세요.", type: "speech" }]
    },
    characterEntries: [
      {
        character: DEFAULT_KYUNGJA_CHARACTER,
        outfit: "everyday_chic",
        expression: "낯가림 무표정",
        action: "트렌치코트를 여미며 지나감"
      },
      {
        character: { id: "regular", name: "단골", look: "활달한 50대 여성", outfits: { default: "운동복" } },
        outfit: "default",
        expression: "놀람",
        action: "못 알아보고 쳐다봄"
      }
    ]
  });

  assert.match(prompt2p, /왼쪽은\(는\) 김경자|왼쪽은 김경자/);
  assert.match(prompt2p, /오른쪽은\(는\) 단골|오른쪽은 단골/);
  assert.match(prompt2p, /카멜·올리브 롱 트렌치코트/);
  assert.match(prompt2p, /상단 25%/);
  assert.match(prompt2p, /절대 그리지 않는다/);
});

test("3. 2단계 엔드포인트 통합 테스트: 김경자 시트 승인 -> 후보 3장 생성 -> 1장 확정 -> ledger 검증 (무과금)", async () => {
  const backing = new MemoryStorage();
  const env = { STUDIO_BUCKET: makeFakeR2(backing) };

  // 1) 캐릭터 목록 조회 (자동 시드)
  const listRes = await charsGet({ env });
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  assert.equal(listJson.characters[0].name, "김경자");

  // 2) 캐릭터 수정 저장
  const saveRes = await charsPost({
    request: new Request("https://cf-blog-3tg.pages.dev/api/studio/characters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(DEFAULT_KYUNGJA_CHARACTER)
    }),
    env
  });
  assert.equal(saveRes.status, 201);

  // 3) 참조 시트 업로드 & 승인
  const fakeJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString("base64");
  const refRes = await charRefPost({
    request: new Request("https://cf-blog-3tg.pages.dev/api/studio/character-ref", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upload",
        charId: "kyungja",
        refId: "kyungja_sheet_v3",
        label: "김경자 v3 시트",
        tags: ["sheet", "workout"],
        mimeType: "image/jpeg",
        base64: fakeJpg,
        approved: true
      })
    }),
    env
  });
  assert.equal(refRes.status, 201);

  // 4) 단일 컷 후보 3장 생성 (Mock 무과금)
  const genRes = await panelGenPost({
    request: new Request("https://cf-blog-3tg.pages.dev/api/studio/panel-candidates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        series: "demo",
        episode: 1,
        panelId: "p01",
        shot: "medium",
        angle: "eye",
        scene: "오전 햇살 드는 동네 헬스장",
        characters: [
          { id: "kyungja", outfit: "workout", expression: "은근히 뿌듯", action: "러닝머신 걷기" }
        ],
        dialogue: [{ speaker: "kyungja", text: "후후, 아직 끄떡없지.", type: "thought" }],
        provider: "mock",
        candidateCount: 3
      })
    }),
    env
  });
  assert.equal(genRes.status, 200);
  const genJson = await genRes.json();
  assert.equal(genJson.ok, true);
  assert.equal(genJson.candidates.length, 3);
  assert.deepEqual(genJson.usedRefIds, ["kyungja:kyungja_sheet_v3"]);
  assert.equal(genJson.totalCostUsd, 0);

  // 5) 후보 2번을 사람 결정으로 확정
  const chosenCand = genJson.candidates[1];
  const selRes = await panelSelectPut({
    request: new Request("https://cf-blog-3tg.pages.dev/api/studio/panel-candidates", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        series: "demo",
        episode: 1,
        panelId: "p01",
        chosen: chosenCand.candidateId,
        assetKey: chosenCand.assetKey,
        consistencyPass: true
      })
    }),
    env
  });
  assert.equal(selRes.status, 200);
  const selJson = await selRes.json();
  assert.equal(selJson.selectedKey, "series/demo/ep01/selected/p01.png");

  // selected/ 파일 실제 저장 확인
  const storedSelected = await backing.getBytes(selJson.selectedKey);
  assert.ok(storedSelected && storedSelected.bytes.length > 0);

  // ledger.jsonl 기록 검증 (save_character + approve_character + generate_candidates + select)
  const ledger = await readLedger(backing, { series: "demo", episode: 1 });
  assert.equal(ledger.events.length, 4);
  assert.equal(ledger.humanEvents, 3);
  assert.equal(ledger.aiEvents, 1);
  assert.equal(ledger.events[3].event, "select");
  assert.equal(ledger.events[3].consistency_pass, true);
});
