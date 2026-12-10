import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { AI_SIGNAL_ORDER, type AiSignalId } from '../../shared/aiAssistant';
import {
  imageFileName, normalizeTags, titleFromOcr, type CollectionInput, type CollectionItem,
} from '../../shared/aiCollections';

const INDEX_FILE = 'collections.json';
const IMAGES_DIR = 'images';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isAiSignalId = (v: unknown): v is AiSignalId => AI_SIGNAL_ORDER.some((s) => s === v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function parseItem(raw: unknown): CollectionItem | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  if (!/^[a-z0-9-]{6,64}$/.test(id) || typeof raw.createdAt !== 'number' || !isAiSignalId(raw.signalId)) return null;
  return {
    id,
    createdAt: raw.createdAt,
    signalId: raw.signalId,
    title: str(raw.title),
    sourceWindow: str(raw.sourceWindow),
    ocrText: str(raw.ocrText),
    aiText: str(raw.aiText),
    tags: normalizeTags(Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : []),
  };
}

/** Saved snippets: one JSON index plus one JPEG per item, all inside the fixed collections folder. */
export class CollectionStore {
  private items: CollectionItem[] | null = null;

  constructor(private readonly dir: string, private readonly now: () => number = Date.now) {}

  private get indexPath(): string {
    return join(this.dir, INDEX_FILE);
  }

  imagePath(id: string): string {
    return join(this.dir, IMAGES_DIR, imageFileName(id));
  }

  private load(): CollectionItem[] {
    if (this.items) return this.items;
    let items: CollectionItem[] = [];
    try {
      const data: unknown = JSON.parse(readFileSync(this.indexPath, 'utf8'));
      const list = isRecord(data) && Array.isArray(data.items) ? data.items : [];
      items = list.flatMap((r) => { const it = parseItem(r); return it ? [it] : []; });
    } catch {
      items = [];
    }
    this.items = items;
    return items;
  }

  private persist(items: CollectionItem[]): void {
    mkdirSync(this.dir, { recursive: true });
    const tmp = `${this.indexPath}.tmp`;
    writeFileSync(tmp, JSON.stringify({ version: 1, items }, null, 2), 'utf8');
    renameSync(tmp, this.indexPath);
    this.items = items;
  }

  list(): CollectionItem[] {
    return [...this.load()].sort((a, b) => b.createdAt - a.createdAt);
  }

  get(id: string): CollectionItem | undefined {
    return this.load().find((it) => it.id === id);
  }

  add(input: CollectionInput): CollectionItem {
    const createdAt = this.now();
    const id = `${createdAt.toString(36)}-${randomBytes(3).toString('hex')}`;
    mkdirSync(join(this.dir, IMAGES_DIR), { recursive: true });
    writeFileSync(this.imagePath(id), input.jpeg);
    const item: CollectionItem = {
      id,
      createdAt,
      signalId: input.signalId,
      title: titleFromOcr(input.ocrText, input.fallbackTitle),
      sourceWindow: input.sourceWindow,
      ocrText: input.ocrText,
      aiText: input.aiText,
      tags: [],
    };
    this.persist([...this.load(), item]);
    return item;
  }

  setTags(id: string, tags: readonly string[]): boolean {
    const items = this.load();
    if (!items.some((it) => it.id === id)) return false;
    this.persist(items.map((it) => (it.id === id ? { ...it, tags: normalizeTags(tags) } : it)));
    return true;
  }

  remove(id: string): boolean {
    const items = this.load();
    if (!items.some((it) => it.id === id)) return false;
    this.persist(items.filter((it) => it.id !== id));
    rmSync(this.imagePath(id), { force: true });
    return true;
  }

  readImage(id: string): Buffer | null {
    if (!this.get(id)) return null;
    try {
      return readFileSync(this.imagePath(id));
    } catch {
      return null;
    }
  }

  /** Copies the pictures of `items` into `destImages`; a missing picture is skipped. */
  copyImages(items: readonly CollectionItem[], destImages: string): void {
    mkdirSync(destImages, { recursive: true });
    for (const it of items) {
      const src = this.imagePath(it.id);
      if (existsSync(src)) copyFileSync(src, join(destImages, imageFileName(it.id)));
    }
  }
}
