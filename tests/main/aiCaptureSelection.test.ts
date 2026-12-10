import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { captureSelectionImage, formatSourceWindow, withTempJpeg } from '../../src/main/ai/captureSelection';

describe('captureSelection', () => {
  it('formats source window titles cleanly without duplicating app names', () => {
    expect(formatSourceWindow({ app: 'Code.exe', title: 'app.ts - Visual Studio Code' })).toBe('app.ts - Visual Studio Code (Code)');
    expect(formatSourceWindow({ app: 'Notepad.exe', title: 'Notepad' })).toBe('Notepad');
    expect(formatSourceWindow({ app: 'chrome.exe', title: '' })).toBe('chrome');
    expect(formatSourceWindow({ app: '', title: 'Untitled' })).toBe('Untitled');
    expect(formatSourceWindow(null)).toBe('');
  });

  it('excludes overlays, captures only the cropped selection with an offscreen spot, and cleans up temp files', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'lolping-cap-test-'));
    const excluded: boolean[] = [];
    try {
      const capture = vi.fn(async (req: { area?: unknown; spots: { x: number; y: number }[]; dir: string }) => {
        const overviewPath = join(req.dir, 'overview-1.jpg');
        await writeFile(overviewPath, Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
        return { overviewPath, overview: { w: 300, h: 180 }, zooms: [] };
      });

      const res = await captureSelectionImage(
        {
          context: { capture },
          setCaptureExcluded: (on) => excluded.push(on),
          delay: async () => undefined,
          tempRoot,
        },
        {
          displayRect: { x: 0, y: 0, w: 1920, h: 1080 },
          physRect: { x: 100, y: 200, width: 300, height: 180 },
          sourceWindow: 'README.md (Code)',
        },
        new AbortController().signal,
      );

      expect(excluded).toEqual([true, false]);
      expect(capture).toHaveBeenCalledOnce();
      const callArg = capture.mock.calls[0][0] as { area: unknown; spots: Array<{ x: number; y: number }> };
      expect(callArg.area).toEqual({ x: 100, y: 200, w: 300, h: 180 });
      expect(callArg.spots[0].x).toBeLessThan(0);
      expect(callArg.spots[0].y).toBeLessThan(0);
      expect(res).toEqual({
        jpeg: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        width: 300,
        height: 180,
        sourceWindow: 'README.md (Code)',
      });
      expect(await readdir(tempRoot)).toEqual([]);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it('restores capture exclusion and cleans up even when capture fails', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'lolping-cap-err-'));
    const excluded: boolean[] = [];
    try {
      await expect(captureSelectionImage(
        {
          context: { capture: async () => { throw new Error('capture-boom'); } },
          setCaptureExcluded: (on) => excluded.push(on),
          delay: async () => undefined,
          tempRoot,
        },
        {
          displayRect: { x: 0, y: 0, w: 1920, h: 1080 },
          physRect: { x: 10, y: 20, width: 100, height: 80 },
          sourceWindow: '',
        },
        new AbortController().signal,
      )).rejects.toThrow('capture-boom');
      expect(excluded).toEqual([true, false]);
      expect(await readdir(tempRoot)).toEqual([]);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it('writes and deletes temporary JPEG files via withTempJpeg', async () => {
    let seenPath = '';
    const value = await withTempJpeg(Buffer.from('abc'), async (p) => {
      seenPath = p;
      expect(existsSync(p)).toBe(true);
      return 'done';
    });
    expect(value).toBe('done');
    expect(existsSync(seenPath)).toBe(false);
  });
});
