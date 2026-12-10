import { describe, expect, it } from 'vitest';
import { SETTINGS_SECTIONS } from '../../src/renderer/settings/sections';
import { strings } from '../../src/shared/i18n';

describe('SETTINGS_SECTIONS', () => {
  it('keeps the 6 original pages plus AI Assistant above App and omits Room, Teammate, and Features', () => {
    expect(SETTINGS_SECTIONS.map((s) => s.id)).toEqual([
      'trigger', 'toggle', 'pings', 'wheel', 'emotes', 'ai-assistant', 'app',
    ]);
    expect(SETTINGS_SECTIONS.map((s) => s.id)).not.toContain('room');
    expect(SETTINGS_SECTIONS.map((s) => s.id)).not.toContain('teammate');
    expect(SETTINGS_SECTIONS.map((s) => s.id)).not.toContain('features');
  });

  it('renders the exact Chinese navigation titles required by the PRD', () => {
    const zh = strings('zh-CN');
    expect(SETTINGS_SECTIONS.map((s) => s.label(zh))).toEqual([
      '触发', '开关', '信号与声音', '轮盘', '表情', 'AI 助手', '应用',
    ]);
  });
});
