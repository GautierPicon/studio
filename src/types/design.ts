import type { PrintFinish } from '../core/print/printFinish';

export type GeneratorId = 'midnight' | 'lunar' | 'eclipse' | 'solar' | 'horizon' | 'leak' | 'midnight-v1' | 'lunar-v1' | 'solar-v1' | 'paper';
export type EditorSection = 'Composition' | 'Colours' | 'Lighting' | 'Texture' | 'Geometry' | 'Effects' | 'Material' | 'Folds' | 'Ageing' | 'Advanced';
export type ParameterKind = 'slider' | 'number' | 'color' | 'toggle' | 'select';
export type ParamValue = number | string | boolean;
export type ParameterValues = Record<string, ParamValue>;

export interface ParameterDefinition {
  id: string;
  label: string;
  section: EditorSection;
  kind: ParameterKind;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  options?: string[];
}

export interface PresetDefinition {
  id: string;
  name: string;
  generator: GeneratorId;
  seed: number;
  params: Partial<ParameterValues>;
  favorite?: boolean;
}

export type LayerKind = 'artwork' | 'text' | 'solid' | 'shape' | 'texture' | 'image' | 'logo';
export type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'soft-light' | 'hard-light' | 'darken' | 'lighten' | 'difference';

export interface DesignLayer {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  locked: boolean;
  opacity: number;
  blendMode: BlendMode;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  content?: string;
  color?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  letterSpacing?: number;
  align?: CanvasTextAlign;
  source?: string;
}

export interface DesignDocument {
  schemaVersion: 1;
  /** Generator configuration version. Missing means the pre-redesign (v1) Midnight, Lunar and Solar. */
  generatorVersion?: number;
  /** Optional, versioned Print Finish. Absent means the design renders exactly as before. */
  printFinish?: PrintFinish;
  name: string;
  generator: GeneratorId;
  seed: number;
  params: ParameterValues;
  width: number;
  height: number;
  layers: DesignLayer[];
  savedAt: string;
}

export const DEFAULT_CANVAS = { width: 1600, height: 1600 };
export const CANVAS_PRESETS = [
  { name: 'Landscape', width: 1600, height: 900 },
  { name: 'Full HD', width: 1920, height: 1080 },
  { name: '4K', width: 3840, height: 2160 },
  { name: 'Square', width: 1600, height: 1600 },
  { name: 'Portrait', width: 1080, height: 1350 },
  { name: 'Story', width: 1080, height: 1920 },
  { name: 'Social card', width: 1200, height: 630 },
] as const;
