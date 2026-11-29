import { describe, expect, it } from 'vitest';
import { fragmentShaderFor, type ShaderVariant } from '../core/shaders/artwork';

const VARIANTS: ShaderVariant[] = ['midnight', 'solar', 'horizon', 'leak', 'aurora', 'contour', 'mesh', 'ripple', 'strata', 'halftone', 'eclipse', 'lunar', 'paper', 'print', 'legacy'];
/**
 * One shader holding every generator took long enough to compile (about 5 s even on software
 * rendering, far worse on some GPU drivers) to hang the page. Each generator is its own program;
 * this budget keeps any one of them from growing back toward that.
 */
const BUDGET_CHARS = 60_000;

describe('per-generator shaders', () => {
  it.each(VARIANTS)('%s stays within the size budget and defines main once', (variant) => {
    const source = fragmentShaderFor(variant);
    expect(source.length).toBeLessThan(BUDGET_CHARS);
    expect(source.match(/void main\(\)/g)).toHaveLength(1);
    expect(source.startsWith('#version 300 es')).toBe(true);
  });

  it('only includes the scene each analogue-family generator draws', () => {
    expect(fragmentShaderFor('aurora')).toContain('auroraScene');
    expect(fragmentShaderFor('aurora')).not.toContain('contourScene');
    expect(fragmentShaderFor('midnight')).not.toContain('solarScene');
    expect(fragmentShaderFor('solar')).not.toContain('midnightScene');
    expect(fragmentShaderFor('paper')).not.toContain('analogueMain');
  });
});
