(function () {
  "use strict";

  const rootEl = document.getElementById("studio-root");
  const topbarActions = document.getElementById("topbar-actions");
  const themeBtn = document.getElementById("theme-toggle");
  const lightboxEl = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxClose = document.getElementById("lightbox-close");

  // Theme sync
  const savedTheme = localStorage.getItem("blog-theme") || "light";
  document.documentElement.setAttribute("data-theme", savedTheme);
  themeBtn.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("blog-theme", next);
  });

  function openLightbox(src) {
    lightboxImg.src = src;
    lightboxEl.hidden = false;
  }
  lightboxClose.addEventListener("click", () => (lightboxEl.hidden = true));
  lightboxEl.addEventListener("click", (e) => {
    if (e.target === lightboxEl) lightboxEl.hidden = true;
  });

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("파일 읽기 실패"));
      reader.readAsDataURL(blob);
    });
  }

  const AUTH_ERROR_MESSAGES = {
    not_configured:
      "아직 클라우드플레어 환경변수(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SESSION_SECRET, ADMIN_EMAIL)가 설정되지 않았습니다.",
    oauth_cancelled: "구글 로그인이 취소되었습니다.",
    invalid_state: "로그인 보안 상태 검증에 실패했습니다. 다시 시도해 주세요.",
    forbidden_account: "허용되지 않은 구글 계정입니다. 관리자 계정으로만 접속할 수 있습니다.",
    google_invalid_client:
      "GOOGLE_CLIENT_ID 또는 GOOGLE_CLIENT_SECRET 값이 일치하지 않습니다. 시크릿 값을 다시 확인해 주세요.",
    google_redirect_uri_mismatch:
      "Google Cloud Console의 승인된 리디렉션 URI가 https://cf-blog-3tg.pages.dev/api/auth/callback 과 정확히 일치하는지 확인해 주세요.",
    google_invalid_grant: "인증 코드가 만료되었거나 이미 사용되었습니다. 다시 로그인해 주세요.",
    userinfo_failed: "구글 계정 정보를 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.",
    email_unverified: "이메일 인증이 완료된 구글 계정만 사용할 수 있습니다.",
    exchange_failed: "구글 인증 토큰 교환 중 오류가 발생했습니다. OAuth 클라이언트 키와 리디렉션 URI를 확인해 주세요."
  };

  function renderAuthGate(me) {
    const params = new URLSearchParams(window.location.search);
    const errCode = params.get("auth_error");
    const errMsg = errCode ? AUTH_ERROR_MESSAGES[errCode] || "로그인에 실패했습니다." : "";
    const s = me.setupStatus || {};
    const readyForLogin = Boolean(s.googleOAuthConfigured && s.sessionConfigured);

    rootEl.innerHTML = `
      <section class="gate-card">
        <span class="gate-badge">관리자 전용</span>
        <h1>AI 만화 제작 스튜디오</h1>
        <p>관리자 전용 비밀 경로입니다. 서버에서 승인된 구글 계정으로 로그인해야 스튜디오와 API에 접근할 수 있습니다.</p>

        ${errMsg ? `<div class="alert-box">${esc(errMsg)}</div>` : ""}

        <a href="/api/auth/login" class="tactile-btn btn-gold" ${readyForLogin ? "" : 'aria-disabled="true"'} id="google-login-btn">
          구글 계정으로 관리자 로그인 →
        </a>

        <div class="status-checklist">
          <div class="check-row">
            <span>구글 로그인 키 (CLIENT_ID / SECRET)</span>
            <span class="pill ${s.googleOAuthConfigured ? "pill-ok" : "pill-miss"}">${s.googleOAuthConfigured ? "준비 완료" : "미설정"}</span>
          </div>
          <div class="check-row">
            <span>관리자 세션 &amp; 이메일 (ADMIN_EMAIL / SESSION_SECRET)</span>
            <span class="pill ${s.sessionConfigured ? "pill-ok" : "pill-miss"}">${s.sessionConfigured ? "준비 완료" : "미설정"}</span>
          </div>
          <div class="check-row">
            <span>제미나이 유료 API 키 (GEMINI_API_KEY)</span>
            <span class="pill ${s.geminiKeyConfigured ? "pill-ok" : "pill-warn"}">${s.geminiKeyConfigured ? "준비 완료" : "선택(테스트 가능)"}</span>
          </div>
          <div class="check-row">
            <span>영구 저장소 (클라우드플레어 R2 / KV)</span>
            <span class="pill ${s.storagePersistent ? "pill-ok" : "pill-warn"}">${esc(s.storageLabel || (s.storagePersistent ? "연결됨" : "임시 메모리"))}</span>
          </div>
        </div>
      </section>
    `;
  }

  // ---------- Authenticated Studio State ----------
  const state = {
    activeTab: "characters", // "characters" | "panel" | "ledger"
    cfgData: null,
    characters: [],
    selectedCharId: "kyungja",
    ledgerData: null,
    lastBatch: null,
    selectedCandidateId: null
  };

  async function refreshAll() {
    const [cfgRes, charsRes, ledgerRes] = await Promise.all([
      fetch("/api/studio/config"),
      fetch("/api/studio/characters"),
      fetch("/api/studio/ledger?series=demo&episode=1")
    ]);
    state.cfgData = await cfgRes.json();
    const charsJson = await charsRes.json();
    state.characters = charsJson.characters || [];
    if (!state.characters.find((c) => c.id === state.selectedCharId) && state.characters[0]) {
      state.selectedCharId = state.characters[0].id;
    }
    state.ledgerData = await ledgerRes.json();
  }

  function currentCharacter() {
    return state.characters.find((c) => c.id === state.selectedCharId) || state.characters[0];
  }

  function renderStudioShell(user) {
    if (!document.getElementById("admin-user-pill")) {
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

    const cfgData = state.cfgData;
    const cfg = cfgData.config;
    const ch = currentCharacter();
    const approvedCount = (ch?.refs || []).filter((r) => r.approved).length;
    const budget = state.ledgerData?.budget || cfgData.budget || { spentUsd: 0, limitUsd: cfg.budget.monthly_limit_usd };

    const consistencyCount = (state.ledgerData?.events || []).filter(
      (ev) => ev.event === "select" && ev.consistency_pass === true
    ).length;

    rootEl.innerHTML = `
      <section class="studio-banner">
        <div class="metric-card">
          <div class="metric-label">현재 파이프라인 단계</div>
          <div class="metric-value">2단계 · 캐릭터 &amp; 컷 3장</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">저장소 모드</div>
          <div class="metric-value">${esc(cfgData.storage.label || "영구 저장소")}</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">이번 달 누적 API 비용</div>
          <div class="metric-value">$${Number(budget.spentUsd || 0).toFixed(4)} / $${budget.limitUsd}</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">${esc(ch?.name || "캐릭터")} 승인 참조 시트</div>
          <div class="metric-value">${approvedCount}장 승인됨 · 일관성 ${consistencyCount}/10</div>
        </div>
      </section>

      <nav class="studio-tabs" role="tablist">
        <button type="button" class="studio-tab${state.activeTab === "characters" ? " active" : ""}" data-tab="characters">1. 캐릭터 시트 관리 (${esc(ch?.name || "김경자")})</button>
        <button type="button" class="studio-tab${state.activeTab === "panel" ? " active" : ""}" data-tab="panel">2. 단일 컷 후보 3장 생성 &amp; 채택</button>
        <button type="button" class="studio-tab${state.activeTab === "ledger" ? " active" : ""}" data-tab="ledger">3. 작업 기록 &amp; 설정</button>
      </nav>

      <div id="tab-content"></div>
    `;

    rootEl.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeTab = btn.getAttribute("data-tab");
        renderStudioShell(user);
      });
    });

    const container = document.getElementById("tab-content");
    if (state.activeTab === "characters") renderCharactersTab(container, user);
    else if (state.activeTab === "panel") renderPanelTab(container, user);
    else renderLedgerTab(container);
  }

  // ---------- TAB 1: CHARACTERS ----------
  function renderCharactersTab(container, user) {
    const ch = currentCharacter();
    const refs = ch?.refs || [];
    const outfits = ch?.outfits || {};

    container.innerHTML = `
      <div class="studio-grid">
        <section class="panel">
          <h2>캐릭터 기본 설정 (${esc(ch.name)} · ${esc(ch.id)})</h2>
          <p class="panel-desc">고정 외형(look)과 의상은 모든 컷 프롬프트에 자동 삽입되어 일관성을 유지합니다.</p>
          <div id="char-feedback"></div>

          <form id="char-form">
            <div class="form-grid-2">
              <div class="field">
                <label>캐릭터 ID (영문)</label>
                <input name="id" value="${esc(ch.id)}" readonly />
              </div>
              <div class="field">
                <label>이름</label>
                <input name="name" value="${esc(ch.name)}" required />
              </div>
            </div>

            <div class="field">
              <label>고정 외형 (look — 모든 컷에 고정 삽입)</label>
              <textarea name="look" required>${esc(ch.look)}</textarea>
            </div>

            <div class="field">
              <label>성격 &amp; 반전 포인트</label>
              <textarea name="personality">${esc(ch.personality)}</textarea>
            </div>

            <div class="field">
              <label>말투 (겉 대사 vs 속마음)</label>
              <input name="speech" value="${esc(ch.speech)}" />
            </div>

            <div class="field">
              <label>의상 1 — 운동복 (workout)</label>
              <input name="outfit_workout" value="${esc(outfits.workout || "")}" />
            </div>
            <div class="field">
              <label>의상 2 — 사우나·휴게실 (sauna_lounge)</label>
              <input name="outfit_sauna_lounge" value="${esc(outfits.sauna_lounge || "")}" />
            </div>
            <div class="field">
              <label>의상 3 — 평소 시크 반전 (everyday_chic)</label>
              <input name="outfit_everyday_chic" value="${esc(outfits.everyday_chic || "")}" />
            </div>

            <button type="submit" class="tactile-btn btn-olive" id="save-char-btn">캐릭터 설정 저장 (사람 기록)</button>
          </form>
        </section>

        <section class="panel">
          <h2>승인된 참조 이미지 (refs)</h2>
          <p class="panel-desc"><strong>승인됨</strong> 상태인 참조 이미지만 컷 생성 API에 전달됩니다(최대 ${state.cfgData.config.models.max_reference_images}장).</p>
          <div id="ref-feedback"></div>

          <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:14px;">
            <button type="button" class="tactile-btn btn-gold" id="seed-kyungja-sheet-btn">
              확정한 김경자 v3 시트 바로 등록 &amp; 승인 (원클릭)
            </button>

            <div style="padding:12px; border-radius:12px; background:var(--inset); border:1px solid var(--border);">
              <div style="font-size:0.8rem; font-weight:700; margin-bottom:8px;">내 PC에서 추가 참조 이미지 업로드</div>
              <div class="form-grid-2">
                <input type="text" id="upload-ref-label" placeholder="예: 김경자 정면 표정" style="padding:8px 10px; border-radius:8px; border:1px solid var(--border); background:var(--surface-elevated); color:var(--text); font-size:0.84rem;" />
                <input type="file" id="upload-ref-file" accept="image/png,image/jpeg" style="font-size:0.8rem;" />
              </div>
              <button type="button" class="tactile-btn btn-periwinkle tactile-btn-sm" id="upload-ref-btn" style="margin-top:8px;">업로드 &amp; 승인 등록</button>
            </div>
          </div>

          <div class="ref-grid" id="ref-grid">
            ${
              refs.length === 0
                ? `<div class="ledger-item" style="grid-column:1/-1;">아직 등록된 참조 이미지가 없습니다. 위 <strong>원클릭 버튼</strong>을 눌러 확정한 김경자 v3 시트를 등록해 보세요!</div>`
                : refs
                    .map(
                      (r) => `
                  <div class="ref-card">
                    <img src="/api/studio/asset?key=${encodeURIComponent(r.key)}" alt="${esc(r.label)}" data-zoom />
                    <div class="ref-card-body">
                      <div class="ref-card-top">
                        <span>${esc(r.label)}</span>
                        <span class="pill ${r.approved ? "pill-ok" : "pill-warn"}">${r.approved ? "승인됨" : "승인 대기"}</span>
                      </div>
                      <div class="ref-card-actions">
                        <button type="button" class="chip-btn" data-toggle-approve="${esc(r.id)}" data-next="${r.approved ? "unapprove" : "approve"}">${r.approved ? "승인 해제" : "승인하기"}</button>
                        <button type="button" class="chip-btn" data-delete-ref="${esc(r.id)}">삭제</button>
                      </div>
                    </div>
                  </div>
                `
                    )
                    .join("")
            }
          </div>
        </section>
      </div>
    `;

    // Zoom handler
    container.querySelectorAll("[data-zoom]").forEach((img) => {
      img.addEventListener("click", () => openLightbox(img.src));
    });

    // Save character form
    document.getElementById("char-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const btn = document.getElementById("save-char-btn");
      const fb = document.getElementById("char-feedback");
      btn.disabled = true;
      try {
        const res = await fetch("/api/studio/characters", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: fd.get("id"),
            name: fd.get("name"),
            look: fd.get("look"),
            personality: fd.get("personality"),
            speech: fd.get("speech"),
            outfits: {
              workout: fd.get("outfit_workout"),
              sauna_lounge: fd.get("outfit_sauna_lounge"),
              everyday_chic: fd.get("outfit_everyday_chic")
            }
          })
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error);
        await refreshAll();
        fb.innerHTML = `<div class="ok-box">캐릭터 설정을 영구 저장하고 작업 기록(사람 결정)에 남겼습니다.</div>`;
      } catch (err) {
        fb.innerHTML = `<div class="alert-box">${esc(err.message)}</div>`;
      } finally {
        btn.disabled = false;
      }
    });

    // One-click Kyungja v3 sheet upload & approve
    document.getElementById("seed-kyungja-sheet-btn").addEventListener("click", async () => {
      const btn = document.getElementById("seed-kyungja-sheet-btn");
      const fb = document.getElementById("ref-feedback");
      btn.disabled = true;
      btn.textContent = "김경자 v3 시트를 영구 저장소에 등록하는 중...";
      try {
        const imgRes = await fetch("refs/kyungja_sheet_v3.jpg");
        if (!imgRes.ok) throw new Error("기본 v3 시트 이미지를 불러오지 못했습니다.");
        const blob = await imgRes.blob();
        const dataUrl = await blobToBase64(blob);

        const res = await fetch("/api/studio/character-ref", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "upload",
            charId: ch.id,
            refId: "kyungja_sheet_v3",
            label: "김경자 v3 확정 시트 (운동·평소·표정)",
            tags: ["sheet", "workout", "everyday_chic", "sauna_lounge"],
            mimeType: "image/jpeg",
            base64: dataUrl,
            approved: true
          })
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error);
        await refreshAll();
        renderStudioShell(user);
      } catch (err) {
        fb.innerHTML = `<div class="alert-box">${esc(err.message)}</div>`;
        btn.disabled = false;
        btn.textContent = "확정한 김경자 v3 시트 바로 등록 & 승인 (원클릭)";
      }
    });

    // Custom file upload
    document.getElementById("upload-ref-btn").addEventListener("click", async () => {
      const fileInput = document.getElementById("upload-ref-file");
      const labelInput = document.getElementById("upload-ref-label");
      const fb = document.getElementById("ref-feedback");
      const file = fileInput.files?.[0];
      if (!file) {
        fb.innerHTML = `<div class="alert-box">업로드할 PNG 또는 JPG 이미지를 먼저 선택해 주세요.</div>`;
        return;
      }
      try {
        const dataUrl = await blobToBase64(file);
        const res = await fetch("/api/studio/character-ref", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "upload",
            charId: ch.id,
            label: labelInput.value.trim() || file.name,
            tags: ["custom"],
            mimeType: file.type === "image/png" ? "image/png" : "image/jpeg",
            base64: dataUrl,
            approved: true
          })
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error);
        await refreshAll();
        renderStudioShell(user);
      } catch (err) {
        fb.innerHTML = `<div class="alert-box">${esc(err.message)}</div>`;
      }
    });

    // Approve / delete buttons
    container.querySelectorAll("[data-toggle-approve]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await fetch("/api/studio/character-ref", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: btn.getAttribute("data-next"),
            charId: ch.id,
            refId: btn.getAttribute("data-toggle-approve")
          })
        });
        await refreshAll();
        renderStudioShell(user);
      });
    });

    container.querySelectorAll("[data-delete-ref]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await fetch("/api/studio/character-ref", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "delete",
            charId: ch.id,
            refId: btn.getAttribute("data-delete-ref")
          })
        });
        await refreshAll();
        renderStudioShell(user);
      });
    });
  }

  // ---------- TAB 2: 3-CANDIDATE PANEL STUDIO ----------
  function renderPanelTab(container, user) {
    const cfg = state.cfgData.config;
    const ch = currentCharacter();
    const approvedCount = (ch?.refs || []).filter((r) => r.approved).length;
    const hasGemini = state.cfgData.geminiKeyConfigured;

    container.innerHTML = `
      <section class="panel">
        <h2>2단계 핵심 · 단일 컷 후보 3장 생성 &amp; 비교 채택</h2>
        <p class="panel-desc">
          등장 캐릭터 <strong>${esc(ch.name)}</strong>의 승인된 참조 이미지(<strong>${approvedCount}장</strong>)와 고정 외형·의상을 자동 조립해 후보를 생성합니다.
          ${approvedCount === 0 ? '<br/><span style="color:var(--coral); font-weight:700;">※ 먼저 1번 탭에서 김경자 v3 시트를 원클릭 승인 등록하면 캐릭터 일관성이 크게 높아집니다!</span>' : ""}
        </p>

        <form id="panel-form">
          <div class="form-grid-4">
            <div class="field">
              <label for="p-id">컷 번호</label>
              <input id="p-id" name="panelId" value="p01" />
            </div>
            <div class="field">
              <label for="p-shot">구도 (shot)</label>
              <select id="p-shot" name="shot">
                <option value="wide">와이드 샷 (배경 포함)</option>
                <option value="medium" selected>미디엄 샷 (상반신)</option>
                <option value="close">클로즈업 (표정 강조)</option>
                <option value="extreme-close">익스트림 클로즈업</option>
              </select>
            </div>
            <div class="field">
              <label for="p-angle">앵글 (angle)</label>
              <select id="p-angle" name="angle">
                <option value="eye" selected>눈높이 (eye)</option>
                <option value="high">하이 앵글 (위에서)</option>
                <option value="low">로우 앵글 (당당하게)</option>
              </select>
            </div>
            <div class="field">
              <label for="p-outfit">김경자 의상</label>
              <select id="p-outfit" name="outfit">
                <option value="workout" selected>운동복 (머스타드 집업)</option>
                <option value="sauna_lounge">사우나·휴게실 (찜질복·김 서린 안경)</option>
                <option value="everyday_chic">평소 시크 반전 (트렌치코트)</option>
              </select>
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="p-expression">표정</label>
              <input id="p-expression" name="expression" value="겉으로는 무표정하고 과묵하지만 속으로 은근히 뿌듯해하는 눈빛" />
            </div>
            <div class="field">
              <label for="p-action">행동</label>
              <input id="p-action" name="action" value="러닝머신 위에서 꼿꼿하고 완벽한 자세로 힘차게 걷고 있음" />
            </div>
          </div>

          <div class="field">
            <label for="p-scene">장면·배경 묘사</label>
            <textarea id="p-scene" name="scene">오전 햇살이 드는 동네 헬스장 실내, 창밖으로 가로수가 보이는 깔끔한 배경</textarea>
          </div>

          <div class="field">
            <label for="p-dialogue">대사·생각 말풍선 메모 (이미지엔 그리지 않고 상단 여백 크기만 자동 계산)</label>
            <input id="p-dialogue" name="dialogue" value="후후, 60대에 이 자세 나오는 사람 흔치 않지." />
          </div>

          <div class="form-grid-3">
            <div class="field">
              <label for="p-provider">생성 방식</label>
              <select id="p-provider" name="provider">
                <option value="mock">테스트용 가짜 생성 (무과금 · $0)</option>
                <option value="gemini" ${hasGemini ? "selected" : "disabled"}>제미나이 유료 API${hasGemini ? "" : " (키 미설정)"}</option>
              </select>
            </div>
            <div class="field">
              <label for="p-model">사용 모델</label>
              <select id="p-model" name="model">
                <option value="${esc(cfg.models.image_primary)}" selected>${esc(cfg.models.image_primary)} (주력)</option>
                <option value="${esc(cfg.models.image_high_quality)}">${esc(cfg.models.image_high_quality)} (고품질)</option>
                <option value="mock-png-v1">테스트 모델 (무과금)</option>
              </select>
            </div>
            <div class="field">
              <label for="p-count">후보 장수 (기본 3장)</label>
              <select id="p-count" name="candidateCount">
                <option value="3" selected>3장 생성 (권장 비교)</option>
                <option value="1">1장 생성 (빠른 확인)</option>
              </select>
            </div>
          </div>

          <div class="cost-notice" id="panel-cost-notice"></div>

          <button type="submit" class="tactile-btn btn-gold" id="panel-submit-btn">후보 생성 &amp; 작업 기록 저장</button>
        </form>

        <div id="panel-feedback" style="margin-top:14px;"></div>
        <div id="panel-results"></div>
      </section>
    `;

    const provSel = document.getElementById("p-provider");
    const modelSel = document.getElementById("p-model");
    const countSel = document.getElementById("p-count");
    const costNotice = document.getElementById("panel-cost-notice");

    function updateCostNotice() {
      const p = provSel.value;
      const cnt = Number(countSel.value) || 3;
      if (p === "mock") {
        modelSel.value = "mock-png-v1";
        costNotice.innerHTML = `예상 API 호출: <strong>${cnt}회</strong> · 예상 비용: <strong>$0 (무과금 테스트)</strong> · 승인 참조 이미지 ${approvedCount}장 첨부`;
      } else {
        if (modelSel.value === "mock-png-v1") modelSel.value = cfg.models.image_primary;
        const m = modelSel.value;
        const key = "cost_" + m.replace(/[^a-zA-Z0-9]+/g, "_");
        const unit = cfg.budget[key] ?? 0.05;
        const total = (unit * cnt).toFixed(4);
        costNotice.innerHTML = `유료 API 예상 호출: <strong>${cnt}회 (${esc(m)})</strong> · 예상 비용: <strong>약 $${total}</strong> · 승인 참조 이미지 ${approvedCount}장 첨부`;
      }
    }

    provSel.addEventListener("change", updateCostNotice);
    modelSel.addEventListener("change", updateCostNotice);
    countSel.addEventListener("change", updateCostNotice);
    updateCostNotice();

    function renderBatchResults(batch) {
      const wrap = document.getElementById("panel-results");
      if (!batch) {
        wrap.innerHTML = "";
        return;
      }

      wrap.innerHTML = `
        <div class="candidates-grid">
          ${(batch.candidates || [])
            .map((c, idx) => {
              if (c.safetyBlocked) {
                return `
                  <div class="cand-card">
                    <div class="cand-body">
                      <div class="cand-head"><span>후보 #${idx + 1}</span><span class="pill pill-miss">안전 필터 차단</span></div>
                      <p style="font-size:0.82rem; color:var(--text-secondary);">사유: ${esc(c.safetyReason)} — 표현을 수정해 다시 생성해 주세요.</p>
                    </div>
                  </div>
                `;
              }
              const isChosen = state.selectedCandidateId === c.candidateId;
              return `
                <div class="cand-card${isChosen ? " selected" : ""}">
                  <div class="cand-img-wrap">
                    <img src="${c.imageDataUrl}" alt="후보 ${idx + 1}" data-zoom />
                  </div>
                  <div class="cand-body">
                    <div class="cand-head">
                      <span>후보 #${idx + 1} (${esc(c.candidateId)})</span>
                      <span>$${Number(c.costUsd || 0).toFixed(4)}</span>
                    </div>
                    <label style="display:flex; align-items:center; gap:6px; font-size:0.78rem; color:var(--text-secondary);">
                      <input type="checkbox" checked data-consistency="${esc(c.candidateId)}" />
                      김경자 동일 인물로 보임 (2단계 일관성 통과)
                    </label>
                    <button type="button" class="tactile-btn ${isChosen ? "btn-olive" : "btn-periwinkle"} tactile-btn-sm" data-choose-cand="${esc(c.candidateId)}" data-asset-key="${esc(c.assetKey)}" style="width:100%;">
                      ${isChosen ? "확정됨 ✓ (selected 저장 완료)" : "이 후보로 확정 (사람 결정)"}
                    </button>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>

        <details class="prompt-details">
          <summary>조립된 최종 프롬프트 &amp; 사용된 참조 이미지 확인 (${(batch.usedRefIds || []).length}장 첨부 · 해시 ${esc(batch.promptHash)})</summary>
          <pre>${esc(batch.assembledPrompt)}</pre>
        </details>
      `;

      wrap.querySelectorAll("[data-zoom]").forEach((img) => {
        img.addEventListener("click", () => openLightbox(img.src));
      });

      wrap.querySelectorAll("[data-choose-cand]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const candId = btn.getAttribute("data-choose-cand");
          const assetKey = btn.getAttribute("data-asset-key");
          const chk = wrap.querySelector(`[data-consistency="${candId}"]`);
          btn.disabled = true;
          btn.textContent = "확정 저장 중...";
          const res = await fetch("/api/studio/panel-candidates", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              series: batch.series,
              episode: batch.episode,
              panelId: batch.panelId,
              chosen: candId,
              assetKey,
              consistencyPass: Boolean(chk?.checked)
            })
          });
          const data = await res.json();
          if (data.ok) {
            state.selectedCandidateId = candId;
            await refreshAll();
            renderBatchResults(batch);
          } else {
            btn.disabled = false;
            btn.textContent = "확정 실패 — 다시 시도";
          }
        });
      });
    }

    if (state.lastBatch) renderBatchResults(state.lastBatch);

    document.getElementById("panel-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const submitBtn = document.getElementById("panel-submit-btn");
      const fb = document.getElementById("panel-feedback");

      submitBtn.disabled = true;
      submitBtn.textContent = `후보 ${fd.get("candidateCount")}장 생성 중... (최대 30~60초 소요)`;
      fb.innerHTML = "";

      try {
        const dialogueText = String(fd.get("dialogue") || "").trim();
        const res = await fetch("/api/studio/panel-candidates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            series: "demo",
            episode: 1,
            panelId: String(fd.get("panelId") || "p01").trim(),
            shot: fd.get("shot"),
            angle: fd.get("angle"),
            scene: fd.get("scene"),
            characters: [
              {
                id: ch.id,
                outfit: fd.get("outfit"),
                expression: fd.get("expression"),
                action: fd.get("action")
              }
            ],
            dialogue: dialogueText ? [{ speaker: ch.id, text: dialogueText, type: "thought" }] : [],
            provider: fd.get("provider"),
            model: fd.get("model"),
            candidateCount: Number(fd.get("candidateCount")) || 3
          })
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || "생성 실패");

        state.lastBatch = data;
        state.selectedCandidateId = null;
        await refreshAll();
        renderBatchResults(data);
        fb.innerHTML = `<div class="ok-box">후보 ${data.candidates.length}장 생성 완료! (누적 비용 $${Number(data.totalCostUsd || 0).toFixed(4)}) 아래에서 가장 마음에 드는 컷을 확정해 주세요.</div>`;
      } catch (err) {
        fb.innerHTML = `<div class="alert-box">${esc(err.message)}</div>`;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "후보 생성 & 작업 기록 저장";
      }
    });
  }

  // ---------- TAB 3: LEDGER & CONFIG ----------
  function renderLedgerTab(container) {
    const ledger = state.ledgerData || { events: [], humanEvents: 0, aiEvents: 0 };
    const events = (ledger.events || []).slice().reverse();

    container.innerHTML = `
      <div class="studio-grid">
        <section class="panel">
          <h2>작업 기록 (ledger.jsonl · 추가 전용)</h2>
          <p class="panel-desc">총 ${events.length}건 (사람 결정 ${ledger.humanEvents || 0} · AI 생성 ${ledger.aiEvents || 0}) — 저작권 창작 기여 근거로 영구 보존됩니다.</p>
          <div class="ledger-list">
            ${
              events.length === 0
                ? `<div class="ledger-item">아직 기록된 이벤트가 없습니다.</div>`
                : events
                    .map(
                      (ev) => `
                  <div class="ledger-item">
                    <div class="ledger-item-top">
                      <strong>${esc(ev.event)} ${ev.panel ? `(${esc(ev.panel)})` : ""} ${ev.character_id ? `[${esc(ev.character_id)}]` : ""}</strong>
                      <span class="pill ${ev.by === "human" ? "pill-ok" : "pill-warn"}">${ev.by === "human" ? "사람 결정" : "AI 생성"}</span>
                    </div>
                    <div class="ledger-meta">
                      ${esc(ev.ts)} ${ev.model ? `· ${esc(ev.model)}` : ""} ${typeof ev.cost_usd === "number" ? `· $${ev.cost_usd}` : ""}
                      ${ev.chosen ? `· 확정=${esc(ev.chosen)}` : ""}
                      ${Array.isArray(ev.ref_ids) && ev.ref_ids.length ? `· 참조 ${ev.ref_ids.length}장` : ""}
                      ${ev.prompt_hash ? `<br/>${esc(ev.prompt_hash)}` : ""}
                    </div>
                  </div>
                `
                    )
                    .join("")
            }
          </div>
        </section>

        <div>
          <section class="panel">
            <h2>파이프라인 단계별 진행 현황</h2>
            <div class="roadmap">
              <div class="roadmap-item"><span>1단계 · 기반 (구글 인증·어댑터·영구 KV·Ledger)</span><span class="pill pill-ok">완료</span></div>
              <div class="roadmap-item"><span>2단계 · 캐릭터 설정 시트 &amp; 단일 컷 후보 3장</span><span class="pill pill-warn">진행 중</span></div>
              <div class="roadmap-item"><span>3단계 · conti.yaml 한 화 일괄 처리</span><span class="pill">대기</span></div>
              <div class="roadmap-item"><span>4단계 · 말풍선·효과음·웹툰/쪽/PDF 조립</span><span class="pill">대기</span></div>
              <div class="roadmap-item"><span>5단계 · 비전 자동 검수 &amp; 문장 부분 수정</span><span class="pill">대기</span></div>
            </div>
          </section>

          <section class="panel">
            <h2>스튜디오 설정 파일 (comic-studio.config.yaml)</h2>
            <pre class="yaml-pre">${esc(state.cfgData.rawYaml)}</pre>
          </section>
        </div>
      </div>
    `;
  }

  async function boot() {
    try {
      const res = await fetch("/api/auth/me");
      if (!res.ok) throw new Error("Auth endpoint unavailable");
      const me = await res.json();
      if (me.authenticated && me.user) {
        await refreshAll();
        // If Kyungja already has approved refs, open panel tab directly; otherwise open characters tab first
        const ch = currentCharacter();
        const hasApproved = (ch?.refs || []).some((r) => r.approved);
        state.activeTab = hasApproved ? "panel" : "characters";
        renderStudioShell(me.user);
      } else {
        renderAuthGate(me);
      }
    } catch {
      renderAuthGate({ authenticated: false, setupStatus: {} });
    }
  }

  boot();
})();
