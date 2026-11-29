import { layersAtTime, paramsAtTime } from '../animation/keyframes';
import { animateLayers } from '../animation/layerMotion';
import { animatedParams, frameCount, grainShiftForFrame, motionUniforms, phaseOfFrame, type AnimationSettings } from '../animation/motion';
import { renderComposite, ExportSession, type ExportConfig } from './exportArtwork';
import { buildPalette, GifEncoder } from './gif';
import { encodeMp4 } from './mp4';
import { encodeWebM } from './webm';

/** Frames sampled to choose the GIF's shared palette. */
const PALETTE_PROBES = 8;
/** Pixels kept from each probe frame; plenty to find the dominant colours. */
const PALETTE_STRIDE = 7;
/** Target video bits per pixel per frame; low because these pictures are smooth. H.264 needs a little more than VP9 for the same quality. */
const VIDEO_BITS_PER_PIXEL = { webm: 0.18, mp4: 0.25 } as const;

export type AnimatedFormat = 'gif' | 'webm' | 'mp4';
export type AnimationConfig = Omit<ExportConfig, 'format' | 'quality' | 'frame'>;

const throwIfAborted = (signal?: AbortSignal) => { if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError'); };

/** One frame of the loop, rendered through the same pipeline as a still export. */
export function renderLoopFrame(config: AnimationConfig, settings: AnimationSettings, index: number, session: ExportSession): Promise<HTMLCanvasElement> {
  const frames = frameCount(settings);
  const phase = phaseOfFrame(index, frames, settings.loop);
  // keyframes are in seconds; a looping export stops one frame short of the end so the loop doesn't hold a frame twice
  const time = phase * settings.duration;
  return renderComposite({
    ...config, format: 'png', quality: 1,
    layers: animateLayers(layersAtTime(config.layers, time), phase),
    params: animatedParams(config.generator, paramsAtTime(config.params, settings.tracks, time), phase, settings),
    frame: { phase, motion: motionUniforms(config.generator, settings), grainShift: grainShiftForFrame(index, settings) },
  }, undefined, session);
}

const pixelsOf = (canvas: HTMLCanvasElement) => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;

/** Renders the whole loop to a GIF or WebM file. */
export async function renderAnimation(config: AnimationConfig, settings: AnimationSettings, format: AnimatedFormat, onProgress?: (progress: number) => void, signal?: AbortSignal): Promise<Blob> {
  const frames = frameCount(settings);
  const session = new ExportSession();
  try {
    if (format === 'webm' || format === 'mp4') {
      const encode = format === 'webm' ? encodeWebM : encodeMp4;
      return await encode({
        width: config.width, height: config.height, fps: settings.fps, frames, signal, onProgress,
        bitrate: Math.round(config.width * config.height * settings.fps * VIDEO_BITS_PER_PIXEL[format]),
        frame: (index) => renderLoopFrame(config, settings, index, session),
      });
    }
    // GIF: sample a few frames for one shared palette, then encode every frame against it
    const samples: Uint8ClampedArray[] = [];
    for (let probe = 0; probe < PALETTE_PROBES; probe++) {
      throwIfAborted(signal);
      const pixels = pixelsOf(await renderLoopFrame(config, settings, Math.floor((probe * frames) / PALETTE_PROBES), session));
      const kept = new Uint8ClampedArray(Math.ceil(pixels.length / (4 * PALETTE_STRIDE)) * 4);
      for (let i = 0, j = 0; i < pixels.length; i += 4 * PALETTE_STRIDE, j += 4) kept.set(pixels.subarray(i, i + 4), j);
      samples.push(kept);
      onProgress?.((probe + 1) / PALETTE_PROBES * 0.05);
    }
    const encoder = new GifEncoder(config.width, config.height, buildPalette(samples), 1000 / settings.fps, settings.loop);
    for (let index = 0; index < frames; index++) {
      throwIfAborted(signal);
      encoder.addFrame(pixelsOf(await renderLoopFrame(config, settings, index, session)));
      onProgress?.(0.05 + ((index + 1) / frames) * 0.95);
    }
    return encoder.finish();
  } finally {
    session.dispose();
  }
}
