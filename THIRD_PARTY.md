# Third-Party Licenses & Assets (`THIRD_PARTY.md`)

상업 판매용 만화 제작 파이프라인(`comic-studio`)의 원칙에 따라, 외부 라이브러리와 폰트는 상업 이용이 허용된 라이선스(MIT, Apache-2.0, BSD, SIL OFL)만 사용하며 여기에 기록합니다.

## 1. Runtime Dependencies (Stage 1)
- **Cloudflare Pages Functions 백엔드 (`functions/`)**: 외부 npm 런타임 의존성 **없음 (0 packages)**. Web Standard API(`fetch`, `crypto.subtle`, `URL`, `Response`)만으로 구현.
- **자동화 테스트 (`tests/`)**: Node.js 표준 내장 모듈(`node:test`, `node:assert/strict`, `node:fs`)만 사용.

## 2. Web Fonts (Commercial-Friendly)
| 이름 | 용도 | 라이선스 | 출처 |
| :--- | :--- | :--- | :--- |
| **Pretendard Variable** | 본문·UI·말풍선 기본 한글 폰트 | **SIL Open Font License 1.1 (OFL)** | https://github.com/orioncactus/pretendard |
| **Space Grotesk** | 영문/숫자 보조 폰트 | **SIL Open Font License 1.1 (OFL)** | https://fonts.google.com/specimen/Space+Grotesk |
| **Syne** | 워드마크 디스플레이 폰트 | **SIL Open Font License 1.1 (OFL)** | https://fonts.google.com/specimen/Syne |

## 3. Cleanroom Notice
- 이 저장소의 만화 제작 파이프라인 코드는 기획안의 요구사항만으로 처음부터 새로 작성되었으며, 타 공개 만화 제작 저장소의 소스코드를 열람하거나 복사하지 않았습니다.
