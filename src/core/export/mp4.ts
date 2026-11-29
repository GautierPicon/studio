/** MP4 (H.264) video: frames are encoded with WebCodecs and written into a small ISO base-media container. */

import { encodeChunks, evenSize, firstSupported, type EncodedChunk, type FrameSource } from './videoEncoder';

/** Media clock, in ticks per second. 90 kHz divides every common frame rate exactly. */
const TIMESCALE = 90_000;
/** Movie clock; only the overall duration is expressed in it. */
const MOVIE_TIMESCALE = 1000;

/** H.264 High profile, highest level first: the level only has to be at least what the picture needs. */
const CODECS = ['avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.640028', 'avc1.4d0028', 'avc1.42001f'];

// ---------- boxes ----------

const concat = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
};
const u8 = (...values: number[]) => Uint8Array.from(values);
const u16 = (value: number) => u8((value >> 8) & 255, value & 255);
const u32 = (value: number) => u8((value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255);
const ascii = (text: string) => u8(...Array.from(text, (char) => char.charCodeAt(0)));
const zeros = (count: number) => new Uint8Array(count);

/** A box: 32-bit size, four-character type, then the payload. */
export const box = (type: string, ...payload: Uint8Array[]): Uint8Array => {
  const body = concat(payload);
  return concat([u32(8 + body.length), ascii(type), body]);
};
/** A "full" box adds a version byte and 24 bits of flags. */
const fullBox = (type: string, version: number, flags: number, ...payload: Uint8Array[]) => box(type, u8(version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255), ...payload);

const MATRIX = concat([0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000].map(u32));

export interface Mp4Track {
  /** H.264 samples in length-prefixed ("avc") form, in decode order. */
  samples: EncodedChunk[];
  /** The avcC decoder configuration record. */
  description: Uint8Array;
  width: number;
  height: number;
  fps: number;
}

/** Decode times in media ticks. Rounded from the frame rate so a rate like 7 fps never drifts. */
const decodeTimes = (count: number, fps: number) => Array.from({ length: count + 1 }, (_, i) => Math.round((i * TIMESCALE) / fps));

function sampleTable(track: Mp4Track, chunkOffset: number): Uint8Array {
  const { samples, description, width, height, fps } = track;
  const times = decodeTimes(samples.length, fps);
  // run-length stts: most frames share one duration
  const runs: [number, number][] = [];
  for (let i = 0; i < samples.length; i++) {
    const duration = times[i + 1] - times[i];
    if (runs.length && runs[runs.length - 1][1] === duration) runs[runs.length - 1][0]++;
    else runs.push([1, duration]);
  }
  const syncs = samples.flatMap((sample, i) => (sample.key ? [i + 1] : []));
  const sampleEntry = box('avc1',
    zeros(6), u16(1), zeros(16), u16(width), u16(height), u32(0x00480000), u32(0x00480000), zeros(4), u16(1),
    zeros(32), u16(0x0018), u16(0xffff), box('avcC', description));
  return box('stbl',
    fullBox('stsd', 0, 0, u32(1), sampleEntry),
    fullBox('stts', 0, 0, u32(runs.length), ...runs.flatMap(([count, duration]) => [u32(count), u32(duration)])),
    fullBox('stss', 0, 0, u32(syncs.length), ...syncs.map(u32)),
    // every sample sits in one chunk
    fullBox('stsc', 0, 0, u32(1), u32(1), u32(samples.length), u32(1)),
    fullBox('stsz', 0, 0, u32(0), u32(samples.length), ...samples.map((sample) => u32(sample.data.length))),
    fullBox('stco', 0, 0, u32(1), u32(chunkOffset)));
}

function movie(track: Mp4Track, chunkOffset: number): Uint8Array {
  const mediaDuration = Math.round((track.samples.length * TIMESCALE) / track.fps);
  const movieDuration = Math.round((track.samples.length * MOVIE_TIMESCALE) / track.fps);
  return box('moov',
    fullBox('mvhd', 0, 0, u32(0), u32(0), u32(MOVIE_TIMESCALE), u32(movieDuration), u32(0x00010000), u16(0x0100), zeros(10), MATRIX, zeros(24), u32(2)),
    box('trak',
      fullBox('tkhd', 0, 3, u32(0), u32(0), u32(1), zeros(4), u32(movieDuration), zeros(8), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(track.width << 16), u32(track.height << 16)),
      box('mdia',
        fullBox('mdhd', 0, 0, u32(0), u32(0), u32(TIMESCALE), u32(mediaDuration), u16(0x55c4), u16(0)),
        fullBox('hdlr', 0, 0, u32(0), ascii('vide'), zeros(12), ascii('VideoHandler'), u8(0)),
        box('minf',
          fullBox('vmhd', 0, 1, zeros(8)),
          box('dinf', fullBox('dref', 0, 0, u32(1), fullBox('url ', 0, 1))),
          sampleTable(track, chunkOffset)))));
}

/** Wraps encoded H.264 samples in an MP4, with the index first so it can start playing while it downloads. */
export function muxMp4(track: Mp4Track): Blob {
  const ftyp = box('ftyp', ascii('isom'), u32(512), ascii('isom'), ascii('iso2'), ascii('avc1'), ascii('mp41'));
  // the sample offsets depend on how large the index is, and the index holds the offsets: size it once, then fill it in
  const indexSize = movie(track, 0).length;
  const mdatSize = 8 + track.samples.reduce((total, sample) => total + sample.data.length, 0);
  const firstSample = ftyp.length + indexSize + 8;
  return new Blob([ftyp, movie(track, firstSample), u32(mdatSize), ascii('mdat'), ...track.samples.map((sample) => sample.data)] as BlobPart[], { type: 'video/mp4' });
}

// ---------- encoding ----------

/** Whether this browser can encode H.264 here; hardware encoders differ, so it is probed rather than assumed. */
export async function mp4Supported(width = 1280, height = 720, fps = 30): Promise<boolean> {
  return !!(await firstSupported(configs(evenSize(width), evenSize(height), fps, 4_000_000)));
}

const configs = (width: number, height: number, fps: number, bitrate: number): VideoEncoderConfig[] =>
  CODECS.map((codec) => ({ codec, width, height, bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } }));

export interface Mp4Options extends FrameSource { bitrate: number }

export async function encodeMp4(options: Mp4Options): Promise<Blob> {
  const width = evenSize(options.width);
  const height = evenSize(options.height);
  const config = await firstSupported(configs(width, height, options.fps, options.bitrate));
  if (!config) throw new Error('This browser cannot encode H.264 video at this size. Try a smaller size, WebM or GIF.');
  const { chunks, description } = await encodeChunks(config, { ...options, width, height });
  if (!description) throw new Error('The encoder did not describe its H.264 stream, so the video cannot be packaged.');
  // B-frames would need a composition-time table; the encoders used here emit frames in display order
  chunks.forEach((chunk, index) => {
    if (Math.abs(chunk.timeMs - (index * 1000) / options.fps) > 1.5) throw new Error('This browser reordered the video frames, which MP4 export does not support. Use WebM instead.');
  });
  return muxMp4({ samples: chunks, description, width, height, fps: options.fps });
}
