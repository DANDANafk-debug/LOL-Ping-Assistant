import { BrowserWindow, ipcMain, screen, type Display, type IpcMainEvent, type Rectangle } from 'electron';
import { EventEmitter } from 'node:events';
import { AI_SIGNAL_ORDER, type AiSignalId } from '../../shared/aiAssistant';
import {
  isSelectionValid, normalizeSelectionRect, placeWheelNearSelection,
  type SelectionPoint, type SelectionRect,
} from '../../shared/aiSelection';
import type { HelperEvent } from '../../shared/protocol';
import { SELECTION_CH, type SelectionOverlayConfig } from '../../shared/selectionIpc';
import { physicalToLocal, type DisplayMap } from '../coords';
import { overlayBounds } from '../overlayManager';
import { IS_LINUX, IS_MAC, loadPage, preloadPath } from '../paths';

export interface AiSelectionPick {
  displayId: number;
  localRect: SelectionRect;
  physRect: SelectionRect;
  wheelCenter: SelectionPoint;
  signalId: AiSignalId;
}

type SelectionState = 'idle' | 'dragging' | 'wheel';

const AI_SIGNALS = new Set<string>(AI_SIGNAL_ORDER);
const isAiSignalId = (v: unknown): v is AiSignalId => typeof v === 'string' && AI_SIGNALS.has(v);

/**
 * Full-screen dimmed crosshair box-selection overlay + 8-signal AI wheel.
 * Drives `wheelOpen`/`wheelMove`/`wheelRelease`/`cancel` for `wheel === 'ask'`, then takes mouse/Esc input
 * while the 8-signal wheel is open.
 */
export class AiSelectionOverlay extends EventEmitter {
  private win: BrowserWindow | null = null;
  private maps: DisplayMap[] = [];
  private state: SelectionState = 'idle';
  private activeDisplay: { id: number; bounds: Rectangle } | null = null;
  private startLocal: SelectionPoint = { x: 0, y: 0 };
  private startPhys: SelectionPoint = { x: 0, y: 0 };
  private localRect: SelectionRect = { x: 0, y: 0, width: 0, height: 0 };
  private physRect: SelectionRect = { x: 0, y: 0, width: 0, height: 0 };
  private wheelCenter: SelectionPoint = { x: 0, y: 0 };
  private lastViewport: { width: number; height: number } = { width: 0, height: 0 };
  private lastMove: SelectionPoint | null = null;
  private loaded = false;
  private started = false;

  private readonly onPick = (event: IpcMainEvent, rawSignal: unknown): void => {
    if (!this.isOwnSender(event.sender) || this.state !== 'wheel' || !isAiSignalId(rawSignal)) return;
    const displayId = this.activeDisplay?.id;
    if (displayId === undefined) {
      this.cancel();
      return;
    }
    const pick: AiSelectionPick = {
      displayId,
      localRect: this.localRect,
      physRect: this.physRect,
      wheelCenter: this.wheelCenter,
      signalId: rawSignal,
    };
    this.hideAndReset(true);
    this.emit('picked', pick);
  };

  private readonly onCancel = (event: IpcMainEvent): void => {
    if (!this.isOwnSender(event.sender)) return;
    this.cancel();
  };

  constructor(
    private config: SelectionOverlayConfig,
    private readonly bringToFront?: (w: BrowserWindow) => void,
  ) {
    super();
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    ipcMain.on(SELECTION_CH.pick, this.onPick);
    ipcMain.on(SELECTION_CH.cancel, this.onCancel);
    this.refreshMaps();
    const [primary] = screen.getAllDisplays();
    if (primary) this.ensureWindow(primary);
  }

  updateConfig(config: SelectionOverlayConfig): void {
    this.config = config;
    this.sendToWin(SELECTION_CH.config, config);
  }

  setCaptureExcluded(on: boolean): void {
    if (IS_MAC || IS_LINUX) return;
    if (this.win && !this.win.isDestroyed()) this.win.setContentProtection(on);
  }

  /**
   * Handles helper events belonging to the AI box-selection gesture. Returns true if consumed, false if the event
   * belongs to `OverlayManager` (ping/emote).
   */
  handleHelperEvent(ev: HelperEvent): boolean {
    if (ev.type === 'cancel') {
      if (this.state === 'idle') return false;
      this.cancel();
      return true;
    }
    if (
      (ev.type !== 'wheelOpen' && ev.type !== 'wheelMove' && ev.type !== 'wheelRelease')
      || ev.wheel !== 'ask'
    ) {
      return false;
    }

    if (ev.type === 'wheelOpen') {
      this.emit('dragStart');
      this.refreshMaps();
      const local = physicalToLocal(ev.x, ev.y, this.maps);
      const display = local ? screen.getAllDisplays().find((d) => d.id === local.displayId) : undefined;
      if (!local || !display) return true;
      const win = this.ensureWindow(display);
      const bounds = overlayBounds(display);
      win.setBounds(bounds);
      win.setIgnoreMouseEvents(false);
      win.setAlwaysOnTop(true, 'screen-saver');
      win.showInactive();
      this.activeDisplay = { id: display.id, bounds };
      this.startLocal = { x: local.x, y: local.y };
      this.startPhys = { x: ev.x, y: ev.y };
      this.lastViewport = { width: bounds.width, height: bounds.height };
      this.lastMove = null;
      this.state = 'dragging';
      this.sendToWin(SELECTION_CH.start, {
        point: this.startLocal,
        viewport: this.lastViewport,
      });
      return true;
    }

    if (this.state !== 'dragging' || !this.activeDisplay) return true;
    const local = physicalToLocal(ev.x, ev.y, this.maps, this.activeDisplay.id);
    if (!local) return true;

    if (ev.type === 'wheelMove') {
      this.lastMove = { x: local.x, y: local.y };
      this.sendToWin(SELECTION_CH.move, { point: this.lastMove });
      return true;
    }

    const viewport = { width: this.activeDisplay.bounds.width, height: this.activeDisplay.bounds.height };
    const localRect = normalizeSelectionRect(this.startLocal, { x: local.x, y: local.y }, viewport);
    if (!isSelectionValid(localRect)) {
      this.cancel();
      return true;
    }

    this.localRect = localRect;
    this.physRect = normalizeSelectionRect(this.startPhys, { x: ev.x, y: ev.y });
    this.wheelCenter = placeWheelNearSelection(localRect, viewport, this.config.wheelSizePx, { x: local.x, y: local.y });
    this.state = 'wheel';
    this.emit('wheelState', true);
    if (this.win && !this.win.isDestroyed()) {
      this.win.setAlwaysOnTop(true, 'screen-saver');
      this.win.focus();
      this.bringToFront?.(this.win);
      this.sendToWin(SELECTION_CH.wheel, { rect: this.localRect, wheelCenter: this.wheelCenter });
    }
    return true;
  }

  cancel(): void {
    const wasWheel = this.state === 'wheel';
    this.hideAndReset(wasWheel);
  }

  destroy(): void {
    if (this.started) {
      ipcMain.removeListener(SELECTION_CH.pick, this.onPick);
      ipcMain.removeListener(SELECTION_CH.cancel, this.onCancel);
      this.started = false;
    }
    this.state = 'idle';
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.loaded = false;
    this.win = null;
  }

  private hideAndReset(emitWheelClosed: boolean): void {
    this.state = 'idle';
    this.activeDisplay = null;
    this.lastMove = null;
    this.sendToWin(SELECTION_CH.reset);
    if (this.win && !this.win.isDestroyed() && this.win.isVisible()) {
      this.win.hide();
    }
    if (emitWheelClosed) this.emit('wheelState', false);
  }

  private sendToWin<T>(channel: string, payload?: T): void {
    if (!this.loaded || !this.win || this.win.isDestroyed()) return;
    if (payload === undefined) this.win.webContents.send(channel);
    else this.win.webContents.send(channel, payload);
  }

  private isOwnSender(sender: Electron.WebContents): boolean {
    return Boolean(this.win && !this.win.isDestroyed() && this.win.webContents === sender);
  }

  private refreshMaps(): void {
    const displays = screen.getAllDisplays();
    this.maps = displays.map((d) => (IS_MAC || IS_LINUX
      ? { id: d.id, dip: d.bounds, phys: d.bounds, scale: 1 }
      : { id: d.id, dip: d.bounds, phys: screen.dipToScreenRect(null, d.bounds), scale: d.scaleFactor }));
  }

  private ensureWindow(display: Display): BrowserWindow {
    if (this.win && !this.win.isDestroyed() && !this.win.webContents.isCrashed()) {
      return this.win;
    }
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.loaded = false;

    const win = new BrowserWindow({
      ...overlayBounds(display),
      transparent: true,
      backgroundColor: '#00000000',
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: true,
      skipTaskbar: true,
      hasShadow: false,
      alwaysOnTop: true,
      enableLargerThanScreen: true,
      show: false,
      type: IS_MAC ? 'panel' : 'toolbar',
      webPreferences: {
        preload: preloadPath('selection'),
        backgroundThrottling: false,
        autoplayPolicy: 'no-user-gesture-required',
        spellcheck: false,
      },
    });
    if (IS_LINUX) win.setVisibleOnAllWorkspaces(true);
    if (IS_MAC) {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
      win.setHiddenInMissionControl(true);
    }
    const wc = win.webContents;
    wc.on('did-finish-load', () => {
      if (wc.isDestroyed()) return;
      this.loaded = true;
      wc.send(SELECTION_CH.config, this.config);
      if (this.state === 'dragging') {
        wc.send(SELECTION_CH.start, { point: this.startLocal, viewport: this.lastViewport });
        if (this.lastMove) wc.send(SELECTION_CH.move, { point: this.lastMove });
      } else if (this.state === 'wheel') {
        wc.send(SELECTION_CH.wheel, { rect: this.localRect, wheelCenter: this.wheelCenter });
      }
    });
    win.on('blur', () => {
      if (this.state === 'wheel') this.cancel();
    });
    void loadPage(win, 'selection');
    this.win = win;
    return win;
  }
}
