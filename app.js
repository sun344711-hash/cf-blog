(function () {
  "use strict";

  const config = window.SITE_CONFIG || {
    title: "My Log",
    mark: "M",
    badge: "Blog & Lab · 실험 중",
    headline: "생각을 기록하고, 작은 웹 프로젝트를 실험하는 공간",
    description:
      "아직 하나의 주제로 고정하지 않았습니다. 글도 쓰고, 떠오르는 아이디어는 실험실에 바로 띄워 테스트합니다.",
    quickNote: "새 실험작은 labs/ 폴더에 추가하면 메인과 실험실 탭에 바로 연결됩니다.",
    author: "My Log",
    aboutMarkdown: "GitHub와 Cloudflare Pages 기반으로 운영하는 개인 블로그 & 실험실입니다.",
    links: []
  };

  const posts = (window.BLOG_POSTS || []).slice().sort((a, b) => {
    return new Date(b.date) - new Date(a.date);
  });

  const labs = (window.LAB_PROJECTS || []).slice();

  const appEl = document.getElementById("app");
  const progressEl = document.getElementById("reading-progress");
  const themeToggleBtn = document.getElementById("theme-toggle");

  let activeTag = "전체";
  let searchQuery = "";
  let activeLabStatus = "all";

  const STATUS_META = {
    live: { label: "운영 중", cls: "live" },
    beta: { label: "실험 중", cls: "beta" },
    idea: { label: "아이디어", cls: "idea" }
  };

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
    if (/^(https?:\/\/|mailto:|#\/|\/|\.?\/?labs\/)/i.test(trimmed)) {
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

  // ---------- Theme ----------
  function initTheme() {
    const saved = localStorage.getItem("blog-theme");
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = saved || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);

    themeToggleBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("blog-theme", next);
    });
  }

  // ---------- Site Chrome ----------
  function initChrome() {
    document.getElementById("brand-name").textContent = config.title;
    document.getElementById("brand-mark").textContent = config.mark || config.title.charAt(0).toUpperCase();
    document.getElementById("footer-text").textContent = `© ${new Date().getFullYear()} ${config.title}. Built with GitHub & Cloudflare.`;

    const footerLinksEl = document.getElementById("footer-links");
    footerLinksEl.innerHTML = (config.links || [])
      .map(
        (link) =>
          `<a href="${sanitizeUrl(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.label)}</a>`
      )
      .join("");
  }

  function setActiveNav(key) {
    document.querySelectorAll(".nav-link").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-nav") === key);
    });
  }

  // ---------- Shared Components ----------
  function renderLabCard(lab) {
    const meta = STATUS_META[lab.status] || STATUS_META.beta;
    const hasUrl = Boolean(lab.url);
    const tagTag = hasUrl ? "a" : "div";
    const hrefAttr = hasUrl ? ` href="${sanitizeUrl(lab.url)}"` : "";
    const gradient = lab.gradient || "linear-gradient(135deg, #e0e7ff 0%, #f3e8ff 100%)";

    return `
      <${tagTag}${hrefAttr} class="lab-card">
        <div class="lab-preview" style="background: ${escapeHtml(gradient)};">
          <span class="lab-preview-icon" aria-hidden="true">${escapeHtml(lab.icon || "✦")}</span>
          <span class="lab-status ${meta.cls}">${meta.label}</span>
        </div>
        <div class="lab-body">
          <div class="lab-title-row">
            <h3 class="lab-title">${escapeHtml(lab.title)}</h3>
            <span class="lab-arrow" aria-hidden="true">${hasUrl ? "↗" : "·"}</span>
          </div>
          <p class="lab-desc">${escapeHtml(lab.description || "")}</p>
          <div class="lab-footer">
            <div class="post-tags">
              ${(lab.tags || []).map((t) => `<span class="mini-tag">#${escapeHtml(t)}</span>`).join("")}
            </div>
          </div>
        </div>
      </${tagTag}>
    `;
  }

  // ---------- Home View (Bento + Editorial Hub) ----------
  function renderHome() {
    setActiveNav("home");
    document.title = `${config.title} — 블로그 & 실험실`;
    progressEl.style.width = "0";

    const liveLabsCount = labs.filter((l) => l.status !== "idea").length;
    const featuredLabs = labs.slice(0, 2);
    const recentPosts = posts.slice(0, 4);

    appEl.innerHTML = `
      <section class="bento-hero">
        <div class="bento-card hero-main">
          <div>
            <span class="status-pill">
              <span class="status-dot" aria-hidden="true"></span>
              ${escapeHtml(config.badge || "Blog & Lab · 실험 중")}
            </span>
            <h1 style="margin-top: 14px;">${escapeHtml(config.headline)}</h1>
            <p>${escapeHtml(config.description)}</p>
          </div>
          <div class="hero-actions">
            <a href="#/labs" class="btn btn-primary">실험실 둘러보기 →</a>
            <a href="#/posts" class="btn btn-secondary">글 목록 보기</a>
          </div>
        </div>

        <div class="hero-side">
          <div class="stats-grid">
            <a href="#/posts" class="stat-tile">
              <span class="stat-label">작성한 글</span>
              <div>
                <div class="stat-value">${posts.length}</div>
                <div class="stat-hint">Markdown 로그</div>
              </div>
            </a>
            <a href="#/labs" class="stat-tile">
              <span class="stat-label">실험 프로젝트</span>
              <div>
                <div class="stat-value">${liveLabsCount}</div>
                <div class="stat-hint">독립 실행 가능</div>
              </div>
            </a>
          </div>

          <div class="quick-note-card">
            <div class="quick-note-title">Architecture</div>
            <p class="quick-note-text">${escapeHtml(
              config.quickNote ||
                "글과 디자인, 실험실 프로젝트가 분리되어 있어 언제든 디자인을 바꾸거나 새 프로젝트를 독립 폴더로 추가할 수 있습니다."
            )}</p>
          </div>
        </div>
      </section>

      <section class="section-block">
        <div class="section-header">
          <div>
            <h2 class="section-title">실험실 · Featured Labs</h2>
            <p class="section-subtitle">사이트 안에서 바로 실행해 볼 수 있는 작은 웹 프로젝트들</p>
          </div>
          <a href="#/labs" class="section-link">전체 실험실 (${labs.length}) →</a>
        </div>
        <div class="labs-grid">
          ${featuredLabs.map(renderLabCard).join("")}
        </div>
      </section>

      <section class="section-block">
        <div class="section-header">
          <div>
            <h2 class="section-title">최근 글 · Writing</h2>
            <p class="section-subtitle">생각, 기록, 실험 과정을 정리한 포스트</p>
          </div>
          <a href="#/posts" class="section-link">전체 글 (${posts.length}) →</a>
        </div>
        <div class="editorial-list">
          ${recentPosts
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

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ---------- Posts View ----------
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
    `;

    renderPostCards();

    const searchInput = document.getElementById("search-input");
    searchInput.addEventListener("input", (e) => {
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

  // ---------- Labs View ----------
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
      <header class="page-header">
        <h1>실험실 · Lab</h1>
        <p>작은 웹 도구, 디자인 테스트, 인터랙티브 프로젝트를 자유롭게 올려두고 시험하는 공간입니다.</p>
      </header>

      <div class="tag-bar" id="lab-filter-bar" style="margin-bottom: 22px;">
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
        <a href="#/post/welcome-to-my-blog" class="btn btn-secondary">가이드 보기</a>
      </aside>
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

  // ---------- Post Detail View ----------
  function renderPost(slug) {
    setActiveNav("posts");
    const index = posts.findIndex((p) => p.slug === slug);
    if (index === -1) {
      appEl.innerHTML = `
        <div class="empty-state">
          <h2>글을 찾을 수 없습니다</h2>
          <p>요청한 주소의 글이 삭제되었거나 존재하지 않습니다.</p>
          <p><a href="#/posts" class="back-link">← 글 목록으로 돌아가기</a></p>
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
          setTimeout(() => {
            btn.textContent = "복사";
          }, 1500);
        } catch {
          btn.textContent = "복사 실패";
        }
      });
    });

    window.scrollTo({ top: 0, behavior: "instant" });
    updateReadingProgress();
  }

  // ---------- About View ----------
  function renderAbout() {
    setActiveNav("about");
    document.title = `소개 — ${config.title}`;
    progressEl.style.width = "0";

    appEl.innerHTML = `
      <section class="about-card">
        <h1>소개</h1>
        <div class="prose">
          ${renderMarkdown(config.aboutMarkdown)}
        </div>
      </section>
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
  initChrome();
  router();
})();
