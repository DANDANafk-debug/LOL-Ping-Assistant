import { Button, Combobox, Dropdown, Input, Option, Textarea } from '@fluentui/react-components';
import {
  BookmarkMultiple24Regular, Bot24Regular, Cloud24Regular, DocumentArrowRight24Regular, Eye24Regular,
  Folder24Regular, Key24Regular, Keyboard24Regular, Link24Regular,
} from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import {
  AI_BASE_URL_MAX, AI_MODEL_MAX, AI_PRESETS, AI_PROMPT_MAX, AI_SIGNAL_ORDER, applyAiPreset,
  effectiveAiPrompt, hasCustomAiPrompt, resetAiPrompt, setAiPrompt,
  type AiPresetId, type AiPromptSignalId,
} from '../../../shared/aiAssistant';
import type { AiKeyStatus } from '../../../shared/ipc';
import { ALL_PINGS, pingLook, textureUrl } from '../../../shared/pings';
import type { Settings } from '../../../shared/settings';
import { api } from '../api';
import { useText } from '../text';
import type { Update } from '../useAppState';
import { ExpanderRow, SettingRow, SwitchRow } from './rows';
import { TriggerPicker } from './TriggerPicker';

const KEY_MAX = 4096;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Local endpoints (Ollama, LM Studio…) usually need no key. */
function isLocalUrl(url: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function SignalIcon({ id, colourblind }: { id: (typeof AI_SIGNAL_ORDER)[number]; colourblind: boolean }) {
  const ping = ALL_PINGS.find((p) => p.id === id);
  if (!ping) return <Bot24Regular />;
  return <img className="aiSignalIcon" src={textureUrl(pingLook(ping, colourblind).icon)} alt="" />;
}

function PromptSignalRow({ id, settings: s, update }: {
  id: AiPromptSignalId; settings: Settings; update: Update;
}) {
  const t = useText();
  const a = t.aiAssistant;
  const ai = s.aiAssistant;
  const effective = effectiveAiPrompt(ai, id, t.lang);
  const isCustom = hasCustomAiPrompt(ai, id);
  const [draft, setDraft] = useState(effective);

  useEffect(() => {
    setDraft(effective);
  }, [effective]);

  const commit = (text: string) => {
    const next = setAiPrompt(ai, id, text, t.lang);
    if (next.prompts[id] !== ai.prompts[id]) void update({ aiAssistant: next });
  };

  const reset = () => {
    const next = resetAiPrompt(ai, id);
    setDraft(effectiveAiPrompt(next, id, t.lang));
    if (next !== ai) void update({ aiAssistant: next });
  };

  const dirty = draft.trim() !== effective.trim();

  return (
    <ExpanderRow
      icon={<SignalIcon id={id} colourblind={s.colourblindPings} />}
      title={a.signalTitle(a.signals[id].name, t.pingNames[id])}
      description={a.signals[id].desc}
    >
      <div className="expPane">
        <div className="aiPromptHeader">
          <span>{a.promptLabel}</span>
          <span className="desc">{isCustom ? a.promptCustomNote : a.promptDefaultNote}</span>
        </div>
        <Textarea
          className="aiPromptArea"
          rows={4}
          resize="vertical"
          maxLength={AI_PROMPT_MAX}
          value={draft}
          aria-label={`${a.signals[id].name} ${a.promptLabel}`}
          onChange={(_, d) => setDraft(d.value)}
          onBlur={() => commit(draft)}
        />
        <div className="aiPromptFoot">
          <Button size="small" disabled={!dirty} onClick={() => commit(draft)}>
            {a.promptSave}
          </Button>
          <Button size="small" appearance="subtle" disabled={!isCustom} onClick={reset}>
            {a.promptReset}
          </Button>
        </div>
      </div>
    </ExpanderRow>
  );
}

function BookmarkSignalRow({ colourblind }: { colourblind: boolean }) {
  const t = useText();
  const a = t.aiAssistant;
  const [dir, setDir] = useState('');
  const [actionNote, setActionNote] = useState<string | null>(null);

  useEffect(() => {
    void api.getAiCollectionsInfo().then((info) => setDir(info.dir));
  }, []);

  const handleOpenCollections = async () => {
    const res = await api.openAiCollections();
    setActionNote(res.message ?? null);
  };

  const handleExportMarkdown = async () => {
    const res = await api.exportAiCollectionsMarkdown();
    setActionNote(res.message ?? null);
  };

  return (
    <ExpanderRow
      icon={<SignalIcon id="omw" colourblind={colourblind} />}
      title={a.signalTitle(a.signals.omw.name, t.pingNames.omw)}
      description={a.signals.omw.desc}
    >
      <SettingRow icon={<BookmarkMultiple24Regular />} title={a.openCollections} description={a.openCollectionsDesc}>
        <Button onClick={() => void handleOpenCollections()}>{a.openCollections}</Button>
      </SettingRow>
      <SettingRow
        icon={<Folder24Regular />}
        title={a.storagePath}
        description={(
          <>
            {a.storagePathDesc}
            {dir ? <span className="aiPath">{dir}</span> : null}
          </>
        )}
      >
        <Button disabled={!dir} onClick={() => void api.openAiCollectionsFolder()}>{a.openFolder}</Button>
      </SettingRow>
      <SettingRow icon={<DocumentArrowRight24Regular />} title={a.exportMarkdown} description={a.exportMarkdownDesc}>
        <Button onClick={() => void handleExportMarkdown()}>{a.exportMarkdown}</Button>
      </SettingRow>
      {actionNote ? <div className="aiInlineNote">{actionNote}</div> : null}
    </ExpanderRow>
  );
}

export function AiAssistantSection({ settings: s, update }: { settings: Settings; update: Update }) {
  const t = useText();
  const a = t.aiAssistant;
  const ai = s.aiAssistant;

  const [baseUrl, setBaseUrl] = useState(ai.baseUrl);
  const [model, setModel] = useState(ai.model);
  const [keyInput, setKeyInput] = useState('');
  const [keyStatus, setKeyStatus] = useState<AiKeyStatus>({ hasKey: false, available: true });
  const [keyError, setKeyError] = useState<string | null>(null);
  const [aiKeyError, setAiKeyError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<{ ok: boolean; text: string } | null>(null);
  const [models, setModels] = useState<string[]>([]);

  useEffect(() => setBaseUrl(ai.baseUrl), [ai.baseUrl]);
  useEffect(() => setModel(ai.model), [ai.model]);
  useEffect(() => {
    setCheck(null);
    setModels([]);
  }, [ai.baseUrl, ai.preset]);
  useEffect(() => {
    void api.getAiKeyStatus().then(setKeyStatus);
  }, []);
  const triggerDeps = JSON.stringify([s.trigger, s.emoteTrigger, s.toggleHotkey, ai.trigger]);
  useEffect(() => setAiKeyError(null), [triggerDeps]);

  const commitBaseUrl = (value: string) => {
    const trimmed = value.trim().slice(0, AI_BASE_URL_MAX);
    setBaseUrl(trimmed);
    if (trimmed !== ai.baseUrl) void update({ aiAssistant: { ...ai, baseUrl: trimmed } });
  };

  const commitModel = (value: string) => {
    const trimmed = value.trim().slice(0, AI_MODEL_MAX);
    setModel(trimmed);
    if (trimmed !== ai.model) void update({ aiAssistant: { ...ai, model: trimmed } });
  };

  const saveKey = async (value: string) => {
    const res = await api.setAiKey(value);
    if (res.ok) {
      setKeyInput('');
      setKeyError(null);
      setCheck(null);
    } else {
      setKeyError(a.apiKeyUnavailable);
    }
    setKeyStatus(await api.getAiKeyStatus());
  };

  const keyless = isLocalUrl(ai.baseUrl);
  const checkKey = async () => {
    setChecking(true);
    setCheck(null);
    const r = await api.checkAiKey().finally(() => setChecking(false));
    if (r.ok) {
      setModels(r.models);
      setCheck({ ok: true, text: a.checkOk(r.models.length) });
    } else {
      const line = r.error === 'auth' ? a.checkAuth : r.error === 'network' ? a.checkNetwork : a.checkOther;
      setCheck({ ok: false, text: r.message && r.message !== line ? `${line} ${r.message}` : line });
    }
  };

  return (
    <>
      <div className="aiSubheading">{a.globalHeading}</div>

      <SettingRow
        icon={<Keyboard24Regular />}
        title={a.aiKey}
        description={(
          <>
            {a.aiKeyDesc}
            {typeof ai.trigger === 'object' ? <span className="desc">{t.customKeyNote}</span> : null}
          </>
        )}
      >
        <TriggerPicker
          value={ai.trigger}
          blocked={[s.trigger, s.emoteTrigger]}
          onChange={(k) => {
            if (k !== 'off') {
              void update({ aiAssistant: { ...ai, trigger: k } }).then((r) => setAiKeyError(r.ok ? null : r.error));
            }
          }}
        />
      </SettingRow>
      {aiKeyError ? <div className="rowError" role="alert">{aiKeyError}</div> : null}

      <SettingRow icon={<Cloud24Regular />} title={a.preset} description={a.presetDesc}>
        <Dropdown
          style={{ minWidth: 220 }}
          value={a.presets[ai.preset]}
          selectedOptions={[ai.preset]}
          onOptionSelect={(_, d) => {
            const nextPreset = d.optionValue as AiPresetId | undefined;
            if (nextPreset) void update({ aiAssistant: applyAiPreset(ai, nextPreset) });
          }}
        >
          {AI_PRESETS.map((p) => (
            <Option key={p.id} value={p.id} text={a.presets[p.id]}>
              {a.presets[p.id]}
            </Option>
          ))}
        </Dropdown>
      </SettingRow>

      <SettingRow icon={<Link24Regular />} title={a.baseUrl} description={a.baseUrlDesc}>
        <Input
          style={{ width: 280 }}
          maxLength={AI_BASE_URL_MAX}
          placeholder={a.baseUrlPlaceholder}
          value={baseUrl}
          onChange={(_, d) => setBaseUrl(d.value)}
          onBlur={() => commitBaseUrl(baseUrl)}
          onKeyDown={(e) => { if (e.key === 'Enter') commitBaseUrl(baseUrl); }}
        />
      </SettingRow>

      <SettingRow
        icon={<Key24Regular />}
        title={a.apiKey}
        description={(
          <>
            {a.apiKeyDesc}
            <span className="desc">
              {keyStatus.available
                ? (keyStatus.hasKey ? a.apiKeySaved : a.apiKeyNotSet)
                : a.apiKeyUnavailable}
            </span>
          </>
        )}
      >
        <div className="mateStack">
          <div className="mateRow">
            <Input
              type="password"
              autoComplete="off"
              style={{ width: 220 }}
              maxLength={KEY_MAX}
              placeholder={keyStatus.hasKey ? a.apiKeySavedPlaceholder : keyless ? a.apiKeyNotNeeded : a.apiKeyPlaceholder}
              value={keyInput}
              onChange={(_, d) => setKeyInput(d.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && keyInput.trim()) void saveKey(keyInput); }}
            />
            <Button disabled={!keyInput.trim()} onClick={() => void saveKey(keyInput)}>{a.apiKeySave}</Button>
            {keyStatus.hasKey ? (
              <Button appearance="subtle" onClick={() => void saveKey('')}>{a.apiKeyRemove}</Button>
            ) : null}
          </div>
          <div className="mateRow">
            <Button disabled={(!keyStatus.hasKey && !keyless) || checking} onClick={() => void checkKey()}>
              {checking ? a.checkingKey : a.checkKey}
            </Button>
            <span className={check && !check.ok ? 'weImportError' : 'desc'}>{check ? check.text : a.checkKeyDesc}</span>
          </div>
        </div>
      </SettingRow>
      {keyError ? <div className="rowError" role="alert">{keyError}</div> : null}

      <SettingRow icon={<Bot24Regular />} title={a.model} description={a.modelDesc}>
        <Combobox
          freeform
          style={{ width: 280 }}
          placeholder={a.modelPlaceholder}
          value={model}
          selectedOptions={ai.model ? [ai.model] : []}
          onChange={(e) => setModel(e.target.value.slice(0, AI_MODEL_MAX))}
          onBlur={() => commitModel(model)}
          onKeyDown={(e) => { if (e.key === 'Enter') commitModel(model); }}
          onOptionSelect={(_, d) => { if (d.optionValue) commitModel(d.optionValue); }}
        >
          {models.map((id) => <Option key={id} value={id}>{id}</Option>)}
        </Combobox>
      </SettingRow>

      <SwitchRow
        icon={<Eye24Regular />}
        title={a.supportsVision}
        description={a.supportsVisionDesc}
        checked={ai.supportsVision}
        onChange={(checked) => void update({ aiAssistant: { ...ai, supportsVision: checked } })}
      />

      <div className="aiSubheading">{a.signalsHeading}</div>

      {AI_SIGNAL_ORDER.map((id) => (
        id === 'omw'
          ? <BookmarkSignalRow key={id} colourblind={s.colourblindPings} />
          : <PromptSignalRow key={id} id={id} settings={s} update={update} />
      ))}
    </>
  );
}
