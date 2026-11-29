/** WebM (VP9) video: frames are encoded with WebCodecs and written into a minimal Matroska container. */

const CODEC = 'vp09.00.10.08';
/** A new cluster (and keyframe) this often, in seconds. */
const KEYFRAME_SECONDS = 2;

export const webmSupported = (): boolean => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

// ---------- EBML ----------

const concat = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
};
const idBytes = (id: number): Uint8Array => { const bytes: number[] = []; for (let v = id; v > 0; v = Math.floor(v / 256)) bytes.unshift(v & 255); return Uint8Array.from(bytes); };
/** EBML variable-length size: the leading zeros say how many bytes follow. */
function sizeBytes(size: number): Uint8Array {
  let length = 1;
  while (length < 8 && size >= 2 ** (7 * length) - 1) length++;
  const bytes = new Uint8Array(length);
  let value = size;
  for (let i = length - 1; i >= 0; i--) { bytes[i] = value % 256; value = Math.floor(value / 256); }
  bytes[0] |= 1 << (8 - length);
  return bytes;
}
const element = (id: number, payload: Uint8Array): Uint8Array => concat([idBytes(id), sizeBytes(payload.length), payload]);
const group = (id: number, ...children: Uint8Array[]) => element(id, concat(children));
const uint = (id: number, value: number): Uint8Array => {
  const bytes: number[] = [];
  for (let v = value; v > 0; v = Math.floor(v / 256)) bytes.unshift(v % 256);
  return element(id, Uint8Array.from(bytes.length ? bytes : [0]));
};
const float64 = (id: number, value: number): Uint8Array => { const view = new DataView(new ArrayBuffer(8)); view.setFloat64(0, value); return element(id, new Uint8Array(view.buffer)); };
const text = (id: number, value: string): Uint8Array => element(id, new TextEncoder().encode(value));

export interface EncodedChunk { data: Uint8Array; timeMs: number; key: boolean }

/** Wraps encoded VP9 chunks in a WebM file. */
export function muxWebM(chunks: EncodedChunk[], width: number, height: number, durationMs: number): Blob {
  const header = group(0x1a45dfa3, uint(0x4286, 1), uint(0x42f7, 1), uint(0x42f2, 4), uint(0x42f3, 8), text(0x4282, 'webm'), uint(0x4287, 4), uint(0x4285, 2));
  const info = group(0x1549a966, uint(0x2ad7b1, 1_000_000), float64(0x4489, durationMs), text(0x4d80, 'studio'), text(0x5741, 'studio'));
  const tracks = group(0x1654ae6b, group(0xae, uint(0xd7, 1), uint(0x73c5, 1), uint(0x83, 1), text(0x86, 'V_VP9'), group(0xe0, uint(0xb0, width), uint(0xba, height))));
  const clusters: Uint8Array[] = [];
  let index = 0;
  while (index < chunks.length) {
    // a cluster runs from one keyframe to the next
    let end = index + 1;
    while (end < chunks.length && !chunks[end].key) end++;
    const base = chunks[index].timeMs;
    const blocks = chunks.slice(index, end).map((chunk) => {
      const head = new Uint8Array(4);
      head[0] = 0x81;
      new DataView(head.buffer).setInt16(1, Math.round(chunk.timeMs - base));
      head[3] = chunk.key ? 0x80 : 0;
      return element(0xa3, concat([head, chunk.data]));
    });
    clusters.push(group(0x1f43b675, uint(0xe7, Math.round(base)), ...blocks));
    index = end;
  }
  return new Blob([header, group(0x18538067, info, tracks, ...clusters)] as BlobPart[], { type: 'video/webm' });
}

export interface VideoOptions {
  width: number;
  height: number;
  fps: number;
  frames: number;
  bitrate: number;
  /** Supplies frame `index` as a canvas of the given size. */
  frame: (index: number) => Promise<HTMLCanvasElement>;
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
}

export async function encodeWebM(options: VideoOptions): Promise<Blob> {
  // VP9 wants even dimensions
  const width = options.width - (options.width % 2);
  const height = options.height - (options.height % 2);
  const config: VideoEncoderConfig = { codec: CODEC, width, height, bitrate: options.bitrate, framerate: options.fps, latencyMode: 'quality' };
  const support = await VideoEncoder.isConfigSupported(config);
  if (!support.supported) throw new Error('This browser cannot encode VP9 video at this size. Try a smaller size or GIF.');
  const chunks: EncodedChunk[] = [];
  let failure: Error | undefined;
  const encoder = new VideoEncoder({
    output: (chunk) => { const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); chunks.push({ data, timeMs: chunk.timestamp / 1000, key: chunk.type === 'key' }); },
    error: (error) => { failure = error; },
  });
  encoder.configure(config);
  const keyEvery = Math.max(1, Math.round(options.fps * KEYFRAME_SECONDS));
  try {
    for (let i = 0; i < options.frames; i++) {
      if (options.signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
      if (failure) throw failure;
      const canvas = await options.frame(i);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1_000_000) / options.fps), duration: Math.round(1_000_000 / options.fps) });
      encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
      frame.close();
      // don't let the encoder queue run far ahead of rendering
      while (encoder.encodeQueueSize > 8) await new Promise((resolve) => setTimeout(resolve, 4));
      options.onProgress?.((i + 1) / options.frames);
    }
    await encoder.flush();
    if (failure) throw failure;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  return muxWebM(chunks, width, height, (options.frames * 1000) / options.fps);
}
