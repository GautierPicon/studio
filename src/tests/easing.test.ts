import { describe, expect, it } from 'vitest';
import { bezierSpec, cubicBezier, EASING_OPTIONS, ease, isEasing, parseBezier, sampleEasing } from '../core/animation/easing';
import { layerAtTime, layersAtTime, moveKeyframe, paramsAtTime, removeKeyframe, updateKeyframe, upsertKeyframe, valueAt, type Track } from '../core/animation/keyframes';
import { addTransition, TRANSITION_STYLES } from '../core/animation/transitions';
import { createLayer } from '../core/layers/layers';

describe('easing', () => {
  it.each(EASING_OPTIONS.map((option) => option.id))('%s starts at 0 and ends at 1', (id) => {
    expect(ease(id, 0)).toBe(0);
    expect(ease(id, 1)).toBe(1);
    expect(Number.isFinite(ease(id, 0.37))).toBe(true);
  });

  it('keeps the basic curves in the right order: ease-in is behind linear, ease-out is ahead', () => {
    for (const family of ['sine', 'quad', 'cubic', 'quart', 'quint', 'expo', 'circ']) {
      expect(ease(`${family}-in`, 0.5)).toBeLessThan(0.5);
      expect(ease(`${family}-out`, 0.5)).toBeGreaterThan(0.5);
      expect(ease(`${family}-in-out`, 0.5)).toBeCloseTo(0.5, 6);
    }
    expect(ease('linear', 0.3)).toBeCloseTo(0.3, 9);
  });

  it('derives "out" as the mirror of "in"', () => {
    for (const t of [0.1, 0.4, 0.8]) expect(ease('cubic-out', t)).toBeCloseTo(1 - ease('cubic-in', 1 - t), 9);
  });

  it('slow in, slow out starts and ends slowly and is steepest in the middle', () => {
    expect(ease('slow-in-slow-out', 0.1)).toBeLessThan(0.1);
    expect(ease('slow-in-slow-out', 0.9)).toBeGreaterThan(0.9);
    expect(ease('slow-in-slow-out', 0.5)).toBeCloseTo(0.5, 3);
  });

  it('lets Back and Elastic overshoot, and Bounce touch the end more than once', () => {
    const peak = (id: string) => Math.max(...sampleEasing(id, 200).map(([, v]) => v));
    expect(peak('back-out')).toBeGreaterThan(1.05);
    expect(peak('elastic-out')).toBeGreaterThan(1.05);
    expect(Math.min(...sampleEasing('back-in', 200).map(([, v]) => v))).toBeLessThan(-0.05);
    const bounce = sampleEasing('bounce-out', 400).map(([, v]) => v);
    const touches = bounce.filter((v, i) => i > 0 && i < bounce.length - 1 && v > 0.99 && bounce[i - 1] <= v && bounce[i + 1] <= v).length;
    expect(touches).toBeGreaterThan(0);
    expect(peak('bounce-out')).toBeLessThanOrEqual(1.0001);
  });

  it('holds until the end of the segment with hold', () => {
    expect(ease('hold', 0.99)).toBe(0);
    expect(ease('hold', 1)).toBe(1);
  });

  it('solves CSS cubic Béziers: the standard ease-in-out has the known mid value, and a linear one is the identity', () => {
    expect(cubicBezier(0.42, 0, 0.58, 1)(0.5)).toBeCloseTo(0.5, 4);
    expect(cubicBezier(0.25, 0.1, 0.25, 1)(0.5)).toBeCloseTo(0.8024, 3);
    const linear = cubicBezier(0, 0, 1, 1);
    for (const t of [0.1, 0.5, 0.9]) expect(linear(t)).toBeCloseTo(t, 4);
  });

  it('round-trips custom curves as strings and rejects malformed ones', () => {
    const spec = bezierSpec(0.2, -0.4, 0.8, 1.4);
    expect(spec).toBe('bezier(0.2,-0.4,0.8,1.4)');
    expect(parseBezier(spec)).toEqual([0.2, -0.4, 0.8, 1.4]);
    expect(isEasing(spec)).toBe(true);
    expect(ease(spec, 0.5)).toBeCloseTo(0.5, 2);
    expect(parseBezier('bezier(2,0,0.5,1)')).toBeNull();   // x must stay in 0–1
    expect(isEasing('bounce')).toBe(false);
    expect(isEasing('nope')).toBe(false);
    expect(bezierSpec(2, 0, -1, 1)).toBe('bezier(1,0,0,1)');
  });

  it('falls back to the default easing for unknown names rather than throwing', () => {
    expect(Number.isFinite(ease('made-up', 0.5))).toBe(true);
  });
});

const k = (id: string, time: number, value: number, easing = 'linear') => ({ id, time, value, easing });

describe('keyframes', () => {
  const track: Track = [k('a', 1, 10), k('b', 3, 30), k('c', 4, 0)];

  it('holds the first value before and the last value after, and interpolates between', () => {
    expect(valueAt(track, 0, 99)).toBe(10);
    expect(valueAt(track, 1, 99)).toBe(10);
    expect(valueAt(track, 2, 99)).toBeCloseTo(20, 9);
    expect(valueAt(track, 3, 99)).toBe(30);
    expect(valueAt(track, 3.5, 99)).toBeCloseTo(15, 9);
    expect(valueAt(track, 10, 99)).toBe(0);
    expect(valueAt([], 2, 99)).toBe(99);
    expect(valueAt(undefined, 2, 99)).toBe(99);
  });

  it('uses the easing of the keyframe that leaves the segment', () => {
    const eased: Track = [k('a', 0, 0, 'quad-in'), k('b', 2, 100)];
    expect(valueAt(eased, 1, 0)).toBeCloseTo(25, 6);   // quad-in at 0.5 = 0.25
  });

  it('upserts: updates a keyframe at the same time, otherwise inserts in order inheriting the earlier easing', () => {
    const updated = upsertKeyframe(track, 3, 35);
    expect(updated).toHaveLength(3);
    expect(updated.find((frame) => frame.id === 'b')?.value).toBe(35);
    const inserted = upsertKeyframe([k('a', 1, 10, 'cubic-out'), k('c', 4, 0)], 2, 7);
    expect(inserted.map((frame) => frame.time)).toEqual([1, 2, 4]);
    expect(inserted[1].easing).toBe('cubic-out');
    expect(upsertKeyframe(undefined, 0.5, 1)).toHaveLength(1);
  });

  it('moves keyframes within the timeline, keeps order and does not stack two at one time', () => {
    const moved = moveKeyframe(track, 'a', 3.5, 8);
    expect(moved.map((frame) => frame.id)).toEqual(['b', 'a', 'c']);
    expect(moveKeyframe(track, 'a', -5, 8)[0].time).toBe(0);
    expect(moveKeyframe(track, 'c', 99, 8).find((frame) => frame.id === 'c')?.time).toBe(8);
    const onto = moveKeyframe(track, 'a', 3, 8);
    expect(new Set(onto.map((frame) => frame.time)).size).toBe(3);
  });

  it('removes and updates by id', () => {
    expect(removeKeyframe(track, 'b').map((frame) => frame.id)).toEqual(['a', 'c']);
    expect(updateKeyframe(track, 'b', { easing: 'bounce-out', time: 0.5 }).map((frame) => frame.id)).toEqual(['b', 'a', 'c']);
  });

  it('evaluates layers and generator parameters at a time, leaving untouched ones as they are', () => {
    const layer = { ...createLayer('t', 'text'), x: 0.5, keyframes: { x: [k('a', 0, 0.2), k('b', 2, 0.8)] } };
    const plain = createLayer('p', 'text');
    expect(layerAtTime(layer, 1).x).toBeCloseTo(0.5, 9);
    expect(layerAtTime(layer, 1).y).toBe(layer.y);
    expect(layerAtTime(plain, 1)).toBe(plain);
    const all = layersAtTime([layer, plain], 2);
    expect(all[0].x).toBeCloseTo(0.8, 9);
    expect(all[1]).toBe(plain);
    const list = [plain];
    expect(layersAtTime(list, 1)).toBe(list);
    const params = { glow: 0.2, name: 'x' };
    expect(paramsAtTime(params, { glow: [k('a', 0, 0), k('b', 2, 1)], missing: [k('c', 0, 1)] }, 1).glow).toBeCloseTo(0.5, 9);
    expect(paramsAtTime(params, undefined, 1)).toBe(params);
  });
});

describe('animate in / out', () => {
  const layer = { ...createLayer('t', 'text'), x: 0.5, y: 0.5, opacity: 1, scale: 1 };

  it.each(TRANSITION_STYLES.map((style) => style.id))('%s in starts hidden and settles exactly where the layer rests', (style) => {
    const keyframes = addTransition(layer, 'in', style, { duration: 1, delay: 0.5 }, 6);
    const animated = { ...layer, keyframes };
    const start = layerAtTime(animated, 0);
    const done = layerAtTime(animated, 1.5);
    const after = layerAtTime(animated, 6);
    for (const prop of ['x', 'y', 'scale', 'rotation', 'opacity'] as const) {
      expect(done[prop]).toBeCloseTo(layer[prop], 9);
      expect(after[prop]).toBeCloseTo(layer[prop], 9);
    }
    const moved = (['x', 'y', 'scale', 'rotation', 'opacity'] as const).some((prop) => Math.abs(start[prop] - layer[prop]) > 1e-6);
    expect(moved).toBe(true);
  });

  it('holds the hidden state through the delay', () => {
    const faded = { ...layer, keyframes: addTransition(layer, 'in', 'fade', { duration: 1, delay: 2 }, 6) };
    expect(layerAtTime(faded, 0).opacity).toBe(0);
    expect(layerAtTime(faded, 1.9).opacity).toBe(0);
    expect(layerAtTime(faded, 3).opacity).toBe(1);
  });

  it('shares a track between an in and an out, whichever is added first', () => {
    const inFirst = addTransition({ ...layer, keyframes: addTransition(layer, 'in', 'fade', { duration: 1, delay: 0 }, 8) }, 'out', 'fade', { duration: 1, delay: 0 }, 8);
    const outFirst = addTransition({ ...layer, keyframes: addTransition(layer, 'out', 'fade', { duration: 1, delay: 0 }, 8) }, 'in', 'fade', { duration: 1, delay: 0 }, 8);
    for (const keyframes of [inFirst, outFirst]) {
      const l = { ...layer, keyframes };
      expect(layerAtTime(l, 0).opacity).toBe(0);
      expect(layerAtTime(l, 4).opacity).toBe(1);
      expect(layerAtTime(l, 8).opacity).toBe(0);
      expect(layerAtTime(l, 7.5).opacity).toBeGreaterThan(0);
      expect(layerAtTime(l, 7.5).opacity).toBeLessThan(1);
    }
  });

  it('clamps a move that would not fit, and respects a chosen easing', () => {
    const keyframes = addTransition(layer, 'in', 'fade', { duration: 99, delay: 1, easing: 'hold' }, 3);
    const times = (keyframes.opacity ?? []).map((frame) => frame.time);
    expect(Math.max(...times)).toBeLessThanOrEqual(3);
    expect(keyframes.opacity?.[0].easing).toBe('hold');
  });
});
