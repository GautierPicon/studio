import type { ParameterDefinition, ParameterValues, PresetDefinition } from '../../types/design';
import type { GeneratorDefinition } from './types';

type Section = ParameterDefinition['section'];
const slider = (id: string, label: string, section: Section, min: number, max: number, step = 0.01, suffix?: string): ParameterDefinition => ({ id, label, section, kind: 'slider', min, max, step, suffix });
const colour = (id: string, label: string): ParameterDefinition => ({ id, label, section: 'Colours', kind: 'color' });
const toggle = (id: string, label: string, section: Section): ParameterDefinition => ({ id, label, section, kind: 'toggle' });

/**
 * Paper is a blank substrate: no artwork, text or shapes. Every stock below differs in material
 * structure (fibre length, curl and mix, tooth scale, relief spectrum, inclusions), not just colour.
 */
const defaults: ParameterValues = {
  gradientType: 'linear', gradientRotation: 90, stop0: 0, stop1: 0.33, stop2: 0.67, stop3: 1, stopCount: 4,
  stopOpacity0: 1, stopOpacity1: 1, stopOpacity2: 1, stopOpacity3: 1,
  // colours: paper, dark fibre, light fibre, age tint
  background: '#eee6d6', color1: '#6f604d', color2: '#fbf7ee', color3: '#d9b36a',
  roughness: 0.2, fibreDensity: 0.3, fibreSize: 0.85, fibreVisibility: 0.22, tooth: 0.5, pulp: 0.25, inclusions: 0,
  relief: 0.4, lightDirection: 125, lightIntensity: 0.85,
  foldEnabled: false, foldPosition: 0.5, foldAngle: 0, foldDepth: 0.5, foldSoftness: 0.4,
  age: 0, yellowing: 0.5, edgeWear: 0,
  toothScale: 0.62, fibreCurl: 0.2, fibreBias: 0, fibreAngle: 20, fibreLight: 0.45, cockle: 0.25, foldCount: 2, foldWear: 0.5,
  contrast: 1, exposure: 0,
};

const presets: Array<[string, number, Partial<ParameterValues>]> = [
  ['Ivory', 71003, {}],
  ['Cotton', 71844, {
    background: '#f4f1ea', color1: '#9a9387', color2: '#ffffff', color3: '#d8c7a0',
    roughness: 0.4, fibreDensity: 0.55, fibreSize: 1.7, fibreVisibility: 0.3, tooth: 0.22, toothScale: 1.6, pulp: 0.2,
    relief: 0.7, cockle: 0.55, fibreCurl: 0.8, fibreLight: 0.8, lightIntensity: 0.9,
  }],
  ['Pulp', 72519, {
    background: '#d7ccb8', color1: '#5b4a36', color2: '#efe6d3', color3: '#c4975a',
    roughness: 0.5, fibreDensity: 0.9, fibreSize: 1.05, fibreVisibility: 0.62, tooth: 0.5, toothScale: 1.25, pulp: 0.7, inclusions: 0.55,
    relief: 0.65, cockle: 0.3, fibreCurl: 0.5, fibreLight: 0.35, fibreBias: 0.15, fibreAngle: 35,
  }],
  ['Folded', 73260, {
    background: '#f0ebe0', roughness: 0.22, fibreDensity: 0.25, fibreVisibility: 0.2, tooth: 0.45,
    foldEnabled: true, foldPosition: 0.47, foldAngle: 1.4, foldDepth: 0.6, foldSoftness: 0.45, foldCount: 2, foldWear: 0.5, lightDirection: 135, lightIntensity: 1,
  }],
  ['Carbon', 73971, {
    background: '#27272b', color1: '#0d0d10', color2: '#9a9aa1', color3: '#4a4a52',
    roughness: 0.35, fibreDensity: 0.55, fibreSize: 1, fibreVisibility: 0.42, tooth: 0.65, toothScale: 1.1, pulp: 0.25, inclusions: 0.12,
    relief: 0.9, cockle: 0.2, fibreCurl: 0.35, fibreLight: 0.92, lightIntensity: 1, exposure: 0.04,
  }],
  ['Archive', 74702, {
    background: '#e8dec7', color1: '#6a553a', color2: '#f6eedb', color3: '#cfae78',
    roughness: 0.3, fibreDensity: 0.45, fibreSize: 0.95, fibreVisibility: 0.3, tooth: 0.5, pulp: 0.5, inclusions: 0.22,
    age: 0.42, yellowing: 0.38, edgeWear: 0.5, relief: 0.55, cockle: 0.3, fibreLight: 0.4,
  }],
];

export const paperGenerator: GeneratorDefinition = {
  id: 'paper', name: 'Paper', description: 'Procedural paper stock',
  defaults,
  parameters: [
    colour('background', 'Paper colour'), colour('color1', 'Dark fibre'), colour('color2', 'Light fibre'), colour('color3', 'Age tint'),
    slider('roughness', 'Roughness', 'Material', 0, 1), slider('fibreDensity', 'Fibre density', 'Material', 0, 1), slider('fibreSize', 'Fibre size', 'Material', 0.4, 2),
    slider('fibreVisibility', 'Fibre visibility', 'Material', 0, 1), slider('tooth', 'Paper tooth', 'Material', 0, 1), slider('pulp', 'Pulp variation', 'Material', 0, 1), slider('inclusions', 'Inclusions', 'Material', 0, 1),
    slider('relief', 'Surface relief', 'Lighting', 0, 1.5), slider('lightDirection', 'Light direction', 'Lighting', -180, 180, 1, '°'), slider('lightIntensity', 'Light intensity', 'Lighting', 0, 1.5),
    toggle('foldEnabled', 'Enable folds', 'Folds'), slider('foldPosition', 'Fold position', 'Folds', 0.1, 0.9), slider('foldAngle', 'Fold direction', 'Folds', -90, 90, 1, '°'),
    slider('foldDepth', 'Fold depth', 'Folds', 0, 1), slider('foldSoftness', 'Fold softness', 'Folds', 0, 1),
    slider('age', 'Age', 'Ageing', 0, 1), slider('yellowing', 'Yellowing', 'Ageing', 0, 1), slider('edgeWear', 'Edge wear', 'Ageing', 0, 1),
    slider('toothScale', 'Tooth scale', 'Advanced', 0.4, 2.5), slider('fibreCurl', 'Fibre curl', 'Advanced', 0, 1), slider('fibreBias', 'Fibre alignment', 'Advanced', 0, 0.6),
    slider('fibreAngle', 'Alignment direction', 'Advanced', -90, 90, 1, '°'), slider('fibreLight', 'Light fibre share', 'Advanced', 0, 1), slider('cockle', 'Sheet cockle', 'Advanced', 0, 1),
    slider('foldCount', 'Fold count', 'Advanced', 1, 3, 1), slider('foldWear', 'Fold wear', 'Advanced', 0, 1),
    slider('contrast', 'Contrast', 'Advanced', 0.8, 1.3), slider('exposure', 'Exposure', 'Advanced', -0.3, 0.3),
  ],
  presets: presets.map(([name, seed, params]): PresetDefinition => ({ id: `paper-${name.toLowerCase()}`, name, generator: 'paper', seed, params })),
  palettes: presets.map(([, , p]) => { const m = { ...defaults, ...p }; return [m.background, m.color1, m.color2, m.color3] as string[]; }),
};
