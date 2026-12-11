(function () {
  "use strict";

  const config = window.SITE_CONFIG || {
    title: "MY LOG",
    mark: "M",
    badge: "Blog & Lab · Cloudflare Pages",
    headline: "생각을 기록하고, 프로젝트를 실험하다",
    description:
      "도메인 없이 GitHub와 Cloudflare Pages로 운영하는 개인 블로그 & 실험실입니다.",
    author: "MyLog",
    aboutMarkdown: "GitHub와 Cloudflare Pages 기반으로 운영하는 개인 블로그 & 실험실입니다.",
    links: []
  };

  const posts = (window.BLOG_POSTS || []).slice().sort((a, b) => {
    return new Date(b.date) - new Date(a.date);
  });

  const labs = (window.LAB_PROJECTS || []).slice();
  const liveLabsCount = labs.filter((l) => l.status !== "idea").length;

  const appEl = document.getElementById("app");
  const progressEl = document.getElementById("reading-progress");

  // Drawer DOM
  const drawerEl = document.getElementById("profile-drawer");
  const backdropEl = document.getElementById("drawer-backdrop");
  const openDrawerBtn = document.getElementById("drawer-open-btn");
  const closeDrawerBtn = document.getElementById("drawer-close-btn");

  let activeTag = "전체";
  let searchQuery = "";
  let activeLabStatus = "all";
  let activeChartMode = "ALL";
  let chatPage = 0;

  const STATUS_META = {
    live: { label: "운영 중", cls: "live" },
    beta: { label: "실험 중", cls: "beta" },
    idea: { label: "아이디어", cls: "idea" }
  };

  const CHART_DATA = {
    ALL: {
      tabLabel: "전체",
      badge: "↗ 운영 중",
      main: "정상 운영",
      sub: "자동 배포 연결됨",
      path: "M0,74 L36,68 L74,71 L112,56 L150,59 L188,42 L226,46 L264,24 L300,18",
      area: "M0,74 L36,68 L74,71 L112,56 L150,59 L188,42 L226,46 L264,24 L300,18 L300,92 L0,92 Z"
    },
    LOG: {
      tabLabel: "글",
      badge: `글 ${posts.length}편`,
      main: `${posts.length}편`,
      sub: "마크다운 기록 보관함",
      path: "M0,78 L50,70 L100,64 L150,52 L200,48 L250,34 L300,26",
      area: "M0,78 L50,70 L100,64 L150,52 L200,48 L250,34 L300,26 L300,92 L0,92 Z"
    },
    LAB: {
      tabLabel: "실험실",
      badge: `활성 ${liveLabsCount}개`,
      main: `${liveLabsCount}개`,
      sub: "독립 실행 웹 프로젝트",
      path: "M0,80 L45,76 L95,62 L145,65 L195,40 L245,30 L300,14",
      area: "M0,80 L45,76 L95,62 L145,65 L195,40 L245,30 L300,14 L300,92 L0,92 Z"
    }
  };

  const CHAT_PAGES = [
    [
      "올해 나라에서 인정하는 \"어르신\"이 되었다.",
      "늙어 본 것은 처음이라 매일 매 순간이 나름 새롭다.",
      "사소한 에피소드들을 잔잔하게 기록해 보려 한다."
    ],
    [
      "매일 운동하고 사우나를 다녀오면 하루가 참 개운하다.",
      "낯가림이 심해 말수는 적지만, 속으로는 은근히 제 멋에 사는 편.",
      "시간의 침전물 같은 장면들을 차곡차곡 모으는 중."
    ],
    [
      "우측 상단 프로필을 누르면 글 목록과 실험실로 이동할 수 있다.",
      "라이트(크림) 모드와 다크 모드 모두 편한 쪽으로 보면 된다.",
      "천천히, 잔잔하게."
    ]
  ];

  // ---------- Utilities ----------
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeUrl(url) {
    const trimmed = String(url || "").trim();
    if (/^(https?:\/\/|mailto:|#\/|\/|\.?\/?(labs|assets)\/)/i.test(trimmed)) {
      return escapeHtml(trimmed);
    }
    return "#";
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return escapeHtml(dateStr);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}.${m}.${day}`;
  }

  function estimateReadTime(markdown) {
    const plain = String(markdown || "")
      .replace(/```[\s\S]*?```/g, "")
      .replace(/[#>*`_\-\[\]()]/g, " ")
      .trim();
    const chars = plain.replace(/\s+/g, "").length;
    const minutes = Math.max(1, Math.ceil(chars / 450));
    return `${minutes}분 읽기`;
  }

  // ---------- Markdown Renderer ----------
  function renderInline(text) {
    let out = escapeHtml(text);

    const codeTokens = [];
    out = out.replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${code}</code>`);
      return `@@CODE_${idx}@@`;
    });

    out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, url) => {
      return `<img src="${sanitizeUrl(url)}" alt="${alt}" loading="lazy" />`;
    });

    out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
      const safe = sanitizeUrl(url);
      const isExternal = /^https?:\/\//i.test(url.trim());
      const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${safe}"${extra}>${label}</a>`;
    });

    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    out = out.replace(/(^|[^\*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");

    out = out.replace(/@@CODE_(\d+)@@/g, (_, idx) => codeTokens[Number(idx)] || "");
    return out;
  }

  function renderMarkdown(md) {
    const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    const html = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      if (/^\s*$/.test(line)) {
        i++;
        continue;
      }

      const fenceMatch = line.match(/^```(\w*)\s*$/);
      if (fenceMatch) {
        const lang = fenceMatch[1] || "text";
        const codeLines = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i++;
        }
        i++;
        const escapedCode = escapeHtml(codeLines.join("\n"));
        html.push(
          `<div class="code-block-wrapper">` +
            `<div class="code-block-header">` +
              `<span>${escapeHtml(lang)}</span>` +
              `<button type="button" class="copy-btn" data-copy>복사</button>` +
            `</div>` +
            `<pre><code>${escapedCode}</code></pre>` +
          `</div>`
        );
        continue;
      }

      const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const level = Math.min(4, Math.max(2, headingMatch[1].length));
        html.push(`<h${level}>${renderInline(headingMatch[2].trim())}</h${level}>`);
        i++;
        continue;
      }

      if (/^(\-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        html.push("<hr />");
        i++;
        continue;
      }

      if (/^>\s?/.test(line)) {
        const quoteLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^>\s?/, ""));
          i++;
        }
        html.push(`<blockquote><p>${quoteLines.map(renderInline).join("<br />")}</p></blockquote>`);
        continue;
      }

      if (
        line.includes("|") &&
        i + 1 < lines.length &&
        /^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(lines[i + 1])
      ) {
        const parseRow = (row) =>
          row
            .trim()
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((cell) => cell.trim());

        const headers = parseRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes("|") && !/^\s*$/.test(lines[i])) {
          rows.push(parseRow(lines[i]));
          i++;
        }
        const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join("")}</tr></thead>`;
        const tbody = `<tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody>`;
        html.push(`<table>${thead}${tbody}</table>`);
        continue;
      }

      if (/^\s*[-*+]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*+]\s+/, ""));
          i++;
        }
        html.push(`<ul>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`);
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
          i++;
        }
        html.push(`<ol>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ol>`);
        continue;
      }

      const paraLines = [];
      while (
        i < lines.length &&
        !/^\s*$/.test(lines[i]) &&
        !/^(#{1,4}\s+|```|>\s?|\s*[-*+]\s+|\s*\d+\.\s+|(\-{3,}|\*{3,}|_{3,})\s*$)/.test(lines[i])
      ) {
        paraLines.push(lines[i].trim());
        i++;
      }
      if (paraLines.length > 0) {
        html.push(`<p>${renderInline(paraLines.join(" "))}</p>`);
      }
    }

    return html.join("\n");
  }

  // ---------- Theme Sync ----------
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("blog-theme", theme);
    document.querySelectorAll("[data-theme-set]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-theme-set") === theme);
    });
  }

  function initTheme() {
    const saved = localStorage.getItem("blog-theme") || "light";
    applyTheme(saved);

    document.querySelectorAll("[data-theme-set]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyTheme(btn.getAttribute("data-theme-set"));
      });
    });
  }

  // ---------- Floating Drawer ----------
  function openDrawer() {
    drawerEl.hidden = false;
    backdropEl.hidden = false;
    requestAnimationFrame(() => {
      drawerEl.classList.add("open");
      backdropEl.classList.add("open");
    });
    openDrawerBtn.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
  }

  function closeDrawer() {
    drawerEl.classList.remove("open");
    backdropEl.classList.remove("open");
    openDrawerBtn.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
    setTimeout(() => {
      if (!drawerEl.classList.contains("open")) {
        drawerEl.hidden = true;
        backdropEl.hidden = true;
      }
    }, 240);
  }

  function initDrawer() {
    openDrawerBtn.addEventListener("click", openDrawer);
    closeDrawerBtn.addEventListener("click", closeDrawer);
    backdropEl.addEventListener("click", closeDrawer);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawerEl.classList.contains("open")) {
        closeDrawer();
      }
    });

    drawerEl.querySelectorAll("a[href^='#/'], [data-drawer-close]").forEach((el) => {
      el.addEventListener("click", closeDrawer);
    });

    const copyUrlBtn = document.getElementById("copy-site-url");
    if (copyUrlBtn) {
      copyUrlBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          copyUrlBtn.title = "복사 완료!";
          copyUrlBtn.style.background = "var(--gold)";
          setTimeout(() => {
            copyUrlBtn.title = "사이트 주소 복사";
            copyUrlBtn.style.background = "";
          }, 1200);
        } catch {
          // ignore clipboard errors
        }
      });
    }
  }

  // ---------- Site Chrome ----------
  function initChrome() {
    const brandTitle = String(config.title || "나의 기록");
    document.getElementById("brand-name").textContent = brandTitle;
    document.getElementById("profile-trigger-name").textContent = config.author || brandTitle;
    document.getElementById("drawer-name").textContent = config.author || brandTitle;
    document.getElementById("drawer-post-count").textContent = String(posts.length);
    document.getElementById("drawer-lab-count").textContent = String(liveLabsCount);
    document.getElementById("footer-text").textContent = `© ${new Date().getFullYear()} ${brandTitle} · 깃허브 & 클라우드플레어`;

    const footerLinksEl = document.getElementById("footer-links");
    footerLinksEl.innerHTML = (config.links || [])
      .map(
        (link) =>
          `<a href="${sanitizeUrl(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.label)}</a>`
      )
      .join("");
  }

  function setActiveNav(key) {
    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-nav") === key);
    });
    document.querySelectorAll("[data-drawer-nav]").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-drawer-nav") === key);
    });
  }

  // ---------- Shared Lab Card ----------
  function renderLabCard(lab) {
    const meta = STATUS_META[lab.status] || STATUS_META.beta;
    const hasUrl = Boolean(lab.url);
    const tag = hasUrl ? "a" : "div";
    const hrefAttr = hasUrl ? ` href="${sanitizeUrl(lab.url)}"` : "";
    const gradient = lab.gradient || "linear-gradient(135deg, #efe9d6 0%, #e4dec9 100%)";

    return `
      <${tag}${hrefAttr} class="lab-card">
        <div class="lab-preview" style="background: ${escapeHtml(gradient)};">
          <span class="lab-preview-icon" aria-hidden="true">${escapeHtml(lab.icon || "✦")}</span>
          <span class="lab-status ${meta.cls}">${meta.label}</span>
        </div>
        <div class="lab-body">
          <div class="lab-title-row">
            <h3 class="lab-title">${escapeHtml(lab.title)}</h3>
            <span aria-hidden="true">${hasUrl ? "↗" : "·"}</span>
          </div>
          <p class="lab-desc">${escapeHtml(lab.description || "")}</p>
          <div class="post-tags">
            ${(lab.tags || []).map((t) => `<span class="mini-tag">#${escapeHtml(t)}</span>`).join("")}
          </div>
        </div>
      </${tag}>
    `;
  }

  // ---------- HOME VIEW (Persona 3-Column Bento Dashboard) ----------
  function renderChartInner(mode) {
    const data = CHART_DATA[mode] || CHART_DATA.ALL;
    return `
      <div class="card-mini-head">
        <span>활동 현황</span>
        <span class="delta-pill">${escapeHtml(data.badge)}</span>
      </div>
      <div class="activity-metric">
        <div class="activity-main-val">
          <span class="activity-dot">${escapeHtml(config.mark || "나")}</span>
          <span>${escapeHtml(data.main)}</span>
        </div>
        <div class="activity-sub-val">${escapeHtml(data.sub)}</div>
      </div>
      <div class="sparkline-box">
        <svg class="sparkline-svg" viewBox="0 0 300 92" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#98a8d6" stop-opacity="0.55" />
              <stop offset="100%" stop-color="#98a8d6" stop-opacity="0.04" />
            </linearGradient>
          </defs>
          <path d="${data.area}" fill="url(#sparkGrad)" />
          <path d="${data.path}" fill="none" stroke="#5b6d9e" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
        </svg>
      </div>
      <div class="range-tabs" id="chart-tabs">
        ${["ALL", "LOG", "LAB"]
          .map(
            (key) =>
              `<button type="button" class="range-tab${key === mode ? " active" : ""}" data-chart="${key}">${escapeHtml(CHART_DATA[key].tabLabel)}</button>`
          )
          .join("")}
      </div>
    `;
  }

  function renderChatInner(pageIdx) {
    const msgs = CHAT_PAGES[pageIdx % CHAT_PAGES.length];
    return `
      <div class="chat-stack">
        <div class="chat-row">
          <img src="assets/avatar.jpg?v=2" alt="" class="chat-mini-avatar" />
          <div class="chat-bubble">${escapeHtml(msgs[0])}</div>
        </div>
        <div class="chat-bubble indent">${escapeHtml(msgs[1])}</div>
        <div class="chat-bubble indent" style="width: fit-content;">${escapeHtml(msgs[2])}</div>
      </div>
      <div class="chat-more-row">
        <button type="button" class="chat-more-btn" id="chat-next-btn" title="다음 메모 보기">•••</button>
      </div>
    `;
  }

  function renderHome() {
    setActiveNav("home");
    document.title = `${config.title} — 블로그 & 실험실`;
    progressEl.style.width = "0";

    const latestPost = posts[0];
    const totalCount = posts.length + liveLabsCount;
    const signalLabels = ["실험실 운영 중", "자동 배포 활성", "잠시 휴식 중"];
    let signalIdx = 0;

    appEl.innerHTML = `
      <section class="persona-grid" aria-label="대시보드">
        <!-- Column 1 (Left) -->
        <div class="persona-col">
          <div class="card card-gold-hero">
            <span class="gold-deco gold-deco-left" aria-hidden="true"></span>
            <span class="gold-deco gold-deco-right" aria-hidden="true"></span>
            <div class="gold-stat-num">0${totalCount}</div>
            <div class="gold-stat-sub">글 ${posts.length}편 · 실험 프로젝트 ${liveLabsCount}개</div>
            <a href="#/posts" class="tactile-btn tactile-btn-cream">글 목록 둘러보기</a>
          </div>

          <div class="card card-activity" id="activity-card">
            ${renderChartInner(activeChartMode)}
          </div>

          <div class="card card-chat" id="chat-card">
            ${renderChatInner(chatPage)}
          </div>
        </div>

        <!-- Column 2 (Center) -->
        <div class="persona-col">
          <div class="card card-signal" id="signal-card" role="button" tabindex="0" title="클릭해서 상태 전환">
            <div class="signal-bars" aria-hidden="true">
              <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
            </div>
            <div class="signal-scan" aria-hidden="true"></div>
            <span class="signal-pill" id="signal-pill">${signalLabels[0]}</span>
          </div>

          <div class="card card-folder">
            <div class="card-mini-head">
              <span>실험실 모음</span>
              <a href="#/labs" title="실험실 열기">↗</a>
            </div>
            <div class="folder-stage">
              <div class="folder-cards-fan">
                <a href="#/posts" class="folder-mini-file f1">
                  <span class="folder-mini-icon">📝</span>
                  <span>글 목록</span>
                </a>
                <a href="labs/theme-studio/index.html" class="folder-mini-file f2">
                  <span class="folder-mini-icon">🎨</span>
                  <span>테마</span>
                </a>
                <a href="labs/focus-timer/index.html" class="folder-mini-file f3">
                  <span class="folder-mini-icon">⏱️</span>
                  <span>타이머</span>
                </a>
                <a href="#/about" class="folder-mini-file f4">
                  <span class="folder-mini-icon">가</span>
                  <span>소개</span>
                </a>
              </div>
              <div class="folder-front">실험실</div>
            </div>
            <a href="#/labs" class="tactile-btn tactile-btn-olive">실험실 전체 보기</a>
          </div>

          <a href="#/post/prologue-officially-senior" class="card card-interactive card-story-banner">
            <img src="assets/hero-banner.jpg" alt="저녁 작업실 일러스트" class="story-bg" />
            <div class="story-scrim" aria-hidden="true"></div>
            <div class="story-content">
              <span class="story-kicker">블로그 &amp; 실험실</span>
              <h2>${escapeHtml(config.headline)}</h2>
              <p>${escapeHtml(config.description)}</p>
            </div>
          </a>
        </div>

        <!-- Column 3 (Right) -->
        <div class="persona-col persona-col-right">
          ${
            latestPost
              ? `<a href="#/post/${encodeURIComponent(latestPost.slug)}" class="card card-interactive card-editorial-cover">
                  <img src="assets/editorial-cover.jpg" alt="최신 글 커버 일러스트" class="cover-img" />
                  <div class="cover-scrim" aria-hidden="true"></div>
                  <div class="cover-top">
                    <span class="cover-tag">최신 글</span>
                  </div>
                  <div class="cover-bottom">
                    <h3>${escapeHtml(latestPost.title)}</h3>
                    <span>${formatDate(latestPost.date)} · ${estimateReadTime(latestPost.content)}</span>
                  </div>
                </a>`
              : ""
          }

          <a href="#/labs" class="card card-interactive card-capsule">
            <div class="card-mini-head" style="margin-bottom: 2px;">
              <span>실험 캡슐</span>
              <span>↗</span>
            </div>
            <div class="capsule-img-wrap">
              <img src="assets/lab-capsule.jpg" alt="실험실 캡슐 일러스트" class="capsule-img" />
            </div>
            <div class="capsule-footer">
              <span>🧪 실행 가능 ${liveLabsCount}개</span>
              <span class="capsule-open-pill">열기 ↗</span>
            </div>
          </a>
        </div>
      </section>

      <section class="section-block">
        <div class="section-header">
          <h2 class="section-title">최근 글</h2>
          <a href="#/posts" class="section-link">전체 보기 (${posts.length}) →</a>
        </div>
        <div class="editorial-list">
          ${posts
            .slice(0, 4)
            .map(
              (post) => `
                <a href="#/post/${encodeURIComponent(post.slug)}" class="editorial-row">
                  <span class="editorial-row-left">
                    <span class="editorial-category">${escapeHtml(post.category || "기록")}</span>
                    <span class="editorial-title">${escapeHtml(post.title)}</span>
                  </span>
                  <time class="editorial-date" datetime="${escapeHtml(post.date)}">${formatDate(post.date)}</time>
                </a>
              `
            )
            .join("")}
        </div>
      </section>
    `;

    // Interactive Chart Tabs
    const activityCard = document.getElementById("activity-card");
    activityCard.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-chart]");
      if (!btn) return;
      activeChartMode = btn.getAttribute("data-chart");
      activityCard.innerHTML = renderChartInner(activeChartMode);
    });

    // Interactive Chat Cycle
    const chatCard = document.getElementById("chat-card");
    chatCard.addEventListener("click", (e) => {
      if (!e.target.closest("#chat-next-btn")) return;
      chatPage = (chatPage + 1) % CHAT_PAGES.length;
      chatCard.innerHTML = renderChatInner(chatPage);
    });

    // Interactive Retro Signal Card
    const signalCard = document.getElementById("signal-card");
    const signalPill = document.getElementById("signal-pill");
    const toggleSignal = () => {
      signalIdx = (signalIdx + 1) % signalLabels.length;
      signalPill.textContent = signalLabels[signalIdx];
    };
    signalCard.addEventListener("click", toggleSignal);
    signalCard.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggleSignal();
      }
    });

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ---------- POSTS VIEW ----------
  function getAllTags() {
    const set = new Set(["전체"]);
    posts.forEach((p) => (p.tags || []).forEach((t) => set.add(t)));
    return Array.from(set);
  }

  function filterPosts() {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      const matchesTag = activeTag === "전체" || (post.tags || []).includes(activeTag);
      if (!matchesTag) return false;
      if (!q) return true;
      const haystack = [post.title, post.summary, post.category, ...(post.tags || []), post.content]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function renderPostCards() {
    const listEl = document.getElementById("post-list");
    if (!listEl) return;

    const filtered = filterPosts();
    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <h2>일치하는 글이 없습니다</h2>
          <p>다른 검색어나 태그를 선택해 보세요.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered
      .map(
        (post) => `
          <a href="#/post/${encodeURIComponent(post.slug)}" class="post-card">
            <div class="post-meta">
              <span class="post-category">${escapeHtml(post.category || "기록")}</span>
              <span class="meta-dot">•</span>
              <time datetime="${escapeHtml(post.date)}">${formatDate(post.date)}</time>
              <span class="meta-dot">•</span>
              <span>${estimateReadTime(post.content)}</span>
            </div>
            <h2 class="post-card-title">${escapeHtml(post.title)}</h2>
            <p class="post-card-summary">${escapeHtml(post.summary || "")}</p>
            <div class="post-tags">
              ${(post.tags || []).map((t) => `<span class="mini-tag">#${escapeHtml(t)}</span>`).join("")}
            </div>
          </a>
        `
      )
      .join("");
  }

  function renderPostsPage() {
    setActiveNav("posts");
    document.title = `글 목록 — ${config.title}`;
    progressEl.style.width = "0";

    const tags = getAllTags();

    appEl.innerHTML = `
      <div class="page-shell">
        <header class="page-header">
          <h1>글 목록</h1>
          <p>주제에 구애받지 않고 쌓아가는 기록과 메모 (${posts.length}편)</p>
        </header>

        <section class="controls" aria-label="글 검색 및 필터">
          <div class="search-box">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8"></circle>
              <path d="m21 21-4.3-4.3"></path>
            </svg>
            <input
              type="search"
              id="search-input"
              class="search-input"
              placeholder="제목, 내용, 태그로 글 검색..."
              value="${escapeHtml(searchQuery)}"
              aria-label="글 검색"
            />
          </div>
          <div class="tag-bar" id="tag-bar">
            ${tags
              .map(
                (tag) =>
                  `<button type="button" class="tag-pill${tag === activeTag ? " active" : ""}" data-tag="${escapeHtml(tag)}">${
                    tag === "전체" ? "전체" : `#${escapeHtml(tag)}`
                  }</button>`
              )
              .join("")}
          </div>
        </section>

        <section id="post-list" class="post-list" aria-label="글 목록"></section>
      </div>
    `;

    renderPostCards();

    document.getElementById("search-input").addEventListener("input", (e) => {
      searchQuery = e.target.value;
      renderPostCards();
    });

    const tagBar = document.getElementById("tag-bar");
    tagBar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tag]");
      if (!btn) return;
      activeTag = btn.getAttribute("data-tag");
      tagBar.querySelectorAll(".tag-pill").forEach((pill) => {
        pill.classList.toggle("active", pill.getAttribute("data-tag") === activeTag);
      });
      renderPostCards();
    });

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ---------- LABS VIEW ----------
  function renderLabCardsGrid() {
    const gridEl = document.getElementById("labs-grid-list");
    if (!gridEl) return;

    const filtered =
      activeLabStatus === "all" ? labs : labs.filter((l) => l.status === activeLabStatus);

    if (filtered.length === 0) {
      gridEl.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h2>해당 상태의 프로젝트가 없습니다</h2>
          <p>다른 필터를 선택해 보세요.</p>
        </div>
      `;
      return;
    }

    gridEl.innerHTML = filtered.map(renderLabCard).join("");
  }

  function renderLabsPage() {
    setActiveNav("labs");
    document.title = `실험실 — ${config.title}`;
    progressEl.style.width = "0";

    const filters = [
      { key: "all", label: "전체" },
      { key: "live", label: "운영 중" },
      { key: "beta", label: "실험 중" },
      { key: "idea", label: "아이디어" }
    ];

    appEl.innerHTML = `
      <div class="page-shell">
        <header class="page-header">
          <h1>실험실</h1>
          <p>작은 웹 도구, 디자인 테스트, 인터랙티브 프로젝트를 독립 폴더로 올려두고 자유롭게 시험하는 공간입니다.</p>
        </header>

        <div class="tag-bar" id="lab-filter-bar" style="margin-bottom: 20px;">
          ${filters
            .map(
              (f) =>
                `<button type="button" class="tag-pill${f.key === activeLabStatus ? " active" : ""}" data-status="${f.key}">${f.label}</button>`
            )
            .join("")}
        </div>

        <section id="labs-grid-list" class="labs-grid" aria-label="실험실 프로젝트 목록"></section>

        <aside class="lab-guide-box">
          <div>
            <h3>새 실험 프로젝트 추가하는 방법</h3>
            <p><code>labs/프로젝트명/index.html</code> 폴더를 만들고 <code>labs/labs.js</code>에 항목 하나만 추가하면 바로 배포됩니다.</p>
          </div>
          <a href="#/post/welcome-to-my-blog" class="tactile-btn tactile-btn-olive" style="width: auto; padding: 9px 18px;">가이드 보기</a>
        </aside>
      </div>
    `;

    renderLabCardsGrid();

    const filterBar = document.getElementById("lab-filter-bar");
    filterBar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-status]");
      if (!btn) return;
      activeLabStatus = btn.getAttribute("data-status");
      filterBar.querySelectorAll(".tag-pill").forEach((pill) => {
        pill.classList.toggle("active", pill.getAttribute("data-status") === activeLabStatus);
      });
      renderLabCardsGrid();
    });

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ---------- POST DETAIL VIEW ----------
  function renderPost(slug) {
    setActiveNav("posts");
    const index = posts.findIndex((p) => p.slug === slug);
    if (index === -1) {
      appEl.innerHTML = `
        <div class="page-shell">
          <div class="empty-state">
            <h2>글을 찾을 수 없습니다</h2>
            <p>요청한 주소의 글이 삭제되었거나 존재하지 않습니다.</p>
            <p><a href="#/posts" class="back-link">← 글 목록으로 돌아가기</a></p>
          </div>
        </div>
      `;
      return;
    }

    const post = posts[index];
    const newerPost = index > 0 ? posts[index - 1] : null;
    const olderPost = index < posts.length - 1 ? posts[index + 1] : null;

    document.title = `${post.title} — ${config.title}`;

    appEl.innerHTML = `
      <div class="article-wrap">
        <a href="#/posts" class="back-link">← 글 목록으로</a>

        <article>
          <header class="article-header">
            <div class="post-meta">
              <span class="post-category">${escapeHtml(post.category || "기록")}</span>
              <span class="meta-dot">•</span>
              <time datetime="${escapeHtml(post.date)}">${formatDate(post.date)}</time>
              <span class="meta-dot">•</span>
              <span>${estimateReadTime(post.content)}</span>
            </div>
            <h1 class="article-title">${escapeHtml(post.title)}</h1>
            <div class="post-tags">
              ${(post.tags || []).map((t) => `<span class="mini-tag">#${escapeHtml(t)}</span>`).join("")}
            </div>
          </header>

          ${
            Array.isArray(post.panels) && post.panels.length > 0
              ? `<section class="comic-strip" aria-label="만화 컷">
                  ${post.panels
                    .map(
                      (p, idx) => `
                        <figure class="comic-panel" style="margin:0;">
                          ${
                            p.narration
                              ? `<div class="comic-narration"><span class="comic-panel-num">#${idx + 1}</span>${escapeHtml(p.narration)}</div>`
                              : ""
                          }
                          <img src="${sanitizeUrl(p.image)}" alt="${escapeHtml(p.alt || `${post.title} ${idx + 1}컷`)}" class="comic-panel-img" loading="lazy" />
                          ${
                            p.speech || p.thought
                              ? `<figcaption class="comic-bubbles">
                                  ${
                                    p.speech
                                      ? `<div class="comic-bubble comic-bubble-speech">${
                                          p.speaker ? `<span class="comic-bubble-speaker">${escapeHtml(p.speaker)}</span>` : ""
                                        }${escapeHtml(p.speech)}</div>`
                                      : ""
                                  }
                                  ${
                                    p.thought
                                      ? `<div class="comic-bubble comic-bubble-thought">${escapeHtml(p.thought)}</div>`
                                      : ""
                                  }
                                </figcaption>`
                              : ""
                          }
                        </figure>
                      `
                    )
                    .join("")}
                </section>`
              : ""
          }

          <div class="prose" id="article-body">
            ${renderMarkdown(post.content)}
          </div>
        </article>

        <nav class="post-nav" aria-label="이전 및 다음 글">
          ${
            olderPost
              ? `<a href="#/post/${encodeURIComponent(olderPost.slug)}" class="post-nav-card">
                  <span class="post-nav-label">← 이전 글</span>
                  <span class="post-nav-title">${escapeHtml(olderPost.title)}</span>
                </a>`
              : `<div></div>`
          }
          ${
            newerPost
              ? `<a href="#/post/${encodeURIComponent(newerPost.slug)}" class="post-nav-card next">
                  <span class="post-nav-label">다음 글 →</span>
                  <span class="post-nav-title">${escapeHtml(newerPost.title)}</span>
                </a>`
              : `<div></div>`
          }
        </nav>
      </div>
    `;

    appEl.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const codeEl = btn.closest(".code-block-wrapper")?.querySelector("pre code");
        if (!codeEl) return;
        try {
          await navigator.clipboard.writeText(codeEl.textContent);
          btn.textContent = "복사됨!";
          setTimeout(() => (btn.textContent = "복사"), 1500);
        } catch {
          btn.textContent = "복사 실패";
        }
      });
    });

    window.scrollTo({ top: 0, behavior: "instant" });
    updateReadingProgress();
  }

  // ---------- ABOUT VIEW ----------
  function renderAbout() {
    setActiveNav("about");
    document.title = `소개 — ${config.title}`;
    progressEl.style.width = "0";

    appEl.innerHTML = `
      <div class="article-wrap">
        <div style="display:flex; align-items:center; gap:18px; margin-bottom:24px; flex-wrap:wrap;">
          <img src="assets/avatar.jpg?v=2" alt="프로필 아바타" style="width:76px; height:76px; border-radius:14px; border:1.5px solid #1c1a16; object-fit:cover;" />
          <div>
            <h1 style="margin:0 0 4px; font-size:1.7rem; letter-spacing:-0.02em;">${escapeHtml(config.title)} 소개</h1>
            <div style="font-family:var(--font-mono); font-size:0.82rem; color:var(--text-muted);">cf-blog-3tg.pages.dev · 깃허브 + 클라우드플레어</div>
          </div>
        </div>
        <div class="prose">
          ${renderMarkdown(config.aboutMarkdown)}
        </div>
      </div>
    `;
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ---------- Reading Progress ----------
  function updateReadingProgress() {
    const isPost = location.hash.startsWith("#/post/");
    if (!isPost) {
      progressEl.style.width = "0";
      return;
    }
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
    progressEl.style.width = `${pct}%`;
  }

  // ---------- Router ----------
  function router() {
    const hash = location.hash || "#/";
    if (hash === "#/" || hash === "#") {
      renderHome();
      return;
    }
    if (hash === "#/posts") {
      renderPostsPage();
      return;
    }
    if (hash === "#/labs") {
      renderLabsPage();
      return;
    }
    if (hash === "#/about") {
      renderAbout();
      return;
    }
    const postMatch = hash.match(/^#\/post\/(.+)$/);
    if (postMatch) {
      renderPost(decodeURIComponent(postMatch[1]));
      return;
    }
    renderHome();
  }

  window.addEventListener("hashchange", router);
  window.addEventListener("scroll", updateReadingProgress, { passive: true });

  initTheme();
  initDrawer();
  initChrome();
  router();
})();
