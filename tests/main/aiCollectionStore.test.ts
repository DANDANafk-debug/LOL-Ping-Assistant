import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CollectionStore } from '../../src/main/ai/collectionStore';

describe('CollectionStore', () => {
  let dir: string;
  let tick = 1_700_000_000_000;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'lolping-col-'));
    tick = 1_700_000_000_000;
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('persists items and JPEGs, sorts newest first, updates tags, copies images and deletes cleanly', () => {
    const store = new CollectionStore(dir, () => ++tick);
    const first = store.add({
      signalId: 'omw',
      sourceWindow: 'Notepad',
      ocrText: 'Note one\nbody',
      aiText: '',
      jpeg: Buffer.from('jpg-1'),
      fallbackTitle: 'Snippet',
    });
    const second = store.add({
      signalId: 'missing',
      sourceWindow: 'Edge',
      ocrText: 'Note two',
      aiText: '**Summary**',
      jpeg: Buffer.from('jpg-2'),
      fallbackTitle: 'Snippet',
    });

    expect(store.list().map((x) => x.id)).toEqual([second.id, first.id]);
    expect(store.readImage(first.id)?.toString()).toBe('jpg-1');

    // Reloading from disk preserves everything.
    const reloaded = new CollectionStore(dir);
    expect(reloaded.list()).toHaveLength(2);
    expect(reloaded.get(second.id)?.aiText).toBe('**Summary**');

    expect(reloaded.setTags(second.id, ['reading', 'AI'])).toBe(true);
    expect(reloaded.get(second.id)?.tags).toEqual(['reading', 'AI']);

    const exportImgs = join(dir, 'export-imgs');
    reloaded.copyImages([second], exportImgs);
    expect(readFileSync(join(exportImgs, `${second.id}.jpg`), 'utf8')).toBe('jpg-2');

    expect(reloaded.remove(first.id)).toBe(true);
    expect(existsSync(reloaded.imagePath(first.id))).toBe(false);
    expect(reloaded.list().map((x) => x.id)).toEqual([second.id]);
  });
});
