(function () {
  "use strict";

  const rootEl = document.getElementById("studio-root");
  const topbarActions = document.getElementById("topbar-actions");
  const themeBtn = document.getElementById("theme-toggle");

  // Theme sync with main blog
  const savedTheme = localStorage.getItem("blog-theme") || "light";
  document.documentElement.setAttribute("data-theme", savedTheme);
  themeBtn.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("blog-theme", next);
  });

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const AUTH_ERROR_MESSAGES = {
    not_configured:
      "아직 Cloudflare Pages 환경변수(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SESSION_SECRET, ADMIN_EMAIL)가 설정되지 않았습니다.",
    oauth_cancelled: "Google 로그인이 취소되었습니다.",
    invalid_state: "로그인 보안 상태 검증에 실패했습니다. 다시 시도해 주세요.",
    forbidden_account: "허용되지 않은 Google 계정입니다. 관리자 계정으로만 접속할 수 있습니다.",
    google_invalid_client:
      "GOOGLE_CLIENT_ID 또는 GOOGLE_CLIENT_SECRET 값이 일치하지 않습니다. Cloudflare 시크릿 값을 다시 확인해 주세요.",
    google_redirect_uri_mismatch:
      "Google Cloud Console의 승인된 리디렉션 URI가 https://cf-blog-3tg.pages.dev/api/auth/callback 과 정확히 일치하는지 확인해 주세요.",
    google_invalid_grant: "인증 코드가 만료되었거나 이미 사용되었습니다. 다시 로그인해 주세요.",
    userinfo_failed: "Google 계정 정보를 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.",
    email_unverified: "이메일 인증이 완료된 Google 계정만 사용할 수 있습니다.",
    exchange_failed: "Google 인증 토큰 교환 중 오류가 발생했습니다. OAuth 클라이언트 키와 리디렉션 URI를 확인해 주세요."
  };

  function renderAuthGate(me) {
    const params = new URLSearchParams(window.location.search);
    const errCode = params.get("auth_error");
    const errMsg = errCode ? AUTH_ERROR_MESSAGES[errCode] || "로그인에 실패했습니다." : "";
    const s = me.setupStatus || {};
    const readyForLogin = Boolean(s.googleOAuthConfigured && s.sessionConfigured);

    rootEl.innerHTML = `
      <section class="gate-card">
        <span class="gate-badge">PRIVATE ADMIN ONLY</span>
        <h1>AI 만화 제작 스튜디오</h1>
        <p>관리자 전용 비밀 경로입니다. 서버에서 승인된 Google 계정으로 로그인해야 스튜디오와 API에 접근할 수 있습니다.</p>

        ${errMsg ? `<div class="alert-box">${esc(errMsg)}</div>` : ""}

        <a href="/api/auth/login" class="tactile-btn btn-gold" ${readyForLogin ? "" : 'aria-disabled="true"'} id="google-login-btn">
          Google 계정으로 관리자 로그인 →
        </a>

        <div class="status-checklist">
          <div class="check-row">
            <span>Google OAuth 키 (CLIENT_ID / SECRET)</span>
            <span class="pill ${s.googleOAuthConfigured ? "pill-ok" : "pill-miss"}">${s.googleOAuthConfigured ? "READY" : "미설정"}</span>
          </div>
          <div class="check-row">
            <span>관리자 세션 &amp; 이메일 (ADMIN_EMAIL / SESSION_SECRET)</span>
            <span class="pill ${s.sessionConfigured ? "pill-ok" : "pill-miss"}">${s.sessionConfigured ? "READY" : "미설정"}</span>
          </div>
          <div class="check-row">
            <span>Gemini 유료 API 키 (GEMINI_API_KEY)</span>
            <span class="pill ${s.geminiKeyConfigured ? "pill-ok" : "pill-warn"}">${s.geminiKeyConfigured ? "READY" : "선택(Mock 가능)"}</span>
          </div>
          <div class="check-row">
            <span>영구 저장소 (Cloudflare R2 / KV)</span>
            <span class="pill ${s.storagePersistent ? "pill-ok" : "pill-warn"}">${esc(s.storageLabel || (s.storagePersistent ? "연결됨" : "임시 메모리"))}</span>
          </div>
        </div>
      </section>
    `;

    if (!readyForLogin) {
      const btn = document.getElementById("google-login-btn");
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        alert("먼저 Cloudflare Pages 대시보드에서 Google OAuth 환경변수 4종을 등록해 주세요.");
      });
    }
  }

  async function renderDashboard(user) {
    // Add user badge & logout button to topbar
    const existingUser = document.getElementById("admin-user-pill");
    if (!existingUser) {
      const pill = document.createElement("span");
      pill.id = "admin-user-pill";
      pill.className = "user-pill";
      pill.innerHTML = `${user.picture ? `<img src="${esc(user.picture)}" alt="" />` : ""}<span>${esc(user.email)}</span>`;
      const logoutBtn = document.createElement("button");
      logoutBtn.type = "button";
      logoutBtn.className = "chip-btn";
      logoutBtn.textContent = "로그아웃";
      logoutBtn.addEventListener("click", async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/studio-m9x4k/";
      });
      topbarActions.prepend(logoutBtn);
      topbarActions.prepend(pill);
    }

    const [cfgRes, ledgerRes] = await Promise.all([
      fetch("/api/studio/config"),
      fetch("/api/studio/ledger?series=demo&episode=1")
    ]);
    const cfgData = await cfgRes.json();
    const ledgerData = await ledgerRes.json();

    if (!cfgData.ok) {
      rootEl.innerHTML = `<div class="alert-box">${esc(cfgData.error || "설정을 불러오지 못했습니다.")}</div>`;
      return;
    }

    const cfg = cfgData.config;
    const budget = cfgData.budget || { spentUsd: 0, limitUsd: cfg.budget.monthly_limit_usd };
    let lastGenerated = null;

    rootEl.innerHTML = `
      <section class="studio-banner">
        <div class="metric-card">
          <div class="metric-label">현재 파이프라인 단계</div>
          <div class="metric-value">1단계 · 기반</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">저장소 모드</div>
          <div class="metric-value">${esc(cfgData.storage.label || (cfgData.storage.persistent ? "영구 저장소" : "메모리(임시)"))}</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">이번 달 누적 API 비용</div>
          <div class="metric-value" id="budget-value">$${Number(budget.spentUsd).toFixed(4)} / $${budget.limitUsd}</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">Gemini 유료 키</div>
          <div class="metric-value">${cfgData.geminiKeyConfigured ? "연결됨" : "미설정 (Mock 가능)"}</div>
        </div>
      </section>

      <div class="studio-grid">
        <div>
          <section class="panel">
            <h2>1단계 검증 · 단일 이미지 생성 테스트</h2>
            <p class="panel-desc">가짜 어댑터(무과금) 또는 Gemini 유료 API로 이미지 1장을 생성하고, 프롬프트 해시와 작업 기록(ledger.jsonl)을 자동 보존합니다.</p>

            <form id="gen-form">
              <div class="form-grid">
                <div class="field">
                  <label for="provider">이미지 어댑터</label>
                  <select id="provider" name="provider">
                    <option value="mock" selected>Mock (무과금 테스트 · $0)</option>
                    <option value="gemini" ${cfgData.geminiKeyConfigured ? "" : "disabled"}>Gemini 유료 API${cfgData.geminiKeyConfigured ? "" : " (키 미설정)"}</option>
                  </select>
                </div>
                <div class="field">
                  <label for="model">모델 (config 기반)</label>
                  <select id="model" name="model">
                    <option value="mock-png-v1">mock-png-v1</option>
                    <option value="${esc(cfg.models.image_primary)}">${esc(cfg.models.image_primary)} (주력)</option>
                    <option value="${esc(cfg.models.image_high_quality)}">${esc(cfg.models.image_high_quality)} (고품질)</option>
                  </select>
                </div>
                <div class="field">
                  <label for="panelId">컷 ID</label>
                  <input id="panelId" name="panelId" value="p01" />
                </div>
              </div>

              <div class="field">
                <label for="prompt">컷 장면 프롬프트 (전체 이용가 · 이미지 내 글자 금지 자동 적용)</label>
                <textarea id="prompt" name="prompt" placeholder="예: 비 오는 저녁 편의점 앞, 노란 후드티를 입은 20대 여성이 놀라며 우산을 떨어뜨리는 와이드 컷">비 오는 저녁 편의점 앞, 노란 후드티를 입은 캐릭터가 하늘을 올려다보는 깔끔한 선화의 셀 채색 와이드 컷</textarea>
              </div>

              <div class="cost-notice" id="cost-notice">
                예상 API 호출: <strong>1회</strong> · 예상 비용: <strong>$0 (Mock 무과금)</strong>
              </div>

              <button type="submit" class="tactile-btn btn-gold" id="gen-submit-btn">이미지 1장 생성 &amp; Ledger 기록</button>
            </form>

            <div id="gen-feedback" style="margin-top: 12px;"></div>
            <div id="gen-result" class="result-stage" hidden></div>
          </section>

          <section class="panel">
            <h2>comic-studio.config.yaml (읽기 전용)</h2>
            <p class="panel-desc">모델명·참조 상한(${cfg.models.max_reference_images}장)·예산·출력 규격은 코드가 아닌 설정에서 로드됩니다.</p>
            <pre class="yaml-pre">${esc(cfgData.rawYaml)}</pre>
          </section>
        </div>

        <div>
          <section class="panel">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <h2>작업 기록 (ledger.jsonl)</h2>
              <button type="button" class="chip-btn" id="refresh-ledger-btn">새로고침</button>
            </div>
            <p class="panel-desc" id="ledger-summary">
              총 ${ledgerData.events?.length || 0}건 (사람 결정 ${ledgerData.humanEvents || 0} · AI 생성 ${ledgerData.aiEvents || 0})
            </p>
            <div class="ledger-list" id="ledger-list"></div>
          </section>

          <section class="panel">
            <h2>파이프라인 단계별 진행 현황</h2>
            <div class="roadmap">
              <div class="roadmap-item"><span>1단계 · 기반 (인증·어댑터·Ledger)</span><span class="pill pill-ok">진행 중</span></div>
              <div class="roadmap-item"><span>2단계 · 캐릭터 설정 시트 &amp; 단일 컷 후보 3장</span><span class="pill pill-warn">대기</span></div>
              <div class="roadmap-item"><span>3단계 · conti.yaml 한 화 일괄 처리</span><span class="pill pill-warn">대기</span></div>
              <div class="roadmap-item"><span>4단계 · 말풍선·효과음·웹툰/쪽/PDF 조립</span><span class="pill pill-warn">대기</span></div>
              <div class="roadmap-item"><span>5단계 · 비전 자동 검수 &amp; 문장 부분 수정</span><span class="pill pill-warn">대기</span></div>
            </div>
          </section>
        </div>
      </div>
    `;

    function renderLedgerList(data) {
      const listEl = document.getElementById("ledger-list");
      const summaryEl = document.getElementById("ledger-summary");
      const events = (data.events || []).slice().reverse();
      summaryEl.textContent = `총 ${events.length}건 (사람 결정 ${data.humanEvents || 0} · AI 생성 ${data.aiEvents || 0})`;

      if (events.length === 0) {
        listEl.innerHTML = `<div class="ledger-item">아직 기록된 이벤트가 없습니다. 왼쪽에서 테스트 생성을 실행해 보세요.</div>`;
        return;
      }

      listEl.innerHTML = events
        .map(
          (ev) => `
          <div class="ledger-item">
            <div class="ledger-item-top">
              <strong>${esc(ev.event)} ${ev.panel ? `(${esc(ev.panel)})` : ""}</strong>
              <span class="pill ${ev.by === "human" ? "pill-ok" : "pill-warn"}">by: ${esc(ev.by)}</span>
            </div>
            <div class="ledger-meta">
              ${esc(ev.ts)} ${ev.model ? `· ${esc(ev.model)}` : ""} ${typeof ev.cost_usd === "number" ? `· $${ev.cost_usd}` : ""}
              ${ev.chosen ? `· chosen=${esc(ev.chosen)}` : ""}
              ${ev.prompt_hash ? `<br/>${esc(ev.prompt_hash)}` : ""}
            </div>
          </div>
        `
        )
        .join("");
    }

    renderLedgerList(ledgerData);

    async function refreshLedger() {
      const r = await fetch("/api/studio/ledger?series=demo&episode=1");
      const d = await r.json();
      if (d.ok) {
        renderLedgerList(d);
        if (d.budget) {
          document.getElementById("budget-value").textContent = `$${Number(d.budget.spentUsd).toFixed(4)} / $${d.budget.limitUsd}`;
        }
      }
    }

    document.getElementById("refresh-ledger-btn").addEventListener("click", refreshLedger);

    const providerSelect = document.getElementById("provider");
    const modelSelect = document.getElementById("model");
    const costNotice = document.getElementById("cost-notice");

    function updateCostNotice() {
      const p = providerSelect.value;
      if (p === "mock") {
        modelSelect.value = "mock-png-v1";
        costNotice.innerHTML = `예상 API 호출: <strong>1회</strong> · 예상 비용: <strong>$0 (Mock 무과금)</strong>`;
      } else {
        if (modelSelect.value === "mock-png-v1") modelSelect.value = cfg.models.image_primary;
        const m = modelSelect.value;
        const costKey = "cost_" + m.replace(/[^a-zA-Z0-9]+/g, "_");
        const est = cfg.budget[costKey] ?? 0.05;
        costNotice.innerHTML = `유료 API 예상 호출: <strong>1회 (${esc(m)})</strong> · 예상 비용: <strong>약 $${est}</strong>`;
      }
    }

    providerSelect.addEventListener("change", updateCostNotice);
    modelSelect.addEventListener("change", updateCostNotice);

    document.getElementById("gen-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById("gen-submit-btn");
      const feedbackEl = document.getElementById("gen-feedback");
      const resultEl = document.getElementById("gen-result");

      submitBtn.disabled = true;
      submitBtn.textContent = "생성 중...";
      feedbackEl.innerHTML = "";

      try {
        const res = await fetch("/api/studio/generate-test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: providerSelect.value,
            model: modelSelect.value,
            panelId: document.getElementById("panelId").value.trim() || "p01",
            prompt: document.getElementById("prompt").value.trim(),
            series: "demo",
            episode: 1
          })
        });
        const data = await res.json();

        if (!data.ok) {
          feedbackEl.innerHTML = `<div class="alert-box">${esc(data.error || "생성 실패")}</div>`;
          await refreshLedger();
          return;
        }

        lastGenerated = data;
        resultEl.hidden = false;
        resultEl.innerHTML = `
          <img src="${data.imageDataUrl}" alt="생성된 테스트 컷" />
          <div class="result-meta">
            provider: ${esc(data.provider)} | model: ${esc(data.model)}<br/>
            asset: ${esc(data.assetKey)}<br/>
            prompt_hash: ${esc(data.promptHash)}
          </div>
          <button type="button" class="tactile-btn btn-olive" id="human-select-btn">
            이 후보 채택하기 (사람 창작 결정 by: human 기록)
          </button>
        `;

        document.getElementById("human-select-btn").addEventListener("click", async () => {
          const btn = document.getElementById("human-select-btn");
          btn.disabled = true;
          await fetch("/api/studio/ledger", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              series: "demo",
              episode: 1,
              event: "select",
              panel: lastGenerated.ledgerRecord.panel,
              chosen: lastGenerated.candidateId
            })
          });
          btn.textContent = "채택 기록 완료 (ledger.jsonl에 by: human 저장됨)";
          await refreshLedger();
        });

        await refreshLedger();
      } catch (err) {
        feedbackEl.innerHTML = `<div class="alert-box">요청 오류: ${esc(err.message)}</div>`;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "이미지 1장 생성 & Ledger 기록";
      }
    });
  }

  async function boot() {
    try {
      const res = await fetch("/api/auth/me");
      if (!res.ok) throw new Error("Auth endpoint unavailable");
      const me = await res.json();
      if (me.authenticated && me.user) {
        await renderDashboard(me.user);
      } else {
        renderAuthGate(me);
      }
    } catch {
      renderAuthGate({
        authenticated: false,
        setupStatus: {
          googleOAuthConfigured: false,
          sessionConfigured: false,
          geminiKeyConfigured: false,
          r2BucketConfigured: false
        }
      });
    }
  }

  boot();
})();
