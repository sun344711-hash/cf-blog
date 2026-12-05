// ============================================================
// 1. 블로그 기본 설정 (주제가 정해지면 여기만 바꾸면 바로 반영됩니다)
// ============================================================
window.SITE_CONFIG = {
  title: "My Log",
  mark: "M",
  badge: "Blog & Lab · Cloudflare Pages",
  headline: "생각을 기록하고, 작은 웹 프로젝트를 실험하는 공간",
  description:
    "아직 하나의 주제로 고정하지 않았습니다. 글도 쓰고, 떠오르는 아이디어는 실험실에 독립 프로젝트로 올려 자유롭게 테스트합니다.",
  quickNote:
    "글(posts/posts.js), 실험실(labs/), 디자인(styles.css)이 분리되어 있어 언제든 디자인을 갈아입히거나 새 프로젝트를 추가할 수 있습니다.",
  author: "My Log",
  aboutMarkdown: `
안녕하세요! **GitHub**와 **Cloudflare Pages** 기반으로 만든 개인 블로그 & 실험실입니다.

글만 쓰는 공간을 넘어, 다양한 웹 도구·디자인·미니 프로젝트를 사이트 안에서 직접 시험해 볼 수 있도록 확장성 있는 구조로 설계했습니다.

### 이 사이트의 구조
- **글 (Writing)**: \`posts/posts.js\`에 마크다운 글을 추가하면 자동으로 목록·검색·태그 필터에 반영됩니다.
- **실험실 (Lab)**: \`labs/<프로젝트명>/index.html\` 폴더를 만들고 \`labs/labs.js\`에 등록하면 기존 블로그와 충돌 없이 독립된 미니 앱을 배포할 수 있습니다.
- **유연한 디자인**: 데이터와 스타일(\`styles.css\`)이 분리되어 있어 나중에 주제가 정해지면 디자인만 얼마든지 바꿀 수 있습니다.

> 새로운 아이디어나 실험작이 생길 때마다 \`labs/\` 폴더에 하나씩 쌓아갈 예정입니다.
`,
  links: [
    { label: "GitHub", url: "https://github.com/sun344711-hash/cf-blog" },
    { label: "Cloudflare Pages", url: "https://pages.cloudflare.com" }
  ]
};

// ============================================================
// 2. 블로그 글 목록 (최신 글이 자동으로 맨 위에 표시됩니다)
// ============================================================
window.BLOG_POSTS = [
  {
    slug: "welcome-to-my-blog",
    title: "첫 번째 글: GitHub와 Cloudflare로 블로그 시작하기",
    date: "2026-12-05",
    category: "시작하기",
    tags: ["블로그", "시작", "가이드"],
    summary:
      "별도 도메인이나 복잡한 설치 없이 나만의 정적 블로그를 열고, 앞으로 주제를 채워나가는 방법을 정리했습니다.",
    content: `
## 반갑습니다!

나만의 첫 번째 블로그가 준비되었습니다. 지금은 어떤 주제로 운영할지 정해지지 않았더라도 괜찮아요. 일상 메모, 관심사 정리, 독서 기록, 개발 노트 등 **작은 글 하나**부터 시작하다 보면 자연스럽게 블로그의 색깔이 만들어집니다.

### 블로그 이름과 소개 바꾸기

프로젝트의 \`posts/posts.js\` 파일을 열고 맨 위의 \`SITE_CONFIG\` 항목을 수정하면 상단 로고, 메인 문구, 소개 페이지가 한 번에 바뀝니다.

\`\`\`js
window.SITE_CONFIG = {
  title: "내 블로그 이름",
  mark: "N",
  headline: "내가 쓰고 싶은 메인 한 줄 소개",
  description: "방문자에게 보여줄 간단한 설명"
};
\`\`\`

### 새 글 추가하는 방법

같은 \`posts/posts.js\` 파일의 \`BLOG_POSTS\` 배열에 아래 형식의 객체를 하나 추가하기만 하면 됩니다.

\`\`\`js
{
  slug: "my-second-post",
  title: "새 글 제목",
  date: "2026-12-06",
  category: "일상",
  tags: ["메모", "기록"],
  summary: "목록 화면에 표시될 짧은 요약",
  content: \`
## 본문 소제목

여기에 **마크다운**으로 자유롭게 글을 작성하세요.
\`
}
\`\`\`

> 팁: \`slug\`는 글의 주소(\`#/post/my-second-post\`)로 사용되므로 영문 소문자, 숫자, 하이픈(\`-\`) 조합을 추천합니다.
`
  },
  {
    slug: "cloudflare-pages-deploy",
    title: "도메인 없이 Cloudflare Pages에 무료로 배포하는 방법",
    date: "2026-12-04",
    category: "배포",
    tags: ["Cloudflare", "GitHub", "무료호스팅"],
    summary:
      "GitHub 저장소에 코드를 올리고 Cloudflare Pages와 연결해 무료 *.pages.dev 주소로 사이트를 여는 단계별 안내입니다.",
    content: `
## 도메인이 없어도 바로 공개할 수 있어요

Cloudflare Pages는 GitHub 저장소와 연결하면 **\`프로젝트이름.pages.dev\`** 형태의 무료 HTTPS 주소를 자동으로 발급해 줍니다. 나중에 원할 때만 개인 도메인을 연결해도 전혀 문제없습니다.

### 1단계: GitHub 저장소 만들기

1. [GitHub](https://github.com)에 로그인하고 **New repository**를 클릭합니다.
2. 저장소 이름(예: \`my-blog\`)을 입력하고 **Create repository**를 누릅니다.
3. 이 블로그 폴더 안의 파일들을 저장소에 업로드(또는 Git push)합니다.

### 2단계: Cloudflare Pages 연결하기

1. [Cloudflare 대시보드](https://dash.cloudflare.com)에 로그인합니다.
2. 왼쪽 메뉴에서 **Workers & Pages** → **Create** → **Pages** → **Connect to Git**을 선택합니다.
3. 방금 만든 GitHub 저장소를 선택합니다.
4. 빌드 설정은 아래처럼 비워두면 됩니다.

| 설정 항목 | 입력 값 |
| --- | --- |
| Framework preset | None |
| Build command | *(비워둠)* |
| Build output directory | \`/\` (또는 비워둠) |

5. **Save and Deploy**를 클릭하면 1분 이내에 사이트가 공개됩니다!

### 3단계: 글 쓰고 자동 배포하기

앞으로는 GitHub 저장소에서 \`posts/posts.js\`만 수정해서 커밋해도 Cloudflare Pages가 변경 사항을 감지해 **자동으로 사이트를 업데이트**합니다.
`
  },
  {
    slug: "markdown-guide",
    title: "마크다운 작성 가이드 & 스타일 미리보기",
    date: "2026-12-03",
    category: "가이드",
    tags: ["마크다운", "서식"],
    summary:
      "제목, 강조, 인용구, 목록, 표, 코드 블록 등 이 블로그에서 바로 사용할 수 있는 마크다운 문법을 한눈에 확인해 보세요.",
    content: `
## 텍스트 서식

일반 문장 안에서 **굵은 글씨**, *기울임*, ~~취소선~~, 그리고 \`인라인 코드\`를 자연스럽게 섞어 쓸 수 있습니다.

> 인용구는 중요한 문장이나 메모를 강조할 때 유용합니다.
> 여러 줄로 작성해도 깔끔하게 표시됩니다.

---

## 목록과 표

순서 없는 목록:
- 첫 번째 항목
- 두 번째 항목
- 세 번째 항목

순서 있는 목록:
1. 주제를 떠올린다
2. 마크다운으로 초안을 쓴다
3. GitHub에 커밋해 Cloudflare로 자동 배포한다

간단한 표도 지원합니다:

| 기능 | 지원 여부 | 비고 |
| --- | --- | --- |
| 다크 모드 | 지원 | 우측 상단 버튼으로 전환 |
| 검색 & 태그 | 지원 | 제목·본문·태그 즉시 필터링 |
| 코드 복사 | 지원 | 코드 블록 우측 상단 버튼 |

## 코드 블록

\`\`\`html
<article>
  <h1>Hello, Cloudflare Pages!</h1>
</article>
\`\`\`

필요한 기능(댓글, 방명록, RSS, 이미지 갤러리 등)은 주제가 정해진 뒤 얼마든지 추가할 수 있습니다.
`
  }
];
