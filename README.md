# My Log — GitHub + Cloudflare 블로그 & AI 만화 제작 스튜디오

별도의 빌드 과정 없이 운영하는 개인 블로그·실험실 허브이며, 서버 측 Google OAuth 인증 뒤에 개인 전용 AI 만화 제작 파이프라인(`comic-studio`)을 단계별로 내장하고 있습니다.

- **라이브 사이트**: https://cf-blog-3tg.pages.dev/
- **GitHub 저장소**: https://github.com/sun344711-hash/cf-blog

## Gemini API 공식 문서 확인 기록 (확인일: 2026-12-05)

기획안 원칙에 따라 모델명·참조 이미지 상한·가격을 공식 문서(`https://ai.google.dev`)로 확인했으며, 코드가 아닌 `functions/_studio/comic-studio.config.yaml`에서 읽습니다.

| 용도 | 공식 모델 ID | 참조 이미지 상한 | 유료 등급 참고 단가 (Standard) |
| :--- | :--- | :--- | :--- |
| 이미지 생성 (주력) | `gemini-nano-banana-2.1` | 최대 14장 | 1K 이미지 1장 약 \$0.0336 (Batch 50% 절감) |
| 이미지 생성 (고품질) | `gemini-3-pro-image` | 최대 14장 | 1K/2K 약 \$0.134, 4K 약 \$0.24 |
| 텍스트·비전 검수 | `gemini-4-hydrogen` / `gemini-3.8-flash` | 멀티모달 1M 컨텍스트 | 입력 \$1.50 / 출력 \$7.50 per 1M (`3.8-flash`: \$0.75 / \$3.75) |

> **유료 등급 약관 주의**: 미공개 원고와 프롬프트가 제품 개선·학습에 쓰이지 않도록 반드시 Google AI Studio에서 Cloud Billing을 연결한 **유료 등급(Paid Tier) API 키**만 사용합니다. (Google AI Pro/Ultra 구독자는 월간 API 크레딧 청구 연동 가능)

## 1단계(기반) 테스트 실행 (무과금)

```powershell
node --test tests/stage1.test.mjs
```

## Cloudflare Pages 환경변수 설정 (운영 배포)

Cloudflare Pages 프로젝트 → **Settings → Variables and Secrets**에 아래 시크릿을 등록합니다(Git 커밋 금지):

- `ADMIN_EMAIL`: 허용할 관리자 Google 이메일 (예: `sun344711@gmail.com`)
- `GOOGLE_CLIENT_ID`: Google Cloud Console OAuth 2.0 Web Client ID
- `GOOGLE_CLIENT_SECRET`: Google Cloud Console OAuth 2.0 Client Secret
- `SESSION_SECRET`: 32자 이상의 임의 랜덤 문자열 (세션 쿠키 서명용)
- `GEMINI_API_KEY`: Google AI Studio 유료 등급 API 키
- *(선택·영구 저장)* **Bindings → R2 Bucket**: 변수명 `STUDIO_BUCKET`에 R2 버킷 연결
