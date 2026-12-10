import { BrowserWindow, clipboard, ipcMain, type Display, type IpcMainEvent } from 'electron';
import { EventEmitter } from 'node:events';
import {
  CARD_CH, CARD_DEFAULT_SIZE, CARD_MIN_SIZE, placeCardNearSelection, type Box, type CardState,
} from '../../shared/aiResultCard';
import { IS_LINUX, IS_MAC, loadPage, preloadPath } from '../paths';

/** One floating result card. Events: `retry`, `settings`, `closed`. */
export class AiResultCard extends EventEmitter {
  constructor(private readonly win: BrowserWindow, private current: CardState) {
    super();
  }

  get state(): CardState {
    return this.current;
  }

  get alive(): boolean {
    return !this.win.isDestroyed();
  }

  get webContentsId(): number {
    return this.win.webContents.id;
  }

  update(patch: Partial<CardState>): void {
    this.current = { ...this.current, ...patch };
    this.push();
  }

  push(): void {
    if (!this.alive || this.win.webContents.isDestroyed()) return;
    this.win.webContents.send(CARD_CH.state, this.current);
  }

  setCaptureExcluded(on: boolean): void {
    if (IS_MAC || IS_LINUX || !this.alive) return;
    this.win.setContentProtection(on);
  }

  close(): void {
    if (this.alive) this.win.close();
  }
}

/**
 * Plain floating cards beside the selection. A card has no timer and no blur handling: it stays until the user closes
 * it. The user can drag it by its top bar and resize it from any edge; the next card opens at the last size.
 */
export class AiResultCards {
  private readonly cards = new Map<number, AiResultCard>();
  private size: { width: number; height: number } = { ...CARD_DEFAULT_SIZE };

  private readonly cardOf = (event: IpcMainEvent): AiResultCard | undefined => this.cards.get(event.sender.id);

  private readonly handlers: Array<[string, (event: IpcMainEvent) => void]> = [
    [CARD_CH.ready, (e) => this.cardOf(e)?.push()],
    [CARD_CH.close, (e) => this.cardOf(e)?.close()],
    [CARD_CH.copy, (e) => {
      const card = this.cardOf(e);
      if (card && card.state.text) clipboard.writeText(card.state.text);
    }],
    [CARD_CH.save, (e) => this.cardOf(e)?.emit('save')],
    [CARD_CH.retry, (e) => this.cardOf(e)?.emit('retry')],
    [CARD_CH.settings, (e) => this.cardOf(e)?.emit('settings')],
  ];

  constructor(private readonly bringToFront?: (w: BrowserWindow) => void) {
    for (const [channel, fn] of this.handlers) ipcMain.on(channel, fn);
  }

  open(init: CardState, selectionDip: Box, display: Display): AiResultCard {
    const area = display.workArea;
    const size = {
      width: Math.min(this.size.width, area.width),
      height: Math.min(this.size.height, area.height),
    };
    const pos = placeCardNearSelection(selectionDip, size, area);
    const win = new BrowserWindow({
      ...pos,
      ...size,
      minWidth: CARD_MIN_SIZE.width,
      minHeight: CARD_MIN_SIZE.height,
      frame: false,
      transparent: true,
      hasShadow: false,
      resizable: true,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      backgroundColor: '#00000000',
      ...(IS_MAC || IS_LINUX ? {} : { backgroundMaterial: 'acrylic' as const }),
      webPreferences: {
        preload: preloadPath('aicard'),
        spellcheck: false,
      },
    });
    const card = new AiResultCard(win, init);
    const id = win.webContents.id;
    this.cards.set(id, card);

    win.on('resized', () => {
      if (win.isDestroyed()) return;
      const [width = this.size.width, height = this.size.height] = win.getSize();
      this.size = { width, height };
    });
    win.on('closed', () => {
      this.cards.delete(id);
      card.emit('closed');
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.once('ready-to-show', () => {
      win.setAlwaysOnTop(true, 'screen-saver');
      win.showInactive();
      this.bringToFront?.(win);
    });
    void loadPage(win, 'aicard');
    return card;
  }

  setCaptureExcluded(on: boolean): void {
    for (const card of this.cards.values()) card.setCaptureExcluded(on);
  }

  closeAll(): void {
    for (const card of [...this.cards.values()]) card.close();
  }

  dispose(): void {
    for (const [channel, fn] of this.handlers) ipcMain.removeListener(channel, fn);
    this.closeAll();
  }
}
