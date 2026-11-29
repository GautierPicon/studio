import { describe, expect, it } from 'vitest';
import { box, muxMp4 } from '../core/export/mp4';

interface Parsed { type: string; start: number; size: number; payload: [number, number] }

/** Minimal box reader, written independently of the writer so the two can disagree. */
function boxes(bytes: Uint8Array, start = 0, end = bytes.length): Parsed[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Parsed[] = [];
  for (let at = start; at + 8 <= end;) {
    const size = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    out.push({ type, start: at, size, payload: [at + 8, at + size] });
    if (size < 8) throw new Error(`bad box size ${size} for ${type}`);
    at += size;
  }
  return out;
}
const child = (bytes: Uint8Array, parent: Parsed, type: string, skip = 0) => {
  const found = boxes(bytes, parent.payload[0] + skip, parent.payload[1]).find((item) => item.type === type);
  if (!found) throw new Error(`missing ${type} in ${parent.type}`);
  return found;
};

const sample = (size: number, key: boolean, timeMs: number) => ({ data: new Uint8Array(size).fill(size & 255), key, timeMs });

describe('MP4 muxing', () => {
  const samples = [sample(100, true, 0), sample(20, false, 41.667), sample(30, false, 83.333), sample(90, true, 125), sample(25, false, 166.667)];
  const description = Uint8Array.from([1, 0x64, 0, 0x28, 0xff, 0xe1, 0, 2, 0x67, 0x64, 1, 0, 1, 0x68]);
  const make = async () => new Uint8Array(await muxMp4({ samples, description, width: 320, height: 200, fps: 24 }).arrayBuffer());

  it('puts ftyp first and the index (moov) before the media data, so it can play while downloading', async () => {
    const top = boxes(await make());
    expect(top.map((item) => item.type)).toEqual(['ftyp', 'moov', 'mdat']);
  });

  it('points the chunk offset at the first sample and sizes every sample', async () => {
    const bytes = await make();
    const [, moov, mdat] = boxes(bytes);
    const stbl = child(bytes, child(bytes, child(bytes, child(bytes, moov, 'trak'), 'mdia'), 'minf'), 'stbl');
    const view = new DataView(bytes.buffer);
    const stco = child(bytes, stbl, 'stco');
    expect(view.getUint32(stco.payload[0] + 8)).toBe(mdat.payload[0]);
    const stsz = child(bytes, stbl, 'stsz');
    expect(view.getUint32(stsz.payload[0] + 8)).toBe(samples.length);
    const sizes = samples.map((_, i) => view.getUint32(stsz.payload[0] + 12 + i * 4));
    expect(sizes).toEqual(samples.map((item) => item.data.length));
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(mdat.payload[1] - mdat.payload[0]);
  });

  it('marks keyframes as sync samples and times the frames to the frame rate', async () => {
    const bytes = await make();
    const [, moov] = boxes(bytes);
    const trak = child(bytes, moov, 'trak');
    const table = child(bytes, child(bytes, child(bytes, trak, 'mdia'), 'minf'), 'stbl');
    const view = new DataView(bytes.buffer);
    const stss = child(bytes, table, 'stss');
    expect(view.getUint32(stss.payload[0] + 4)).toBe(2);
    expect([view.getUint32(stss.payload[0] + 8), view.getUint32(stss.payload[0] + 12)]).toEqual([1, 4]);
    const stts = child(bytes, table, 'stts');
    expect(view.getUint32(stts.payload[0] + 4)).toBe(1);
    expect(view.getUint32(stts.payload[0] + 8)).toBe(5);
    expect(view.getUint32(stts.payload[0] + 12)).toBe(3750); // 90 kHz / 24 fps
  });

  it('carries the H.264 decoder configuration and the frame size', async () => {
    const bytes = await make();
    const [, moov] = boxes(bytes);
    const table = child(bytes, child(bytes, child(bytes, child(bytes, moov, 'trak'), 'mdia'), 'minf'), 'stbl');
    const stsd = child(bytes, table, 'stsd');
    const entry = boxes(bytes, stsd.payload[0] + 8, stsd.payload[1])[0];
    expect(entry.type).toBe('avc1');
    const view = new DataView(bytes.buffer);
    expect([view.getUint16(entry.payload[0] + 24), view.getUint16(entry.payload[0] + 26)]).toEqual([320, 200]);
    const avcC = child(bytes, entry, 'avcC', 78);
    expect(Array.from(bytes.subarray(avcC.payload[0], avcC.payload[1]))).toEqual(Array.from(description));
  });

  it('writes sizes that include the 8-byte header', () => {
    const written = box('test', Uint8Array.of(1, 2, 3));
    expect(written.length).toBe(11);
    expect(new DataView(written.buffer).getUint32(0)).toBe(11);
  });
});

describe('MP4 availability', () => {
  it('reports unsupported, instead of throwing, where WebCodecs is missing (as in Node)', async () => {
    const { mp4Supported } = await import('../core/export/mp4');
    expect(await mp4Supported()).toBe(false);
  });
});
