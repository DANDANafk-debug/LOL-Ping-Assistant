import { describe, expect, it, vi } from 'vitest';
import { AiRunner, buildUserParts, isLocalEndpoint, type AiPreparedTask, type AiRunError } from '../../src/main/ai/aiRunner';
import { AI_PROMPT_SIGNAL_IDS, DEFAULT_AI_ASSISTANT, defaultAiPrompt } from '../../src/shared/aiAssistant';

function sseResponse(events: string[], status = 200): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const enc = new TextEncoder();
      for (const ev of events) {
        controller.enqueue(enc.encode(`data: ${ev}\n\n`));
      }
      controller.enqueue(enc.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });
  return new Response(body, { status, headers: { 'content-type': 'text/event-stream' } });
}

const baseTask = (over: Partial<AiPreparedTask> = {}): AiPreparedTask => ({
  signalId: 'missing',
  settings: { ...DEFAULT_AI_ASSISTANT, baseUrl: 'https://api.example.com/v1', model: 'gpt-4o-mini' },
  lang: 'zh-CN',
  capture: {
    jpeg: Buffer.from([0xff, 0xd8, 0xff]),
    width: 400,
    height: 150,
    sourceWindow: 'Notes',
  },
  ocrText: '这是一段需要解释的技术概念描述文字。',
  ocrOk: true,
  ...over,
});

describe('AiRunner', () => {
  it('detects local endpoints that do not require an API key', () => {
    expect(isLocalEndpoint('http://localhost:11434/v1')).toBe(true);
    expect(isLocalEndpoint('http://127.0.0.1:8080/v1')).toBe(true);
    expect(isLocalEndpoint('https://api.openai.com/v1')).toBe(false);
    expect(isLocalEndpoint('not-a-url')).toBe(false);
  });

  it('refuses remote requests with no API key without making any network call', async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const runner = new AiRunner({ getApiKey: () => null, fetchImpl });
    const errors: AiRunError[] = [];

    const res = await runner.run(baseTask(), { onError: (e) => errors.push(e) });
    expect(res).toBeNull();
    expect(errors).toEqual([{ kind: 'no-key', message: '' }]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('allows local Ollama endpoints without an API key and streams text-only for clear OCR', async () => {
    const requests: Array<{ url: string; body: Record<string, unknown>; auth?: string }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      requests.push({
        url: String(input),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        auth: (init?.headers as Record<string, string>)?.authorization,
      });
      return sseResponse([
        JSON.stringify({ choices: [{ delta: { content: '第一段' } }] }),
        JSON.stringify({ choices: [{ delta: { content: '内容' } }], usage: { prompt_tokens: 12, completion_tokens: 5 } }),
      ]);
    };

    const runner = new AiRunner({ getApiKey: () => null, fetchImpl });
    const deltas: string[] = [];
    const res = await runner.run(
      baseTask({ settings: { ...DEFAULT_AI_ASSISTANT, preset: 'ollama', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:7b' } }),
      { onDelta: (c) => deltas.push(c) },
    );

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe('http://localhost:11434/v1/chat/completions');
    expect(requests[0].auth).toBeUndefined();
    const msgs = requests[0].body.messages as Array<{ role: string; content: unknown }>;
    expect(msgs[0]).toEqual({ role: 'system', content: defaultAiPrompt('missing', 'zh-CN') });
    expect(typeof msgs[1].content).toBe('string');
    expect(deltas).toEqual(['第一段', '内容']);
    expect(res).toMatchObject({
      fullText: '第一段内容',
      usedVision: false,
      usage: { input: 12, output: 5 },
    });
  });

  it('sends multimodal image_url when vision is needed and enabled, and blocks images when disabled', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const fetchImpl: typeof fetch = async (_input, init) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return sseResponse([JSON.stringify({ choices: [{ delta: { content: 'ok' } }] })]);
    };

    const runner = new AiRunner({ getApiKey: () => 'sk-secret', fetchImpl });
    const errors: AiRunError[] = [];

    // Pure image with supportsVision=false fails locally with no-content and zero network calls.
    await runner.run(
      baseTask({
        ocrText: '',
        ocrOk: true,
        settings: { ...DEFAULT_AI_ASSISTANT, supportsVision: false, recognitionMode: 'ocr' },
      }),
      { onError: (e) => errors.push(e) },
    );
    expect(errors).toEqual([{ kind: 'no-content', message: '' }]);
    expect(bodies).toHaveLength(0);

    // Pure image with supportsVision=true sends JPEG data URL.
    const visionRes = await runner.run(
      baseTask({
        ocrText: '',
        ocrOk: true,
        settings: { ...DEFAULT_AI_ASSISTANT, supportsVision: true, recognitionMode: 'ocr' },
      }),
      {},
    );
    expect(visionRes?.usedVision).toBe(true);
    const userContent = (bodies[0].messages as Array<{ content: unknown }>)[1].content as Array<{ type: string; image_url?: { url: string } }>;
    expect(userContent.some((p) => p.type === 'image_url' && p.image_url?.url.startsWith('data:image/jpeg;base64,'))).toBe(true);
  });

  it('uses each signal’s distinct prompt and supports retry and key redaction on failure', async () => {
    const systems = new Set<string>();
    let failNext = true;
    const fetchImpl: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
      systems.add(body.messages[0].content);
      if (failNext) {
        return new Response(JSON.stringify({ error: { message: 'Invalid key sk-secret-123' } }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        });
      }
      return sseResponse([JSON.stringify({ choices: [{ delta: { content: 'retry ok' } }] })]);
    };

    const runner = new AiRunner({ getApiKey: () => 'sk-secret-123', fetchImpl });
    const errors: AiRunError[] = [];
    expect(await runner.run(baseTask({ signalId: 'danger' }), { onError: (e) => errors.push(e) })).toBeNull();
    expect(errors[0].kind).toBe('auth');
    expect(errors[0].message).not.toContain('sk-secret-123');

    failNext = false;
    const retried = await runner.retry({});
    expect(retried?.fullText).toBe('retry ok');

    for (const id of AI_PROMPT_SIGNAL_IDS) {
      await runner.run(baseTask({ signalId: id }), {});
    }
    expect(systems.size).toBe(AI_PROMPT_SIGNAL_IDS.length);

    expect(buildUserParts({
      decision: { mode: 'text', sendImage: false, sendText: true, reason: 'ocr-sufficient' },
      ocrText: '  hello  ',
      jpeg: Buffer.from([1, 2]),
      lang: 'en',
    })).toEqual([{ text: 'hello' }]);
  });

  it('runs multiple AI tasks concurrently without cancelling earlier tasks', async () => {
    const started: string[] = [];
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((r) => { releaseFirst = r; });

    const fetchImpl: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
      const label = body.messages[0].content.includes('translate') || body.messages[0].content.includes('译') ? 'translate' : 'next';
      started.push(label);
      if (label === 'translate') await firstGate;
      return sseResponse([JSON.stringify({ choices: [{ delta: { content: `done:${label}` } }] })]);
    };

    const runner = new AiRunner({ getApiKey: () => 'sk-test', fetchImpl });
    const first = runner.run(baseTask({ signalId: 'assist' }), {});
    const second = runner.run(baseTask({ signalId: 'push' }), {});
    const secondRes = await second;
    expect(secondRes?.fullText).toBe('done:next');

    releaseFirst();
    const firstRes = await first;
    expect(firstRes?.fullText).toBe('done:translate');
    expect(started).toEqual(['translate', 'next']);
  });
});
