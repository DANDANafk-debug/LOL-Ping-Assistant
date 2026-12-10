import type { Lang } from './i18n';
import type { Platform } from './platform';
import type { NamedTrigger, TriggerKey } from './settings';

export type AiSignalId = 'danger' | 'push' | 'omw' | 'assist' | 'needvision' | 'allin' | 'missing' | 'enemyvision';
export type AiPromptSignalId = Exclude<AiSignalId, 'omw'>;

/** The 8 AI signals in the exact order shown in Settings -> AI Assistant. */
export const AI_SIGNAL_ORDER: readonly AiSignalId[] = [
  'danger', 'push', 'omw', 'assist', 'needvision', 'allin', 'missing', 'enemyvision',
];

/** The 7 signals that call the AI model with an editable prompt template (`omw` is silent bookmarking). */
export const AI_PROMPT_SIGNAL_IDS: readonly AiPromptSignalId[] = [
  'danger', 'push', 'assist', 'needvision', 'allin', 'missing', 'enemyvision',
];

export type AiPresetId =
  | 'openai'
  | 'deepseek'
  | 'openrouter'
  | 'moonshot'
  | 'siliconflow'
  | 'dashscope'
  | 'zhipu'
  | 'ollama'
  | 'custom';

export interface AiPreset {
  id: AiPresetId;
  baseUrl: string;
  defaultModel: string;
}

export const AI_PRESETS: readonly AiPreset[] = [
  { id: 'openai', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini' },
  { id: 'deepseek', baseUrl: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-chat' },
  { id: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openai/gpt-4o-mini' },
  { id: 'moonshot', baseUrl: 'https://api.moonshot.cn/v1', defaultModel: 'moonshot-v1-8k' },
  { id: 'siliconflow', baseUrl: 'https://api.siliconflow.cn/v1', defaultModel: 'Qwen/Qwen2.5-7B-Instruct' },
  { id: 'dashscope', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', defaultModel: 'qwen-plus' },
  { id: 'zhipu', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', defaultModel: 'glm-4-flash' },
  { id: 'ollama', baseUrl: 'http://localhost:11434/v1', defaultModel: 'qwen2.5:7b' },
  { id: 'custom', baseUrl: '', defaultModel: '' },
];

export type RecognitionMode = 'ocr' | 'vision';

export const AI_BASE_URL_MAX = 2048;
export const AI_MODEL_MAX = 200;
export const AI_PROMPT_MAX = 4000;

export interface AiAssistantSettings {
  trigger: TriggerKey;
  preset: AiPresetId;
  baseUrl: string;
  model: string;
  /** Manual switch controlled by the user; never inferred from the model name. */
  supportsVision: boolean;
  recognitionMode: RecognitionMode;
  prompts: Partial<Record<AiPromptSignalId, string>>;
}

export const DEFAULT_AI_ASSISTANT: AiAssistantSettings = {
  trigger: 'win',
  preset: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  supportsVision: false,
  recognitionMode: 'vision',
  prompts: {},
};

const DEFAULT_PROMPTS: Record<Lang, Record<AiPromptSignalId, string>> = {
  'zh-CN': {
    danger: [
      '请分析用户框选的内容，找出其中的风险、隐患、容易踩坑的细节或逻辑漏洞。',
      '严格按以下固定三段格式输出（不要遗漏或改写标题）：',
      '## 坑在哪',
      '## 常见误区',
      '## 正确做法',
    ].join('\n'),
    push: [
      '请基于用户框选的当前内容，给出清晰、具体、立刻可以执行的下一步行动方案。',
      '请使用编号列表（1. 2. 3. ...）分条输出，每一步尽量明确操作对象与预期结果。',
    ].join('\n'),
    assist: [
      '请自动识别用户框选内容的语言并进行中英互译（中文译为地道英文，英文译为地道简体中文；混合内容请结合语境准确翻译）。',
      '直接输出最终译文，保留原有段落结构与关键专业术语，不要添加多余寒暄。',
    ].join('\n'),
    needvision: [
      '请为用户框选的内容补充必要的前置知识、上下文背景和相关核心概念。',
      '解释清楚它所处的知识脉络以及理解它前需要知道的关键前提，条理清晰。',
    ].join('\n'),
    allin: [
      '请对用户框选的内容做更深入的技术/原理拆解：展开核心机制、底层原理、关键实现细节，并给出具体例子帮助吃透。',
    ].join('\n'),
    missing: [
      '请用通俗易懂的语言讲清楚这段内容或概念是什么意思，抓住核心要点；如有需要，请举一个简短直观的例子。',
    ].join('\n'),
    enemyvision: [
      '请以严格审稿人的视角对用户框选的内容“唱反调”、挑毛病、质疑前提或指出不足。',
      '请按审稿意见格式输出（包含：总体评价、主要问题与漏洞、具体改进建议）。',
    ].join('\n'),
  },
  en: {
    danger: [
      'Inspect the selected content for pitfalls, hidden risks, edge cases, or logical flaws.',
      'Strictly follow these three fixed headings:',
      '## Where the pitfall is',
      '## Common misconceptions',
      '## Right approach',
    ].join('\n'),
    push: [
      'Based on the selected content, give concrete, actionable next steps the user can execute right away.',
      'Output as a numbered list (1. 2. 3. ...) with clear actions and expected outcomes.',
    ].join('\n'),
    assist: [
      'Detect whether the selected content is English or Chinese and translate between them (English to Simplified Chinese, or Chinese to natural English).',
      'Output only the clean translation, preserving paragraph structure and domain terminology without extra chatter.',
    ].join('\n'),
    needvision: [
      'Provide the prerequisite knowledge, surrounding context, and related concepts needed to understand the selected content.',
      'Explain where it fits and what background assumptions matter.',
    ].join('\n'),
    allin: [
      'Go deeper into the selected content: unpack the underlying principles, key mechanisms, implementation details, and concrete examples.',
    ].join('\n'),
    missing: [
      'Explain what the selected passage or concept means in plain, accessible language, with a brief example if helpful.',
    ].join('\n'),
    enemyvision: [
      'Play devil’s advocate from a strict reviewer’s perspective: challenge assumptions, spot weaknesses, and critique the selected content.',
      'Format the response as peer-review feedback (Overall assessment, Major issues, Actionable suggestions).',
    ].join('\n'),
  },
};

export function defaultAiPrompt(id: AiPromptSignalId, lang: Lang): string {
  return DEFAULT_PROMPTS[lang][id];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const PRESET_IDS = new Set<string>(AI_PRESETS.map((p) => p.id));
const PROMPT_IDS = new Set<string>(AI_PROMPT_SIGNAL_IDS);
const PRESET_DEFAULT_MODELS = new Set<string>(AI_PRESETS.map((p) => p.defaultModel).filter(Boolean));
const AI_NAMED_TRIGGERS = new Set<string>(['alt', 'ctrl', 'shift', 'win', 'capslock', 'mouse4', 'mouse5']);
const CAPS_LOCK_VK = 0x14;

/** Normalizes the AI Assistant trigger key (default `'win'`). */
export function normalizeAiTrigger(raw: unknown, platform: Platform = 'win'): TriggerKey {
  if (platform !== 'win' && (raw === 'capslock' || (isObj(raw) && raw.vk === CAPS_LOCK_VK))) {
    return DEFAULT_AI_ASSISTANT.trigger;
  }
  if (typeof raw === 'string' && AI_NAMED_TRIGGERS.has(raw)) return raw as NamedTrigger;
  if (isObj(raw) && Number.isInteger(raw.vk) && (raw.vk as number) >= 1 && (raw.vk as number) <= 254) {
    return { vk: raw.vk as number };
  }
  return DEFAULT_AI_ASSISTANT.trigger;
}

/** Turns untrusted data (saved settings JSON or IPC patch) into valid AI assistant settings. */
export function normalizeAiAssistant(raw: unknown, platform: Platform = 'win'): AiAssistantSettings {
  const r = isObj(raw) ? raw : {};
  const trigger = normalizeAiTrigger(r.trigger, platform);
  const preset: AiPresetId = typeof r.preset === 'string' && PRESET_IDS.has(r.preset)
    ? (r.preset as AiPresetId)
    : DEFAULT_AI_ASSISTANT.preset;
  const presetEntry = AI_PRESETS.find((p) => p.id === preset);
  const baseUrl = typeof r.baseUrl === 'string'
    ? r.baseUrl.trim().slice(0, AI_BASE_URL_MAX)
    : (presetEntry?.baseUrl || DEFAULT_AI_ASSISTANT.baseUrl);
  const model = typeof r.model === 'string'
    ? r.model.trim().slice(0, AI_MODEL_MAX)
    : (presetEntry?.defaultModel || DEFAULT_AI_ASSISTANT.model);
  const supportsVision = typeof r.supportsVision === 'boolean' ? r.supportsVision : DEFAULT_AI_ASSISTANT.supportsVision;
  const recognitionMode: RecognitionMode = r.recognitionMode === 'ocr'
    ? 'ocr'
    : DEFAULT_AI_ASSISTANT.recognitionMode;

  const prompts: Partial<Record<AiPromptSignalId, string>> = {};
  if (isObj(r.prompts)) {
    for (const [key, value] of Object.entries(r.prompts)) {
      if (!PROMPT_IDS.has(key) || typeof value !== 'string') continue;
      const clipped = value.slice(0, AI_PROMPT_MAX);
      if (clipped.trim() !== '') prompts[key as AiPromptSignalId] = clipped;
    }
  }

  return { trigger, preset, baseUrl, model, supportsVision, recognitionMode, prompts };
}

/**
 * Applies a provider preset: prefills the OpenAI-compatible base URL and (when blank or still a preset default) model.
 * Never alters `supportsVision`, which is strictly a manual user toggle.
 */
export function applyAiPreset(current: AiAssistantSettings, presetId: AiPresetId): AiAssistantSettings {
  const entry = AI_PRESETS.find((p) => p.id === presetId);
  if (!entry) return current;
  if (presetId === 'custom') return { ...current, preset: 'custom' };
  const modelTrimmed = current.model.trim();
  const nextModel = modelTrimmed === '' || PRESET_DEFAULT_MODELS.has(modelTrimmed)
    ? entry.defaultModel
    : current.model;
  return {
    ...current,
    preset: presetId,
    baseUrl: entry.baseUrl,
    model: nextModel,
  };
}

export function hasCustomAiPrompt(s: AiAssistantSettings, id: AiPromptSignalId): boolean {
  const custom = s.prompts[id];
  return typeof custom === 'string' && custom.trim() !== '';
}

export function effectiveAiPrompt(s: AiAssistantSettings, id: AiPromptSignalId, lang: Lang): string {
  const custom = s.prompts[id];
  return typeof custom === 'string' && custom.trim() !== '' ? custom : defaultAiPrompt(id, lang);
}

export function setAiPrompt(
  s: AiAssistantSettings, id: AiPromptSignalId, text: string, lang: Lang,
): AiAssistantSettings {
  const next = { ...s.prompts };
  const clipped = text.slice(0, AI_PROMPT_MAX);
  if (clipped.trim() === '' || clipped.trim() === defaultAiPrompt(id, lang).trim()) {
    delete next[id];
  } else {
    next[id] = clipped;
  }
  return { ...s, prompts: next };
}

export function resetAiPrompt(s: AiAssistantSettings, id: AiPromptSignalId): AiAssistantSettings {
  if (!(id in s.prompts)) return s;
  const next = { ...s.prompts };
  delete next[id];
  return { ...s, prompts: next };
}
