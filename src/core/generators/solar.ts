import type { ParameterDefinition, ParameterValues, PresetDefinition } from '../../types/design';
import type { GeneratorDefinition } from './types';

type Section = ParameterDefinition['section'];
const slider = (id: string, label: string, section: Section, min: number, max: number, step = 0.01, suffix?: string): ParameterDefinition => ({ id, label, section, kind: 'slider', min, max, step, suffix });
const colour = (id: string, label: string): ParameterDefinition => ({ id, label, section: 'Colours', kind: 'color' });

const defaults: ParameterValues = {
  gradientType: 'linear', gradientRotation: 90, stop0: 0, stop1: 0.33, stop2: 0.67, stop3: 1, stopCount: 4,
  stopOpacity0: 1, stopOpacity1: 1, stopOpacity2: 1, stopOpacity3: 1,
  background: '#050304', color1: '#7a0f10', color2: '#e0361a', color3: '#ffb81f', highlight: '#fff6e6', accent: '#1a0a1c',
  lightX: 0.64, lightY: 0.14, lightDirection: 28, spread: 0.55, shapeCount: 4,
  glow: 0.8, streak: 0.55, distortion: 0.55, softness: 0.6, shadow: 0.7, diffusion: 0.6,
  separation: 0.04, saturation: 1, clipping: 0.55, vignette: 0.25, contrast: 1.06, exposure: 0, grain: 0.8, grainSize: 1, banding: 0.05, dust: 0,
  grainShadow: 0.8, grainMid: 1, grainHigh: 0.3,
};

const presets: Array<[string, number, Partial<ParameterValues>]> = [
  ['Corona Burn', 61005, {}],
  ['Red Tide', 61874, {
    color1: '#5e0a0e', color2: '#c8201a', color3: '#f06a24', highlight: '#ffd7b0',
    lightX: 0.3, lightY: 0.62, lightDirection: -22, spread: 0.8, shapeCount: 5, glow: 0.35, streak: 0.8, distortion: 0.75, softness: 0.8, shadow: 0.85, clipping: 0.4, diffusion: 0.8,
  }],
  ['Afterglow', 62540, {
    color1: '#4a0d2a', color2: '#d0381f', color3: '#ffa31c', highlight: '#fff0d2', accent: '#2a0f40',
    lightX: 0.28, lightY: 0.86, lightDirection: -72, spread: 0.6, shapeCount: 3, glow: 0.9, streak: 0.7, distortion: 0.6, softness: 0.5, shadow: 0.6,
  }],
];

export const solarGenerator: GeneratorDefinition = {
  id: 'solar', name: 'Solar', description: 'Intense colour & exposure',
  defaults,
  parameters: [
    colour('background', 'Black'), colour('color1', 'Deep red'), colour('color2', 'Red-orange'), colour('color3', 'Yellow'), colour('highlight', 'White core'), colour('accent', 'Shadow tint'),
    slider('lightX', 'Core position X', 'Composition', -0.2, 1.2), slider('lightY', 'Core position Y', 'Composition', -0.2, 1.2), slider('lightDirection', 'Flow direction', 'Composition', -180, 180, 1, '°'),
    slider('spread', 'Mass scale', 'Composition', 0.15, 1.2), slider('shapeCount', 'Colour masses', 'Geometry', 1, 5, 1), slider('softness', 'Edge irregularity', 'Geometry', 0, 1),
    slider('glow', 'Core intensity', 'Lighting', 0, 1.2), slider('shadow', 'Dark falloff', 'Lighting', 0, 1), slider('diffusion', 'Halation', 'Lighting', 0, 1), slider('clipping', 'Clipping strength', 'Lighting', 0, 1),
    slider('streak', 'Directional smear', 'Effects', 0, 1), slider('distortion', 'Optical flow', 'Effects', 0, 1), slider('separation', 'Colour separation', 'Effects', 0, 0.15),
    slider('saturation', 'Saturation', 'Effects', 0.3, 1.4), slider('contrast', 'Contrast', 'Effects', 0.6, 1.6), slider('exposure', 'Exposure', 'Effects', -0.4, 0.4), slider('vignette', 'Vignette', 'Effects', 0, 1),
    slider('grain', 'Film grain', 'Texture', 0, 1.2), slider('grainShadow', 'Shadow grain', 'Texture', 0, 1.5), slider('grainMid', 'Midtone grain', 'Texture', 0, 1.5), slider('grainHigh', 'Highlight grain', 'Texture', 0, 1.5), slider('grainSize', 'Grain scale', 'Texture', 0.4, 2.5), slider('banding', 'Scan banding', 'Texture', 0, 1),
  ],
  presets: presets.map(([name, seed, params]): PresetDefinition => ({ id: `solar-${name.toLowerCase().replace(/\s+/g, '-')}`, name, generator: 'solar', seed, params })),
  palettes: presets.map(([, , p]) => { const m = { ...defaults, ...p }; return [m.background, m.color1, m.color2, m.color3] as string[]; }),
};
