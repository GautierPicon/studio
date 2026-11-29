import { describe, expect, it } from 'vitest';
import { animateLayer, animateLayers, canMoveLayer, isLayerMotion, layersHaveMotion } from '../core/animation/layerMotion';
import { MOTION_PRESETS, normalizeAnimation } from '../core/animation/motion';
import { createLayer } from '../core/layers/layers';
import { validateDesign, createDocument } from '../features/persistence/designs';
import { createDefaultParams } from '../core/generators';
import type { DesignLayer } from '../types/design';

const withMotion = (style: DesignLayer['motion'] extends infer M ? (M extends { style: infer S } ? S : never) : never, extra = {}): DesignLayer => ({
  ...createLayer('t', 'text'), x: 0.4, y: 0.6, motion: { style, amount: 1, offset: 0.3, ...extra },
});

describe('per-layer motion', () => {
  it.each(['float', 'drift', 'pulse', 'sway', 'fade', 'spin'] as const)('%s starts exactly at the still layer and returns to it at the end of the loop', (style) => {
    const layer = withMotion(style);
    const start = animateLayer(layer, 0);
    const end = animateLayer(layer, 1);
    for (const key of ['x', 'y', 'scale', 'opacity'] as const) {
      expect(start[key]).toBeCloseTo(layer[key], 9);
      expect(end[key]).toBeCloseTo(layer[key], 9);
    }
    // a full turn lands on the same angle
    expect(((end.rotation - layer.rotation) % 360 + 360) % 360).toBeCloseTo(0, 6);
    expect(start.rotation).toBeCloseTo(layer.rotation, 9);
  });

  it('actually moves partway through the loop, by a modest amount', () => {
    const float = animateLayer(withMotion('float'), 0.25);
    expect(Math.hypot(float.x - 0.4, float.y - 0.6)).toBeGreaterThan(0.001);
    expect(Math.hypot(float.x - 0.4, float.y - 0.6)).toBeLessThan(0.1);
    expect(animateLayer(withMotion('pulse'), 0.25).scale).not.toBe(1);
    expect(animateLayer(withMotion('spin'), 0.5).rotation).toBeCloseTo(180, 6);
    const faded = animateLayer(withMotion('fade', { offset: 0 }), 0.5);
    expect(faded.opacity).toBeLessThan(1);
    expect(faded.opacity).toBeGreaterThan(0.4);
  });

  it('staggers layers with the start offset', () => {
    const a = animateLayer(withMotion('float', { offset: 0 }), 0.25);
    const b = animateLayer(withMotion('float', { offset: 0.5 }), 0.25);
    expect(a.y).not.toBeCloseTo(b.y, 4);
  });

  it('leaves layers with nothing to move alone', () => {
    const solid = { ...createLayer('s', 'solid'), motion: { style: 'float' as const, amount: 1, offset: 0 } };
    expect(canMoveLayer(solid)).toBe(false);
    expect(animateLayer(solid, 0.3)).toBe(solid);
    const still = createLayer('t', 'text');
    expect(animateLayer(still, 0.3)).toBe(still);
    expect(animateLayers([still], 0.5)[0]).toBe(still);
    expect(layersHaveMotion([still])).toBe(false);
    expect(layersHaveMotion([withMotion('sway')])).toBe(true);
  });

  it('validates the stored shape, and saved designs keep layer motion', () => {
    expect(isLayerMotion({ style: 'float', amount: 0.5, offset: 0 })).toBe(true);
    expect(isLayerMotion({ style: 'wobble', amount: 0.5, offset: 0 })).toBe(false);
    expect(isLayerMotion({ style: 'float', amount: 'x', offset: 0 })).toBe(false);
    const layers = [createLayer('art', 'artwork'), withMotion('drift')];
    const doc = createDocument({ name: 'm', generator: 'midnight', seed: 1, params: createDefaultParams('midnight'), width: 1000, height: 1000, layers });
    const result = validateDesign(JSON.parse(JSON.stringify(doc)));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document.layers[1].motion).toEqual({ style: 'drift', amount: 1, offset: 0.3 });
    const broken = JSON.parse(JSON.stringify(doc));
    broken.layers[1].motion = { style: 'nope', amount: 1, offset: 0 };
    expect(validateDesign(broken).ok).toBe(false);
  });
});

describe('motion presets', () => {
  it('are valid settings that differ from each other', () => {
    const base = { version: 1, style: 'drift', amount: 0.4, flow: 0.6, duration: 8, fps: 24, grain: false };
    const results = MOTION_PRESETS.map((preset) => normalizeAnimation({ ...base, ...preset.values }));
    for (const result of results) expect(result.ok).toBe(true);
    expect(new Set(MOTION_PRESETS.map((preset) => JSON.stringify(preset.values))).size).toBe(MOTION_PRESETS.length);
  });
});

describe('Lunar lighting switch', () => {
  it('is a toggle that defaults on, and designs saved without it still load with lighting on', async () => {
    const { GENERATOR_BY_ID } = await import('../core/generators');
    const toggle = GENERATOR_BY_ID.lunar.parameters.find((item) => item.id === 'lighting');
    expect(toggle).toMatchObject({ kind: 'toggle', section: 'Lighting' });
    expect(GENERATOR_BY_ID.lunar.defaults.lighting).toBe(true);
    const { lighting, ...older } = GENERATOR_BY_ID.lunar.defaults;
    expect(lighting).toBe(true);
    const doc = createDocument({ name: 'old', generator: 'lunar', seed: 1, params: older, width: 1000, height: 1000, layers: [createLayer('art', 'artwork')] });
    const result = validateDesign(JSON.parse(JSON.stringify(doc)));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document.params.lighting).toBe(true);
    const off = createDocument({ name: 'off', generator: 'lunar', seed: 1, params: { ...older, lighting: false }, width: 1000, height: 1000, layers: [createLayer('art', 'artwork')] });
    const reloaded = validateDesign(JSON.parse(JSON.stringify(off)));
    expect(reloaded.ok && reloaded.document.params.lighting).toBe(false);
  });
});
