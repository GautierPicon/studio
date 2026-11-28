import { GENERATOR_BY_ID } from '../generators';
import { createRng, stableSeed } from './prng';
import type { GeneratorId, ParameterValues } from '../../types/design';

export interface ArtworkVariation {
  seed: number;
  params: ParameterValues;
}

/** Make related, composition-led alternatives while respecting inspector locks. */
export function createVariations(
  generator: GeneratorId,
  seed: number,
  params: ParameterValues,
  locks: string[] = [],
  count = 6,
): ArtworkVariation[] {
  const definition = GENERATOR_BY_ID[generator];
  const paletteKeys = ['background', 'color1', 'color2', 'color3'];
  const basePalette = paletteKeys.map((key) => params[key]);

  return Array.from({ length: Math.max(0, count) }, (_, index) => {
    const variantSeed = stableSeed(seed, index + 1);
    const random = createRng(variantSeed);
    const next = { ...params };
    for (const parameter of definition.parameters) {
      if (locks.includes(parameter.id)) continue;
      if (parameter.kind === 'select' && parameter.options?.length) {
        const current = parameter.options.indexOf(String(params[parameter.id] ?? ''));
        const start = current < 0 ? 0 : current;
        const offset = 1 + (index % Math.max(1, parameter.options.length - 1));
        next[parameter.id] = parameter.options[(start + offset) % parameter.options.length];
        continue;
      }
      if (parameter.kind !== 'slider' || parameter.min === undefined || parameter.max === undefined) continue;
      const value = params[parameter.id];
      if (typeof value !== 'number') continue;
      const span = parameter.max - parameter.min;
      const compositionLed = ['Composition', 'Geometry', 'Lighting'].includes(parameter.section);
      const radius = span * (compositionLed ? 0.2 : 0.08);
      let candidate = value + (random() * 2 - 1) * radius;
      candidate = Math.max(parameter.min, Math.min(parameter.max, candidate));
      if ((parameter.step ?? 0.01) >= 1) candidate = Math.round(candidate / (parameter.step ?? 1)) * (parameter.step ?? 1);
      next[parameter.id] = Number(candidate.toFixed(4));
    }

    if (!locks.includes('palette') && index % 2 === 0 && definition.palettes.length > 1) {
      const alternatives = definition.palettes.filter((palette) => !palette.every((color, colorIndex) => color === basePalette[colorIndex]));
      const palette = alternatives[Math.floor(random() * alternatives.length)] ?? definition.palettes[index % definition.palettes.length];
      paletteKeys.forEach((key, colorIndex) => { next[key] = palette[colorIndex]; });
    }

    return { seed: variantSeed, params: next };
  });
}
