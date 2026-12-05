# My Log — GitHub + Cloudflare 블로그 & 실험실

별도의 빌드 과정 없이 운영하고, 블로그 글과 다양한 실험 프로젝트를 함께 확장할 수 있는 **에디토리얼 + 벤토 그리드형 개인 허브**입니다.

- **라이브 사이트**: https://cf-blog-3tg.pages.dev/
- **GitHub 저장소**: https://github.com/sun344711-hash/cf-blog

## 폴더 구조

```text
cf-blog/
├── index.html              # 메인 셸 (홈 / 글 / 실험실 / 소개)
├── styles.css              # 라이트/다크 모드 디자인 시스템 (디자인 교체 시 여기만 수정)
├── app.js                  # 마크다운 렌더러, 검색, 필터, 라우터
├── posts/
│   └── posts.js            # 블로그 설정(SITE_CONFIG) 및 글 목록(BLOG_POSTS)
├── labs/
│   ├── labs.js             # 실험실 프로젝트 카드 목록(LAB_PROJECTS)
│   ├── theme-studio/       # 예시 프로젝트 1: 테마 컬러 실험실
│   └── focus-timer/        # 예시 프로젝트 2: 미니 집중 타이머
├── _headers                # Cloudflare Pages 보안 헤더
├── wrangler.jsonc          # Cloudflare Workers Static Assets 선택 설정
└── README.md
```

## 새 글 추가하기
`posts/posts.js`의 `BLOG_POSTS` 배열에 새 글 객체를 추가하고 `git push` 하면 자동 배포됩니다.

## 새 실험 프로젝트 추가하기
1. `labs/<프로젝트명>/index.html` 폴더 및 파일 생성
2. `labs/labs.js`의 `LAB_PROJECTS` 배열에 카드 정보 1개 추가
3. `git add . && git commit -m "Add lab project" && git push`
4. Cloudflare Pages가 자동 배포하여 `https://cf-blog-3tg.pages.dev/labs/<프로젝트명>/` 주소로 바로 열립니다.
