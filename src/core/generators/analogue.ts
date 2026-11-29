import type { ParameterDefinition, ParameterValues, PresetDefinition } from '../../types/design';
import type { GeneratorDefinition } from './types';

type Section = ParameterDefinition['section'];
const slider = (id: string, label: string, section: Section, min: number, max: number, step = 0.01, suffix?: string): ParameterDefinition => ({ id, label, section, kind: 'slider', min, max, step, suffix });
const colour = (id: string, label: string): ParameterDefinition => ({ id, label, section: 'Colours', kind: 'color' });

/** The shared gradient-editor fields every generator must carry so saved designs stay valid. */
export const GRADIENT_DEFAULTS: ParameterValues = {
  gradientType: 'linear', gradientRotation: 90, stop0: 0, stop1: 0.33, stop2: 0.67, stop3: 1, stopCount: 4,
  stopOpacity0: 1, stopOpacity1: 1, stopOpacity2: 1, stopOpacity3: 1,
};

// ---------- Midnight ----------

const midnightDefaults: ParameterValues = {
  ...GRADIENT_DEFAULTS,
  background: '#02030a', color1: '#0a1a3e', color2: '#1d4aa8', color3: '#6a9bd8', highlight: '#d6e4f2', accent: '#5b86d8',
  lightX: 0.42, lightY: 0.66, bodySize: 0.5, spread: 0.15, eccentricity: 0.42, softness: 0.55, overlap: 0.5, rotation: 0, lightDirection: -15, falloff: 0.85, shapeCount: 1,
  glow: 0.72, diffusion: 0.85, streak: 0.55, distortion: 0.45, chromatic: 0.035,
  vignette: 0.25, contrast: 1.05, exposure: 0, grain: 0.8, grainSize: 1, banding: 0.1, dust: 0.1,
  grainShadow: 0.8, grainMid: 1, grainHigh: 0.35,
};

const midnightPresets: Array<[string, number, Partial<ParameterValues>]> = [
  ['Blue Ribbon', 41007, {}],
  ['Violet Orbit', 41802, {
    background: '#040208', color1: '#150a30', color2: '#3d2a9a', color3: '#8a78f0', highlight: '#efe8ff', accent: '#7fd0ff',
    lightX: 0.64, lightY: 0.4, bodySize: 0.42, spread: 0.1, eccentricity: 0.15, rotation: 18, lightDirection: -40, falloff: 0.8, shapeCount: 2,
    glow: 0.65, diffusion: 0.5, streak: 0.7, distortion: 0.6, chromatic: 0.05,
  }],
  ['Cold Signal', 42411, {
    background: '#010305', color1: '#04161d', color2: '#0b5a6e', color3: '#58c8d6', highlight: '#effcff', accent: '#9be8ff',
    lightX: 0.3, lightY: 0.28, bodySize: 0.62, spread: 0.045, eccentricity: 0.35, rotation: -14, lightDirection: 150, falloff: 0.85, shapeCount: 3,
    glow: 0.7, diffusion: 0.35, streak: 0.9, distortion: 0.5, chromatic: 0.05, vignette: 0.4,
  }],
  ['Silver Veil', 43120, {
    background: '#030405', color1: '#121519', color2: '#4a525c', color3: '#9aa5b0', highlight: '#e6ebef', accent: '#a9bccf',
    lightX: 0.5, lightY: 0.58, bodySize: 0.56, spread: 0.12, eccentricity: 0.3, rotation: 12, lightDirection: -30, falloff: 0.75, shapeCount: 2, overlap: 0.7,
    glow: 0.65, diffusion: 0.9, streak: 0.6, distortion: 0.5, chromatic: 0.02,
  }],
  ['Deep Indigo', 43877, {
    background: '#03020a', color1: '#0d0a2e', color2: '#2b2a8a', color3: '#6a6ad0', highlight: '#dcdcf6', accent: '#8f8cf0',
    lightX: 0.6, lightY: 0.5, bodySize: 0.46, spread: 0.13, eccentricity: 0.35, rotation: -20, lightDirection: 20, falloff: 0.8, shapeCount: 2, overlap: 0.6,
    glow: 0.7, diffusion: 0.9, streak: 0.5, distortion: 0.55, chromatic: 0.03,
  }],
  ['Muted Teal', 44509, {
    background: '#020506', color1: '#06201f', color2: '#1d5a5a', color3: '#6fa8a4', highlight: '#dcefec', accent: '#8cc4bd',
    lightX: 0.36, lightY: 0.6, bodySize: 0.55, spread: 0.12, eccentricity: 0.38, rotation: 8, lightDirection: -10, falloff: 0.8, shapeCount: 1, overlap: 0.55,
    glow: 0.68, diffusion: 0.85, streak: 0.55, distortion: 0.5, chromatic: 0.03,
  }],
];

// ---------- Horizon ----------

const horizonDefaults: ParameterValues = {
  ...GRADIENT_DEFAULTS,
  background: '#0c0807', color1: '#0a1744', color2: '#2a63c0', color3: '#ee8f78', highlight: '#ffc358', accent: '#f6dccb',
  horizon: 0.2, angle: -4, curve: 0.08, bandWidth: 0.3, lightX: 0.5, spread: 0.3, glow: 0.7, shadow: 0.7,
  shapeCount: 0, shapeSize: 1, softness: 0.7, blur: 0.55, distortion: 0.5,
  vignette: 0.35, contrast: 1.04, exposure: 0, grain: 0.7, grainSize: 1, chromatic: 0.05, banding: 0.06, dust: 0.1,
};

const horizonPresets: Array<[string, number, Partial<ParameterValues>]> = [
  ['Blue Dusk', 24011, { horizon: 0.15, angle: -3, curve: 0.07, lightX: 0.44, shapeCount: 0 }],
  ['Open Atmosphere', 24512, { background: '#0b0a0d', color1: '#1c1d52', color2: '#5a74c4', color3: '#ff9f86', highlight: '#ffd7a0', accent: '#fbe6dc', horizon: 0.27, angle: 4, curve: -0.05, lightX: 0.68, glow: 0.6, shapeCount: 0, distortion: 0.65, blur: 0.7 }],
  ['Asymmetric Horizon', 25107, { horizon: 0.22, angle: -6, curve: 0.1, lightX: 0.7, spread: 0.26, shapeCount: 2, shapeSize: 1, softness: 0.85, distortion: 0.6 }],
];

// ---------- Light Leak ----------

const FIELD_ROLES = ['Red', 'Orange', 'Yellow', 'Cool'];
type Field = [x: number, y: number, angle: number, width: number, length: number, gain: number];
const fieldParams = (fields: Field[]): ParameterValues => Object.fromEntries(
  fields.flatMap((field, index) => (['x', 'y', 'a', 'w', 'l', 'g'] as const).map((key, keyIndex) => [`lk${index}${key}`, field[keyIndex]])),
);

const leakDefaults: ParameterValues = {
  ...GRADIENT_DEFAULTS,
  background: '#050507', color1: '#b82a18', color2: '#f26a1b', color3: '#ffc233', highlight: '#fff4ec', accent: '#1d4aa6',
  ...fieldParams([[0.86, 0.5, 2, 0.1, 1.7, 1], [0.8, 0.46, -2, 0.035, 1.5, 0.9], [0.92, 0.5, 1, 0.045, 1.9, 1.1], [0.68, 0.58, -12, 0.08, 0.9, 0.6]]),
  glow: 0.75, diffusion: 0.55, halation: 0.45, distortion: 0.55, streak: 0.5, gaps: 0.45,
  coolAccent: 0.6, edgeBurn: 0.3, banding: 0.3, clipping: 0.55, dust: 0.3,
  saturation: 1, vignette: 0.2, contrast: 1.05, exposure: 0, grain: 0.75, grainSize: 1,
};

const leakPresets: Array<[string, number, Partial<ParameterValues>]> = [
  ['Edge Burn', 31017, {}],
  ['Optical Smear', 31622, {
    ...fieldParams([[0.6, 0.4, 40, 0.09, 2.4, 1], [0.7, 0.3, 34, 0.035, 2.1, 1], [0.82, 0.2, 46, 0.05, 1.6, 0.9], [0.38, 0.64, 30, 0.1, 1.8, 0.7]]),
    distortion: 0.7, streak: 0.6, glow: 0.5, gaps: 0.6, edgeBurn: 0.1, coolAccent: 0.55, halation: 0.55, clipping: 0.5,
  }],
  ['Red Amber', 32208, {
    color1: '#a8200f', color2: '#e8571a', color3: '#f6a63a', highlight: '#ffe2c4', accent: '#2a2038',
    ...fieldParams([[0.32, 0.0, 76, 0.2, 2.6, 0.95], [0.55, -0.03, 82, 0.12, 2.2, 0.85], [0.68, -0.06, 72, 0.07, 1.3, 0.8], [0.8, 0.5, 0, 0.1, 1, 0.1]]),
    glow: 0.3, diffusion: 0.7, halation: 0.6, distortion: 0.65, streak: 0.45, gaps: 0.4, edgeBurn: 0, coolAccent: 0.1, clipping: 0.45,
  }],
];

const asPresets = (generator: 'midnight' | 'horizon' | 'leak', list: typeof horizonPresets): PresetDefinition[] =>
  list.map(([name, seed, params]) => ({ id: `${generator}-${name.toLowerCase().replace(/\s+/g, '-')}`, name, generator, seed, params }));

const fieldControls = (): ParameterDefinition[] => FIELD_ROLES.flatMap((role, index) => [
  slider(`lk${index}x`, `${role} · position X`, 'Geometry', -0.2, 1.2),
  slider(`lk${index}y`, `${role} · position Y`, 'Geometry', -0.2, 1.2),
  slider(`lk${index}a`, `${role} · rotation`, 'Geometry', -85, 85, 1, '°'),
  slider(`lk${index}w`, `${role} · width`, 'Geometry', 0.02, 0.6),
  slider(`lk${index}l`, `${role} · length`, 'Geometry', 0.2, 3),
  slider(`lk${index}g`, `${role} · intensity`, 'Lighting', 0, 1.6),
]);

export const analogueGenerators: GeneratorDefinition[] = [
  {
    id: 'midnight', name: 'Midnight', description: 'Dark optical photography',
    defaults: midnightDefaults,
    parameters: [
      colour('background', 'Void'), colour('color1', 'Deep'), colour('color2', 'Field'), colour('color3', 'Light'), colour('highlight', 'Rim highlight'), colour('accent', 'Accent arc'),
      slider('lightX', 'Ribbon centre X', 'Composition', -0.2, 1.2), slider('lightY', 'Ribbon centre Y', 'Composition', -0.2, 1.2), slider('bodySize', 'Ribbon radius', 'Composition', 0.2, 1.2),
      slider('eccentricity', 'Corner squareness', 'Composition', 0, 1), slider('softness', 'Organic curvature', 'Composition', 0, 1), slider('rotation', 'Rotation', 'Composition', -90, 90, 1, '°'), slider('shapeCount', 'Ribbons', 'Geometry', 1, 3, 1), slider('overlap', 'Crossing arc', 'Geometry', 0, 1),
      slider('spread', 'Band thickness', 'Geometry', 0.02, 0.25), slider('lightDirection', 'Light direction', 'Lighting', -180, 180, 1, '°'), slider('falloff', 'Fade along length', 'Lighting', 0, 1),
      slider('glow', 'Intensity', 'Lighting', 0.2, 1.4), slider('diffusion', 'Haze', 'Lighting', 0, 1.4), slider('streak', 'Accent arc', 'Lighting', 0, 1),
      slider('distortion', 'Optical warp', 'Effects', 0, 1), slider('chromatic', 'Colour separation', 'Effects', 0, 0.2), slider('vignette', 'Vignette', 'Effects', 0, 1),
      slider('contrast', 'Contrast', 'Effects', 0.6, 1.6), slider('exposure', 'Exposure', 'Effects', -0.4, 0.4),
      slider('grain', 'Film grain', 'Texture', 0, 1.2), slider('grainShadow', 'Shadow grain', 'Texture', 0, 1.5), slider('grainMid', 'Midtone grain', 'Texture', 0, 1.5), slider('grainHigh', 'Highlight grain', 'Texture', 0, 1.5), slider('grainSize', 'Grain scale', 'Texture', 0.4, 2.5), slider('banding', 'Scan banding', 'Texture', 0, 1), slider('dust', 'Dust & abrasion', 'Texture', 0, 1),
    ],
    presets: asPresets('midnight', midnightPresets),
    palettes: midnightPresets.map(([, , p]) => { const m = { ...midnightDefaults, ...p }; return [m.background, m.color1, m.color2, m.color3] as string[]; }),
  },
  {
    id: 'horizon', name: 'Horizon', description: 'Analogue atmospheric dusk',
    defaults: horizonDefaults,
    parameters: [
      colour('background', 'Ground'), colour('color1', 'Zenith'), colour('color2', 'Sky'), colour('color3', 'Horizon glow'), colour('highlight', 'Sun pocket'), colour('accent', 'Haze'),
      slider('horizon', 'Horizon height', 'Composition', 0.05, 0.7), slider('angle', 'Horizon angle', 'Composition', -30, 30, 1, '°'), slider('curve', 'Curvature', 'Composition', -0.3, 0.3),
      slider('lightX', 'Sun position', 'Composition', 0, 1), slider('bandWidth', 'Haze depth', 'Lighting', 0.1, 0.6),
      slider('glow', 'Glow intensity', 'Lighting', 0, 1), slider('spread', 'Glow spread', 'Lighting', 0.1, 0.8), slider('shadow', 'Ground density', 'Lighting', 0, 1),
      slider('shapeCount', 'Occlusion fields (0 = off)', 'Geometry', 0, 3, 1), slider('shapeSize', 'Occlusion scale', 'Geometry', 0.5, 1.6), slider('softness', 'Occlusion softness', 'Geometry', 0, 1),
      slider('blur', 'Optical blur', 'Effects', 0, 1), slider('distortion', 'Atmospheric drift', 'Effects', 0, 1), slider('vignette', 'Vignette', 'Effects', 0, 1),
      slider('contrast', 'Contrast', 'Effects', 0.6, 1.6), slider('exposure', 'Exposure', 'Effects', -0.4, 0.4), slider('chromatic', 'Atmospheric colour separation', 'Effects', 0, 0.15),
      slider('grain', 'Film grain', 'Texture', 0, 1.2), slider('grainSize', 'Grain scale', 'Texture', 0.4, 2.5),
    ],
    presets: asPresets('horizon', horizonPresets),
    palettes: horizonPresets.map(([, , p]) => { const m = { ...horizonDefaults, ...p }; return [m.background, m.color1, m.color2, m.color3] as string[]; }),
  },
  {
    id: 'leak', name: 'Light Leak', description: 'Film burns & optical flare',
    defaults: leakDefaults,
    parameters: [
      colour('background', 'Base'), colour('color1', 'Red field'), colour('color2', 'Orange field'), colour('color3', 'Yellow field'), colour('highlight', 'Overexposed core'), colour('accent', 'Cool field'),
      ...fieldControls(),
      slider('glow', 'Core brightness', 'Lighting', 0, 1), slider('diffusion', 'Colour diffusion', 'Lighting', 0, 1), slider('halation', 'Halation', 'Lighting', 0, 1),
      slider('clipping', 'Clipping strength', 'Lighting', 0, 1), slider('coolAccent', 'Cool field intensity', 'Lighting', 0, 1),
      slider('distortion', 'Boundary warp', 'Effects', 0, 1), slider('streak', 'Filament streaks', 'Effects', 0, 1), slider('gaps', 'Dark gaps', 'Effects', 0, 1), slider('edgeBurn', 'Edge burn', 'Effects', 0, 1),
      slider('saturation', 'Saturation', 'Effects', 0.3, 1.4), slider('contrast', 'Contrast', 'Effects', 0.6, 1.6),
      slider('exposure', 'Exposure', 'Effects', -0.4, 0.4), slider('vignette', 'Vignette', 'Effects', 0, 1),
      slider('grain', 'Film grain', 'Texture', 0, 1.2), slider('grainSize', 'Grain scale', 'Texture', 0.4, 2.5), slider('banding', 'Scan banding', 'Texture', 0, 1), slider('dust', 'Dust & abrasion', 'Texture', 0, 1),
    ],
    presets: asPresets('leak', leakPresets),
    palettes: leakPresets.map(([, , p]) => { const m = { ...leakDefaults, ...p }; return [m.background, m.color1, m.color2, m.color3] as string[]; }),
  },
];
