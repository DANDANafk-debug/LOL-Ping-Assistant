import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AI_WHEEL, MIN_SELECTION_PX, isSelectionValid, normalizeSelectionRect,
  pickAiWheelSignal, placeWheelNearSelection,
} from '../../src/shared/aiSelection';
import { WHEEL } from '../../src/shared/geometry';

describe('aiSelection', () => {
  it('normalizes drag corners from any direction and clamps to viewport', () => {
    expect(normalizeSelectionRect({ x: 100.4, y: 200.6 }, { x: 250.2, y: 320.4 })).toEqual({
      x: 100, y: 201, width: 150, height: 119,
    });
    expect(normalizeSelectionRect({ x: 300, y: 400 }, { x: 100, y: 150 })).toEqual({
      x: 100, y: 150, width: 200, height: 250,
    });
    expect(normalizeSelectionRect({ x: -20, y: -10 }, { x: 2000, y: 1200 }, { width: 1920, height: 1080 })).toEqual({
      x: 0, y: 0, width: 1920, height: 1080,
    });
  });

  it('rejects tiny selections smaller than MIN_SELECTION_PX', () => {
    expect(isSelectionValid({ x: 0, y: 0, width: MIN_SELECTION_PX - 1, height: 100 })).toBe(false);
    expect(isSelectionValid({ x: 0, y: 0, width: 100, height: MIN_SELECTION_PX - 1 })).toBe(false);
    expect(isSelectionValid({ x: 0, y: 0, width: MIN_SELECTION_PX, height: MIN_SELECTION_PX })).toBe(true);
  });

  it('places the 8-signal wheel near the selection while keeping it inside screen bounds', () => {
    const viewport = { width: 1920, height: 1080 };
    const wheelSize = 420;
    const half = wheelSize / 2;

    expect(placeWheelNearSelection(
      { x: 500, y: 400, width: 200, height: 150 },
      viewport,
      wheelSize,
      { x: 700, y: 550 },
    )).toEqual({ x: 700, y: 550 });

    // Top-left corner clamp
    const tl = placeWheelNearSelection({ x: 0, y: 0, width: 80, height: 80 }, viewport, wheelSize, { x: 10, y: 10 });
    expect(tl.x).toBeGreaterThanOrEqual(half + 12);
    expect(tl.y).toBeGreaterThanOrEqual(half + 12);

    // Bottom-right corner clamp
    const br = placeWheelNearSelection(
      { x: 1800, y: 950, width: 120, height: 130 },
      viewport,
      wheelSize,
      { x: 1915, y: 1075 },
    );
    expect(br.x).toBeLessThanOrEqual(viewport.width - half - 12);
    expect(br.y).toBeLessThanOrEqual(viewport.height - half - 12);

    // Tiny viewport centers the wheel
    expect(placeWheelNearSelection({ x: 0, y: 0, width: 50, height: 50 }, { width: 300, height: 300 }, wheelSize))
      .toEqual({ x: 150, y: 150 });
  });

  it('maps wheel angles to the 8 AI signals and returns null in the center dead zone or outside the ring', () => {
    const size = WHEEL.size;
    expect(pickAiWheelSignal(0, 0, size)).toBeNull();
    expect(pickAiWheelSignal(20, -20, size)).toBeNull();
    expect(pickAiWheelSignal(0, -500, size)).toBeNull();

    const r = 140;
    const dirs: Array<[number, number, (typeof DEFAULT_AI_WHEEL)[number]]> = [
      [0, -r, 'danger'],
      [r, -r, 'push'],
      [r, 0, 'omw'],
      [r, r, 'allin'],
      [0, r, 'assist'],
      [-r, r, 'needvision'],
      [-r, 0, 'missing'],
      [-r, -r, 'enemyvision'],
    ];
    for (const [dx, dy, expected] of dirs) {
      expect(pickAiWheelSignal(dx, dy, size)).toBe(expected);
    }
  });
});
