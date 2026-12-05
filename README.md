# My Log — GitHub + Cloudflare 정적 블로그

별도의 프레임워크 설치나 빌드 과정 없이 바로 실행하고, **GitHub + Cloudflare Pages**로 무료 배포할 수 있는 미니멀 정적 블로그 템플릿입니다.

## 폴더 구조

```text
cf-blog/
├── index.html        # 메인 페이지 구조
├── styles.css        # 라이트/다크 모드 및 반응형 스타일
├── app.js            # 마크다운 렌더러, 검색, 태그 필터, 라우터
├── posts/
│   └── posts.js      # 블로그 설정(SITE_CONFIG) 및 글 목록(BLOG_POSTS)
├── _headers          # Cloudflare Pages 보안 헤더 설정
├── wrangler.jsonc    # Cloudflare Workers Static Assets용 선택 설정
└── README.md
```

## 1. 내 PC에서 바로 미리보기

`index.html` 파일을 더블클릭해 브라우저(Chrome, Edge 등)로 열면 바로 확인할 수 있습니다.

## 2. 블로그 이름 변경 & 새 글 작성

`posts/posts.js` 파일 하나만 편집하면 됩니다.
- `SITE_CONFIG`: 블로그 제목, 아이콘 글자, 메인 소개 문구, 소개 페이지 내용 변경
- `BLOG_POSTS`: 새 글 객체 추가 (마크다운 문법 지원)

## 3. GitHub에 올리기

### 방법 A: 웹 브라우저에서 바로 업로드 (Git 설치 불필요)
1. [GitHub](https://github.com)에서 새 저장소(예: `my-blog`)를 생성합니다.
2. 저장소 화면의 **uploading an existing file** 링크를 클릭합니다.
3. `cf-blog` 폴더 안의 파일들과 `posts` 폴더를 끌어다 놓고 **Commit changes**를 누릅니다.

### 방법 B: Git 설치 후 터미널로 푸시
```powershell
winget install Git.Git
```
설치 후 새 터미널에서:
```powershell
git init
git add .
git commit -m "Initial blog setup"
git branch -M main
git remote add origin https://github.com/<내-아이디>/<저장소-이름>.git
git push -u origin main
```

## 4. Cloudflare Pages에 무료 배포하기 (도메인 불필요)

1. [Cloudflare 대시보드](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
2. GitHub 저장소 선택
3. 빌드 설정:
   - **Framework preset**: `None`
   - **Build command**: 비워둠
   - **Build output directory**: `/` (또는 비워둠)
4. **Save and Deploy** 클릭 → `https://<프로젝트명>.pages.dev` 무료 주소로 자동 배포됩니다.
