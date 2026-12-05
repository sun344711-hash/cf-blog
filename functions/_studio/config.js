/**
 * comic-studio 설정 로더 & YAML 파서 (무의존성, Cloudflare Workers & Node 호환)
 * - 모델명·후보 수·예산·출력 규격은 코드 로직에 하드코딩하지 않고 YAML 설정에서 읽습니다.
 * - 운영 환경에서 R2의 `config/comic-studio.config.yaml`이 있으면 우선 적용합니다.
 */

export const DEFAULT_CONFIG_YAML = `
studio:
  default_provider: "mock"
  default_series: "demo"
  default_episode: 1

models:
  image_primary: "gemini-nano-banana-2.1"
  image_high_quality: "gemini-3-pro-image"
  vision_review: "gemini-4-hydrogen"
  max_reference_images: 14

generation:
  candidates_per_panel: 3
  max_concurrency: 2
  max_auto_retries: 1
  default_style: "깔끔한 선화, 셀 채색, 전체 이용가"
  forbid_text_in_image: true

budget:
  monthly_limit_usd: 20.0
  warn_threshold_ratio: 0.8
  cost_gemini_nano_banana_2_1: 0.0336
  cost_gemini_3_pro_image: 0.134

export:
  webtoon_width_px: 800
  webtoon_max_slice_height_px: 12800
  page_width_px: 1600
  page_height_px: 2260
  page_dpi: 300
  primary_font: "Pretendard (SIL OFL 1.1)"
`.trim();

function stripInlineComment(raw) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === "#" && !inSingle && !inDouble) {
      return raw.slice(0, i).trim();
    }
  }
  return raw.trim();
}

function parseScalar(valueStr) {
  const s = stripInlineComment(valueStr);
  if (s === "") return "";
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  if (s === "true") return true;
  if (s === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

/**
 * 2단계 깊이 YAML(section -> key: value)을 파싱합니다.
 */
export function parseSimpleYaml(yamlText) {
  const result = {};
  let currentSection = null;
  const lines = String(yamlText || "").replace(/\r\n/g, "\n").split("\n");

  for (const rawLine of lines) {
    if (!rawLine.trim() || rawLine.trim().startsWith("#")) continue;

    const indent = rawLine.match(/^(\s*)/)[1].length;
    const trimmed = rawLine.trim();
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) continue;

    const key = trimmed.slice(0, colonIdx).trim();
    const rest = stripInlineComment(trimmed.slice(colonIdx + 1));

    if (indent === 0) {
      if (rest === "") {
        result[key] = {};
        currentSection = key;
      } else {
        result[key] = parseScalar(rest);
        currentSection = null;
      }
    } else if (currentSection) {
      result[currentSection][key] = parseScalar(rest);
    }
  }
  return result;
}

export function validateConfig(cfg) {
  const requiredSections = ["studio", "models", "generation", "budget", "export"];
  for (const sec of requiredSections) {
    if (!cfg || typeof cfg[sec] !== "object") {
      throw new Error(`Invalid comic-studio config: missing section "${sec}"`);
    }
  }
  const allowedProviders = new Set(["mock", "gemini", "openai"]);
  if (!allowedProviders.has(cfg.studio.default_provider)) {
    throw new Error(`Unsupported default_provider: ${cfg.studio.default_provider}`);
  }
  if (typeof cfg.models.max_reference_images !== "number" || cfg.models.max_reference_images < 1) {
    throw new Error("models.max_reference_images must be a positive number");
  }
  if (typeof cfg.budget.monthly_limit_usd !== "number" || cfg.budget.monthly_limit_usd <= 0) {
    throw new Error("budget.monthly_limit_usd must be positive");
  }
  return cfg;
}

export function getEstimatedCostPerImage(config, modelName) {
  if (!modelName || modelName.startsWith("mock")) return 0;
  const key = "cost_" + modelName.replace(/[^a-zA-Z0-9]+/g, "_");
  const val = config?.budget?.[key];
  return typeof val === "number" ? val : 0.05;
}

export async function loadConfig(storage) {
  let yamlText = DEFAULT_CONFIG_YAML;
  let source = "default";

  if (storage) {
    const customYaml = await storage.getText("config/comic-studio.config.yaml");
    if (customYaml) {
      yamlText = customYaml;
      source = "r2";
    }
  }

  const parsed = validateConfig(parseSimpleYaml(yamlText));
  return { config: parsed, source, rawYaml: yamlText };
}
