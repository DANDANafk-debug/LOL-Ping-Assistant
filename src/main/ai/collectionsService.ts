import { BrowserWindow, clipboard, dialog, ipcMain, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildMarkdown, COLLECTION_CH, normalizeTags,
  type CollectionItem, type CollectionLabels, type ExportResult,
} from '../../shared/aiCollections';
import { IS_LINUX, IS_MAC, loadPage, preloadPath } from '../paths';
import type { CollectionStore } from './collectionStore';

const pad = (n: number): string => String(n).padStart(2, '0');
const stamp = (d: Date): string =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

/** The Collections window, its IPC, and Markdown export. */
export class CollectionsService {
  private win: BrowserWindow | null = null;

  constructor(
    private readonly store: CollectionStore,
    private readonly labels: () => CollectionLabels,
  ) {
    const own = (e: IpcMainInvokeEvent | IpcMainEvent): boolean => this.win !== null && !this.win.isDestroyed()
      && e.sender.id === this.win.webContents.id;
    ipcMain.handle(COLLECTION_CH.labels, (e): CollectionLabels | null => (own(e) ? this.labels() : null));
    ipcMain.handle(COLLECTION_CH.list, (e): CollectionItem[] => (own(e) ? this.store.list() : []));
    ipcMain.handle(COLLECTION_CH.image, (e, id: unknown): string | null => {
      if (!own(e) || typeof id !== 'string') return null;
      const buf = this.store.readImage(id);
      return buf ? `data:image/jpeg;base64,${buf.toString('base64')}` : null;
    });
    ipcMain.handle(COLLECTION_CH.remove, (e, id: unknown) => {
      if (own(e) && typeof id === 'string' && this.store.remove(id)) this.notifyChanged();
    });
    ipcMain.handle(COLLECTION_CH.setTags, (e, id: unknown, tags: unknown) => {
      if (!own(e) || typeof id !== 'string' || !Array.isArray(tags)) return;
      const clean = normalizeTags(tags.filter((t): t is string => typeof t === 'string'));
      if (this.store.setTags(id, clean)) this.notifyChanged();
    });
    ipcMain.on(COLLECTION_CH.copy, (e, text: unknown) => {
      if (own(e) && typeof text === 'string' && text.length <= 2_000_000) clipboard.writeText(text);
    });
    ipcMain.handle(COLLECTION_CH.exportItems, (e, ids: unknown): Promise<ExportResult> | ExportResult => {
      if (!own(e) || !Array.isArray(ids)) return { ok: false, cancelled: false, message: '' };
      const wanted = new Set(ids.filter((i): i is string => typeof i === 'string'));
      return this.exportItems(this.store.list().filter((it) => wanted.has(it.id)));
    });
  }

  notifyChanged(): void {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(COLLECTION_CH.changed);
  }

  open(): void {
    if (this.win && !this.win.isDestroyed()) {
      if (this.win.isMinimized()) this.win.restore();
      this.win.show();
      this.win.focus();
      return;
    }
    const win = new BrowserWindow({
      width: 980,
      height: 680,
      minWidth: 640,
      minHeight: 420,
      title: this.labels().title,
      autoHideMenuBar: true,
      show: false,
      backgroundColor: IS_LINUX ? '#f5f6f8' : '#00000000',
      ...(IS_MAC ? { vibrancy: 'under-window' as const, visualEffectState: 'active' as const }
        : IS_LINUX ? {}
          : { backgroundMaterial: 'acrylic' as const }),
      webPreferences: { preload: preloadPath('collections'), spellcheck: false },
    });
    this.win = win;
    win.removeMenu();
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.once('ready-to-show', () => { win.show(); win.focus(); });
    win.on('closed', () => { if (this.win === win) this.win = null; });
    void loadPage(win, 'collections');
  }

  /**
   * Exports `items` (all when omitted) to a new folder the user picks: `collections.md` plus `images/`.
   * The picture paths in the Markdown are relative, so the folder can be moved as a whole.
   */
  async exportItems(items: CollectionItem[] = this.store.list()): Promise<ExportResult> {
    const l = this.labels();
    if (items.length === 0) return { ok: false, cancelled: false, message: l.emptyTitle };
    const options = { properties: ['openDirectory' as const, 'createDirectory' as const], title: l.export };
    const parent = this.win && !this.win.isDestroyed()
      ? await dialog.showOpenDialog(this.win, options)
      : await dialog.showOpenDialog(options);
    const base = parent.filePaths[0];
    if (parent.canceled || !base) return { ok: false, cancelled: true, message: '' };
    try {
      const dir = join(base, `lolPing-collections-${stamp(new Date())}`);
      mkdirSync(dir, { recursive: true });
      this.store.copyImages(items, join(dir, 'images'));
      writeFileSync(join(dir, 'collections.md'), buildMarkdown(items, l), 'utf8');
      shell.showItemInFolder(join(dir, 'collections.md'));
      return { ok: true, dir, count: items.length };
    } catch (err) {
      return { ok: false, cancelled: false, message: err instanceof Error ? err.message : l.exportFailed };
    }
  }
}
