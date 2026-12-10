import { describe, expect, it } from 'vitest';
import {
  allTags, buildMarkdown, filterItems, imageFileName, normalizeTags, titleFromOcr,
  type CollectionItem, type CollectionLabels,
} from '../../src/shared/aiCollections';
import { AI_SIGNAL_ORDER, type AiSignalId } from '../../src/shared/aiAssistant';

const labels: CollectionLabels = {
  title: 'Collections',
  searchPlaceholder: 'Search…',
  allTags: 'All',
  export: 'Export',
  exportSelected: 'Export ({n})',
  emptyTitle: 'Empty',
  emptyHint: 'Hint',
  noMatch: 'No match',
  pickOne: 'Pick one',
  source: 'Source',
  function: 'Function',
  savedAt: 'Saved',
  ocrText: 'Recognized text',
  aiResult: 'AI result',
  noAiResult: '(none)',
  noOcrText: '(no ocr)',
  copyOcr: 'Copy OCR',
  copyAi: 'Copy AI',
  copied: 'Copied',
  tags: 'Tags',
  tagsPlaceholder: 'tags',
  delete: 'Delete',
  confirmDelete: 'Confirm',
  exportDone: 'Done {n}',
  exportFailed: 'Failed',
  signalNames: Object.fromEntries(AI_SIGNAL_ORDER.map((id) => [id, id])) as Record<AiSignalId, string>,
};

const sample = (over: Partial<CollectionItem> = {}): CollectionItem => ({
  id: 'm1-abc123',
  createdAt: 1_700_000_000_000,
  signalId: 'missing',
  title: 'Sample',
  sourceWindow: 'Chrome',
  ocrText: 'First line\nSecond line',
  aiText: 'Explanation here',
  tags: ['work'],
  ...over,
});

describe('aiCollections helpers', () => {
  it('derives title from the first non-empty OCR line and falls back when empty', () => {
    expect(titleFromOcr('\n  \n  Hello world  \nSecond', 'Fallback')).toBe('Hello world');
    expect(titleFromOcr('   \n  ', 'Fallback')).toBe('Fallback');
  });

  it('normalizes tags across English and Chinese separators and deduplicates case-insensitively', () => {
    expect(normalizeTags('#work, 待办，工作; #Work  todo')).toEqual(['work', '待办', '工作', 'todo']);
  });

  it('filters by tag and query across OCR, AI result, title and source window, sorted newest first', () => {
    const a = sample({ id: 'a', createdAt: 100, tags: ['ts'], ocrText: 'TypeScript error' });
    const b = sample({ id: 'b', createdAt: 200, tags: ['py'], aiText: 'Use venv here', sourceWindow: 'VSCode' });
    expect(filterItems([a, b], '', null).map((x) => x.id)).toEqual(['b', 'a']);
    expect(filterItems([a, b], '', 'ts').map((x) => x.id)).toEqual(['a']);
    expect(filterItems([a, b], 'vscode', null).map((x) => x.id)).toEqual(['b']);
    expect(allTags([a, b, sample({ id: 'c', tags: ['ts'] })])).toEqual(['ts', 'py']);
  });

  it('builds Markdown with relative images/ paths and quotes OCR text', () => {
    const item = sample({ id: 'abc-123', tags: ['code', 'note'] });
    const md = buildMarkdown([item], labels);
    expect(md).toContain('# Collections');
    expect(md).toContain('## Sample');
    expect(md).toContain(`![](images/${imageFileName('abc-123')})`);
    expect(md).toContain('> First line\n> Second line');
    expect(md).toContain('Explanation here');
    expect(md).toContain('#code #note');
  });
});
