import type { GeneratorId, ParameterDefinition, ParameterValues, PresetDefinition } from '../../types/design';
import { analogueGenerators } from './analogue';
import { LEGACY_GENERATOR_IDS, legacyGenerators } from './legacy';
import { lunarGenerator } from './lunar';
import { paperGenerator } from './paper';
import { solarGenerator } from './solar';
import { studyGenerators } from './studies';
import type { GeneratorDefinition } from './types';

const p = (id: string, label: string, section: ParameterDefinition['section'], min: number, max: number, step = 0.01, suffix?: string): ParameterDefinition => ({ id, label, section, kind: 'slider', min, max, step, suffix });
const c = (id: string, label: string): ParameterDefinition => ({ id, label, section: 'Colours', kind: 'color' });
const t = (id: string, label: string, section: ParameterDefinition['section']): ParameterDefinition => ({ id, label, section, kind: 'toggle' });
const s = (id: string, label: string, section: ParameterDefinition['section'], options: string[]): ParameterDefinition => ({ id, label, section, kind: 'select', options });

const eclipsePresets: PresetDefinition[] = [
  {
    id: 'eclipse-near-orbit-range-study', name: 'Near Orbit Range Study', generator: 'eclipse', seed: 61823,
    params: { compositionMode: 'Near Orbit', background: '#f5f3ee', color1: '#0a0b0c', color2: '#292b2d', color3: '#727473', highlight: '#cfcdc8', gradientType: 'linear', gradientRotation: 0, stop0: 0, stop1: 0.26, stop2: 0.66, stop3: 1, stopCount: 4, shapeCount: 2, shapeSize: 0.62, overlap: 0.46, gradientDir: 8, gradientDirectionOffset1: 0, gradientDirectionOffset2: 0, gradientPosition1X: 0, gradientPosition1Y: 0, gradientPosition2X: 0, gradientPosition2Y: 0, gradientFalloff1: 0.54, gradientFalloff2: 0.54, gradientIntensity1: 1, gradientIntensity2: 1, falloff: 0.54, grain: 0.46, grainSize: 0.82, halftone: 0, roughness: 0.01, guides: true, guideWidth: 0.00075, rotation: 5, eclipseTreatment: 1, legacyOrbitLayout: true },
  },
  {
    id: 'eclipse-quiet-axis', name: 'Quiet Axis', generator: 'eclipse', seed: 58291,
    params: { compositionMode: 'Overlapping discs', background: '#f6f5f1', color1: '#0a0b0d', color2: '#252729', color3: '#5a5c5d', highlight: '#aaa9a5', gradientType: 'linear', gradientRotation: 0, stop0: 0, stop1: 0.28, stop2: 0.67, stop3: 1, stopCount: 4, shapeCount: 2, shapeSize: 0.54, overlap: 0.16, gradientDir: 270, falloff: 0.49, grain: 0.52, grainSize: 0.82, halftone: 0, roughness: 0.012, guides: true, guideWidth: 0.0008, rotation: -4 },
  },
  {
    id: 'eclipse-soft-transit', name: 'Soft Transit', generator: 'eclipse', seed: 59174,
    params: { compositionMode: 'Transit', background: '#f3f2ed', color1: '#090a0b', color2: '#252728', color3: '#6d6e6d', highlight: '#cbc9c4', gradientType: 'linear', gradientRotation: 0, stop0: 0, stop1: 0.25, stop2: 0.68, stop3: 1, stopCount: 4, shapeCount: 2, shapeSize: 0.62, overlap: 0.35, gradientDir: 38, falloff: 0.52, grain: 0.48, grainSize: 0.82, halftone: 0, roughness: 0.01, guides: false, guideWidth: 0.0008, rotation: -3 },
  },
  {
    id: 'eclipse-cropped-pair', name: 'Cropped Pair', generator: 'eclipse', seed: 60057,
    params: { compositionMode: 'Alignment', background: '#f7f6f2', color1: '#08090a', color2: '#292b2d', color3: '#696b6c', highlight: '#c6c5c1', gradientType: 'linear', gradientRotation: 0, stop0: 0, stop1: 0.24, stop2: 0.66, stop3: 1, stopCount: 4, shapeCount: 2, shapeSize: 0.76, overlap: 0.42, gradientDir: 118, falloff: 0.52, grain: 0.5, grainSize: 0.82, halftone: 0, roughness: 0.012, guides: false, guideWidth: 0.0008, rotation: 0 },
  },
  {
    id: 'eclipse-counterpoint', name: 'Counterpoint', generator: 'eclipse', seed: 60940,
    params: { compositionMode: 'Counterpoint', background: '#f1f1ee', color1: '#0b0c0d', color2: '#282a2c', color3: '#686a6a', highlight: '#c9c8c4', gradientType: 'linear', gradientRotation: 0, stop0: 0, stop1: 0.24, stop2: 0.68, stop3: 1, stopCount: 4, shapeCount: 2, shapeSize: 0.58, overlap: 0.42, gradientDir: 47, falloff: 0.56, grain: 0.48, grainSize: 0.82, halftone: 0, roughness: 0.01, guides: false, guideWidth: 0.0008, rotation: -7 },
  },
  {
    id: 'eclipse-near-orbit', name: 'Near Orbit', generator: 'eclipse', seed: 61823,
    params: { compositionMode: 'Near Orbit', background: '#ffffff', color1: '#0a0b0c', color2: '#292b2d', color3: '#727473', highlight: '#cfcdc8', gradientType: 'linear', gradientRotation: 0, stop0: 0, stop1: 0.26, stop2: 0.66, stop3: 1, stopCount: 4, shapeCount: 2, shapeSize: 0.62, overlap: 0.54, gradientDir: 8, falloff: 0.54, grain: 0.46, grainSize: 0.82, halftone: 0, roughness: 0.01, guides: true, guideWidth: 0.00045, rotation: 5 },
  },
  {
    id: 'eclipse-vertical-datum', name: 'Vertical Datum', generator: 'eclipse', seed: 62706,
    params: { compositionMode: 'Vertical Datum', background: '#f7f6f2', color1: '#08090a', color2: '#292b2c', color3: '#5d5f60', highlight: '#aaa9a5', gradientType: 'linear', gradientRotation: 0, stop0: 0, stop1: 0.25, stop2: 0.65, stop3: 1, stopCount: 4, shapeCount: 2, shapeSize: 0.58, overlap: 0.24, gradientDir: 270, falloff: 0.49, grain: 0.5, grainSize: 0.82, halftone: 0, roughness: 0.012, guides: true, guideWidth: 0.00075, rotation: 2 },
  },
];

const generators: GeneratorDefinition[] = [
  lunarGenerator,
  {
    id: 'eclipse', name: 'Eclipse', description: 'Monochrome forms & shadow',
    defaults: { compositionMode: 'Near Orbit', background: '#ffffff', color1: '#0a0b0d', color2: '#252729', color3: '#5a5c5d', highlight: '#aaa9a5', gradientType: 'linear', gradientRotation: 0, stop0: 0, stop1: 0.28, stop2: 0.67, stop3: 1, stopCount: 4, stopOpacity0: 1, stopOpacity1: 1, stopOpacity2: 1, stopOpacity3: 1, shapeCount: 2, shapeSize: 0.62, overlap: 0.54, gradientDir: 8, gradientDirectionOffset1: 0, gradientDirectionOffset2: 0, gradientPosition1X: 0, gradientPosition1Y: 0, gradientPosition2X: 0, gradientPosition2Y: 0, gradientFalloff1: 0.54, gradientFalloff2: 0.54, gradientIntensity1: 1, gradientIntensity2: 1, falloff: 0.54, eclipseTreatment: 5, legacyOrbitLayout: false, shadow: 0, softness: 0.18, grain: 0.52, grainSize: 0.82, halftone: 0, guides: true, guideWidth: 0.00045, rotation: 5, roughness: 0.012 },
    parameters: [s('compositionMode', 'Composition', 'Composition', ['Overlapping discs', 'Transit', 'Alignment', 'Counterpoint', 'Near Orbit', 'Vertical Datum']), c('background', 'Ground'), c('color1', 'Deep black'), c('color2', 'Charcoal'), c('color3', 'Soft grey'), c('highlight', 'Bright highlight'), p('shapeCount', 'Disc count', 'Geometry', 1, 3, 1), p('shapeSize', 'Disc scale', 'Composition', 0.3, 0.9), p('overlap', 'Overlap', 'Composition', 0.1, 0.88), p('gradientDir', 'Base field direction', 'Lighting', 0, 360, 1, '°'), p('gradientDirectionOffset1', 'Disc 1 direction offset', 'Lighting', -180, 180, 1, '°'), p('gradientPosition1X', 'Disc 1 field X', 'Lighting', -1, 1), p('gradientPosition1Y', 'Disc 1 field Y', 'Lighting', -1, 1), p('gradientFalloff1', 'Disc 1 falloff', 'Lighting', 0, 1), p('gradientIntensity1', 'Disc 1 intensity', 'Lighting', 0, 1), p('gradientDirectionOffset2', 'Disc 2 direction offset', 'Lighting', -180, 180, 1, '°'), p('gradientPosition2X', 'Disc 2 field X', 'Lighting', -1, 1), p('gradientPosition2Y', 'Disc 2 field Y', 'Lighting', -1, 1), p('gradientFalloff2', 'Disc 2 falloff', 'Lighting', 0, 1), p('gradientIntensity2', 'Disc 2 intensity', 'Lighting', 0, 1), p('gradientRotation', 'Gradient rotation', 'Lighting', 0, 360, 1, '°'), p('rotation', 'Arrangement rotation', 'Composition', -45, 45, 1, '°'), p('grain', 'Disc grain', 'Texture', 0, 0.65), p('grainSize', 'Grain scale', 'Texture', 0.5, 2.5), p('halftone', 'Halftone (optional)', 'Texture', 0, 1), p('roughness', 'Print texture', 'Texture', 0, 1), p('guideWidth', 'Line weight', 'Geometry', 0.0005, 0.004), t('guides', 'Vertical line', 'Geometry')],
    presets: eclipsePresets,
    palettes: [['#f2f1ec', '#17191a', '#858583', '#08090a'], ['#f5f4ef', '#27292a', '#a2a19c', '#101112'], ['#eeede8', '#111314', '#797b7b', '#08090a'], ['#17191c', '#efeee8', '#777a7e', '#f8f6ef']],
  },
  solarGenerator,
  ...analogueGenerators,
  ...studyGenerators,
  paperGenerator,
  ...legacyGenerators,
];

const GENERATOR_ORDER: GeneratorId[] = ['midnight', 'lunar', 'eclipse', 'solar', 'horizon', 'leak', 'aurora', 'contour', 'mesh', 'ripple', 'strata', 'halftone', 'paper'];
export const GENERATORS = generators.filter((generator) => !(LEGACY_GENERATOR_IDS as readonly string[]).includes(generator.id)).sort((a, b) => GENERATOR_ORDER.indexOf(a.id) - GENERATOR_ORDER.indexOf(b.id));
export const GENERATOR_BY_ID = Object.fromEntries(generators.map((generator) => [generator.id, generator])) as Record<GeneratorId, GeneratorDefinition>;

export function createDefaultParams(id: GeneratorId): ParameterValues {
  return { ...GENERATOR_BY_ID[id].defaults };
}

export function mergePreset(preset: PresetDefinition): ParameterValues {
  const values: ParameterValues = { ...GENERATOR_BY_ID[preset.generator].defaults };
  for (const [key, value] of Object.entries(preset.params)) if (value !== undefined) values[key] = value;
  if (preset.generator === 'eclipse' && typeof preset.params.falloff === 'number') {
    if (preset.params.gradientFalloff1 === undefined) values.gradientFalloff1 = preset.params.falloff;
    if (preset.params.gradientFalloff2 === undefined) values.gradientFalloff2 = preset.params.falloff;
  }
  return values;
}

export function getParamNumber(params: ParameterValues, key: string, fallback = 0): number {
  const value = params[key];
  return typeof value === 'number' ? value : fallback;
}

export function getParamColor(params: ParameterValues, key: string, fallback = '#000000'): string {
  const value = params[key];
  return typeof value === 'string' ? value : fallback;
}

export function allPresets(): PresetDefinition[] {
  return GENERATORS.flatMap((generator) => generator.presets);
}

export function isGeneratorId(value: string): value is GeneratorId {
  return value in GENERATOR_BY_ID;
}
