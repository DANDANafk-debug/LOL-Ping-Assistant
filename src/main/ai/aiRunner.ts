import { effectiveAiPrompt, type AiAssistantSettings, type AiPromptSignalId } from '../../shared/aiAssistant';
import { decideAiInput, type AiInputDecision } from '../../shared/aiContentDecision';
import type { Lang } from '../../shared/i18n';
import type { BuiltinProfile } from '../../shared/teammate/settings';
import { openaiCompatAdapter } from '../teammate/providers/openaiCompat';
import { ProviderError, type Part } from '../teammate/providers/types';
import type { CapturedSelection } from './captureSelection';

export type AiErrorKind = 'no-key' | 'no-content' | 'config' | 'auth' | 'rate' | 'network' | 'images' | 'other';

export interface AiRunError {
  kind: AiErrorKind;
  message: string;
}

export interface AiPreparedTask {
  signalId: AiPromptSignalId;
  settings: AiAssistantSettings;
  lang: Lang;
  capture: CapturedSelection;
  ocrText: string;
  ocrOk: boolean;
}

export interface AiRunResult {
  fullText: string;
  ocrText: string;
  usedVision: boolean;
  decision: AiInputDecision;
  usage: { input: number; output: number } | null;
}

export interface AiRunCallbacks {
  onStart?(decision: AiInputDecision): void;
  onDelta?(chunk: string, fullText: string): void;
  onDone?(result: AiRunResult): void;
  onError?(error: AiRunError): void;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function isLocalEndpoint(baseUrl: string): boolean {
  try {
    const parsed = new URL(baseUrl);
    return LOCAL_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function aiProfile(baseUrl: string, model: string): BuiltinProfile {
  return {
    id: 'ai-assistant',
    kind: 'builtin',
    name: 'AI Assistant',
    tagColor: 0,
    tagColorCustom: null,
    provider: 'custom',
    protocol: 'openai',
    baseUrl,
    model,
  };
}

/** Lists the endpoint's model ids via GET /models; spends no tokens. */
export function listAiModels(
  baseUrl: string, key: string, signal: AbortSignal, fetchImpl: typeof fetch = fetch,
): Promise<string[]> {
  return openaiCompatAdapter(aiProfile(baseUrl.trim(), ''), key, fetchImpl).listModels(signal);
}

/** Builds user message parts for OpenAI-compatible chat completions from the OCR/vision decision. */
export function buildUserParts(opts: {
  decision: AiInputDecision;
  ocrText: string;
  jpeg: Buffer;
  lang: Lang;
}): Part[] {
  const trimmed = opts.ocrText.trim();
  if (opts.decision.mode !== 'image') {
    return trimmed ? [{ text: trimmed }] : [];
  }
  const promptText = opts.lang === 'zh-CN'
    ? (trimmed
      ? `请结合下方选区截图与本地 OCR 参考文字完成分析。\n\n[本地 OCR 参考]\n${trimmed}`
      : '请查看这张屏幕选区截图并按要求完成分析。')
    : (trimmed
      ? `Please analyze the attached screenshot using the local OCR text below as supplementary context.\n\n[Local OCR]\n${trimmed}`
      : 'Please inspect the attached screen selection and respond as requested.');
  return [
    { text: promptText },
    { image: { mime: 'image/jpeg', data: opts.jpeg } },
  ];
}

function redactSecret(message: string, key: string): string {
  return key ? message.split(key).join('…') : message;
}

function mapError(err: unknown, key: string): AiRunError {
  if (err instanceof ProviderError) {
    const raw = redactSecret(err.message, key);
    if (err.kind === 'auth') return { kind: 'auth', message: raw };
    if (err.kind === 'rate') return { kind: 'rate', message: raw };
    if (err.kind === 'network') return { kind: 'network', message: raw };
    if (err.kind === 'images') return { kind: 'images', message: raw };
    return { kind: 'other', message: raw };
  }
  const msg = err instanceof Error ? redactSecret(err.message, key) : 'Request failed';
  return { kind: 'other', message: msg };
}

function isAbort(err: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (err instanceof Error && err.name === 'AbortError');
}

/** Runs OpenAI-compatible streaming completions for the 7 AI wheel signals, supporting concurrent tasks. */
export class AiRunner {
  private readonly controllers = new Set<AbortController>();
  private lastTask: AiPreparedTask | null = null;
  private readonly fetchImpl: typeof fetch;

  constructor(
    private readonly deps: {
      getApiKey: () => string | null;
      fetchImpl?: typeof fetch;
    },
  ) {
    this.fetchImpl = deps.fetchImpl ?? fetch;
  }

  async run(
    task: AiPreparedTask,
    callbacks: AiRunCallbacks,
    opts?: { signal?: AbortSignal },
  ): Promise<AiRunResult | null> {
    this.lastTask = task;
    if (opts?.signal?.aborted) return null;

    const baseUrl = task.settings.baseUrl.trim();
    const model = task.settings.model.trim();
    if (!baseUrl || !model) {
      callbacks.onError?.({ kind: 'config', message: '' });
      return null;
    }

    const apiKey = (this.deps.getApiKey() ?? '').trim();
    if (!apiKey && !isLocalEndpoint(baseUrl)) {
      callbacks.onError?.({ kind: 'no-key', message: '' });
      return null;
    }

    const decision = decideAiInput({
      recognitionMode: task.settings.recognitionMode,
      supportsVision: task.settings.supportsVision,
      ocrText: task.ocrText,
      ocrOk: task.ocrOk,
      imageWidth: task.capture.width,
      imageHeight: task.capture.height,
    });

    if (decision.mode === 'empty') {
      callbacks.onError?.({ kind: 'no-content', message: '' });
      return null;
    }

    const parts = buildUserParts({
      decision,
      ocrText: task.ocrText,
      jpeg: task.capture.jpeg,
      lang: task.lang,
    });

    const controller = new AbortController();
    this.controllers.add(controller);
    const onOuterAbort = () => controller.abort();
    opts?.signal?.addEventListener('abort', onOuterAbort, { once: true });
    callbacks.onStart?.(decision);

    const profile = aiProfile(baseUrl, model);

    const adapter = openaiCompatAdapter(profile, apiKey, this.fetchImpl);
    let fullText = '';
    let usage: { input: number; output: number } | null = null;

    try {
      const turn = await adapter.turn(
        {
          system: effectiveAiPrompt(task.settings, task.signalId, task.lang),
          turns: [{ role: 'user', parts }],
          tools: [],
          model,
        },
        {
          accepted: () => undefined,
          text: (delta) => {
            if (controller.signal.aborted) return;
            fullText += delta;
            callbacks.onDelta?.(delta, fullText);
          },
          usage: (u) => {
            usage = u;
          },
        },
        controller.signal,
      );

      if (controller.signal.aborted) return null;
      const finalText = fullText || turn.text;
      const result: AiRunResult = {
        fullText: finalText,
        ocrText: task.ocrText,
        usedVision: decision.sendImage,
        decision,
        usage,
      };
      callbacks.onDone?.(result);
      return result;
    } catch (err) {
      if (isAbort(err, controller.signal)) return null;
      callbacks.onError?.(mapError(err, apiKey));
      return null;
    } finally {
      opts?.signal?.removeEventListener('abort', onOuterAbort);
      this.controllers.delete(controller);
    }
  }

  async retry(callbacks: AiRunCallbacks, updatedSettings?: AiAssistantSettings): Promise<AiRunResult | null> {
    if (!this.lastTask) return null;
    const task: AiPreparedTask = updatedSettings
      ? { ...this.lastTask, settings: updatedSettings }
      : this.lastTask;
    return this.run(task, callbacks);
  }

  cancel(): void {
    for (const controller of this.controllers) controller.abort();
    this.controllers.clear();
  }
}
