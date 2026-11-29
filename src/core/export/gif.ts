/** Animated GIF writer: shared 256-colour palette, ordered dithering, variable-width LZW. */

const PALETTE_SIZE = 256;
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
/** Dither strength in 8-bit levels. A little under one 5-bit step keeps gradients smooth without visible texture. */
const DITHER = 10;
const MAX_CODE = 4095;

/** Median-cut palette from RGBA samples, as 256 × RGB bytes. */
export function buildPalette(samples: Uint8ClampedArray[]): Uint8Array {
  const histogram = new Uint32Array(32768);
  for (const sample of samples) for (let i = 0; i < sample.length; i += 4) histogram[((sample[i] >> 3) << 10) | ((sample[i + 1] >> 3) << 5) | (sample[i + 2] >> 3)]++;
  let colours: number[] = [];
  histogram.forEach((count, key) => { if (count) colours.push(key); });
  const channel = (key: number, axis: number) => (axis === 0 ? key >> 10 : axis === 1 ? (key >> 5) & 31 : key & 31);
  let boxes: number[][] = [colours];
  while (boxes.length < PALETTE_SIZE) {
    // split the box that is widest along any channel, at the count-weighted median
    let target = -1;
    let widest = 0;
    let axis = 0;
    boxes.forEach((box, index) => {
      if (box.length < 2) return;
      for (let a = 0; a < 3; a++) {
        let low = 31, high = 0;
        for (const key of box) { const v = channel(key, a); if (v < low) low = v; if (v > high) high = v; }
        if (high - low > widest) { widest = high - low; target = index; axis = a; }
      }
    });
    if (target < 0) break;
    const box = boxes[target].sort((a, b) => channel(a, axis) - channel(b, axis));
    const total = box.reduce((sum, key) => sum + histogram[key], 0);
    let running = 0;
    let cut = 1;
    for (let i = 0; i < box.length - 1; i++) { running += histogram[box[i]]; cut = i + 1; if (running >= total / 2) break; }
    boxes = [...boxes.slice(0, target), box.slice(0, cut), box.slice(cut), ...boxes.slice(target + 1)];
  }
  const palette = new Uint8Array(PALETTE_SIZE * 3);
  boxes.forEach((box, index) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (const key of box) { const w = histogram[key]; r += (key >> 10) * w; g += ((key >> 5) & 31) * w; b += (key & 31) * w; n += w; }
    if (!n) return;
    palette[index * 3] = Math.round((r / n) * 8 + 4);
    palette[index * 3 + 1] = Math.round((g / n) * 8 + 4);
    palette[index * 3 + 2] = Math.round((b / n) * 8 + 4);
  });
  return palette;
}

class ByteSink {
  private chunks: Uint8Array[] = [];
  private buffer = new Uint8Array(1 << 16);
  private length = 0;
  byte(value: number) { if (this.length === this.buffer.length) this.flush(); this.buffer[this.length++] = value; }
  word(value: number) { this.byte(value & 255); this.byte(value >> 8); }
  bytes(values: ArrayLike<number>) { for (let i = 0; i < values.length; i++) this.byte(values[i]); }
  text(value: string) { for (let i = 0; i < value.length; i++) this.byte(value.charCodeAt(i)); }
  private flush() { this.chunks.push(this.buffer.slice(0, this.length)); this.length = 0; }
  blob(): Blob { this.flush(); return new Blob(this.chunks as BlobPart[], { type: 'image/gif' }); }
}

/** Variable-width LZW, as GIF defines it. Returns the packed bytes, not yet split into sub-blocks. */
export function lzwEncode(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clear = 1 << minCodeSize;
  const end = clear + 1;
  const out: number[] = [];
  let bits = 0, bitCount = 0;
  const emit = (code: number, width: number) => {
    bits |= code << bitCount;
    bitCount += width;
    while (bitCount >= 8) { out.push(bits & 255); bits >>>= 8; bitCount -= 8; }
  };
  // (prefix, byte) → code, with a generation stamp so a reset doesn't clear a million entries
  const table = new Int32Array(1 << 20);
  const stamp = new Uint32Array(1 << 20);
  let generation = 1;
  let next = end + 1;
  let width = minCodeSize + 1;
  emit(clear, width);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const byte = indices[i];
    const key = (prefix << 8) | byte;
    if (stamp[key] === generation) { prefix = table[key]; continue; }
    emit(prefix, width);
    if (next <= MAX_CODE) {
      stamp[key] = generation;
      table[key] = next++;
      if (next > (1 << width) && width < 12) width++;
    } else {
      emit(clear, width);
      generation++;
      next = end + 1;
      width = minCodeSize + 1;
    }
    prefix = byte;
  }
  emit(prefix, width);
  emit(end, width);
  if (bitCount > 0) out.push(bits & 255);
  return Uint8Array.from(out);
}

export class GifEncoder {
  private sink = new ByteSink();
  private cache = new Int16Array(32768).fill(-1);
  private pending: Uint8Array;

  /** `loop` false makes the GIF play once and stop on its last frame. */
  constructor(private width: number, private height: number, private palette: Uint8Array, delayMs: number, loop = true) {
    this.pending = new Uint8Array(width * height);
    const { sink } = this;
    sink.text('GIF89a');
    sink.word(width); sink.word(height);
    sink.byte(0xf7); sink.byte(0); sink.byte(0);
    sink.bytes(palette);
    // loop forever (a GIF with no loop extension plays once)
    if (loop) { sink.byte(0x21); sink.byte(0xff); sink.byte(11); sink.text('NETSCAPE2.0'); sink.byte(3); sink.byte(1); sink.word(0); sink.byte(0); }
    this.delay = Math.max(2, Math.round(delayMs / 10));
  }
  private delay: number;

  private nearest(key: number): number {
    const cached = this.cache[key];
    if (cached >= 0) return cached;
    const r = ((key >> 10) << 3) + 4, g = (((key >> 5) & 31) << 3) + 4, b = ((key & 31) << 3) + 4;
    let best = 0, bestDistance = Infinity;
    for (let i = 0; i < PALETTE_SIZE; i++) {
      const dr = this.palette[i * 3] - r, dg = this.palette[i * 3 + 1] - g, db = this.palette[i * 3 + 2] - b;
      const distance = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (distance < bestDistance) { bestDistance = distance; best = i; }
    }
    return (this.cache[key] = best);
  }

  addFrame(rgba: Uint8ClampedArray): void {
    const { width, height, sink, pending } = this;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const offset = (BAYER[((y & 7) << 3) | (x & 7)] / 64 - 0.5) * DITHER;
        const r = Math.max(0, Math.min(255, rgba[i] + offset)) >> 3;
        const g = Math.max(0, Math.min(255, rgba[i + 1] + offset)) >> 3;
        const b = Math.max(0, Math.min(255, rgba[i + 2] + offset)) >> 3;
        pending[y * width + x] = this.nearest((r << 10) | (g << 5) | b);
      }
    }
    sink.byte(0x21); sink.byte(0xf9); sink.byte(4); sink.byte(0x04); sink.word(this.delay); sink.byte(0); sink.byte(0);
    sink.byte(0x2c); sink.word(0); sink.word(0); sink.word(width); sink.word(height); sink.byte(0);
    sink.byte(8);
    const data = lzwEncode(pending);
    for (let i = 0; i < data.length; i += 255) {
      const size = Math.min(255, data.length - i);
      sink.byte(size);
      sink.bytes(data.subarray(i, i + size));
    }
    sink.byte(0);
  }

  finish(): Blob { this.sink.byte(0x3b); return this.sink.blob(); }
}
