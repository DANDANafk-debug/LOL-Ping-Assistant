export const CARD_CH = {
  ready: 'aicard:ready',
  state: 'aicard:state',
  close: 'aicard:close',
  copy: 'aicard:copy',
  save: 'aicard:save',
  retry: 'aicard:retry',
  settings: 'aicard:settings',
} as const;

export type CardStatus = 'streaming' | 'done' | 'error' | 'stopped';

export interface CardLabels {
  close: string;
  copy: string;
  copied: string;
  save: string;
  saved: string;
  retry: string;
  openSettings: string;
  waiting: string;
  stopped: string;
}

export interface CardState {
  title: string;
  status: CardStatus;
  text: string;
  error: string;
  /** Show the retry button on an error (only the newest card can retry). */
  canRetry: boolean;
  /** Show the "open settings" button on an error (missing API key). */
  needsKey: boolean;
  /** Whether this card's result has already been saved to Collections. */
  saved: boolean;
  /** Whether the save button should be offered (false until capture is available or when already saved). */
  canSave: boolean;
  labels: CardLabels;
}

export interface CardApi {
  onState(cb: (state: CardState) => void): () => void;
  ready(): void;
  close(): void;
  copy(): void;
  save(): void;
  retry(): void;
  openSettings(): void;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const CARD_DEFAULT_SIZE = { width: 380, height: 240 } as const;
export const CARD_MIN_SIZE = { width: 240, height: 120 } as const;
const CARD_GAP = 12;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/**
 * Puts a card next to the selection without covering it: right, left, below, then above, whichever fits first
 * inside `area`; otherwise the right side, pulled back into the area. All values are in DIPs.
 */
export function placeCardNearSelection(
  selection: Box,
  size: { width: number; height: number },
  area: Box,
  gap: number = CARD_GAP,
): { x: number; y: number } {
  const fitsX = (x: number): boolean => x >= area.x && x + size.width <= area.x + area.width;
  const fitsY = (y: number): boolean => y >= area.y && y + size.height <= area.y + area.height;
  const right = selection.x + selection.width + gap;
  const left = selection.x - gap - size.width;
  const below = selection.y + selection.height + gap;
  const above = selection.y - gap - size.height;

  const candidates: { x: number; y: number; ok: boolean }[] = [
    { x: right, y: selection.y, ok: fitsX(right) },
    { x: left, y: selection.y, ok: fitsX(left) },
    { x: selection.x, y: below, ok: fitsY(below) },
    { x: selection.x, y: above, ok: fitsY(above) },
  ];
  const pick = candidates.find((c) => c.ok) ?? { x: right, y: selection.y };
  return {
    x: Math.round(clamp(pick.x, area.x, area.x + area.width - size.width)),
    y: Math.round(clamp(pick.y, area.y, area.y + area.height - size.height)),
  };
}
