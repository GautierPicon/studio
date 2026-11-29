import type { DesignLayer } from '../../types/design';
import { keyframeId, LAYER_TRACKS, valueAt, type LayerKeyframes, type LayerTrackId, type Track } from './keyframes';

/**
 * "Animate in" and "animate out" presets. They write ordinary keyframes, so anything they make can be
 * retimed, re-eased or deleted in the timeline afterwards.
 */

export const TRANSITION_STYLES = [
  { id: 'fade', label: 'Fade' },
  { id: 'slide-up', label: 'Slide up' },
  { id: 'slide-down', label: 'Slide down' },
  { id: 'slide-left', label: 'Slide left' },
  { id: 'slide-right', label: 'Slide right' },
  { id: 'scale', label: 'Scale' },
  { id: 'pop', label: 'Pop' },
  { id: 'spin', label: 'Spin' },
  { id: 'drop', label: 'Drop' },
] as const;
export type TransitionStyle = (typeof TRANSITION_STYLES)[number]['id'];
export type TransitionMode = 'in' | 'out';

export interface TransitionOptions {
  /** Seconds the move takes. */
  duration: number;
  /** Seconds after the start (for "in") or before the end (for "out"). */
  delay: number;
  /** Overrides the style's own easing. */
  easing?: string;
}

export const DEFAULT_TRANSITION: TransitionOptions = { duration: 0.8, delay: 0 };

const SLIDE = 0.08;
const DROP = 0.35;

/** How far each property sits from its resting value at the hidden end of the move. */
type Offsets = Partial<Record<LayerTrackId, (rest: number) => number>>;
interface Spec { hidden: Offsets; easeIn: string; easeOut: string }

const SPECS: Record<TransitionStyle, Spec> = {
  fade: { hidden: { opacity: () => 0 }, easeIn: 'ease-out', easeOut: 'ease-in' },
  'slide-up': { hidden: { y: (rest) => rest + SLIDE, opacity: () => 0 }, easeIn: 'cubic-out', easeOut: 'cubic-in' },
  'slide-down': { hidden: { y: (rest) => rest - SLIDE, opacity: () => 0 }, easeIn: 'cubic-out', easeOut: 'cubic-in' },
  'slide-left': { hidden: { x: (rest) => rest + SLIDE, opacity: () => 0 }, easeIn: 'cubic-out', easeOut: 'cubic-in' },
  'slide-right': { hidden: { x: (rest) => rest - SLIDE, opacity: () => 0 }, easeIn: 'cubic-out', easeOut: 'cubic-in' },
  scale: { hidden: { scale: (rest) => rest * 0.6, opacity: () => 0 }, easeIn: 'cubic-out', easeOut: 'cubic-in' },
  pop: { hidden: { scale: () => 0 }, easeIn: 'back-out', easeOut: 'back-in' },
  spin: { hidden: { rotation: (rest) => rest - 180, scale: (rest) => rest * 0.4, opacity: () => 0 }, easeIn: 'cubic-out', easeOut: 'cubic-in' },
  drop: { hidden: { y: (rest) => rest - DROP }, easeIn: 'bounce-out', easeOut: 'quad-in' },
};

/** The easing a style uses by default for an "in" or "out" move. */
export const defaultTransitionEasing = (style: TransitionStyle, mode: TransitionMode): string => (mode === 'in' ? SPECS[style].easeIn : SPECS[style].easeOut);

/** Which properties a style animates. */
export const transitionProperties = (style: TransitionStyle): LayerTrackId[] => Object.keys(SPECS[style].hidden) as LayerTrackId[];

/**
 * The layer's keyframes with this move added. "In" runs from `delay` for `duration` seconds from the hidden state to
 * where the layer rests; "out" ends `delay` seconds before the end of the timeline, going the other way. Existing
 * keyframes inside the move's window are replaced; everything else is kept, so an "in" and an "out" can share a track.
 */
export function addTransition(layer: DesignLayer, mode: TransitionMode, style: TransitionStyle, options: TransitionOptions, timelineDuration: number): LayerKeyframes {
  const spec = SPECS[style];
  const delay = Math.max(0, Math.min(options.delay, timelineDuration));
  const duration = Math.max(0.05, Math.min(options.duration, timelineDuration - delay));
  const start = mode === 'in' ? delay : timelineDuration - delay - duration;
  const end = start + duration;
  const easing = options.easing ?? defaultTransitionEasing(style, mode);
  const result: LayerKeyframes = { ...layer.keyframes };
  for (const { id } of LAYER_TRACKS) {
    const hidden = spec.hidden[id];
    if (!hidden) continue;
    const existing: Track = layer.keyframes?.[id] ?? [];
    // where the layer rests: its value just outside the move, on the side the layer is "on screen"
    const rest = valueAt(existing, mode === 'in' ? end : start, layer[id]);
    const away = hidden(rest);
    const kept = existing.filter((keyframe) => keyframe.time < start - 1e-6 || keyframe.time > end + 1e-6);
    const pair: Track = mode === 'in'
      ? [{ id: keyframeId(), time: start, value: away, easing }, { id: keyframeId(), time: end, value: rest, easing: 'ease-in-out' }]
      : [{ id: keyframeId(), time: start, value: rest, easing }, { id: keyframeId(), time: end, value: away, easing: 'ease-in-out' }];
    result[id] = [...kept, ...pair].sort((a, b) => a.time - b.time);
  }
  return result;
}
