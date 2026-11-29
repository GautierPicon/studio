import { GENERATOR_BY_ID } from '../generators';
import { isTrack, sortedTrack, type Track } from './keyframes';
import type { GeneratorId, ParameterValues } from '../../types/design';

/** Versioned so the animation model can change without breaking saved designs. */
export const ANIMATION_VERSION = 1;

export const MOTION_STYLES = [
  { value: 'drift', label: 'Drift', hint: 'The whole picture flows slowly, as if breathing' },
  { value: 'breathe', label: 'Breathe', hint: 'A gentle swell in and out' },
  { value: 'sway', label: 'Sway', hint: 'A slight rocking turn' },
  { value: 'still', label: 'Still', hint: 'The frame holds; only the light and texture evolve' },
] as const;
export type MotionStyle = (typeof MOTION_STYLES)[number]['value'];

/** Shader-side style index; -1 leaves the picture's geometry alone. */
const STYLE_INDEX: Record<MotionStyle, number> = { drift: 0, breathe: 1, sway: 2, still: -1 };

export interface AnimationSettings {
  version: typeof ANIMATION_VERSION;
  style: MotionStyle;
  /** 0 – 1. Kept small on purpose: even 1 reads as slow and quiet. */
  amount: number;
  /** 0 – 1. How much the light and texture inside the picture evolve, separate from how the whole frame moves. */
  flow: number;
  /** Loop length in seconds. The last frame flows straight back into the first. */
  duration: number;
  fps: number;
  /** True: the timeline repeats and its last frame flows into the first. False: it plays once and holds the final state. */
  loop: boolean;
  /** Keyframed generator parameters, by parameter id. */
  tracks?: Record<string, Track>;
  /** Re-seed film grain every frame, like a real strip of film. Off by default: the noise stays still while the picture moves. */
  grain: boolean;
}

export const DEFAULT_ANIMATION: AnimationSettings = { version: ANIMATION_VERSION, style: 'drift', amount: 0.4, flow: 0.6, duration: 8, fps: 24, loop: true, grain: false };

/** One-click starting points. They set the feel; every value stays editable afterwards. */
export const MOTION_PRESETS: { id: string; label: string; values: Partial<AnimationSettings> }[] = [
  { id: 'calm', label: 'Calm', values: { style: 'drift', amount: 0.3, flow: 0.45, duration: 12, grain: false } },
  { id: 'alive', label: 'Alive', values: { style: 'drift', amount: 0.6, flow: 0.85, duration: 6, grain: false } },
  { id: 'cinematic', label: 'Cinematic', values: { style: 'breathe', amount: 0.35, flow: 0.7, duration: 16, grain: true } },
];

export const ANIMATION_LIMITS = { duration: { min: 2, max: 30 }, fps: { min: 6, max: 60 } } as const;

/** Parameters that drift with the loop when a generator has them. Positions and light, never colour. */
const DRIFTING = ['lightX', 'lightY', 'lightDirection', 'horizon', 'curve', 'angle', 'spread', 'glow', 'distortion', 'shapeSize', 'overlap', 'rotation', 'falloff'];
/** How far a drifting parameter travels, as a share of its range at amount 1. */
const DRIFT_RANGE = 0.05;
const GENERATORS_AT_REST: GeneratorId[] = ['paper'];
/**
 * Evens out how much each generator's texture evolves at the same Flow setting. Contour's lines jump
 * with the smallest change to its field, while Midnight and Horizon are built from broad, calm shapes.
 */
const FLOW_SCALE: Partial<Record<GeneratorId, number>> = { contour: 0.1, midnight: 1.6, horizon: 1.8, mesh: 1.5 };

export const frameCount = (settings: AnimationSettings) => Math.max(2, Math.round(settings.duration * settings.fps));
/** Position in the loop for the whole-picture motion: wraps when looping, holds the end when playing once. */
export const phaseAtTime = (time: number, settings: AnimationSettings) => (settings.loop ? ((time / settings.duration) % 1 + 1) % 1 : Math.max(0, Math.min(1, time / settings.duration)));
/** Position in the loop, 0 ≤ phase < 1. */
export const phaseOfFrame = (frame: number, frames: number, loop = true) => (loop ? (frame % frames) / frames : Math.min(frame, frames - 1) / Math.max(1, frames - 1));

/**
 * Parameters at a point in the loop. Every term is sin(2π·phase + offset) − sin(offset), so it is exactly
 * zero at phase 0 (frame 0 matches the still design) and repeats once per loop (the last frame meets the first).
 */
export function animatedParams(generator: GeneratorId, params: ParameterValues, phase: number, settings: AnimationSettings): ParameterValues {
  if (GENERATORS_AT_REST.includes(generator) || settings.amount <= 0) return params;
  const next: ParameterValues = { ...params };
  const turn = Math.PI * 2 * phase;
  DRIFTING.forEach((id, index) => {
    const definition = GENERATOR_BY_ID[generator].parameters.find((item) => item.id === id);
    const value = params[id];
    if (!definition || typeof value !== 'number' || definition.min === undefined || definition.max === undefined) return;
    const offset = index * 1.7;
    const travel = settings.amount * DRIFT_RANGE * (definition.max - definition.min);
    next[id] = Math.max(definition.min, Math.min(definition.max, value + travel * (Math.sin(turn + offset) - Math.sin(offset))));
  });
  return next;
}

/** What the shader needs for the whole-picture motion. */
export function motionUniforms(generator: GeneratorId, settings: AnimationSettings): { style: number; amount: number; flow: number } {
  const still = GENERATORS_AT_REST.includes(generator);
  return { style: still ? -1 : STYLE_INDEX[settings.style], amount: settings.amount, flow: still ? 0 : settings.flow * (FLOW_SCALE[generator] ?? 1) };
}

/** Pixel offset that gives each frame its own grain; frame 0 is unshifted so it matches the still design. */
export function grainShiftForFrame(frame: number, settings: AnimationSettings): [number, number] {
  if (!settings.grain || frame === 0) return [0, 0];
  const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  return [Math.floor(hash(frame) * 4096), Math.floor(hash(frame + 977) * 4096)];
}

/** Validates stored settings; unknown fields are dropped and out-of-range numbers clamped. */
export function normalizeAnimation(value: unknown): { ok: true; animation: AnimationSettings } | { ok: false; error: string } {
  if (!value || typeof value !== 'object') return { ok: false, error: 'Animation data must be an object.' };
  const input = value as Record<string, unknown>;
  if (input.version !== ANIMATION_VERSION) return { ok: false, error: `Unsupported animation version: ${String(input.version)}.` };
  if (!MOTION_STYLES.some((style) => style.value === input.style)) return { ok: false, error: 'Animation style is not recognised.' };
  const number = (key: string, min: number, max: number, fallback: number) => {
    const raw = input[key];
    return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(min, Math.min(max, raw)) : fallback;
  };
  return { ok: true, animation: {
    version: ANIMATION_VERSION,
    style: input.style as MotionStyle,
    amount: number('amount', 0, 1, DEFAULT_ANIMATION.amount),
    flow: number('flow', 0, 1, DEFAULT_ANIMATION.flow),
    duration: number('duration', ANIMATION_LIMITS.duration.min, ANIMATION_LIMITS.duration.max, DEFAULT_ANIMATION.duration),
    fps: Math.round(number('fps', ANIMATION_LIMITS.fps.min, ANIMATION_LIMITS.fps.max, DEFAULT_ANIMATION.fps)),
    loop: typeof input.loop === 'boolean' ? input.loop : DEFAULT_ANIMATION.loop,
    grain: typeof input.grain === 'boolean' ? input.grain : DEFAULT_ANIMATION.grain,
    ...normalizeTracks(input.tracks),
  } };
}

/** Parameter tracks from stored data: only well-formed numeric tracks survive, in time order. */
function normalizeTracks(value: unknown): { tracks?: Record<string, Track> } {
  if (!value || typeof value !== 'object') return {};
  const tracks: Record<string, Track> = {};
  for (const [key, track] of Object.entries(value)) if (isTrack(track) && track.length > 0) tracks[key] = sortedTrack(track);
  return Object.keys(tracks).length ? { tracks } : {};
}
