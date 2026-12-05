// ============================================================
// 실험실(Lab) 프로젝트 목록
// 새 프로젝트를 추가하려면:
// 1) labs/<프로젝트폴더>/index.html 생성
// 2) 아래 배열에 항목 1개 추가 → 홈 & 실험실 탭에 자동 반영!
// ============================================================
window.LAB_PROJECTS = [
  {
    id: "theme-studio",
    title: "테마 컬러 실험실",
    description:
      "포인트 색상·배경 톤·모서리 둥글기를 실시간으로 조합해 보고, WCAG 명암비 확인 및 CSS 변수 복사까지 할 수 있는 미니 도구입니다.",
    status: "live",
    tags: ["디자인", "CSS", "도구"],
    icon: "🎨",
    gradient: "linear-gradient(135deg, #dbeafe 0%, #ede9fe 55%, #fae8ff 100%)",
    url: "labs/theme-studio/index.html"
  },
  {
    id: "focus-timer",
    title: "미니 집중 타이머",
    description:
      "글쓰기나 작업할 때 바로 켜둘 수 있는 원형 진행 바 포모도로 타이머입니다. 브라우저 탭 제목에도 남은 시간이 표시됩니다.",
    status: "beta",
    tags: ["생산성", "타이머", "인터랙션"],
    icon: "⏱️",
    gradient: "linear-gradient(135deg, #d1fae5 0%, #cffafe 55%, #e0f2fe 100%)",
    url: "labs/focus-timer/index.html"
  },
  {
    id: "next-experiment",
    title: "다음 실험 프로젝트 (예정)",
    description:
      "떠오르는 아이디어(미니 게임, 계산기, API 테스트, 캔버스 아트 등)를 독립 폴더로 추가해 볼 자리입니다.",
    status: "idea",
    tags: ["아이디어", "확장예정"],
    icon: "🧪",
    gradient: "linear-gradient(135deg, #fef3c7 0%, #ffedd5 55%, #fce7f3 100%)",
    url: ""
  }
];
