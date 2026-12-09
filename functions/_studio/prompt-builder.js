/**
 * 2단계 컷 프롬프트 조립 단일 모듈 (prompt-builder.js)
 * - 기획안 5페이지 규칙:
 *   프롬프트 = 작품 화풍 + 컷 구도(shot, angle) + 장면 + 캐릭터별 외형·의상·표정·행동
 *   + (2인 이상일 때 좌/우 위치 명시) + 대사 분량 기반 상단 여백 지시 + 이미지 내 글자 금지
 */

const SHOT_LABELS = {
  wide: "와이드 샷 (인물과 주변 배경이 넉넉히 보이는 풀 구도)",
  medium: "미디엄 샷 (허리~무릎 위 상반신 중심 구도)",
  close: "클로즈업 샷 (얼굴과 어깨 표정 중심 구도)",
  "extreme-close": "익스트림 클로즈업 (눈빛·안경·손 등 디테일 강조)"
};

const ANGLE_LABELS = {
  eye: "아이 레벨 (자연스러운 눈높이 시선)",
  high: "하이 앵글 (살짝 위에서 내려다보는 구도)",
  low: "로우 앵글 (살짝 아래에서 올려다보는 당당한 구도)"
};

/**
 * 대사 글자 수에 따라 말풍선 자리를 비워두는 구도 지시를 반환합니다.
 */
export function buildBubbleHeadroomHint(dialogue = []) {
  const list = Array.isArray(dialogue) ? dialogue : [];
  const totalChars = list.reduce((acc, d) => acc + String(d?.text || "").trim().length, 0);
  if (totalChars === 0) {
    return "구도 여백: 시선이 편안하도록 상단에 약 15%의 여유 공간을 둔다.";
  }
  if (totalChars <= 25) {
    return "말풍선 여백: 짧은 대사/생각 말풍선 자리를 위해 이미지 상단 25% 영역을 깨끗하고 단순한 배경으로 비워둔다.";
  }
  return "말풍선 여백: 대사·생각 말풍선 분량이 있으므로 이미지 상단 35% 영역을 인물이 가리지 않게 넉넉히 비워둔다.";
}

/**
 * 단일 컷 프롬프트를 표준 규칙에 따라 조립합니다.
 */
export function buildPanelPrompt({ config, panel, characterEntries = [] }) {
  const style =
    String(panel?.style || config?.generation?.default_style || "깔끔한 선화, 셀 채색, 전체 이용가").trim();
  const shotKey = panel?.shot || "medium";
  const angleKey = panel?.angle || "eye";
  const shotDesc = SHOT_LABELS[shotKey] || shotKey;
  const angleDesc = ANGLE_LABELS[angleKey] || angleKey;
  const scene = String(panel?.scene || "").trim();

  const sections = [];
  sections.push(`[작품 화풍] ${style}`);
  sections.push(`[컷 구도] ${shotDesc} / ${angleDesc}`);
  if (scene) {
    sections.push(`[장면·배경] ${scene}`);
  }

  const validEntries = characterEntries.filter((e) => e && e.character);
  if (validEntries.length > 0) {
    const isMulti = validEntries.length >= 2;
    const defaultPositions = ["왼쪽", "오른쪽", "가운데"];
    const charLines = validEntries.map((entry, idx) => {
      const ch = entry.character;
      const outfitKey = entry.outfit || Object.keys(ch.outfits || {})[0] || "default";
      const outfitDesc = ch.outfits?.[outfitKey] || entry.outfit || "";
      const posPrefix = isMulti
        ? `${entry.position || defaultPositions[idx] || `인물 ${idx + 1}`}은(는) `
        : "";
      const parts = [
        `${posPrefix}${ch.name}(${ch.id})`,
        `고정 외형: ${ch.look}`,
        outfitDesc ? `의상(${outfitKey}): ${outfitDesc}` : "",
        entry.expression ? `표정: ${entry.expression}` : "",
        entry.action ? `행동: ${entry.action}` : ""
      ].filter(Boolean);
      return `- ${parts.join(" | ")}`;
    });
    sections.push(
      `[등장 캐릭터 — 첨부된 참조 이미지의 동일 인물 유지]\n${charLines.join("\n")}`
    );
  }

  sections.push(`[여백 규칙] ${buildBubbleHeadroomHint(panel?.dialogue)}`);

  if (config?.generation?.forbid_text_in_image !== false) {
    sections.push(
      "[글자 금지] 이미지 안에 말풍선, 한글·영문 글자, 간판 텍스트, 워터마크를 절대 그리지 않는다."
    );
  }

  return sections.join("\n\n");
}
