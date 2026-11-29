/** Shared WebCodecs loop: turns a sequence of canvases into encoded chunks, for the WebM and MP4 writers. */

export const webCodecsSupported = (): boolean => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

export interface EncodedChunk { data: Uint8Array; timeMs: number; key: boolean }

export interface FrameSource {
  width: number;
  height: number;
  fps: number;
  frames: number;
  /** Supplies frame `index` as a canvas of the given size. */
  frame: (index: number) => Promise<HTMLCanvasElement>;
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
}

/** A keyframe (and, in WebM, a new cluster) this often, in seconds. */
const KEYFRAME_SECONDS = 2;
/** Frames the encoder may hold before rendering waits for it. */
const MAX_QUEUE = 8;

/** Even dimensions: both VP9 and H.264 store chroma at half resolution. */
export const evenSize = (size: number) => size - (size % 2);

/** The first of the candidate configs this browser can encode, or undefined. */
export async function firstSupported(candidates: VideoEncoderConfig[]): Promise<VideoEncoderConfig | undefined> {
  if (!webCodecsSupported()) return undefined;
  for (const config of candidates) {
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return config; } catch { /* try the next */ }
  }
  return undefined;
}

export async function encodeChunks(config: VideoEncoderConfig, source: FrameSource): Promise<{ chunks: EncodedChunk[]; description?: Uint8Array }> {
  const chunks: EncodedChunk[] = [];
  let description: Uint8Array | undefined;
  let failure: Error | undefined;
  const encoder = new VideoEncoder({
    output: (chunk, metadata) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      chunks.push({ data, timeMs: chunk.timestamp / 1000, key: chunk.type === 'key' });
      const record = metadata?.decoderConfig?.description;
      if (record && !description) description = new Uint8Array(record instanceof ArrayBuffer ? record : (record as ArrayBufferView).buffer.slice((record as ArrayBufferView).byteOffset, (record as ArrayBufferView).byteOffset + (record as ArrayBufferView).byteLength));
    },
    error: (error) => { failure = error; },
  });
  encoder.configure(config);
  const keyEvery = Math.max(1, Math.round(source.fps * KEYFRAME_SECONDS));
  try {
    for (let i = 0; i < source.frames; i++) {
      if (source.signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
      if (failure) throw failure;
      const canvas = await source.frame(i);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1_000_000) / source.fps), duration: Math.round(1_000_000 / source.fps) });
      encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
      frame.close();
      // don't let the encoder queue run far ahead of rendering
      while (encoder.encodeQueueSize > MAX_QUEUE) await new Promise((resolve) => setTimeout(resolve, 4));
      source.onProgress?.((i + 1) / source.frames);
    }
    await encoder.flush();
    if (failure) throw failure;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  return { chunks, description };
}
