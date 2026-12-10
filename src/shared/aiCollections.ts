import type { AiSignalId } from './aiAssistant';

export const COLLECTION_CH = {
  list: 'collections:list',
  image: 'collections:image',
  remove: 'collections:remove',
  setTags: 'collections:setTags',
  copy: 'collections:copy',
  exportItems: 'collections:export',
  labels: 'collections:labels',
  changed: 'collections:changed',
} as const;

export const TITLE_MAX = 60;
export const TAG_MAX_CHARS = 24;
export const TAGS_MAX = 12;

export interface CollectionItem {
  id: string;
  /** Epoch milliseconds. */
  createdAt: number;
  signalId: AiSignalId;
  title: string;
  sourceWindow: string;
  ocrText: string;
  /** Empty for a plain bookmark. */
  aiText: string;
  tags: string[];
}

export interface CollectionInput {
  signalId: AiSignalId;
  sourceWindow: string;
  ocrText: string;
  aiText: string;
  jpeg: Buffer;
  /** Used as the title when the selection has no recognised text. */
  fallbackTitle: string;
}

export interface CollectionLabels {
  title: string;
  searchPlaceholder: string;
  allTags: string;
  export: string;
  /** Contains {n}, replaced by the number of ticked items. */
  exportSelected: string;
  emptyTitle: string;
  emptyHint: string;
  noMatch: string;
  pickOne: string;
  source: string;
  function: string;
  savedAt: string;
  ocrText: string;
  aiResult: string;
  noAiResult: string;
  noOcrText: string;
  copyOcr: string;
  copyAi: string;
  copied: string;
  tags: string;
  tagsPlaceholder: string;
  delete: string;
  confirmDelete: string;
  exportDone: string;
  exportFailed: string;
  signalNames: Record<AiSignalId, string>;
}

export type ExportResult = { ok: true; dir: string; count: number } | { ok: false; cancelled: boolean; message: string };

export interface CollectionsApi {
  getLabels(): Promise<CollectionLabels>;
  list(): Promise<CollectionItem[]>;
  image(id: string): Promise<string | null>;
  remove(id: string): Promise<void>;
  setTags(id: string, tags: string[]): Promise<void>;
  copy(text: string): void;
  exportItems(ids: string[]): Promise<ExportResult>;
  onChanged(cb: () => void): () => void;
}

/** First non-empty line of the recognised text, or the fallback. */
export function titleFromOcr(ocr: string, fallback: string): string {
  const line = ocr.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? '';
  const t = (line || fallback).replace(/\s+/g, ' ');
  return t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX - 1)}…` : t;
}

/** Splits user input on commas, spaces and Chinese commas; trims, drops empties and duplicates, and caps the count. */
export function normalizeTags(raw: string | readonly string[]): string[] {
  const parts = typeof raw === 'string' ? raw.split(/[,，、;；\s]+/) : raw;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const tag = p.replace(/^#/, '').trim().slice(0, TAG_MAX_CHARS);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= TAGS_MAX) break;
  }
  return out;
}

export function allTags(items: readonly CollectionItem[]): string[] {
  const counts = new Map<string, number>();
  for (const it of items) for (const t of it.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

/** Newest first; the query matches the recognised text, the AI result, the title and the source window. */
export function filterItems(items: readonly CollectionItem[], query: string, tag: string | null): CollectionItem[] {
  const q = query.trim().toLowerCase();
  return items
    .filter((it) => (tag === null || it.tags.includes(tag)))
    .filter((it) => q === '' || [it.ocrText, it.aiText, it.title, it.sourceWindow].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export const imageFileName = (id: string): string => `${id}.jpg`;

const pad = (n: number): string => String(n).padStart(2, '0');
export const formatTime = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const quote = (text: string): string => text.split(/\r?\n/).map((l) => `> ${l}`.trimEnd()).join('\n');

/** One Markdown document; images are referenced as `images/<file>` relative to the document. */
export function buildMarkdown(items: readonly CollectionItem[], labels: CollectionLabels): string {
  const blocks = [...items].sort((a, b) => b.createdAt - a.createdAt).map((it) => {
    const meta = [
      `- ${labels.savedAt}: ${formatTime(it.createdAt)}`,
      it.sourceWindow ? `- ${labels.source}: ${it.sourceWindow}` : '',
      `- ${labels.function}: ${labels.signalNames[it.signalId]}`,
      it.tags.length > 0 ? `- ${labels.tags}: ${it.tags.map((t) => `#${t}`).join(' ')}` : '',
    ].filter(Boolean).join('\n');
    return [
      `## ${it.title}`,
      meta,
      `![](images/${imageFileName(it.id)})`,
      `### ${labels.ocrText}\n\n${it.ocrText.trim() ? quote(it.ocrText.trim()) : labels.noOcrText}`,
      `### ${labels.aiResult}\n\n${it.aiText.trim() ? it.aiText.trim() : labels.noAiResult}`,
    ].join('\n\n');
  });
  return `# ${labels.title}\n\n${blocks.join('\n\n---\n\n')}\n`;
}
