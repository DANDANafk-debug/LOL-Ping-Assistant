import { describe, expect, it } from 'vitest';
import { CARD_DEFAULT_SIZE, placeCardNearSelection } from '../../src/shared/aiResultCard';

const area = { x: 0, y: 0, width: 1920, height: 1040 };
const size = CARD_DEFAULT_SIZE;

describe('placeCardNearSelection', () => {
  it('puts the card to the right of the selection, top-aligned, with a gap', () => {
    const sel = { x: 100, y: 200, width: 300, height: 80 };
    expect(placeCardNearSelection(sel, size, area)).toEqual({ x: 412, y: 200 });
  });

  it('moves to the left when the right side does not fit', () => {
    const sel = { x: 1500, y: 200, width: 400, height: 80 };
    expect(placeCardNearSelection(sel, size, area)).toEqual({ x: 1500 - 12 - size.width, y: 200 });
  });

  it('goes below, then above, when neither side fits', () => {
    const wide = { x: 20, y: 100, width: 1880, height: 100 };
    expect(placeCardNearSelection(wide, size, area)).toEqual({ x: 20, y: 212 });
    const low = { x: 20, y: 900, width: 1880, height: 100 };
    expect(placeCardNearSelection(low, size, area)).toEqual({ x: 20, y: 900 - 12 - size.height });
  });

  it('never leaves the work area', () => {
    const sel = { x: 100, y: 1000, width: 200, height: 30 };
    const p = placeCardNearSelection(sel, size, area);
    expect(p.y + size.height).toBeLessThanOrEqual(area.y + area.height);
    expect(p.x).toBeGreaterThanOrEqual(area.x);
    const full = { x: 0, y: 0, width: 1920, height: 1040 };
    const q = placeCardNearSelection(full, size, area);
    expect(q.x + size.width).toBeLessThanOrEqual(1920);
    expect(q.y + size.height).toBeLessThanOrEqual(1040);
    expect(q.x).toBeGreaterThanOrEqual(0);
    expect(q.y).toBeGreaterThanOrEqual(0);
  });

  it('works on a secondary display with an offset origin', () => {
    const second = { x: -1920, y: 0, width: 1920, height: 1040 };
    const sel = { x: -1000, y: 300, width: 200, height: 60 };
    expect(placeCardNearSelection(sel, size, second)).toEqual({ x: -788, y: 300 });
  });
});
