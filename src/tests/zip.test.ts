import { describe, expect, it } from 'vitest';
import { createZip, crc32 } from '../core/export/zip';

describe('zip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('writes local headers, a central directory and an end record', async () => {
    const blob = createZip([{ name: 'a.txt', data: new TextEncoder().encode('hi') }, { name: 'b.txt', data: new Uint8Array() }]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(bytes.length - 12, true)).toBe(2);
  });
});
