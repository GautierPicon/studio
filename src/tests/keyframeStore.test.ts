import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_ANIMATION, normalizeAnimation, phaseAtTime, phaseOfFrame } from '../core/animation/motion';
import { valueAt, type Track } from '../core/animation/keyframes';
import { createDefaultParams } from '../core/generators';
import { createLayer } from '../core/layers/layers';
import { createDocument, validateDesign } from '../features/persistence/designs';
import { useView } from '../features/canvas/viewStore';
import { useEditorStore } from '../store/editorStore';

const k = (id: string, time: number, value: number, easing = 'linear') => ({ id, time, value, easing });
const text = () => ({ ...createLayer('t', 'text'), x: 0.5, y: 0.5 });
const layer = () => useEditorStore.getState().layers.find((item) => item.id === 't')!;

beforeEach(() => {
  useView.setState({ time: 0 });
  useEditorStore.getState().loadSnapshot({
    generator: 'midnight', seed: 1, params: createDefaultParams('midnight'), width: 1000, height: 1000,
    layers: [createLayer('art', 'artwork'), text()],
  }, 'test');
});

describe('editing keyframed values', () => {
  it('edits a plain value in place', () => {
    useEditorStore.getState().updateLayer('t', { x: 0.9 });
    expect(layer().x).toBe(0.9);
    expect(layer().keyframes).toBeUndefined();
  });

  it('turns an edit to a keyframed value into a keyframe at the playhead, leaving the resting value alone', () => {
    useEditorStore.getState().setLayerTrack('t', 'x', [k('a', 0, 0.2), k('b', 4, 0.8)]);
    useView.setState({ time: 2 });
    useEditorStore.getState().updateLayer('t', { x: 0.1, y: 0.7 });
    expect(layer().x).toBe(0.5);                       // resting value untouched
    expect(layer().y).toBe(0.7);                       // unkeyframed property edits normally
    const track = layer().keyframes!.x!;
    expect(track.map((frame) => frame.time)).toEqual([0, 2, 4]);
    expect(valueAt(track, 2, 0)).toBeCloseTo(0.1, 9);
    // editing again at the same time updates that keyframe rather than adding another
    useEditorStore.getState().updateLayer('t', { x: 0.3 });
    expect(layer().keyframes!.x).toHaveLength(3);
    expect(valueAt(layer().keyframes!.x, 2, 0)).toBeCloseTo(0.3, 9);
  });

  it('keys position changes made through updateLayers (canvas drags, align) the same way', () => {
    useEditorStore.getState().setLayerTrack('t', 'y', [k('a', 0, 0.5)]);
    useView.setState({ time: 1.5 });
    useEditorStore.getState().updateLayers({ t: { x: 0.25, y: 0.9 } }, false);
    expect(layer().x).toBe(0.25);
    expect(valueAt(layer().keyframes!.y, 1.5, 0)).toBeCloseTo(0.9, 9);
    expect(layer().y).toBe(0.5);
  });

  it('removing the last keyframe of a track returns the property to plain editing', () => {
    useEditorStore.getState().setLayerTrack('t', 'x', [k('a', 0, 0.2)]);
    useEditorStore.getState().setLayerTrack('t', 'x', null);
    expect(layer().keyframes).toBeUndefined();
    useEditorStore.getState().updateLayer('t', { x: 0.6 });
    expect(layer().x).toBe(0.6);
  });

  it('keyframes generator parameters the same way, and drops them when the generator changes', () => {
    const store = useEditorStore.getState();
    store.setParamTrack('glow', [k('a', 0, 0.2), k('b', 4, 0.9)]);
    const base = useEditorStore.getState().params.glow;
    useView.setState({ time: 4 });
    useEditorStore.getState().setParams({ glow: 0.1, grain: 0.33 });
    expect(useEditorStore.getState().params.glow).toBe(base);
    expect(useEditorStore.getState().params.grain).toBe(0.33);
    const track = useEditorStore.getState().animation!.tracks!.glow;
    expect(valueAt(track, 4, 0)).toBeCloseTo(0.1, 9);
    useEditorStore.getState().setGenerator('aurora');
    expect(useEditorStore.getState().animation?.tracks).toBeUndefined();
  });

  it('undoes a keyframe edit', () => {
    useEditorStore.getState().setLayerTrack('t', 'x', [k('a', 0, 0.2)]);
    useEditorStore.getState().undo();
    expect(layer().keyframes).toBeUndefined();
  });
});

describe('timeline settings and saving', () => {
  it('plays once or loops: phase wraps when looping and holds the end otherwise', () => {
    const loop = { ...DEFAULT_ANIMATION, duration: 8 };
    const once = { ...loop, loop: false };
    expect(phaseAtTime(10, loop)).toBeCloseTo(0.25, 9);
    expect(phaseAtTime(10, once)).toBe(1);
    expect(phaseAtTime(-1, once)).toBe(0);
    expect(phaseOfFrame(0, 24, false)).toBe(0);
    expect(phaseOfFrame(23, 24, false)).toBe(1);          // the last frame is the final state
    expect(phaseOfFrame(24, 24, true)).toBe(0);
    expect(phaseOfFrame(23, 24, true)).toBeLessThan(1);   // a loop stops a frame short
  });

  it('keeps well-formed parameter tracks in time order, drops malformed ones, and defaults loop to on', () => {
    const { loop, ...older } = DEFAULT_ANIMATION;
    expect(loop).toBe(true);
    const result = normalizeAnimation({ ...older, tracks: { glow: [k('b', 2, 1), k('a', 0, 0)], broken: [{ id: 'x', time: -3, value: 1, easing: 'linear' }], empty: [] } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.animation.loop).toBe(true);
    expect(Object.keys(result.animation.tracks ?? {})).toEqual(['glow']);
    expect(result.animation.tracks!.glow.map((frame) => frame.id)).toEqual(['a', 'b']);
    expect(normalizeAnimation({ ...older, loop: false })).toMatchObject({ animation: { loop: false } });
  });

  it('saves and reloads layer keyframes and parameter tracks, and rejects malformed ones', () => {
    const keyed = { ...text(), keyframes: { x: [k('a', 0, 0.2, 'bounce-out'), k('b', 3, 0.8, 'bezier(0.2,0,0.4,1.2)')] as Track } };
    const doc = createDocument({
      name: 'k', generator: 'midnight', seed: 1, params: createDefaultParams('midnight'), width: 1000, height: 1000, layers: [createLayer('art', 'artwork'), keyed],
      animation: { ...DEFAULT_ANIMATION, tracks: { glow: [k('g', 1, 0.5)] } },
    });
    const result = validateDesign(JSON.parse(JSON.stringify(doc)));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.document.layers[1].keyframes?.x).toHaveLength(2);
      expect(result.document.animation?.tracks?.glow).toHaveLength(1);
    }
    const broken = JSON.parse(JSON.stringify(doc));
    broken.layers[1].keyframes.x[0].easing = 'wobble';
    expect(validateDesign(broken).ok).toBe(false);
    const wrongProperty = JSON.parse(JSON.stringify(doc));
    wrongProperty.layers[1].keyframes = { colour: [k('a', 0, 1)] };
    expect(validateDesign(wrongProperty).ok).toBe(false);
  });
});
