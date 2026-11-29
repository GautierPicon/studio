import { describe, expect, it } from 'vitest';
import { animatedParams, DEFAULT_ANIMATION, frameCount, grainShiftForFrame, motionUniforms, normalizeAnimation, phaseOfFrame } from '../core/animation/motion';
import { createDefaultParams } from '../core/generators';
import { buildPalette, lzwEncode } from '../core/export/gif';
import { muxWebM } from '../core/export/webm';

/** Reference GIF LZW decoder, so the encoder is checked against the format rather than against itself. */
function lzwDecode(data: Uint8Array, minCodeSize = 8): number[] {
  const clear = 1 << minCodeSize;
  const end = clear + 1;
  let table: number[][] = [];
  const reset = () => { table = Array.from({ length: clear }, (_, i) => [i]); table.push([], []); };
  reset();
  const out: number[] = [];
  let width = minCodeSize + 1, bits = 0, count = 0, position = 0;
  let previous: number[] | null = null;
  while (position < data.length || count >= width) {
    while (count < width && position < data.length) { bits |= data[position++] << count; count += 8; }
    if (count < width) break;
    const code = bits & ((1 << width) - 1);
    bits >>>= width; count -= width;
    if (code === clear) { reset(); width = minCodeSize + 1; previous = null; continue; }
    if (code === end) break;
    let entry: number[];
    if (code < table.length) entry = table[code];
    else if (previous) entry = [...previous, previous[0]];
    else throw new Error('bad code');
    out.push(...entry);
    if (previous) table.push([...previous, entry[0]]);
    if (table.length === (1 << width) && width < 12) width++;
    previous = entry;
  }
  return out;
}

describe('animation settings', () => {
  it('starts every motion term at zero so frame 0 matches the still design', () => {
    const params = createDefaultParams('midnight');
    for (const amount of [0.2, 1]) expect(animatedParams('midnight', params, 0, { ...DEFAULT_ANIMATION, amount })).toEqual(params);
  });

  it('is periodic: the loop returns to where it started', () => {
    const params = createDefaultParams('solar');
    const settings = { ...DEFAULT_ANIMATION, amount: 1 };
    const start = animatedParams('solar', params, 0, settings);
    const end = animatedParams('solar', params, 1, settings);
    for (const key of Object.keys(start)) {
      if (typeof start[key] === 'number') expect(end[key] as number).toBeCloseTo(start[key] as number, 9);
    }
  });

  it('moves lights by a small share of their range and keeps them inside it', () => {
    const params = { ...createDefaultParams('midnight'), lightX: 0.6 };
    const mid = animatedParams('midnight', params, 0.25, { ...DEFAULT_ANIMATION, amount: 1 });
    expect(mid.lightX).not.toBe(params.lightX);
    expect(Math.abs((mid.lightX as number) - (params.lightX as number))).toBeLessThan(0.15);
    expect(mid.lightX as number).toBeLessThanOrEqual(1.2);
    // and a parameter already at its limit is clamped rather than pushed past it
    const pinned = animatedParams('midnight', { ...params, lightX: 1.2 }, 0.25, { ...DEFAULT_ANIMATION, amount: 1 });
    expect(pinned.lightX as number).toBeLessThanOrEqual(1.2);
  });

  it('leaves paper and zero-amount designs untouched', () => {
    const paper = createDefaultParams('paper');
    expect(animatedParams('paper', paper, 0.4, { ...DEFAULT_ANIMATION, amount: 1 })).toBe(paper);
    expect(motionUniforms('paper', DEFAULT_ANIMATION).style).toBe(-1);
    const params = createDefaultParams('midnight');
    expect(animatedParams('midnight', params, 0.4, { ...DEFAULT_ANIMATION, amount: 0 })).toBe(params);
  });

  it('drives texture evolution separately from whole-frame motion, evened out per generator', () => {
    const settings = { ...DEFAULT_ANIMATION, flow: 0.5 };
    expect(motionUniforms('aurora', settings).flow).toBe(0.5);
    expect(motionUniforms('contour', settings).flow).toBeLessThan(motionUniforms('aurora', settings).flow);
    expect(motionUniforms('midnight', settings).flow).toBeGreaterThan(motionUniforms('aurora', settings).flow);
    expect(motionUniforms('paper', settings).flow).toBe(0);
    // Still holds the frame but lets the texture evolve
    expect(motionUniforms('aurora', { ...settings, style: 'still' })).toMatchObject({ style: -1, flow: 0.5 });
  });

  it('fills in flow for designs saved before it existed', () => {
    const { flow, ...legacy } = DEFAULT_ANIMATION;
    expect(flow).toBeGreaterThan(0);
    expect(normalizeAnimation(legacy)).toMatchObject({ ok: true, animation: { flow: DEFAULT_ANIMATION.flow } });
    expect(normalizeAnimation({ ...legacy, flow: 7 })).toMatchObject({ animation: { flow: 1 } });
  });

  it('counts frames, wraps phases and gives each frame its own grain', () => {
    expect(frameCount({ ...DEFAULT_ANIMATION, duration: 8, fps: 24 })).toBe(192);
    expect(phaseOfFrame(192, 192)).toBe(0);
    expect(phaseOfFrame(48, 192)).toBe(0.25);
    expect(grainShiftForFrame(0, DEFAULT_ANIMATION)).toEqual([0, 0]);
    // noise is still by default; switching it on gives each frame its own grain
    expect(DEFAULT_ANIMATION.grain).toBe(false);
    expect(grainShiftForFrame(5, DEFAULT_ANIMATION)).toEqual([0, 0]);
    const animated = { ...DEFAULT_ANIMATION, grain: true };
    expect(grainShiftForFrame(0, animated)).toEqual([0, 0]);
    expect(grainShiftForFrame(1, animated)).not.toEqual(grainShiftForFrame(2, animated));
  });

  it('validates stored settings and clamps their numbers', () => {
    expect(normalizeAnimation({ ...DEFAULT_ANIMATION, duration: 500, amount: 3, fps: 1 })).toMatchObject({ ok: true, animation: { duration: 30, amount: 1, fps: 6 } });
    expect(normalizeAnimation({ ...DEFAULT_ANIMATION, version: 9 }).ok).toBe(false);
    expect(normalizeAnimation({ ...DEFAULT_ANIMATION, style: 'spin' }).ok).toBe(false);
    expect(normalizeAnimation(null).ok).toBe(false);
  });
});

describe('GIF encoding', () => {
  it('round-trips pixel indices through LZW, including across dictionary resets', () => {
    const noisy = Uint8Array.from({ length: 40000 }, (_, i) => (i * 2654435761 >>> 24) & 255);
    const flat = new Uint8Array(5000).fill(7);
    const ramp = Uint8Array.from({ length: 3000 }, (_, i) => Math.floor(i / 12) % 256);
    for (const input of [noisy, flat, ramp, Uint8Array.of(3)]) expect(lzwDecode(lzwEncode(input))).toEqual(Array.from(input));
  });

  it('builds a palette that reproduces the dominant colours', () => {
    const sample = new Uint8ClampedArray(400);
    for (let i = 0; i < 100; i++) sample.set(i < 50 ? [250, 10, 10, 255] : [10, 10, 250, 255], i * 4);
    const palette = buildPalette([sample]);
    const entries = Array.from({ length: 256 }, (_, i) => [palette[i * 3], palette[i * 3 + 1], palette[i * 3 + 2]]);
    expect(entries.some(([r, g, b]) => r > 230 && g < 30 && b < 30)).toBe(true);
    expect(entries.some(([r, g, b]) => b > 230 && r < 30 && g < 30)).toBe(true);
  });
});

describe('WebM muxing', () => {
  it('writes an EBML header and a segment holding one cluster per keyframe', async () => {
    const data = (n: number) => new Uint8Array(n).fill(1);
    const blob = muxWebM([
      { data: data(10), timeMs: 0, key: true }, { data: data(5), timeMs: 42, key: false },
      { data: data(10), timeMs: 83, key: true },
    ], 320, 200, 125);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    expect(hex).toContain('18538067');
    expect(hex.match(/1f43b675/g)).toHaveLength(2);
    expect(blob.type).toBe('video/webm');
  });
});

describe('GIF looping', () => {
  const hasLoopExtension = async (loop: boolean) => {
    const { GifEncoder } = await import('../core/export/gif');
    const palette = new Uint8Array(768);
    const encoder = new GifEncoder(2, 2, palette, 100, loop);
    encoder.addFrame(new Uint8ClampedArray(16).fill(255));
    const bytes = new Uint8Array(await encoder.finish().arrayBuffer());
    return new TextDecoder('latin1').decode(bytes).includes('NETSCAPE2.0');
  };
  it('repeats forever when looping, and plays once when not', async () => {
    expect(await hasLoopExtension(true)).toBe(true);
    expect(await hasLoopExtension(false)).toBe(false);
  });
});
