/**
 * Easing curves. An easing maps progress through a segment (0 → 1) to how far the value has travelled
 * (0 → 1); it can overshoot, as Back and Elastic do. Curves are stored as strings so they save as plain JSON:
 * a name from the list below, or `bezier(x1,y1,x2,y2)` for a custom cubic curve.
 */

export type EasingFn = (t: number) => number;

const PI = Math.PI;

// ---------- the classic families ----------

/** Each family is written as its "in" curve; "out" and "in-out" are derived from it. */
const FAMILIES: Record<string, EasingFn> = {
  sine: (t) => 1 - Math.cos((t * PI) / 2),
  quad: (t) => t * t,
  cubic: (t) => t ** 3,
  quart: (t) => t ** 4,
  quint: (t) => t ** 5,
  expo: (t) => (t === 0 ? 0 : 2 ** (10 * t - 10)),
  circ: (t) => 1 - Math.sqrt(1 - t * t),
  back: (t) => 2.70158 * t ** 3 - 1.70158 * t * t,
  elastic: (t) => (t === 0 || t === 1 ? t : -(2 ** (10 * t - 10)) * Math.sin((t * 10 - 10.75) * ((2 * PI) / 3))),
  bounce: (t) => 1 - bounceOut(1 - t),
};

function bounceOut(t: number): number {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
}

const outOf = (easeIn: EasingFn): EasingFn => (t) => 1 - easeIn(1 - t);
const inOutOf = (easeIn: EasingFn): EasingFn => (t) => (t < 0.5 ? easeIn(t * 2) / 2 : 1 - easeIn((1 - t) * 2) / 2);

// ---------- cubic Bézier, as in CSS ----------

/** Solves a CSS-style cubic Bézier: x is time, y is progress. Newton's method, with bisection as the safety net. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): EasingFn {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (s: number) => ((ax * s + bx) * s + cx) * s;
  const sampleY = (s: number) => ((ay * s + by) * s + cy) * s;
  const slopeX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const error = sampleX(s) - t;
      if (Math.abs(error) < 1e-6) return sampleY(s);
      const slope = slopeX(s);
      if (Math.abs(slope) < 1e-6) break;
      s -= error / slope;
    }
    let low = 0, high = 1;
    s = t;
    for (let i = 0; i < 24 && high - low > 1e-7; i++) {
      if (sampleX(s) < t) low = s; else high = s;
      s = (low + high) / 2;
    }
    return sampleY(s);
  };
}

// ---------- the catalogue ----------

export interface EasingOption { id: string; label: string; group: string }

const CSS_CURVES: Record<string, [number, number, number, number]> = {
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
  // named for how they feel
  'slow-in-slow-out': [0.65, 0, 0.35, 1],
  'fast-out-slow-in': [0.4, 0, 0.2, 1],
  'slow-out-fast-in': [0.8, 0, 0.9, 0.6],
};

const SPECIAL: Record<string, EasingFn> = {
  linear: (t) => t,
  /** Holds the start value, then jumps at the end of the segment. */
  hold: (t) => (t >= 1 ? 1 : 0),
  /** Pulls back before launching, then settles with a small overshoot. */
  anticipate: inOutOf(FAMILIES.back),
  smoother: (t) => t * t * t * (t * (t * 6 - 15) + 10),
};

const FAMILY_LABELS: Record<string, string> = { sine: 'Sine', quad: 'Quad', cubic: 'Cubic', quart: 'Quart', quint: 'Quint', expo: 'Expo', circ: 'Circ', back: 'Back', elastic: 'Elastic', bounce: 'Bounce' };
const MODE_LABELS = { in: 'Ease in', out: 'Ease out', 'in-out': 'Ease in out' } as const;

export const EASING_OPTIONS: EasingOption[] = [
  { id: 'linear', label: 'Linear', group: 'Basic' },
  { id: 'ease', label: 'Ease', group: 'Basic' },
  { id: 'ease-in', label: 'Ease in', group: 'Basic' },
  { id: 'ease-out', label: 'Ease out', group: 'Basic' },
  { id: 'ease-in-out', label: 'Ease in out', group: 'Basic' },
  { id: 'slow-in-slow-out', label: 'Slow in, slow out', group: 'Basic' },
  { id: 'fast-out-slow-in', label: 'Fast out, slow in', group: 'Basic' },
  { id: 'slow-out-fast-in', label: 'Slow out, fast in', group: 'Basic' },
  { id: 'smoother', label: 'Smoother step', group: 'Basic' },
  { id: 'hold', label: 'Hold (step)', group: 'Basic' },
  ...Object.keys(FAMILY_LABELS).flatMap((family) => (['in', 'out', 'in-out'] as const).map((mode) => ({ id: `${family}-${mode}`, label: `${FAMILY_LABELS[family]} · ${MODE_LABELS[mode]}`, group: FAMILY_LABELS[family] }))),
  { id: 'anticipate', label: 'Anticipate', group: 'Back' },
];

export const DEFAULT_EASING = 'ease-in-out';

const BEZIER = /^bezier\(\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*\)$/;

/** `bezier(x1,y1,x2,y2)` as a string, with x clamped to the 0–1 range CSS requires. */
export const bezierSpec = (x1: number, y1: number, x2: number, y2: number): string => {
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return `bezier(${round(Math.max(0, Math.min(1, x1)))},${round(y1)},${round(Math.max(0, Math.min(1, x2)))},${round(y2)})`;
};

export function parseBezier(spec: string): [number, number, number, number] | null {
  const match = BEZIER.exec(spec);
  if (!match) return null;
  const values = match.slice(1).map(Number) as [number, number, number, number];
  return values.every(Number.isFinite) && values[0] >= 0 && values[0] <= 1 && values[2] >= 0 && values[2] <= 1 ? values : null;
}

export const isEasing = (spec: unknown): spec is string => typeof spec === 'string' && (EASING_OPTIONS.some((option) => option.id === spec) || parseBezier(spec) !== null);

const cache = new Map<string, EasingFn>();

/** The function for an easing string. Unknown names fall back to the default rather than breaking playback. */
export function easingFn(spec: string): EasingFn {
  let fn = cache.get(spec);
  if (fn) return fn;
  const bezier = parseBezier(spec);
  if (bezier) fn = cubicBezier(...bezier);
  else if (SPECIAL[spec]) fn = SPECIAL[spec];
  else if (CSS_CURVES[spec]) fn = cubicBezier(...CSS_CURVES[spec]);
  else {
    const [, family, mode] = /^([a-z]+)-(in-out|in|out)$/.exec(spec) ?? [];
    const base = FAMILIES[family];
    fn = base ? (mode === 'out' ? outOf(base) : mode === 'in-out' ? inOutOf(base) : base) : easingFn(DEFAULT_EASING);
  }
  cache.set(spec, fn);
  return fn;
}

/** Eased progress for t in [0, 1]. Inputs outside the range are clamped. */
export const ease = (spec: string, t: number): number => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return easingFn(spec)(t);
};

/** The curve as a list of [t, value] points, for drawing. */
export const sampleEasing = (spec: string, steps = 48): [number, number][] => Array.from({ length: steps + 1 }, (_, i) => [i / steps, ease(spec, i / steps)]);
