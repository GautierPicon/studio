import type { DesignLayer } from '../../types/design';

export const LAYER_MOTIONS = [
  { value: 'none', label: 'None' },
  { value: 'float', label: 'Float' },
  { value: 'drift', label: 'Drift' },
  { value: 'pulse', label: 'Pulse' },
  { value: 'sway', label: 'Sway' },
  { value: 'fade', label: 'Fade' },
  { value: 'spin', label: 'Spin' },
] as const;
export type LayerMotionStyle = (typeof LAYER_MOTIONS)[number]['value'];

export interface LayerMotion {
  style: LayerMotionStyle;
  /** 0 – 1. Kept small at 1: a layer travels a few percent of the canvas, never across it. */
  amount: number;
  /** 0 – 1. Where in the loop this layer starts, so several layers don't move in lockstep. */
  offset: number;
}

export const DEFAULT_LAYER_MOTION: LayerMotion = { style: 'float', amount: 0.5, offset: 0 };

/** Layers that have nothing sensible to move: the artwork has its own motion, fills and paper cover the canvas. */
export const canMoveLayer = (layer: DesignLayer): boolean => layer.kind !== 'artwork' && layer.kind !== 'texture' && layer.kind !== 'solid' && layer.kind !== 'group';

/** How far a layer travels at amount 1, as fractions of the canvas / of itself. */
const TRAVEL = { float: 0.025, drift: 0.02, pulse: 0.1, sway: 8, fade: 0.55 } as const;

export const isLayerMotion = (value: unknown): value is LayerMotion => {
  const motion = value as Partial<LayerMotion> | null;
  return !!motion && typeof motion === 'object' && LAYER_MOTIONS.some((item) => item.value === motion.style)
    && typeof motion.amount === 'number' && Number.isFinite(motion.amount) && typeof motion.offset === 'number' && Number.isFinite(motion.offset);
};

/**
 * The layer at a point in the loop. Each term is sin(2π·phase + start) − sin(start), so it is zero at phase 0
 * (frame 0 is the still design) and repeats once per loop (the last frame flows into the first).
 */
export function animateLayer(layer: DesignLayer, phase: number): DesignLayer {
  const motion = layer.motion;
  if (!motion || motion.style === 'none' || !canMoveLayer(layer)) return layer;
  const amount = Math.max(0, Math.min(1, motion.amount));
  const start = Math.PI * 2 * motion.offset;
  const turn = Math.PI * 2 * phase + start;
  const wave = Math.sin(turn) - Math.sin(start);
  const wave90 = Math.cos(turn) - Math.cos(start);
  switch (motion.style) {
    case 'float': return { ...layer, x: layer.x + wave90 * TRAVEL.float * 0.5 * amount, y: layer.y + wave * TRAVEL.float * amount };
    case 'drift': return { ...layer, x: layer.x + wave90 * TRAVEL.drift * amount, y: layer.y + wave * TRAVEL.drift * amount };
    case 'pulse': return { ...layer, scale: layer.scale * (1 + wave * TRAVEL.pulse * amount) };
    case 'sway': return { ...layer, rotation: layer.rotation + wave * TRAVEL.sway * amount };
    // opacity dips and returns: 1 at the start of the loop, never below 1 − TRAVEL.fade
    case 'fade': return { ...layer, opacity: layer.opacity * (1 - TRAVEL.fade * amount * 0.5 * (1 - Math.cos(turn - start))) };
    // one full turn per loop, so it lands exactly where it began
    case 'spin': return { ...layer, rotation: layer.rotation + 360 * phase };
    default: return layer;
  }
}

/** Every layer at a point in the loop; layers without motion are returned as they are. */
export const animateLayers = (layers: DesignLayer[], phase: number): DesignLayer[] => (phase === 0 ? layers : layers.map((layer) => animateLayer(layer, phase)));

export const layersHaveMotion = (layers: DesignLayer[]): boolean => layers.some((layer) => layer.motion && layer.motion.style !== 'none' && canMoveLayer(layer));
