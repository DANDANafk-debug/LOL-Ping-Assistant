import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it, vi } from 'vitest';
import { cleanWinOcrText, computeOcrScaleDimensions, runLocalOcr, type OcrExecFn } from '../../src/main/ai/localOcr';

const execFileAsync = promisify(execFile);

describe('localOcr', () => {
  it('cleans spurious spaces between CJK characters while keeping English word spacing and lines', () => {
    expect(cleanWinOcrText([
      '  你 好 世 界 ， 这 是 测 试 。  ',
      '   ',
      'Hello world 123 和 中 文 混 排',
    ])).toBe('你好世界，这是测试。\nHello world 123 和中文混排');
  });

  it('upscales small selections for sharper OCR while capping at maxDim', () => {
    expect(computeOcrScaleDimensions(320, 120, 4096)).toEqual({ width: 960, height: 360, scaled: true });
    expect(computeOcrScaleDimensions(1000, 500, 4096)).toEqual({ width: 2000, height: 1000, scaled: true });
    expect(computeOcrScaleDimensions(1920, 1080, 4096)).toEqual({ width: 1920, height: 1080, scaled: false });
    expect(computeOcrScaleDimensions(1400, 800, 2000)).toEqual({ width: 2000, height: 1143, scaled: true });
  });

  it('returns unsupported-platform on non-Windows systems without spawning anything', async () => {
    const exec = vi.fn<OcrExecFn>();
    const res = await runLocalOcr('C:\\tmp\\a.png', { platform: 'mac', exec });
    expect(res).toEqual({ ok: false, text: '', error: 'unsupported-platform' });
    expect(exec).not.toHaveBeenCalled();
  });

  it('parses JSON lines from the OCR subprocess and passes the path via environment variable', async () => {
    const exec = vi.fn<OcrExecFn>(async (_file, _args, opts) => {
      expect(opts.env.LOLPING_OCR_IMAGE).toBe('C:\\tmp\\shot.jpg');
      return {
        stdout: JSON.stringify({ ok: true, language: 'zh-Hans-CN', lines: ['测 试 文 字', 'OpenAI API'] }),
        stderr: '',
        code: 0,
      };
    });
    const res = await runLocalOcr('C:\\tmp\\shot.jpg', { platform: 'win', exec });
    expect(res).toEqual({ ok: true, language: 'zh-Hans-CN', text: '测试文字\nOpenAI API' });
  });

  it('handles malformed JSON, subprocess errors, and aborts cleanly', async () => {
    const badJson: OcrExecFn = async () => ({ stdout: 'not-json', stderr: '', code: 0 });
    expect(await runLocalOcr('x.jpg', { platform: 'win', exec: badJson })).toEqual({
      ok: false, text: '', error: 'invalid-json',
    });

    const failed: OcrExecFn = async () => ({ stdout: '', stderr: 'boom', code: 1 });
    expect(await runLocalOcr('x.jpg', { platform: 'win', exec: failed })).toEqual({
      ok: false, text: '', error: 'boom',
    });

    const ctrl = new AbortController();
    ctrl.abort(new DOMException('Aborted', 'AbortError'));
    await expect(runLocalOcr('x.jpg', {
      platform: 'win',
      signal: ctrl.signal,
      exec: async () => { throw ctrl.signal.reason; },
    })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it.runIf(process.platform === 'win32')('runs real Windows WinRT OCR on a generated PNG image', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lolping-ocr-real-'));
    const imgPath = join(dir, 'sample.png');
    try {
      const renderScript = [
        'Add-Type -AssemblyName System.Drawing',
        '$bmp = New-Object System.Drawing.Bitmap 480, 140',
        '$g = [System.Drawing.Graphics]::FromImage($bmp)',
        '$g.Clear([System.Drawing.Color]::White)',
        '$font = New-Object System.Drawing.Font("Segoe UI", 28, [System.Drawing.FontStyle]::Bold)',
        '$g.DrawString("HELLO LOLPING", $font, [System.Drawing.Brushes]::Black, 20, 40)',
        '$bmp.Save($env:LOLPING_TEST_IMG, [System.Drawing.Imaging.ImageFormat]::Png)',
        '$font.Dispose(); $g.Dispose(); $bmp.Dispose()',
      ].join('\n');
      await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(renderScript, 'utf16le').toString('base64')],
        { env: { ...process.env, LOLPING_TEST_IMG: imgPath } },
      );

      const res = await runLocalOcr(imgPath, { platform: 'win', timeoutMs: 10_000 });
      expect(res.ok).toBe(true);
      expect(res.text.toUpperCase()).toContain('HELLO');
      expect(res.text.toUpperCase()).toContain('LOLPING');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 15_000);
});
