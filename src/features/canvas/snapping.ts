import type { DesignLayer } from '../../types/design';

export interface Extent { width: number; height: number }
export interface Guides { x: number[]; y: number[] }
export const NO_GUIDES: Guides = { x: [], y: [] };

/** Axis-aligned size of a (possibly rotated) box, in the same units as the input. */
export function rotatedExtent(box: Extent, rotation: number): Extent {
  const angle = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  return { width: box.width * cos + box.height * sin, height: box.width * sin + box.height * cos };
}

/**
 * Snaps a box's left / centre / right (or top / middle / bottom) to the nearest target.
 * `centre` and `half` are fractions of the artboard; returns the corrected centre and the matched line, if any.
 */
export function snapAxis(centre: number, half: number, targets: number[], threshold: number): { value: number; line?: number } {
  let best: { delta: number; line: number } | undefined;
  for (const target of targets) {
    for (const offset of [-half, 0, half]) {
      const delta = target - (centre + offset);
      if (Math.abs(delta) < threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, line: target };
    }
  }
  return best ? { value: centre + best.delta, line: best.line } : { value: centre };
}

/** Edge and centre lines of the artboard plus every other layer's edges and centre. */
export function snapTargets(others: { layer: DesignLayer; extent: Extent }[], axis: 'x' | 'y', size: number): number[] {
  const targets = [0, 0.5, 1];
  for (const { layer, extent } of others) {
    const centre = axis === 'x' ? layer.x : layer.y;
    const half = (axis === 'x' ? extent.width : extent.height) / size / 2;
    targets.push(centre - half, centre, centre + half);
  }
  return targets;
}

export interface Box { id: string; x: number; y: number; halfWidth: number; halfHeight: number }
export type AlignMode = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom';
export type DistributeAxis = 'x' | 'y';

/** Union of boxes as { centre, half-size } fractions of the artboard. */
export function unionBox(boxes: Box[]): { x: number; y: number; halfWidth: number; halfHeight: number } {
  const left = Math.min(...boxes.map((box) => box.x - box.halfWidth));
  const right = Math.max(...boxes.map((box) => box.x + box.halfWidth));
  const top = Math.min(...boxes.map((box) => box.y - box.halfHeight));
  const bottom = Math.max(...boxes.map((box) => box.y + box.halfHeight));
  return { x: (left + right) / 2, y: (top + bottom) / 2, halfWidth: (right - left) / 2, halfHeight: (bottom - top) / 2 };
}

/** Position patches that align every box to the selection's bounds. */
export function alignBoxes(boxes: Box[], mode: AlignMode): Record<string, { x?: number; y?: number }> {
  const bounds = unionBox(boxes);
  const patches: Record<string, { x?: number; y?: number }> = {};
  for (const box of boxes) {
    if (mode === 'left') patches[box.id] = { x: bounds.x - bounds.halfWidth + box.halfWidth };
    else if (mode === 'right') patches[box.id] = { x: bounds.x + bounds.halfWidth - box.halfWidth };
    else if (mode === 'centre') patches[box.id] = { x: bounds.x };
    else if (mode === 'top') patches[box.id] = { y: bounds.y - bounds.halfHeight + box.halfHeight };
    else if (mode === 'bottom') patches[box.id] = { y: bounds.y + bounds.halfHeight - box.halfHeight };
    else patches[box.id] = { y: bounds.y };
  }
  return patches;
}

/** Evens out the gaps between boxes along an axis, keeping the outermost two in place. */
export function distributeBoxes(boxes: Box[], axis: DistributeAxis): Record<string, { x?: number; y?: number }> {
  if (boxes.length < 3) return {};
  const half = (box: Box) => (axis === 'x' ? box.halfWidth : box.halfHeight);
  const centre = (box: Box) => (axis === 'x' ? box.x : box.y);
  const sorted = [...boxes].sort((a, b) => centre(a) - centre(b));
  const start = centre(sorted[0]) - half(sorted[0]);
  const end = centre(sorted[sorted.length - 1]) + half(sorted[sorted.length - 1]);
  const gap = (end - start - sorted.reduce((total, box) => total + half(box) * 2, 0)) / (sorted.length - 1);
  const patches: Record<string, { x?: number; y?: number }> = {};
  let cursor = start;
  for (const box of sorted) {
    patches[box.id] = { [axis]: cursor + half(box) };
    cursor += half(box) * 2 + gap;
  }
  return patches;
}
