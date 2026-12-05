(function () {
  "use strict";

  const config = window.SITE_CONFIG || {
    title: "My Log",
    mark: "M",
    badge: "GitHub + Cloudflare Pages",
    headline: "생각과 기록을 자유롭게 남기는 공간",
    description: "주제는 천천히 정해도 괜찮아요. 먼저 쓰고 싶은 이야기부터 차곡차곡 쌓아보세요.",
    author: "작성자",
    aboutMarkdown: "안녕하세요! GitHub와 Cloudflare 기반으로 만든 개인 블로그입니다.",
    links: []
  };

  const posts = (window.BLOG_POSTS || []).slice().sort((a, b) => {
    return new Date(b.date) - new Date(a.date);
  });

  const appEl = document.getElementById("app");
  const progressEl = document.getElementById("reading-progress");
  const themeToggleBtn = document.getElementById("theme-toggle");

  let activeTag = "전체";
  let searchQuery = "";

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
    if (/^(https?:\/\/|mailto:|#\/|\/)/i.test(trimmed)) {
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

    // Inline code placeholders so formatting inside code isn't touched
    const codeTokens = [];
    out = out.replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${code}</code>`);
      return `@@CODE_${idx}@@`;
    });

    // Images: ![alt](url)
    out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, url) => {
      return `<img src="${sanitizeUrl(url)}" alt="${alt}" loading="lazy" />`;
    });

    // Links: [text](url)
    out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
      const safe = sanitizeUrl(url);
      const isExternal = /^https?:\/\//i.test(url.trim());
      const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${safe}"${extra}>${label}</a>`;
    });

    // Bold, Italic, Strikethrough
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    out = out.replace(/(^|[^\*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");

    // Restore inline code
    out = out.replace(/@@CODE_(\d+)@@/g, (_, idx) => codeTokens[Number(idx)] || "");
    return out;
  }

  function renderMarkdown(md) {
    const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    const html = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Blank line
      if (/^\s*$/.test(line)) {
        i++;
        continue;
      }

      // Fenced code block
      const fenceMatch = line.match(/^```(\w*)\s*$/);
      if (fenceMatch) {
        const lang = fenceMatch[1] || "text";
        const codeLines = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i++;
        }
        i++; // skip closing fence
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

      // Headings
      const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const level = Math.min(4, Math.max(2, headingMatch[1].length));
        html.push(`<h${level}>${renderInline(headingMatch[2].trim())}</h${level}>`);
        i++;
        continue;
      }

      // Horizontal rule
      if (/^(\-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        html.push("<hr />");
        i++;
        continue;
      }

      // Blockquote
      if (/^>\s?/.test(line)) {
        const quoteLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^>\s?/, ""));
          i++;
        }
        html.push(`<blockquote><p>${quoteLines.map(renderInline).join("<br />")}</p></blockquote>`);
        continue;
      }

      // Table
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

      // Unordered list
      if (/^\s*[-*+]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*+]\s+/, ""));
          i++;
        }
        html.push(`<ul>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`);
        continue;
      }

      // Ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
          i++;
        }
        html.push(`<ol>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ol>`);
        continue;
      }

      // Paragraph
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

  // ---------- Views ----------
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

  function renderHome() {
    setActiveNav("home");
    document.title = `${config.title} — 블로그`;
    progressEl.style.width = "0";

    const tags = getAllTags();

    appEl.innerHTML = `
      <section class="hero">
        <span class="hero-badge">${escapeHtml(config.badge || "Static Blog")}</span>
        <h1>${escapeHtml(config.headline)}</h1>
        <p>${escapeHtml(config.description)}</p>
      </section>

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
  }

  function renderPost(slug) {
    setActiveNav("home");
    const index = posts.findIndex((p) => p.slug === slug);
    if (index === -1) {
      appEl.innerHTML = `
        <div class="empty-state">
          <h2>글을 찾을 수 없습니다</h2>
          <p>요청한 주소의 글이 삭제되었거나 존재하지 않습니다.</p>
          <p><a href="#/" class="back-link">← 글 목록으로 돌아가기</a></p>
        </div>
      `;
      return;
    }

    const post = posts[index];
    const newerPost = index > 0 ? posts[index - 1] : null;
    const olderPost = index < posts.length - 1 ? posts[index + 1] : null;

    document.title = `${post.title} — ${config.title}`;

    appEl.innerHTML = `
      <a href="#/" class="back-link">← 글 목록으로</a>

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
    `;

    // Bind code copy buttons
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
