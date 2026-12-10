import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiSelectionOverlay, type AiSelectionPick } from '../../src/main/ai/selectionOverlay';
import { SELECTION_CH, type SelectionOverlayConfig } from '../../src/shared/selectionIpc';

type Rect = { x: number; y: number; width: number; height: number };

const h = vi.hoisted(() => ({
  windows: [] as Array<{
    bounds: Rect;
    visible: boolean;
    focused: boolean;
    destroyed: boolean;
    emit: (event: string) => boolean;
    webContents: { send: ReturnType<typeof vi.fn>; emit: (event: string) => boolean };
  }>,
  ipcOn: new Map<string, Array<(event: unknown, ...args: unknown[]) => void>>(),
  displays: [{ id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }],
}));

vi.mock('electron', async () => {
  const { EventEmitter: Emitter } = await import('node:events');
  class FakeWindow extends Emitter {
    bounds: Rect;
    visible = false;
    focused = false;
    destroyed = false;
    readonly webContents = Object.assign(new Emitter(), {
      send: vi.fn(),
      isDestroyed: () => false,
      isCrashed: () => false,
    });
    constructor(opts: Rect) {
      super();
      this.bounds = { x: opts.x, y: opts.y, width: opts.width, height: opts.height };
      h.windows.push(this as unknown as (typeof h.windows)[number]);
    }
    loadURL(): Promise<void> { return Promise.resolve(); }
    loadFile(): Promise<void> { return Promise.resolve(); }
    setBounds(r: Rect): void { this.bounds = r; }
    setIgnoreMouseEvents(): void {}
    setAlwaysOnTop(): void {}
    setVisibleOnAllWorkspaces(): void {}
    setHiddenInMissionControl(): void {}
    showInactive(): void { this.visible = true; }
    hide(): void { this.visible = false; }
    focus(): void { this.focused = true; }
    isVisible(): boolean { return this.visible; }
    isDestroyed(): boolean { return this.destroyed; }
    destroy(): void { this.destroyed = true; }
  }
  return {
    BrowserWindow: FakeWindow,
    app: { isPackaged: false, getAppPath: () => 'C:\\app' },
    ipcMain: {
      on: (channel: string, fn: (event: unknown, ...args: unknown[]) => void) => {
        const list = h.ipcOn.get(channel) ?? [];
        list.push(fn);
        h.ipcOn.set(channel, list);
      },
      removeListener: (channel: string, fn: (event: unknown, ...args: unknown[]) => void) => {
        const list = h.ipcOn.get(channel);
        if (!list) return;
        h.ipcOn.set(channel, list.filter((x) => x !== fn));
      },
    },
    screen: {
      getAllDisplays: () => h.displays,
      getPrimaryDisplay: () => h.displays[0],
      dipToScreenRect: (_win: unknown, r: Rect) => r,
    },
  };
});

const CFG: SelectionOverlayConfig = {
  wheelSizePx: 420,
  colourblindPings: false,
  volume: 70,
  muted: false,
  tickSound: true,
  labels: {
    danger: 'Spot Pitfalls',
    push: 'Next Steps',
    omw: 'Bookmark',
    assist: 'Translate',
    needvision: 'Add Background',
    allin: 'Go Deeper',
    missing: 'Explain',
    enemyvision: 'Devil’s Advocate',
  },
  centerTitle: 'AI',
  selectionHint: 'Drag',
  wheelHint: 'Pick',
};

function emitIpc(channel: string, sender: unknown, ...args: unknown[]): void {
  for (const fn of h.ipcOn.get(channel) ?? []) fn({ sender }, ...args);
}

describe('AiSelectionOverlay', () => {
  beforeEach(() => {
    h.windows.length = 0;
    h.ipcOn.clear();
  });

  it('ignores non-ask wheel events and starts/moves/cancels on ask drags', () => {
    const overlay = new AiSelectionOverlay(CFG);
    overlay.start();
    const win = h.windows[0];
    win.webContents.emit('did-finish-load');

    expect(overlay.handleHelperEvent({ type: 'wheelOpen', x: 100, y: 100, wheel: 'ping' })).toBe(false);
    expect(win.visible).toBe(false);

    expect(overlay.handleHelperEvent({ type: 'wheelOpen', x: 100, y: 100, wheel: 'ask' })).toBe(true);
    expect(win.visible).toBe(true);
    expect(win.webContents.send).toHaveBeenCalledWith(SELECTION_CH.start, {
      point: { x: 100, y: 100 },
      viewport: { width: 1920, height: process.platform === 'win32' ? 1079 : 1080 },
    });

    expect(overlay.handleHelperEvent({ type: 'wheelMove', x: 260, y: 240, wheel: 'ask' })).toBe(true);
    expect(win.webContents.send).toHaveBeenCalledWith(SELECTION_CH.move, { point: { x: 260, y: 240 } });

    expect(overlay.handleHelperEvent({ type: 'cancel' })).toBe(true);
    expect(win.visible).toBe(false);
    expect(win.webContents.send).toHaveBeenCalledWith(SELECTION_CH.reset);
    overlay.destroy();
  });

  it('cancels automatically when the dragged selection is too small', () => {
    const wheelStates: boolean[] = [];
    const overlay = new AiSelectionOverlay(CFG);
    overlay.on('wheelState', (open: boolean) => wheelStates.push(open));
    overlay.start();
    const win = h.windows[0];
    win.webContents.emit('did-finish-load');

    overlay.handleHelperEvent({ type: 'wheelOpen', x: 100, y: 100, wheel: 'ask' });
    overlay.handleHelperEvent({ type: 'wheelRelease', x: 108, y: 106, wheel: 'ask' });

    expect(win.visible).toBe(false);
    expect(wheelStates).toEqual([]);
    expect(win.webContents.send).not.toHaveBeenCalledWith(SELECTION_CH.wheel, expect.anything());
    overlay.destroy();
  });

  it('opens the 8-signal wheel on valid release and emits picked on valid slice click', () => {
    const wheelStates: boolean[] = [];
    const picks: AiSelectionPick[] = [];
    const bringToFront = vi.fn();
    const overlay = new AiSelectionOverlay(CFG, bringToFront);
    overlay.on('wheelState', (open: boolean) => wheelStates.push(open));
    overlay.on('picked', (pick: AiSelectionPick) => picks.push(pick));
    overlay.start();
    const win = h.windows[0];
    win.webContents.emit('did-finish-load');

    overlay.handleHelperEvent({ type: 'wheelOpen', x: 120, y: 140, wheel: 'ask' });
    overlay.handleHelperEvent({ type: 'wheelRelease', x: 420, y: 340, wheel: 'ask' });

    expect(win.visible).toBe(true);
    expect(win.focused).toBe(true);
    expect(bringToFront).toHaveBeenCalledWith(win);
    expect(wheelStates).toEqual([true]);
    expect(win.webContents.send).toHaveBeenCalledWith(SELECTION_CH.wheel, {
      rect: { x: 120, y: 140, width: 300, height: 200 },
      wheelCenter: { x: 420, y: 340 },
    });

    // Invalid signal id is ignored.
    emitIpc(SELECTION_CH.pick, win.webContents, 'bogus');
    expect(picks).toHaveLength(0);
    expect(win.visible).toBe(true);

    // Valid pick closes overlay, restores wheelState=false, and emits pick.
    emitIpc(SELECTION_CH.pick, win.webContents, 'danger');
    expect(win.visible).toBe(false);
    expect(wheelStates).toEqual([true, false]);
    expect(picks).toEqual([{
      displayId: 1,
      localRect: { x: 120, y: 140, width: 300, height: 200 },
      physRect: { x: 120, y: 140, width: 300, height: 200 },
      wheelCenter: { x: 420, y: 340 },
      signalId: 'danger',
    }]);
    overlay.destroy();
  });

  it('cancels the open wheel on IPC cancel or window blur', () => {
    const wheelStates: boolean[] = [];
    const overlay = new AiSelectionOverlay(CFG);
    overlay.on('wheelState', (open: boolean) => wheelStates.push(open));
    overlay.start();
    const win = h.windows[0];
    win.webContents.emit('did-finish-load');

    overlay.handleHelperEvent({ type: 'wheelOpen', x: 100, y: 100, wheel: 'ask' });
    overlay.handleHelperEvent({ type: 'wheelRelease', x: 350, y: 350, wheel: 'ask' });
    emitIpc(SELECTION_CH.cancel, win.webContents);
    expect(win.visible).toBe(false);
    expect(wheelStates).toEqual([true, false]);

    overlay.handleHelperEvent({ type: 'wheelOpen', x: 100, y: 100, wheel: 'ask' });
    overlay.handleHelperEvent({ type: 'wheelRelease', x: 350, y: 350, wheel: 'ask' });
    win.emit('blur');
    expect(win.visible).toBe(false);
    expect(wheelStates).toEqual([true, false, true, false]);
    overlay.destroy();
  });
});
