import type { DesignLayer, ParameterValues } from '../../types/design';
import { DEFAULT_EASING, ease, isEasing } from './easing';

/**
 * Keyframes. A keyframe pins a value at a time (seconds from the start of the timeline); the easing on a
 * keyframe shapes the segment that leaves it, as in After Effects and Figma. Before the first keyframe a
 * value holds the first one, and after the last it holds the last.
 */
export interface Keyframe {
  id: string;
  time: number;
  value: number;
  easing: string;
}
export type Track = Keyframe[];

/** The layer properties that can be keyframed. */
export const LAYER_TRACKS = [
  { id: 'x', label: 'Position X', min: 0, max: 1, step: 0.001, scale: 100, suffix: '%' },
  { id: 'y', label: 'Position Y', min: 0, max: 1, step: 0.001, scale: 100, suffix: '%' },
  { id: 'scale', label: 'Scale', min: 0, max: 10, step: 0.01, scale: 100, suffix: '%' },
  { id: 'rotation', label: 'Rotation', min: -720, max: 720, step: 0.5, scale: 1, suffix: '°' },
  { id: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.01, scale: 100, suffix: '%' },
] as const;
export type LayerTrackId = (typeof LAYER_TRACKS)[number]['id'];
export type LayerKeyframes = Partial<Record<LayerTrackId, Track>>;

/** Keyframes closer together than this (in seconds) are treated as the same moment. */
export const SAME_TIME = 0.002;

let counter = 0;
export const keyframeId = (): string => `k${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const byTime = (a: Keyframe, b: Keyframe) => a.time - b.time;

/** The value of a track at `time`; `fallback` when the track has no keyframes. */
export function valueAt(track: Track | undefined, time: number, fallback: number): number {
  if (!track || track.length === 0) return fallback;
  if (time <= track[0].time) return track[0].value;
  const last = track[track.length - 1];
  if (time >= last.time) return last.value;
  let index = 0;
  while (index < track.length - 2 && time >= track[index + 1].time) index++;
  const from = track[index];
  const to = track[index + 1];
  const span = to.time - from.time;
  if (span <= 0) return to.value;
  return from.value + (to.value - from.value) * ease(from.easing, (time - from.time) / span);
}

/** The keyframe at `time`, if there is one. */
export const keyframeAt = (track: Track | undefined, time: number): Keyframe | undefined => track?.find((keyframe) => Math.abs(keyframe.time - time) < SAME_TIME);

/** Sets the value at `time`: updates the keyframe there, or inserts one that inherits the previous keyframe's easing. */
export function upsertKeyframe(track: Track | undefined, time: number, value: number, easing?: string): Track {
  const current = track ?? [];
  const existing = keyframeAt(current, time);
  if (existing) return current.map((keyframe) => (keyframe === existing ? { ...keyframe, value } : keyframe));
  const previous = [...current].reverse().find((keyframe) => keyframe.time < time);
  return [...current, { id: keyframeId(), time, value, easing: easing ?? previous?.easing ?? DEFAULT_EASING }].sort(byTime);
}

export const removeKeyframe = (track: Track, id: string): Track => track.filter((keyframe) => keyframe.id !== id);

/** Moves a keyframe to `time` (clamped to the timeline), keeping the track in order and off other keyframes. */
export function moveKeyframe(track: Track, id: string, time: number, duration: number): Track {
  const target = Math.max(0, Math.min(duration, time));
  const others = track.filter((keyframe) => keyframe.id !== id);
  let free = target;
  // step past a keyframe already sitting there rather than merging the two
  while (others.some((keyframe) => Math.abs(keyframe.time - free) < SAME_TIME)) free += SAME_TIME * 2;
  return track.map((keyframe) => (keyframe.id === id ? { ...keyframe, time: Math.min(duration, free) } : keyframe)).sort(byTime);
}

export const updateKeyframe = (track: Track, id: string, patch: Partial<Omit<Keyframe, 'id'>>): Track =>
  track.map((keyframe) => (keyframe.id === id ? { ...keyframe, ...patch } : keyframe)).sort(byTime);

// ---------- evaluating a design at a moment ----------

/** A layer with every keyframed property set to its value at `time`. Layers without keyframes are returned as they are. */
export function layerAtTime(layer: DesignLayer, time: number): DesignLayer {
  const tracks = layer.keyframes;
  if (!tracks) return layer;
  let next: DesignLayer | undefined;
  for (const { id } of LAYER_TRACKS) {
    const track = tracks[id];
    if (!track || track.length === 0) continue;
    next ??= { ...layer };
    next[id] = valueAt(track, time, layer[id]);
  }
  return next ?? layer;
}

export const layersAtTime = (layers: DesignLayer[], time: number): DesignLayer[] =>
  layers.some((layer) => layer.keyframes) ? layers.map((layer) => layerAtTime(layer, time)) : layers;

export const hasKeyframes = (layer: DesignLayer): boolean => !!layer.keyframes && Object.values(layer.keyframes).some((track) => track && track.length > 0);

/** Generator parameters with their keyframed values at `time`. */
export function paramsAtTime(params: ParameterValues, tracks: Record<string, Track> | undefined, time: number): ParameterValues {
  if (!tracks) return params;
  let next: ParameterValues | undefined;
  for (const [key, track] of Object.entries(tracks)) {
    const base = params[key];
    if (track.length === 0 || typeof base !== 'number') continue;
    next ??= { ...params };
    next[key] = valueAt(track, time, base);
  }
  return next ?? params;
}

// ---------- validation ----------

export function isKeyframe(value: unknown): value is Keyframe {
  const keyframe = value as Partial<Keyframe> | null;
  return !!keyframe && typeof keyframe === 'object' && typeof keyframe.id === 'string' && typeof keyframe.time === 'number' && Number.isFinite(keyframe.time)
    && keyframe.time >= 0 && typeof keyframe.value === 'number' && Number.isFinite(keyframe.value) && isEasing(keyframe.easing);
}

export const isTrack = (value: unknown): value is Track => Array.isArray(value) && value.length <= 500 && value.every(isKeyframe);

export function isLayerKeyframes(value: unknown): value is LayerKeyframes {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).every(([key, track]) => LAYER_TRACKS.some((item) => item.id === key) && isTrack(track));
}

/** Tracks sorted by time, for stored data that may have been edited by hand. */
export const sortedTrack = (track: Track): Track => [...track].sort(byTime);
