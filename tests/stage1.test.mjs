import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_CONFIG_YAML,
  loadConfig,
  parseSimpleYaml,
  validateConfig
} from "../functions/_studio/config.js";
import {
  SESSION_COOKIE_NAME,
  authenticateRequest,
  exchangeGoogleCode,
  isAllowedAdminEmail,
  signSessionToken,
  verifySessionToken
} from "../functions/_studio/auth.js";
import { KvStorage, MemoryStorage, getStorage } from "../functions/_studio/storage.js";
import {
  appendLedgerEvent,
  checkMonthlyBudget,
  readLedger,
  savePromptByHash
} from "../functions/_studio/ledger.js";
import { createImageAdapter } from "../functions/_studio/adapters/index.js";
import { GeminiImageAdapter } from "../functions/_studio/adapters/gemini-adapter.js";
import { onRequest as studioAuthMiddleware } from "../functions/api/studio/_middleware.js";
import { onRequestPost as generateTestPost } from "../functions/api/studio/generate-test.js";
import {
  onRequestGet as ledgerGet,
  onRequestPost as ledgerPost
} from "../functions/api/studio/ledger.js";
import { onRequestGet as assetGet } from "../functions/api/studio/asset.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEST_SECRET = "test-session-secret-0123456789abcdef";
const TEST_ADMIN = "sun344711@gmail.com";

test("1. comic-studio.config.yaml 파일과 기본 설정 파싱·검증", async () => {
  const yamlPath = path.resolve(__dirname, "../functions/_studio/comic-studio.config.yaml");
  const diskYaml = fs.readFileSync(yamlPath, "utf8");
  const diskCfg = validateConfig(parseSimpleYaml(diskYaml));
  const defaultCfg = validateConfig(parseSimpleYaml(DEFAULT_CONFIG_YAML));

  assert.equal(diskCfg.studio.default_provider, "mock");
  assert.equal(diskCfg.models.image_primary, "gemini-nano-banana-2.1");
  assert.equal(diskCfg.models.max_reference_images, 14);
  assert.equal(diskCfg.generation.candidates_per_panel, 3);
  assert.equal(diskCfg.budget.monthly_limit_usd, 20);
  assert.deepEqual(diskCfg, defaultCfg);

  const mem = new MemoryStorage();
  const loaded = await loadConfig(mem);
  assert.equal(loaded.source, "default");
  assert.equal(loaded.config.models.image_primary, "gemini-nano-banana-2.1");
});

test("2. Google 관리자 세션 쿠키 서명·검증 및 비허용 계정 차단", async () => {
  assert.equal(isAllowedAdminEmail("Sun344711@gmail.com", TEST_ADMIN), true);
  assert.equal(isAllowedAdminEmail("stranger@gmail.com", TEST_ADMIN), false);
  assert.equal(isAllowedAdminEmail("sun344711@gmail.com", ""), false);

  const now = 1_765_000_000;
  const token = await signSessionToken({ email: TEST_ADMIN, name: "Admin" }, TEST_SECRET, now);
  const verified = await verifySessionToken(token, TEST_SECRET, now + 60);
  assert.equal(verified?.email, TEST_ADMIN);

  // 변조된 토큰 거부
  const tampered = `${token.slice(0, -4)}AAAA`;
  assert.equal(await verifySessionToken(tampered, TEST_SECRET, now + 60), null);

  // 만료된 토큰 거부
  assert.equal(await verifySessionToken(token, TEST_SECRET, now + 60 * 60 * 24 * 8), null);

  // 미들웨어: 쿠키 없음 -> 401
  const env = { SESSION_SECRET: TEST_SECRET, ADMIN_EMAIL: TEST_ADMIN };
  const unauthRes = await studioAuthMiddleware({
    request: new Request("https://cf-blog-3tg.pages.dev/api/studio/config"),
    env,
    data: {},
    next: async () => new Response("SHOULD_NOT_RUN")
  });
  assert.equal(unauthRes.status, 401);

  // 미들웨어: 비허용 계정 세션 -> 403
  const strangerToken = await signSessionToken({ email: "other@gmail.com" }, TEST_SECRET);
  const forbiddenRes = await studioAuthMiddleware({
    request: new Request("https://cf-blog-3tg.pages.dev/api/studio/config", {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(strangerToken)}` }
    }),
    env,
    data: {},
    next: async () => new Response("SHOULD_NOT_RUN")
  });
  assert.equal(forbiddenRes.status, 403);

  // 미들웨어: 허용 관리자 세션 -> 통과
  const validToken = await signSessionToken({ email: TEST_ADMIN }, TEST_SECRET);
  const authResult = await authenticateRequest(
    new Request("https://cf-blog-3tg.pages.dev/api/studio/config", {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(validToken)}` }
    }),
    env
  );
  assert.equal(authResult.ok, true);
  assert.equal(authResult.user.email, TEST_ADMIN);
});

test("3. 가짜 어댑터(Mock) 이미지 1장 생성 + prompts/ 해시 + ledger.jsonl 추가 전용 기록 (무과금)", async () => {
  const storage = new MemoryStorage();
  const { config } = await loadConfig(storage);
  const adapter = createImageAdapter("mock", { config });

  const prompt = "비 오는 저녁, 편의점 앞 와이드 컷";
  const { hash, key: promptKey } = await savePromptByHash(storage, prompt);
  assert.ok(hash.startsWith("sha256:"));
  assert.equal(await storage.getText(promptKey), prompt);

  const gen = await adapter.generate({ panelId: "p01", prompt, model: "mock-png-v1", seed: 42 });
  assert.equal(gen.provider, "mock");
  assert.equal(gen.mimeType, "image/png");
  assert.equal(gen.estimatedCostUsd, 0);
  // PNG 시그니처(89 50 4E 47 0D 0A 1A 0A) 검증
  assert.deepEqual(Array.from(gen.imageBytes.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);

  await appendLedgerEvent(storage, {
    series: "demo",
    episode: 1,
    event: {
      event: "generate",
      panel: "p01",
      model: gen.model,
      prompt_hash: hash,
      candidates: ["c1"],
      cost_usd: 0,
      by: "ai"
    }
  });
  await appendLedgerEvent(storage, {
    series: "demo",
    episode: 1,
    event: {
      event: "select",
      panel: "p01",
      chosen: "c1",
      by: "human"
    }
  });

  const summary = await readLedger(storage, { series: "demo", episode: 1 });
  assert.equal(summary.events.length, 2);
  assert.equal(summary.aiEvents, 1);
  assert.equal(summary.humanEvents, 1);
  assert.equal(summary.totalCostUsd, 0);
  assert.equal(summary.events[0].prompt_hash, hash);
  assert.equal(summary.events[1].by, "human");
});

test("4. Gemini 어댑터: 참조 상한 검증, 안전 필터 비우회, 응답 파싱 및 안전 차단 기록", async () => {
  const { config } = await loadConfig(new MemoryStorage());

  // 참조 이미지 15장 -> 상한(14장) 초과 거부
  const badAdapter = new GeminiImageAdapter({ apiKey: "fake-key", config });
  const tooManyRefs = Array.from({ length: 15 }, (_, idx) => ({
    id: `r${idx}`,
    mimeType: "image/png",
    base64: "AA=="
  }));
  assert.throws(() => badAdapter.buildPayload({ prompt: "test", referenceImages: tooManyRefs }), /초과/);

  // 페이로드에 안전 필터 우회(safetySettings)가 없는지 확인
  const payload = badAdapter.buildPayload({ prompt: "맑은 아침 공원" });
  assert.equal("safetySettings" in payload, false);
  assert.deepEqual(payload.generationConfig.responseModalities, ["IMAGE", "TEXT"]);

  // 정상 모의 응답 파싱
  let capturedHeaders = null;
  const fakePngB64 = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString("base64");
  const okAdapter = new GeminiImageAdapter({
    apiKey: "paid-key-123",
    config,
    fetchImpl: async (_url, opts) => {
      capturedHeaders = opts.headers;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [{ inlineData: { mimeType: "image/png", data: fakePngB64 } }]
              }
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
  });
  const okRes = await okAdapter.generate({ panelId: "p01", prompt: "공원에서 산책" });
  assert.equal(capturedHeaders["x-goog-api-key"], "paid-key-123");
  assert.equal(okRes.safetyBlocked, false);
  assert.equal(okRes.estimatedCostUsd, 0.0336);
  assert.equal(okRes.imageBytes.length, 8);

  // 안전 필터 거부 시 우회하지 않고 safetyBlocked 반환
  const blockedAdapter = new GeminiImageAdapter({
    apiKey: "paid-key-123",
    config,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
  });
  const blockedRes = await blockedAdapter.generate({ panelId: "p02", prompt: "blocked" });
  assert.equal(blockedRes.safetyBlocked, true);
  assert.equal(blockedRes.safetyReason, "SAFETY");
});

test("5. 엔드포인트 통합 테스트: generate-test -> asset 조회 -> human ledger 기록 -> 예산 체크", async () => {
  // 가짜 R2 호환 버킷 생성
  const backing = new MemoryStorage();
  const fakeR2 = {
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

  const env = {
    STUDIO_BUCKET: fakeR2,
    SESSION_SECRET: TEST_SECRET,
    ADMIN_EMAIL: TEST_ADMIN
  };

  // 1) Mock 이미지 생성 API 호출
  const genRes = await generateTestPost({
    request: new Request("https://cf-blog-3tg.pages.dev/api/studio/generate-test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "mock",
        panelId: "p01",
        prompt: "햇살 드는 카페 창가"
      })
    }),
    env
  });
  assert.equal(genRes.status, 200);
  const genJson = await genRes.json();
  assert.equal(genJson.ok, true);
  assert.equal(genJson.storage.persistent, true);
  assert.ok(genJson.imageDataUrl.startsWith("data:image/png;base64,"));

  // 2) 저장된 PNG 에셋 조회
  const assetRes = await assetGet({
    request: new Request(
      `https://cf-blog-3tg.pages.dev/api/studio/asset?key=${encodeURIComponent(genJson.assetKey)}`
    ),
    env
  });
  assert.equal(assetRes.status, 200);
  assert.equal(assetRes.headers.get("Content-Type"), "image/png");

  // 경로 탈출 시도 차단 확인
  const badAssetRes = await assetGet({
    request: new Request("https://cf-blog-3tg.pages.dev/api/studio/asset?key=series/../secret"),
    env
  });
  assert.equal(badAssetRes.status, 400);

  // 3) 사람 선택 결정 기록
  const selectRes = await ledgerPost({
    request: new Request("https://cf-blog-3tg.pages.dev/api/studio/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        series: "demo",
        episode: 1,
        event: "select",
        panel: "p01",
        chosen: genJson.candidateId
      })
    }),
    env
  });
  assert.equal(selectRes.status, 201);

  // 4) ledger 조회 및 예산 확인
  const readRes = await ledgerGet({
    request: new Request("https://cf-blog-3tg.pages.dev/api/studio/ledger?series=demo&episode=1"),
    env
  });
  const readJson = await readRes.json();
  assert.equal(readJson.events.length, 2);
  assert.equal(readJson.aiEvents, 1);
  assert.equal(readJson.humanEvents, 1);

  const { config } = await loadConfig(backing);
  const budget = await checkMonthlyBudget(backing, config, 25);
  assert.equal(budget.exceeded, true);
});

test("6. 짧은/공백 포함 시크릿 처리, OAuth 오류 진단, Cloudflare KV 영구 저장소 테스트", async () => {
  // 짧은 SESSION_SECRET + 앞뒤 공백/줄바꿈도 SHA-256 키 유도로 정상 동작
  const shortSecret = "  my-secret \n";
  const tok = await signSessionToken({ email: " Sun344711@gmail.com \n" }, shortSecret);
  const verified = await verifySessionToken(tok, "my-secret");
  assert.equal(verified?.email, "sun344711@gmail.com");

  // OAuth invalid_client 오류 코드 분리 확인
  await assert.rejects(
    () =>
      exchangeGoogleCode({
        code: "abc",
        clientId: " id \n",
        clientSecret: " bad ",
        redirectUri: "https://cf-blog-3tg.pages.dev/api/auth/callback",
        fetchImpl: async () =>
          new Response(JSON.stringify({ error: "invalid_client" }), { status: 401 })
      }),
    (err) => err.code === "google_invalid_client"
  );

  // 가짜 Cloudflare KV 네임스페이스 테스트
  const kvMap = new Map();
  const fakeKv = {
    async get(k, opts) {
      const e = kvMap.get(k);
      if (!e) return null;
      return opts?.type === "text" ? String(e.value) : e.value;
    },
    async getWithMetadata(k) {
      const e = kvMap.get(k);
      if (!e) return { value: null, metadata: null };
      return { value: e.value, metadata: e.metadata };
    },
    async put(k, val, opts) {
      kvMap.set(k, { value: val, metadata: opts?.metadata || {} });
    },
    async list({ prefix }) {
      const keys = Array.from(kvMap.keys())
        .filter((k) => k.startsWith(prefix))
        .map((name) => ({ name }));
      return { keys, list_complete: true };
    }
  };

  const kvStorage = getStorage({ STUDIO_KV: fakeKv });
  assert.ok(kvStorage instanceof KvStorage);
  assert.equal(kvStorage.persistent, true);
  assert.equal(kvStorage.kind, "kv");

  await kvStorage.putText("prompts/test.txt", "테스트 프롬프트");
  assert.equal(await kvStorage.getText("prompts/test.txt"), "테스트 프롬프트");
  await kvStorage.putBytes("series/demo/ep01/p01.png", new Uint8Array([1, 2, 3]), "image/png");
  const got = await kvStorage.getBytes("series/demo/ep01/p01.png");
  assert.equal(got.contentType, "image/png");
  assert.deepEqual(Array.from(got.bytes), [1, 2, 3]);
  assert.deepEqual(await kvStorage.listKeys("series/"), ["series/demo/ep01/p01.png"]);
});
