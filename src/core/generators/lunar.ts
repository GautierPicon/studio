import type { ParameterDefinition, ParameterValues, PresetDefinition } from '../../types/design';
import type { GeneratorDefinition } from './types';

type Section = ParameterDefinition['section'];
const slider = (id: string, label: string, section: Section, min: number, max: number, step = 0.01, suffix?: string): ParameterDefinition => ({ id, label, section, kind: 'slider', min, max, step, suffix });
const colour = (id: string, label: string): ParameterDefinition => ({ id, label, section: 'Colours', kind: 'color' });

export const LUNAR_MODES = ['Large moon', 'Crescent', 'Eclipse', 'Twin phase'];

const defaults: ParameterValues = {
  gradientType: 'linear', gradientRotation: 90, stop0: 0, stop1: 0.33, stop2: 0.67, stop3: 1, stopCount: 4,
  stopOpacity0: 1, stopOpacity1: 1, stopOpacity2: 1, stopOpacity3: 1,
  compositionMode: 'Eclipse',
  background: '#ece4d5', color1: '#191715', color2: '#6b645a', color3: '#d4643a',
  bodyX: 0.5, bodyY: 0.52, bodySize: 0.44, rotation: -35, overlap: 0.5,
  inkCoverage: 0.96, dotSize: 0.26, roughness: 0.7, rings: 0.6, spotInk: false,
  orbitCount: 0, orbitSpacing: 0.12, orbitWidth: 0.0016,
  halftone: 0.85, coronaReach: 0.62, coronaFalloff: 3.4, bleed: 0.35,
  fibre: 0.5, grain: 0.5, contrast: 1, exposure: 0,
  lighting: true,
};

const presets: Array<[string, number, Partial<ParameterValues>]> = [
  ['Totality', 51003, {}],
  ['Waning Crescent', 51721, { compositionMode: 'Crescent', bodyX: 0.55, bodyY: 0.5, bodySize: 0.66, rotation: 28, overlap: 0.55, color3: '#c8a24a', spotInk: true, halftone: 0.7, coronaReach: 0.55 }],
  ['Rising Moon', 52408, { compositionMode: 'Large moon', bodyX: 0.5, bodyY: 1.04, bodySize: 1.25, rotation: -52, overlap: 0.4, rings: 0.9, dotSize: 0.24, halftone: 0.8, coronaReach: 0.45 }],
];

export const lunarGenerator: GeneratorDefinition = {
  id: 'lunar', name: 'Lunar', description: 'Celestial screen prints',
  defaults,
  parameters: [
    { id: 'compositionMode', label: 'Composition', section: 'Composition', kind: 'select', options: LUNAR_MODES },
    colour('background', 'Paper'), colour('color1', 'Charcoal ink'), colour('color2', 'Ash tone'), colour('color3', 'Spot ink'), { id: 'spotInk', label: 'Spot ink (optional)', section: 'Colours', kind: 'toggle' },
    slider('bodyX', 'Horizontal position', 'Composition', -0.2, 1.2), slider('bodyY', 'Vertical position', 'Composition', -0.2, 1.4), slider('bodySize', 'Moon scale', 'Composition', 0.2, 2),
    { id: 'lighting', label: 'Lighting', section: 'Lighting', kind: 'toggle' },
    slider('rotation', 'Light direction', 'Lighting', -180, 180, 1, '°'), slider('overlap', 'Phase / cover', 'Lighting', 0, 1), slider('rings', 'Surface mottling', 'Lighting', 0, 1),
    slider('orbitCount', 'Orbit arcs', 'Geometry', 0, 2, 1), slider('orbitSpacing', 'Orbit distance', 'Geometry', 0, 0.5), slider('orbitWidth', 'Orbit weight', 'Geometry', 0.0006, 0.005),
    slider('halftone', 'Corona stipple', 'Lighting', 0, 1), slider('coronaReach', 'Corona reach', 'Lighting', 0.2, 2.5), slider('coronaFalloff', 'Corona falloff', 'Lighting', 0.8, 5), slider('bleed', 'Ink bleed', 'Texture', 0, 1.5),
    slider('inkCoverage', 'Ink density', 'Texture', 0.5, 1), slider('dotSize', 'Dot scale', 'Texture', 0.15, 0.8), slider('roughness', 'Ink edge roughness', 'Texture', 0, 1.5),
    slider('fibre', 'Paper fibre', 'Texture', 0, 1), slider('grain', 'Paper tooth', 'Texture', 0, 1),
    slider('contrast', 'Contrast', 'Effects', 0.7, 1.4), slider('exposure', 'Exposure', 'Effects', -0.3, 0.3),
  ],
  presets: presets.map(([name, seed, params]): PresetDefinition => ({ id: `lunar-${name.toLowerCase().replace(/\s+/g, '-')}`, name, generator: 'lunar', seed, params })),
  palettes: presets.map(([, , p]) => { const m = { ...defaults, ...p }; return [m.background, m.color1, m.color2, m.color3] as string[]; }),
};
