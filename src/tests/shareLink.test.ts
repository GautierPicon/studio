import { describe, expect, it } from 'vitest';
import { decodeDesign, encodeDesign } from '../features/persistence/shareLink';

describe('share link', () => {
  it('round-trips a design through a URL-safe compressed string', async () => {
    const json = JSON.stringify({ name: 'Étude ✦', seed: 42, layers: Array.from({ length: 20 }, (_, index) => ({ id: `l${index}`, x: 0.5 })) });
    const text = await encodeDesign(json);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(text.length).toBeLessThan(json.length);
    expect(await decodeDesign(text)).toBe(json);
  });
});
