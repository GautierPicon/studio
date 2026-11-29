import type { AnimationSettings } from '../core/animation/motion';
import type { LayerMotion } from '../core/animation/layerMotion';
import type { LayerKeyframes } from '../core/animation/keyframes';
import type { PrintFinish } from '../core/print/printFinish';

export type GeneratorId = 'midnight' | 'lunar' | 'eclipse' | 'solar' | 'horizon' | 'leak' | 'midnight-v1' | 'lunar-v1' | 'solar-v1' | 'paper' | 'aurora' | 'contour' | 'mesh' | 'ripple' | 'strata' | 'halftone';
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

export type LayerKind = 'artwork' | 'text' | 'solid' | 'shape' | 'texture' | 'image' | 'logo' | 'group';
export type ShapeKind = 'circle' | 'square' | 'rounded' | 'ring' | 'triangle' | 'line';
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
  lineHeight?: number;
  /** Shape layers: form, edge length as a fraction of the shorter canvas side, and stroke weight as a fraction of that. */
  shape?: ShapeKind;
  size?: number;
  thickness?: number;
  source?: string;
  /** Paper layers: overrides on top of the stock named by `source`, and the stock's grain seed. */
  params?: ParameterValues;
  seed?: number;
  /** Group this layer belongs to. Groups composite their children, then apply their own opacity and blend mode. */
  parentId?: string;
  /** Clip this layer to the shape of the nearest non-clipped layer below it. */
  clip?: boolean;
  /** Layer whose alpha masks this one. A layer used as a mask is not drawn on its own. */
  maskId?: string;
  maskInvert?: boolean;
  /** Looping movement for this layer in animated previews and exports. */
  motion?: LayerMotion;
  /** Keyframed properties: the layer's x, y, scale, rotation and opacity over the timeline. */
  keyframes?: LayerKeyframes;
}

export interface DesignDocument {
  schemaVersion: 1;
  /** Generator configuration version. Missing means the pre-redesign (v1) Midnight, Lunar and Solar. */
  generatorVersion?: number;
  /** Optional, versioned Print Finish. Absent means the design renders exactly as before. */
  printFinish?: PrintFinish;
  animation?: AnimationSettings;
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
  { name: 'Square', width: 1600, height: 1600 },
  { name: 'Landscape', width: 1600, height: 900 },
  { name: 'Portrait', width: 1080, height: 1350 },
  { name: 'Story', width: 1080, height: 1920 },
  { name: 'Social card', width: 1200, height: 630 },
  { name: 'Full HD', width: 1920, height: 1080 },
  { name: '4K', width: 3840, height: 2160 },
  { name: '5K', width: 5120, height: 2880 },
  { name: 'Phone', width: 1170, height: 2532 },
  { name: 'A3 poster', width: 3508, height: 4961 },
  { name: '18 × 24 in', width: 5400, height: 7200 },
  { name: '24 × 36 in', width: 7200, height: 10800 },
] as const;
