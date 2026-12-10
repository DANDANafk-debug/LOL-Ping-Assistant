import { describe, expect, it } from 'vitest';
import {
  AI_BASE_URL_MAX, AI_MODEL_MAX, AI_PRESETS, AI_PROMPT_MAX, AI_PROMPT_SIGNAL_IDS, AI_SIGNAL_ORDER,
  applyAiPreset, DEFAULT_AI_ASSISTANT, defaultAiPrompt, effectiveAiPrompt, hasCustomAiPrompt,
  normalizeAiAssistant, normalizeAiTrigger, resetAiPrompt, setAiPrompt,
} from '../../src/shared/aiAssistant';
import { aiKeyClashes, DEFAULT_SETTINGS, mergeSettings, normalizeSettings } from '../../src/shared/settings';

describe('aiAssistant', () => {
  it('lists the 8 signals in PRD order and the 7 promptable signals without omw', () => {
    expect(AI_SIGNAL_ORDER).toEqual([
      'danger', 'push', 'omw', 'assist', 'needvision', 'allin', 'missing', 'enemyvision',
    ]);
    expect(AI_PROMPT_SIGNAL_IDS).toEqual([
      'danger', 'push', 'assist', 'needvision', 'allin', 'missing', 'enemyvision',
    ]);
    expect(AI_PROMPT_SIGNAL_IDS).not.toContain('omw');
  });

  it('provides distinct, scenario-specific default prompts in both languages', () => {
    for (const lang of ['zh-CN', 'en'] as const) {
      const seen = new Set<string>();
      for (const id of AI_PROMPT_SIGNAL_IDS) {
        const prompt = defaultAiPrompt(id, lang);
        expect(prompt.trim(), `${lang} ${id}`).not.toBe('');
        seen.add(prompt);
      }
      expect(seen.size).toBe(AI_PROMPT_SIGNAL_IDS.length);
    }
    const dangerZh = defaultAiPrompt('danger', 'zh-CN');
    expect(dangerZh).toContain('坑在哪');
    expect(dangerZh).toContain('常见误区');
    expect(dangerZh).toContain('正确做法');
  });

  it('normalizes untrusted inputs, drops omw or blank prompts, and clamps field lengths', () => {
    expect(normalizeAiAssistant(null)).toEqual(DEFAULT_AI_ASSISTANT);
    expect(normalizeAiAssistant({
      trigger: 'shift',
      preset: 'unknown',
      baseUrl: `  https://example.com/${'a'.repeat(AI_BASE_URL_MAX)}  `,
      model: `  ${'m'.repeat(AI_MODEL_MAX + 20)}  `,
      supportsVision: true,
      recognitionMode: 'vision',
      prompts: {
        danger: 'custom danger',
        omw: 'should be dropped',
        push: '   ',
        missing: 'p'.repeat(AI_PROMPT_MAX + 50),
        unknown: 'dropped',
      },
    })).toEqual({
      trigger: 'shift',
      preset: 'openai',
      baseUrl: `https://example.com/${'a'.repeat(AI_BASE_URL_MAX - 'https://example.com/'.length)}`,
      model: 'm'.repeat(AI_MODEL_MAX),
      supportsVision: true,
      recognitionMode: 'vision',
      prompts: {
        danger: 'custom danger',
        missing: 'p'.repeat(AI_PROMPT_MAX),
      },
    });
  });

  it('normalizes AI key triggers with win default and rejects clashes against ping, emote, and toggle keys', () => {
    expect(DEFAULT_AI_ASSISTANT.trigger).toBe('win');
    expect(normalizeAiTrigger('capslock', 'win')).toBe('capslock');
    expect(normalizeAiTrigger('capslock', 'mac')).toBe('win');
    expect(normalizeAiTrigger({ vk: 0x47 }, 'win')).toEqual({ vk: 0x47 });
    expect(normalizeAiTrigger({ vk: 999 }, 'win')).toBe('win');

    expect(aiKeyClashes(DEFAULT_SETTINGS, { aiAssistant: { ...DEFAULT_AI_ASSISTANT, trigger: 'alt' } })).toBe(true);
    expect(aiKeyClashes(DEFAULT_SETTINGS, { aiAssistant: { ...DEFAULT_AI_ASSISTANT, trigger: 'ctrl' } })).toBe(true);
    expect(aiKeyClashes(DEFAULT_SETTINGS, { aiAssistant: { ...DEFAULT_AI_ASSISTANT, trigger: { vk: 0x50 } } })).toBe(true);
    expect(aiKeyClashes(DEFAULT_SETTINGS, { trigger: 'win' })).toBe(true);
    expect(aiKeyClashes(DEFAULT_SETTINGS, { aiAssistant: { ...DEFAULT_AI_ASSISTANT, trigger: 'shift' } })).toBe(false);

    const movedOffPing = normalizeSettings({ trigger: 'win' });
    expect(movedOffPing.aiAssistant.trigger).toBe('shift');
  });

  it('applies presets without ever auto-toggling supportsVision', () => {
    const deepseek = applyAiPreset({ ...DEFAULT_AI_ASSISTANT, supportsVision: false }, 'deepseek');
    expect(deepseek.preset).toBe('deepseek');
    expect(deepseek.baseUrl).toBe(AI_PRESETS.find((p) => p.id === 'deepseek')!.baseUrl);
    expect(deepseek.model).toBe('deepseek-chat');
    expect(deepseek.supportsVision).toBe(false);

    // Switching back to a preset with a vision-capable model name must still preserve manual supportsVision=false,
    // and switching with supportsVision=true preserves true.
    const backToOpenai = applyAiPreset(deepseek, 'openai');
    expect(backToOpenai.model).toBe('gpt-4o-mini');
    expect(backToOpenai.supportsVision).toBe(false);

    const customModel = applyAiPreset(
      { ...DEFAULT_AI_ASSISTANT, model: 'my-custom-model', supportsVision: true },
      'moonshot',
    );
    expect(customModel.baseUrl).toBe('https://api.moonshot.cn/v1');
    expect(customModel.model).toBe('my-custom-model');
    expect(customModel.supportsVision).toBe(true);

    const customPreset = applyAiPreset(customModel, 'custom');
    expect(customPreset.preset).toBe('custom');
    expect(customPreset.baseUrl).toBe('https://api.moonshot.cn/v1');
    expect(customPreset.supportsVision).toBe(true);
  });

  it('supports editing and resetting prompt templates per signal', () => {
    const edited = setAiPrompt(DEFAULT_AI_ASSISTANT, 'danger', 'My custom pitfall prompt', 'zh-CN');
    expect(hasCustomAiPrompt(edited, 'danger')).toBe(true);
    expect(effectiveAiPrompt(edited, 'danger', 'zh-CN')).toBe('My custom pitfall prompt');

    // Saving the exact default text clears the override.
    const sameAsDefault = setAiPrompt(edited, 'danger', defaultAiPrompt('danger', 'zh-CN'), 'zh-CN');
    expect(hasCustomAiPrompt(sameAsDefault, 'danger')).toBe(false);

    const reset = resetAiPrompt(edited, 'danger');
    expect(hasCustomAiPrompt(reset, 'danger')).toBe(false);
    expect(effectiveAiPrompt(reset, 'danger', 'zh-CN')).toBe(defaultAiPrompt('danger', 'zh-CN'));
  });

  it('keeps old settings files working and preserves aiAssistant across mergeSettings', () => {
    const { aiAssistant: _omitted, ...legacy } = DEFAULT_SETTINGS;
    const loaded = normalizeSettings(legacy);
    expect(loaded.aiAssistant).toEqual(DEFAULT_AI_ASSISTANT);

    const updated = mergeSettings(loaded, {
      aiAssistant: {
        ...loaded.aiAssistant,
        preset: 'ollama',
        baseUrl: 'http://localhost:11434/v1',
        model: 'qwen2.5:7b',
        supportsVision: true,
        recognitionMode: 'vision',
        prompts: { missing: 'Simple explanation please' },
      },
    });
    expect(updated.aiAssistant.preset).toBe('ollama');
    expect(updated.aiAssistant.supportsVision).toBe(true);
    expect(updated.aiAssistant.recognitionMode).toBe('vision');
    expect(updated.aiAssistant.prompts.missing).toBe('Simple explanation please');
  });
});
