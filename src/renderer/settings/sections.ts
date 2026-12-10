import type { Strings } from '../../shared/i18n';

export type SettingsSectionId = 'trigger' | 'toggle' | 'pings' | 'wheel' | 'emotes' | 'ai-assistant' | 'app';

/** The 7 settings sections in sidebar order (no Room, Teammate, or Features in v1). */
export const SETTINGS_SECTIONS: readonly { id: SettingsSectionId; label: (t: Strings) => string }[] = [
  { id: 'trigger', label: (t) => t.navTrigger },
  { id: 'toggle', label: (t) => t.navToggle },
  { id: 'pings', label: (t) => t.navPings },
  { id: 'wheel', label: (t) => t.navWheel },
  { id: 'emotes', label: (t) => t.navEmotes },
  { id: 'ai-assistant', label: (t) => t.navAiAssistant },
  { id: 'app', label: (t) => t.navApp },
];
