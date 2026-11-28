import type { GeneratorId, ParameterDefinition, ParameterValues, PresetDefinition } from '../../types/design';
import type { GeneratorDefinition } from './types';

/**
 * Version 1 Midnight, Lunar and Solar, exactly as shipped before the redesign. They are hidden from the
 * generator list and preset library; designs saved with the old schema migrate onto them so their
 * artwork (shader path, parameters and defaults) never changes.
 */
const p = (id: string, label: string, section: ParameterDefinition['section'], min: number, max: number, step = 0.01, suffix?: string): ParameterDefinition => ({ id, label, section, kind: 'slider', min, max, step, suffix });
const c = (id: string, label: string): ParameterDefinition => ({ id, label, section: 'Colours', kind: 'color' });
const s = (id: string, label: string, section: ParameterDefinition['section'], options: string[]): ParameterDefinition => ({ id, label, section, kind: 'select', options });

export const LEGACY_GENERATOR_IDS = ['midnight-v1', 'lunar-v1', 'solar-v1'] as const;
export type LegacyGeneratorId = (typeof LEGACY_GENERATOR_IDS)[number];

export function legacyIdFor(id: string): LegacyGeneratorId | null {
  return (LEGACY_GENERATOR_IDS as readonly string[]).includes(`${id}-v1`) ? (`${id}-v1` as LegacyGeneratorId) : null;
}

const GRADIENT = { gradientType: 'linear', gradientRotation: 90, stop0: 0, stop1: 0.33, stop2: 0.67, stop3: 1, stopCount: 4, stopOpacity0: 1, stopOpacity1: 1, stopOpacity2: 1, stopOpacity3: 1 };

const asPresets = (generator: GeneratorId, base: number, step: number, names: string[], list: Partial<ParameterValues>[]): PresetDefinition[] =>
  names.map((name, index) => ({ id: `${generator.replace('-v1', '')}-${index}`, name, generator, seed: base + index * step, params: list[index] }));

const midnightModes = ['Atmospheric horizon', 'Curved planetary limb', 'Diffused light leak', 'Off-centre colour field', 'Abstract optical blur', 'Minimal monochromatic atmosphere'];
const midnightPresets = asPresets('midnight-v1', 72631, 941, ['Blue Hour', 'Deep Space', 'Midnight Horizon', 'Cold Atmosphere', 'Distant Light', 'Indigo'], [
  { compositionMode: 'Atmospheric horizon', background: '#03070d', color1: '#081827', color2: '#245c8d', color3: '#c4e6e8', horizon: 0.57, curve: 0.045, bandWidth: 0.31, angle: -3, glow: 0.72, diffusion: 0.92, distortion: 0.58, grain: 0.1, vignette: 0.44 },
  { compositionMode: 'Off-centre colour field', background: '#03050d', color1: '#090f25', color2: '#435aa6', color3: '#c2c9ee', horizon: 0.28, curve: -0.05, bandWidth: 0.38, angle: 16, glow: 0.94, diffusion: 0.78, distortion: 0.63, grain: 0.12, vignette: 0.56 },
  { compositionMode: 'Curved planetary limb', background: '#030910', color1: '#091927', color2: '#1d6078', color3: '#a9e0e0', horizon: 0.54, curve: 0.22, bandWidth: 0.24, angle: 0, glow: 0.68, diffusion: 0.88, distortion: 0.42, grain: 0.09, vignette: 0.6 },
  { compositionMode: 'Abstract optical blur', background: '#071018', color1: '#102a35', color2: '#347282', color3: '#a8d0c7', horizon: 0.42, curve: -0.08, bandWidth: 0.34, angle: -9, glow: 0.61, diffusion: 0.96, distortion: 0.84, grain: 0.11, vignette: 0.34 },
  { compositionMode: 'Diffused light leak', background: '#080d18', color1: '#142333', color2: '#57788f', color3: '#d5bba8', horizon: 0.38, curve: -0.02, bandWidth: 0.4, angle: 22, glow: 0.68, diffusion: 1, distortion: 0.52, grain: 0.1, vignette: 0.42 },
  { compositionMode: 'Minimal monochromatic atmosphere', background: '#07090d', color1: '#171c24', color2: '#444d5b', color3: '#a4adba', horizon: 0.47, curve: 0.12, bandWidth: 0.27, angle: 4, glow: 0.42, diffusion: 0.86, distortion: 0.38, contrast: 1.12, grain: 0.08, vignette: 0.52 },
]);

const lunarModes = ['Total solar eclipse', 'Offset celestial body', 'Cropped planetary disc', 'Orbital alignment', 'Overlapping celestial bodies', 'Minimal astronomical diagram'];
const lunarPresets = asPresets('lunar-v1', 39302, 701, ['Totality', 'Offset Moon', 'Cropped Planet', 'Orbital Alignment', 'Double Orbit', 'Quiet Diagram'], [
  { compositionMode: 'Total solar eclipse', background: '#f2efe7', color1: '#202322', color2: '#777873', color3: '#d2cec4', bodySize: 0.57, bodyX: 0.5, bodyY: 0.5, orbitCount: 2, orbitSpacing: 0.14, halftone: 0.42, grain: 0.08, fibre: 0.2, rings: 0.8, roughness: 0.16, rotation: -4 },
  { compositionMode: 'Offset celestial body', background: '#f1eee6', color1: '#222624', color2: '#88877f', color3: '#d7d3ca', bodySize: 0.62, bodyX: 0.72, bodyY: 0.37, orbitCount: 3, orbitSpacing: 0.13, halftone: 0.3, grain: 0.07, fibre: 0.22, rings: 0.45, rotation: 13 },
  { compositionMode: 'Cropped planetary disc', background: '#f4f0e8', color1: '#171b1a', color2: '#777973', color3: '#d4d0c5', bodySize: 0.84, bodyX: 0.88, bodyY: 0.52, orbitCount: 2, orbitSpacing: 0.12, halftone: 0.48, grain: 0.09, fibre: 0.16, rings: 0.25, rotation: -8 },
  { compositionMode: 'Orbital alignment', background: '#f0ede5', color1: '#202321', color2: '#777973', color3: '#d1cec5', bodySize: 0.42, bodyX: 0.5, bodyY: 0.5, orbitCount: 7, orbitSpacing: 0.08, halftone: 0.28, grain: 0.06, fibre: 0.2, rings: 0.55, rotation: 18 },
  { compositionMode: 'Overlapping celestial bodies', background: '#f3efe7', color1: '#202322', color2: '#777873', color3: '#c9c6bd', bodySize: 0.66, bodyX: 0.44, bodyY: 0.43, orbitCount: 2, orbitSpacing: 0.16, halftone: 0.38, grain: 0.08, fibre: 0.18, rings: 0.36, rotation: -11 },
  { compositionMode: 'Minimal astronomical diagram', background: '#f0ede5', color1: '#2a2b29', color2: '#818079', color3: '#c9c6bd', bodySize: 0.32, bodyX: 0.5, bodyY: 0.5, orbitCount: 4, orbitSpacing: 0.14, halftone: 0.16, grain: 0.055, fibre: 0.14, rings: 0.42, rotation: 0 },
]);

const solarModes = ['Radiant horizon', 'Off-centre flare', 'Chromatic field'];
const solarPresets = asPresets('solar-v1', 88425, 743, ['Afterglow', 'Solar Flare', 'Redshift', 'Amber Horizon', 'Eventide', 'Heatwave'], [
  { compositionMode: 'Radiant horizon', background: '#080a0e', color1: '#431925', color2: '#bd4b31', color3: '#f4c18a', horizon: 0.42, lightX: 0.3, lightY: 0.36, spread: 0.5, streak: 0.52, distortion: 0.62, blur: 0.82, grain: 0.1, saturation: 0.94 },
  { compositionMode: 'Off-centre flare', background: '#090708', color1: '#4c1711', color2: '#d83e19', color3: '#ffc158', horizon: 0.58, lightX: 0.76, lightY: 0.2, spread: 0.46, streak: 0.78, distortion: 0.7, blur: 0.68, grain: 0.13, saturation: 1.04 },
  { compositionMode: 'Chromatic field', background: '#090a14', color1: '#291b30', color2: '#c53c46', color3: '#ff9873', horizon: 0.48, lightX: 0.44, lightY: 0.43, spread: 0.56, streak: 0.28, distortion: 0.82, blur: 0.9, grain: 0.12, saturation: 0.94 },
  { compositionMode: 'Radiant horizon', background: '#090a0b', color1: '#572615', color2: '#c8642b', color3: '#f4ce85', horizon: 0.57, lightX: 0.6, lightY: 0.42, spread: 0.64, streak: 0.4, distortion: 0.42, blur: 0.96, grain: 0.08, saturation: 0.84 },
  { compositionMode: 'Off-centre flare', background: '#070a12', color1: '#19263c', color2: '#8e4b56', color3: '#f1bf9a', horizon: 0.36, lightX: 0.2, lightY: 0.31, spread: 0.48, streak: 0.56, distortion: 0.6, blur: 0.86, grain: 0.09, saturation: 0.86 },
  { compositionMode: 'Chromatic field', background: '#0a0809', color1: '#651d14', color2: '#dd4725', color3: '#ffc843', horizon: 0.62, lightX: 0.82, lightY: 0.37, spread: 0.52, streak: 0.72, distortion: 0.76, blur: 0.64, grain: 0.14, saturation: 1.06 },
]);

export const legacyGenerators: GeneratorDefinition[] = [
  {
    id: 'midnight-v1', name: 'Midnight (v1)', description: 'Atmospheric light studies',
    defaults: { ...GRADIENT, compositionMode: 'Atmospheric horizon', background: '#03070d', color1: '#081827', color2: '#245c8d', color3: '#c4e6e8', horizon: 0.57, curve: 0.045, angle: -3, bandWidth: 0.31, glow: 0.72, diffusion: 0.92, distortion: 0.58, contrast: 1.02, exposure: 0, grain: 0.1, grainSize: 0.8, vignette: 0.44, chromatic: 0.018 },
    parameters: [s('compositionMode', 'Composition', 'Composition', midnightModes), c('background', 'Ground'), c('color1', 'Shadow'), c('color2', 'Atmosphere'), c('color3', 'Light'), p('horizon', 'Field position', 'Composition', 0.08, 0.88), p('curve', 'Curvature', 'Composition', -0.25, 0.25), p('angle', 'Field angle', 'Composition', -35, 35, 1, '°'), p('bandWidth', 'Field spread', 'Composition', 0.12, 0.48), p('glow', 'Light intensity', 'Lighting', 0, 1), p('diffusion', 'Lens diffusion', 'Lighting', 0, 1), p('distortion', 'Organic warp', 'Effects', 0, 1), p('contrast', 'Contrast', 'Effects', 0.5, 1.8), p('exposure', 'Exposure', 'Effects', -0.3, 0.3), p('grain', 'Film grain', 'Texture', 0, 0.65), p('grainSize', 'Grain scale', 'Texture', 0.25, 2.5), p('vignette', 'Edge falloff', 'Effects', 0, 1), p('chromatic', 'Color separation', 'Effects', 0, 0.15)],
    presets: midnightPresets,
    palettes: [['#03070d', '#081827', '#245c8d', '#c4e6e8'], ['#03050d', '#090f25', '#435aa6', '#c2c9ee'], ['#030910', '#091927', '#1d6078', '#a9e0e0'], ['#071018', '#102a35', '#347282', '#a8d0c7'], ['#080d18', '#142333', '#57788f', '#d5bba8'], ['#07090d', '#171c24', '#444d5b', '#a4adba']],
  },
  {
    id: 'lunar-v1', name: 'Lunar (v1)', description: 'Printed celestial diagrams',
    defaults: { ...GRADIENT, compositionMode: 'Total solar eclipse', background: '#f2efe7', color1: '#202322', color2: '#777873', color3: '#d2cec4', bodySize: 0.57, bodyX: 0.5, bodyY: 0.5, orbitCount: 2, orbitSpacing: 0.14, eccentricity: 0.12, orbitWidth: 0.002, halftone: 0.42, dotSize: 0.28, grain: 0.08, inkCoverage: 0.86, roughness: 0.16, rings: 0.8, rotation: -4, fibre: 0.2 },
    parameters: [s('compositionMode', 'Composition', 'Composition', lunarModes), c('background', 'Paper'), c('color1', 'Ink'), c('color2', 'Mid-tone'), c('color3', 'Highlight'), p('bodySize', 'Body scale', 'Composition', 0.18, 0.9), p('bodyX', 'Horizontal position', 'Composition', 0.15, 0.85), p('bodyY', 'Vertical position', 'Composition', 0.15, 0.85), p('orbitCount', 'Orbit count', 'Geometry', 0, 12, 1), p('orbitSpacing', 'Orbit spacing', 'Geometry', 0.045, 0.18), p('eccentricity', 'Eccentricity', 'Geometry', 0, 0.5), p('orbitWidth', 'Orbit weight', 'Geometry', 0.0008, 0.007), p('rings', 'Ring presence', 'Geometry', 0, 1), p('rotation', 'Rotation', 'Composition', -45, 45, 1, '°'), p('halftone', 'Halftone', 'Texture', 0, 1), p('dotSize', 'Dot scale', 'Texture', 0.08, 0.7), p('grain', 'Paper grain', 'Texture', 0, 0.25), p('fibre', 'Paper fibres', 'Texture', 0, 0.5), p('roughness', 'Ink roughness', 'Texture', 0, 1)],
    presets: lunarPresets,
    palettes: [['#f2efe7', '#202322', '#777873', '#d2cec4'], ['#f1eee6', '#222624', '#88877f', '#d7d3ca'], ['#f4f0e8', '#171b1a', '#777973', '#d4d0c5'], ['#f0ede5', '#202321', '#777973', '#d1cec5']],
  },
  {
    id: 'solar-v1', name: 'Solar (v1)', description: 'Radiant light & color',
    defaults: { ...GRADIENT, compositionMode: 'Radiant horizon', background: '#080a0e', color1: '#431925', color2: '#bd4b31', color3: '#f4c18a', horizon: 0.42, lightX: 0.3, lightY: 0.36, lightDirection: -12, spread: 0.5, separation: 0.03, distortion: 0.62, streak: 0.52, blur: 0.82, exposure: 0, saturation: 0.94, contrast: 1.08, grain: 0.1 },
    parameters: [s('compositionMode', 'Composition', 'Composition', solarModes), c('background', 'Ground'), c('color1', 'Shadow'), c('color2', 'Radiance'), c('color3', 'Highlight'), p('lightX', 'Light horizontal', 'Composition', 0, 1), p('lightY', 'Light vertical', 'Composition', 0, 1), p('lightDirection', 'Light direction', 'Composition', -60, 60, 1, '°'), p('horizon', 'Horizon', 'Composition', 0.15, 0.85), p('spread', 'Light spread', 'Lighting', 0.15, 1), p('streak', 'Light smear', 'Lighting', 0, 1), p('blur', 'Diffusion', 'Lighting', 0, 1), p('distortion', 'Optical warp', 'Effects', 0, 1), p('separation', 'Color separation', 'Effects', 0, 0.15), p('exposure', 'Exposure', 'Effects', -0.3, 0.3), p('saturation', 'Saturation', 'Effects', 0.3, 1.4), p('contrast', 'Contrast', 'Effects', 0.5, 1.8), p('grain', 'Film grain', 'Texture', 0, 0.65)],
    presets: solarPresets,
    palettes: [['#080a0e', '#431925', '#bd4b31', '#f4c18a'], ['#090708', '#4c1711', '#d83e19', '#ffc158'], ['#090a14', '#291b30', '#c53c46', '#ff9873'], ['#070a12', '#19263c', '#8e4b56', '#f1bf9a']],
  },
];
