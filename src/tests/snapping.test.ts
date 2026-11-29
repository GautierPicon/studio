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

import { alignBoxes, distributeBoxes } from '../features/canvas/snapping';

describe('alignment', () => {
  const boxes = [
    { id: 'a', x: 0.2, y: 0.5, halfWidth: 0.1, halfHeight: 0.05 },
    { id: 'b', x: 0.5, y: 0.5, halfWidth: 0.05, halfHeight: 0.05 },
    { id: 'c', x: 0.9, y: 0.5, halfWidth: 0.05, halfHeight: 0.05 },
  ];
  it('aligns left edges to the selection bounds', () => {
    const patches = alignBoxes(boxes, 'left');
    expect(patches.b.x).toBeCloseTo(0.15);
    expect(patches.a.x).toBeCloseTo(0.2);
  });
  it('distributes equal gaps keeping the outer boxes fixed', () => {
    const patches = distributeBoxes(boxes, 'x');
    expect(patches.a.x).toBeCloseTo(0.2);
    expect(patches.c.x).toBeCloseTo(0.9);
    expect(patches.b.x).toBeCloseTo(0.575);
  });
});
