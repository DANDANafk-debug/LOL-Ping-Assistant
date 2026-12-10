import type { AiSignalId } from './aiAssistant';
import { WHEEL, pickSlice } from './geometry';

export const MIN_SELECTION_PX = 16;

/** Clockwise from North (12 o'clock), matching League's default 8-slice wheel. */
export const DEFAULT_AI_WHEEL: readonly AiSignalId[] = [
  'danger', 'push', 'omw', 'allin', 'assist', 'needvision', 'missing', 'enemyvision',
];

export interface SelectionPoint {
  x: number;
  y: number;
}

export interface SelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SelectionViewport {
  width: number;
  height: number;
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Normalizes any two drag corners into a non-negative integer rectangle, clamped to `viewport` when given. */
export function normalizeSelectionRect(
  start: SelectionPoint,
  end: SelectionPoint,
  viewport?: SelectionViewport,
): SelectionRect {
  let left = Math.round(Math.min(start.x, end.x));
  let top = Math.round(Math.min(start.y, end.y));
  let right = Math.round(Math.max(start.x, end.x));
  let bottom = Math.round(Math.max(start.y, end.y));
  if (viewport) {
    const maxW = Math.max(0, Math.round(viewport.width));
    const maxH = Math.max(0, Math.round(viewport.height));
    left = clamp(left, 0, maxW);
    right = clamp(right, 0, maxW);
    top = clamp(top, 0, maxH);
    bottom = clamp(bottom, 0, maxH);
  }
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

export function isSelectionValid(rect: SelectionRect, minPx: number = MIN_SELECTION_PX): boolean {
  return rect.width >= minPx && rect.height >= minPx;
}

const WHEEL_MARGIN_PX = 12;

/**
 * Places the 8-signal wheel near the release corner (or right edge of the selection) while keeping the entire wheel
 * inside the display viewport.
 */
export function placeWheelNearSelection(
  rect: SelectionRect,
  viewport: SelectionViewport,
  wheelSizePx: number,
  releasePoint?: SelectionPoint,
): SelectionPoint {
  const half = wheelSizePx / 2;
  const pad = WHEEL_MARGIN_PX;
  const targetX = releasePoint ? releasePoint.x : rect.x + rect.width;
  const targetY = releasePoint ? releasePoint.y : rect.y + rect.height / 2;

  const x = viewport.width <= wheelSizePx + pad * 2
    ? Math.round(viewport.width / 2)
    : Math.round(clamp(targetX, half + pad, viewport.width - half - pad));
  const y = viewport.height <= wheelSizePx + pad * 2
    ? Math.round(viewport.height / 2)
    : Math.round(clamp(targetY, half + pad, viewport.height - half - pad));

  return { x, y };
}

const OUTER_RING_SLOP_PX = 12;

/** Picks which of the 8 AI signals corresponds to offset `(dx, dy)` from the wheel centre, or null outside/in centre. */
export function pickAiWheelSignal(
  dx: number,
  dy: number,
  wheelSizePx: number,
  wheelOrder: readonly AiSignalId[] = DEFAULT_AI_WHEEL,
): AiSignalId | null {
  const scale = wheelSizePx / WHEEL.size;
  const innerR = WHEEL.innerR * scale;
  const outerR = WHEEL.outerR * scale + OUTER_RING_SLOP_PX;
  if (Math.hypot(dx, dy) > outerR) return null;
  const slice = pickSlice(dx, dy, innerR);
  return slice >= 0 && slice < wheelOrder.length ? wheelOrder[slice] : null;
}
