import type { ParameterDefinition, ParameterValues, PresetDefinition } from '../../types/design';
import { GRADIENT_DEFAULTS } from './analogue';
import type { GeneratorDefinition } from './types';

type Section = ParameterDefinition['section'];
const slider = (id: string, label: string, section: Section, min: number, max: number, step = 0.01, suffix?: string): ParameterDefinition => ({ id, label, section, kind: 'slider', min, max, step, suffix });
const colour = (id: string, label: string): ParameterDefinition => ({ id, label, section: 'Colours', kind: 'color' });

type PresetRow = [name: string, seed: number, params: Partial<ParameterValues>];
const toPresets = (generator: GeneratorDefinition['id'], rows: PresetRow[]): PresetDefinition[] =>
  rows.map(([name, seed, params]) => ({ id: `${generator}-${name.toLowerCase().replace(/\s+/g, '-')}`, name, generator, seed, params }));
const toPalettes = (defaults: ParameterValues, rows: PresetRow[]): string[][] =>
  rows.map(([, , params]) => { const merged = { ...defaults, ...params }; return [merged.background, merged.color1, merged.color2, merged.color3] as string[]; });

/** The finishing controls every study shares. */
const FINISH_DEFAULTS: ParameterValues = {
  vignette: 0.3, contrast: 1.04, exposure: 0, grain: 0.7, grainSize: 1, banding: 0, dust: 0, grainShadow: 0.8, grainMid: 1, grainHigh: 0.35,
};
const finishParameters = (): ParameterDefinition[] => [
  slider('vignette', 'Vignette', 'Effects', 0, 1), slider('contrast', 'Contrast', 'Effects', 0.6, 1.6), slider('exposure', 'Exposure', 'Effects', -0.5, 0.5),
  slider('grain', 'Film grain', 'Texture', 0, 1.2), slider('grainSize', 'Grain scale', 'Texture', 0.4, 2.5), slider('dust', 'Dust', 'Texture', 0, 1),
];

// ---------- Aurora ----------

const auroraDefaults: ParameterValues = {
  ...GRADIENT_DEFAULTS, ...FINISH_DEFAULTS,
  background: '#02060d', color1: '#06382f', color2: '#1fae7a', color3: '#8ff0b5', highlight: '#eafff3', accent: '#3a2a8c',
  lightY: 0.55, spread: 0.55, shapeCount: 3, distortion: 0.55, streak: 0.6, glow: 0.85, softness: 0.4, diffusion: 0.5, lightDirection: -8,
};
const auroraRows: PresetRow[] = [
  ['Northern Veil', 91003, {}],
  ['Violet Curtain', 91740, { background: '#05020c', color1: '#2a0f5e', color2: '#7a3fd0', color3: '#e07ad8', highlight: '#fff0fb', accent: '#1a3a8a', lightY: 0.45, shapeCount: 4, distortion: 0.7, streak: 0.8, lightDirection: 14 }],
  ['Ember Sky', 92418, { background: '#0a0302', color1: '#4a0f0a', color2: '#d0481f', color3: '#ffb347', highlight: '#fff4dc', accent: '#3a1050', lightY: 0.62, spread: 0.7, shapeCount: 2, glow: 1, softness: 0.55, lightDirection: -20 }],
  ['Glacier Light', 93055, { background: '#020609', color1: '#082a3a', color2: '#2f8fb0', color3: '#9ae0f0', highlight: '#f2fdff', accent: '#18306a', lightY: 0.5, spread: 0.4, shapeCount: 3, streak: 0.4, distortion: 0.35, grain: 0.5 }],
];
export const auroraGenerator: GeneratorDefinition = {
  id: 'aurora', name: 'Aurora', description: 'Curtains of drifting light',
  defaults: auroraDefaults,
  parameters: [
    colour('background', 'Night'), colour('color1', 'Deep glow'), colour('color2', 'Mid glow'), colour('color3', 'Bright glow'), colour('highlight', 'Core'), colour('accent', 'Sky tint'),
    slider('lightY', 'Height', 'Composition', 0, 1), slider('lightDirection', 'Tilt', 'Composition', -45, 45, 1, '°'), slider('shapeCount', 'Curtains', 'Geometry', 1, 4, 1), slider('spread', 'Curtain height', 'Geometry', 0.1, 1),
    slider('distortion', 'Waviness', 'Geometry', 0, 1), slider('softness', 'Hem softness', 'Geometry', 0, 1), slider('streak', 'Light rays', 'Lighting', 0, 1), slider('glow', 'Intensity', 'Lighting', 0.1, 1.4), slider('diffusion', 'Haze', 'Lighting', 0, 1),
    ...finishParameters(),
  ],
  presets: toPresets('aurora', auroraRows),
  palettes: toPalettes(auroraDefaults, auroraRows),
};

// ---------- Contour ----------

const contourDefaults: ParameterValues = {
  ...GRADIENT_DEFAULTS, ...FINISH_DEFAULTS,
  background: '#0b0e12', color1: '#142029', color2: '#1f3a44', color3: '#2f5a62', highlight: '#c9e8e4', accent: '#f0b86a',
  rings: 0.45, orbitWidth: 0.0035, spread: 0.55, distortion: 0.55, softness: 0.6, glow: 0.55, grain: 0.45,
};
const contourRows: PresetRow[] = [
  ['Survey', 95002, {}],
  ['Paper Map', 95811, { background: '#efe6d2', color1: '#e3d6b8', color2: '#d3c196', color3: '#bfa874', highlight: '#5a4630', accent: '#b0452a', rings: 0.55, softness: 0.45, glow: 0.3, grain: 0.3, vignette: 0.15, orbitWidth: 0.0025 }],
  ['Ink Relief', 96240, { background: '#f6f4ef', color1: '#ecebe5', color2: '#dedcd3', color3: '#c8c5ba', highlight: '#101214', accent: '#101214', rings: 0.7, softness: 0.2, glow: 0.2, spread: 0.7, distortion: 0.7, grain: 0.25, vignette: 0.1, orbitWidth: 0.003 }],
  ['Sonar', 96977, { background: '#02080a', color1: '#04181c', color2: '#08343a', color3: '#0d5560', highlight: '#7ff5d8', accent: '#d8ffe8', rings: 0.6, softness: 0.8, glow: 1, distortion: 0.4, spread: 0.45 }],
];
export const contourGenerator: GeneratorDefinition = {
  id: 'contour', name: 'Contour', description: 'Topographic lines & relief',
  defaults: contourDefaults,
  parameters: [
    colour('background', 'Low ground'), colour('color1', 'Foothill'), colour('color2', 'Slope'), colour('color3', 'Summit'), colour('highlight', 'Line'), colour('accent', 'Line accent'),
    slider('spread', 'Terrain scale', 'Composition', 0.1, 1), slider('distortion', 'Folding', 'Composition', 0, 1), slider('rings', 'Line density', 'Geometry', 0, 1), slider('orbitWidth', 'Line weight', 'Geometry', 0.0005, 0.007, 0.0005),
    slider('softness', 'Ground tone', 'Lighting', 0, 1), slider('glow', 'Line brightness', 'Lighting', 0, 1.2),
    ...finishParameters(),
  ],
  presets: toPresets('contour', contourRows),
  palettes: toPalettes(contourDefaults, contourRows),
};

// ---------- Mesh ----------

const meshDefaults: ParameterValues = {
  ...GRADIENT_DEFAULTS, ...FINISH_DEFAULTS,
  background: '#0e0b14', color1: '#5b3df5', color2: '#ff6a88', color3: '#ffb86b', highlight: '#fff1e0', accent: '#3ad0ff',
  lightX: 0.62, lightY: 0.4, spread: 0.55, shapeCount: 5, distortion: 0.5, softness: 0.5, glow: 0.5, grain: 0.55, grainSize: 1.1, vignette: 0.2,
};
const meshRows: PresetRow[] = [
  ['Dusk Mesh', 97004, {}],
  ['Citrus', 97760, { background: '#fff8e8', color1: '#ffb400', color2: '#ff6a2b', color3: '#7ad66b', highlight: '#fffdf2', accent: '#ffe27a', shapeCount: 5, glow: 0.3, grain: 0.45, vignette: 0.1 }],
  ['Lagoon', 98391, { background: '#031318', color1: '#0a5c66', color2: '#14b8a6', color3: '#6ee7ff', highlight: '#e6fffb', accent: '#2147d6', shapeCount: 4, spread: 0.65, distortion: 0.6 }],
  ['Rosewater', 99128, { background: '#fff2f2', color1: '#f7a8c4', color2: '#e86a8a', color3: '#c8a4ff', highlight: '#ffffff', accent: '#ffd0a8', shapeCount: 5, spread: 0.6, softness: 0.7, glow: 0.5, grain: 0.4, vignette: 0.08 }],
];
export const meshGenerator: GeneratorDefinition = {
  id: 'mesh', name: 'Mesh', description: 'Soft colour fields with grain',
  defaults: meshDefaults,
  parameters: [
    colour('background', 'Ground'), colour('color1', 'Colour 1'), colour('color2', 'Colour 2'), colour('color3', 'Colour 3'), colour('accent', 'Colour 4'), colour('highlight', 'Focus light'),
    slider('shapeCount', 'Colour points', 'Geometry', 2, 6, 1), slider('spread', 'Blend size', 'Geometry', 0.1, 1), slider('distortion', 'Flow', 'Geometry', 0, 1), slider('softness', 'Spread out', 'Composition', 0, 1),
    slider('lightX', 'Focus X', 'Composition', 0, 1), slider('lightY', 'Focus Y', 'Composition', 0, 1), slider('glow', 'Focus light', 'Lighting', 0, 1),
    ...finishParameters(),
  ],
  presets: toPresets('mesh', meshRows),
  palettes: toPalettes(meshDefaults, meshRows),
};

export const studyGenerators = [auroraGenerator, contourGenerator, meshGenerator];
