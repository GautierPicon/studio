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
