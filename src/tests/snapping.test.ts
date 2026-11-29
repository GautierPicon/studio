import { describe, expect, it } from 'vitest';
import { rotatedExtent, snapAxis } from '../features/canvas/snapping';

describe('snapping', () => {
  it('snaps a box edge to the nearest target within the threshold', () => {
    expect(snapAxis(0.12, 0.1, [0], 0.03)).toEqual({ value: 0.1, line: 0 });
    expect(snapAxis(0.3, 0.1, [0], 0.03)).toEqual({ value: 0.3 });
  });
  it('snaps the centre to the artboard middle', () => {
    expect(snapAxis(0.51, 0.1, [0.5], 0.02).line).toBe(0.5);
  });
  it('computes the axis-aligned extent of a rotated box', () => {
    const { width, height } = rotatedExtent({ width: 100, height: 20 }, 90);
    expect(width).toBeCloseTo(20); expect(height).toBeCloseTo(100);
  });
});
