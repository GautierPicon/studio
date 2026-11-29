import { GENERATOR_BY_ID, mergePreset } from '../generators';
import type { ParameterValues } from '../../types/design';

/** Versioned so future changes to the print model can leave saved finishes untouched. */
export const PRINT_FINISH_VERSION = 1;

export const PRINT_METHODS = ['Fine Art', 'Screen Print', 'Risograph', 'Offset', 'Newsprint'] as const;
export type PrintMethod = (typeof PRINT_METHODS)[number];
export type PrintScope = 'composition' | 'artwork';

export interface PrintFinish {
  version: typeof PRINT_FINISH_VERSION;
  enabled: boolean;
  scope: PrintScope;
  intensity: number;
  // paper
  stock: string;
  paperColour: string | null;
  /** Overrides applied on top of the chosen stock, so any paper setting is editable. */
  stockParams: ParameterValues;
  stockSeed?: number;
  textureVisibility: number;
  relief: number;
  // ink
  method: PrintMethod;
  inkDensity: number;
  absorption: number;
  spread: number;
  variation: number;
  blackDensity: number;
  underbase: number;
  // colour
  saturation: number;
  contrast: number;
  fidelity: number;
  limitedPalette: number;
  // physical
  foldVisibility: number;
  wrinkle: number;
  wear: number;
  imperfections: number;
  // scan
  scanEnabled: boolean;
  scanExposure: number;
  scanSoftness: number;
  scanGrain: number;
  scanCast: number;
  // advanced
  maxCoverage: number;
  pooling: number;
  dropout: number;
  registration: number;
  crack: number;
  distort: number;
  stipple: number;
  halftone: number;
  lightIntensity: number | null;
  lightDirection: number | null;
  forceFolds: boolean;
  inkA: string;
  inkB: string;
  scanIllum: number;
  scanStreak: number;
  scanEdge: number;
}

/** The print methods are different ink models, so each starts from its own parameter set. */
export const METHOD_DEFAULTS: Record<PrintMethod, Partial<PrintFinish>> = {
  'Fine Art': { spread: 0.25, absorption: 0.2, variation: 0.1, blackDensity: 0.9, pooling: 0.2, dropout: 0, stipple: 0, halftone: 0, registration: 0, saturation: 1, contrast: 1, maxCoverage: 1, limitedPalette: 0 },
  'Screen Print': { spread: 0.7, absorption: 0.35, variation: 0.55, blackDensity: 0.82, pooling: 0.5, dropout: 0.08, stipple: 0.45, halftone: 0, registration: 0.6, saturation: 1.05, contrast: 1.05, maxCoverage: 0.98, limitedPalette: 0 },
  Risograph: { spread: 0.6, absorption: 0.4, variation: 0.6, blackDensity: 0.6, pooling: 0.5, dropout: 0.1, stipple: 0, halftone: 0, registration: 1.8, saturation: 1, contrast: 1, maxCoverage: 0.96, limitedPalette: 0 },
  Offset: { spread: 0.15, absorption: 0.15, variation: 0.05, blackDensity: 0.92, pooling: 0.1, dropout: 0, stipple: 0, halftone: 0.4, registration: 0.15, saturation: 1, contrast: 1.02, maxCoverage: 1, limitedPalette: 0 },
  Newsprint: { spread: 0.6, absorption: 0.9, variation: 0.5, blackDensity: 0.55, pooling: 0.4, dropout: 0.03, stipple: 0, halftone: 0, registration: 0.4, saturation: 0.88, contrast: 0.96, maxCoverage: 0.97, limitedPalette: 0 },
};

export const DEFAULT_PRINT_FINISH: PrintFinish = {
  version: PRINT_FINISH_VERSION, enabled: true, scope: 'composition', intensity: 1,
  stock: 'paper-editorial', paperColour: null, stockParams: {}, textureVisibility: 1, relief: 1,
  method: 'Fine Art', inkDensity: 1, absorption: 0.2, spread: 0.25, variation: 0.1, blackDensity: 0.9, underbase: 0,
  saturation: 1, contrast: 1, fidelity: 0.2, limitedPalette: 0,
  foldVisibility: 1, wrinkle: 1, wear: 0, imperfections: 0,
  scanEnabled: false, scanExposure: 0, scanSoftness: 0.15, scanGrain: 0.4, scanCast: 0,
  maxCoverage: 1, pooling: 0.2, dropout: 0, registration: 0, crack: 0, distort: 0.5, stipple: 0, halftone: 0,
  lightIntensity: null, lightDirection: null, forceFolds: false, inkA: '#2f55d4', inkB: '#ff5fa2', scanIllum: 0.5, scanStreak: 0.3, scanEdge: 0.3,
};

export function createPrintFinish(values: Partial<PrintFinish> = {}): PrintFinish {
  const method = values.method ?? DEFAULT_PRINT_FINISH.method;
  return { ...DEFAULT_PRINT_FINISH, ...METHOD_DEFAULTS[method], ...values, version: PRINT_FINISH_VERSION };
}

export function applyPrintMethod(print: PrintFinish, method: PrintMethod): PrintFinish {
  return { ...print, ...METHOD_DEFAULTS[method], method };
}

export function printStockSeed(print: PrintFinish): number {
  return typeof print.stockSeed === 'number' ? print.stockSeed : GENERATOR_BY_ID.paper.presets.find((preset) => preset.id === print.stock)?.seed ?? 71003;
}

/** Paper parameters (the stock, adjusted by the finish) plus the print-model parameters, as shader inputs. */
export function printShaderParams(print: PrintFinish): ParameterValues {
  const preset = GENERATOR_BY_ID.paper.presets.find((item) => item.id === print.stock) ?? GENERATOR_BY_ID.paper.presets[0];
  const paper: ParameterValues = { ...mergePreset(preset), ...print.stockParams };
  const num = (key: string) => Number(paper[key]);
  const visibility = print.textureVisibility;
  return {
    ...paper,
    background: print.paperColour ?? paper.background,
    tooth: num('tooth') * visibility,
    roughness: num('roughness') * visibility,
    fibreVisibility: Math.min(1, num('fibreVisibility') * visibility),
    relief: num('relief') * print.relief,
    crumple: num('crumple') * print.wrinkle,
    foldEnabled: print.forceFolds ? true : paper.foldEnabled,
    lightIntensity: print.lightIntensity ?? paper.lightIntensity,
    lightDirection: print.lightDirection ?? paper.lightDirection,
    printMethod: PRINT_METHODS.indexOf(print.method),
    printIntensity: print.intensity,
    inkDensity: print.inkDensity, inkAbsorption: print.absorption, inkSpread: print.spread, inkVariation: print.variation,
    blackDensity: print.blackDensity, underbase: print.underbase, maxCoverage: print.maxCoverage,
    inkPooling: print.pooling, inkDropout: print.dropout,
    printSaturation: print.saturation, printContrast: print.contrast, colourFidelity: print.fidelity, limitedPalette: print.limitedPalette,
    registration: print.registration, inkWear: print.wear, inkCrack: print.crack, imperfections: print.imperfections, printDistort: print.distort,
    stipple: print.stipple, printHalftone: print.halftone, printFoldVis: print.foldVisibility,
    inkA: print.inkA, inkB: print.inkB,
    scanOn: print.scanEnabled, scanExposure: print.scanExposure, scanSoftness: print.scanSoftness, scanGrain: print.scanGrain,
    scanCast: print.scanCast, scanIllum: print.scanIllum, scanStreak: print.scanStreak, scanEdge: print.scanEdge,
  };
}

export interface FinishPreset { id: string; name: string; values: Partial<PrintFinish>; }

export const FINISH_PRESETS: FinishPreset[] = [
  { id: 'editorial-matte', name: 'Editorial Matte', values: { stock: 'paper-editorial', method: 'Fine Art', spread: 0.2, variation: 0.08, blackDensity: 0.9, textureVisibility: 0.9, relief: 0.8 } },
  { id: 'folded-poster', name: 'Folded Poster', values: { stock: 'paper-folded', method: 'Fine Art', wear: 0.18, crack: 0.05, imperfections: 0.1, distort: 0.7, variation: 0.14, scanEnabled: true, scanGrain: 0.25, scanSoftness: 0.1 } },
  { id: 'fine-art-print', name: 'Fine Art Print', values: { stock: 'paper-cotton', method: 'Fine Art', blackDensity: 0.95, variation: 0.08, textureVisibility: 1, relief: 1 } },
  { id: 'dark-edition', name: 'Dark Edition', values: { stock: 'paper-carbon', method: 'Fine Art', underbase: 0.4, inkDensity: 1, variation: 0.12, blackDensity: 0.7, relief: 0.8 } },
  { id: 'screen-printed', name: 'Screen Printed', values: { stock: 'paper-ivory', method: 'Screen Print', textureVisibility: 1.1 } },
  { id: 'archive-print', name: 'Archive Print', values: { stock: 'paper-archive', method: 'Offset', halftone: 0.25, variation: 0.22, imperfections: 0.06, wear: 0.12, scanEnabled: true, scanGrain: 0.3, scanCast: 0.2, scanEdge: 0.35 } },
  { id: 'independent-magazine', name: 'Independent Magazine', values: { stock: 'paper-newsprint', method: 'Newsprint', registration: 0.5 } },
  { id: 'riso-edition', name: 'Riso Edition', values: { stock: 'paper-ivory', method: 'Risograph', textureVisibility: 1 } },
  { id: 'riso-duotone', name: 'Riso Duotone', values: { stock: 'paper-newsprint', method: 'Risograph', limitedPalette: 0.85, inkA: '#1f4bd8', inkB: '#ff4d8d', registration: 2.2, variation: 0.7, dropout: 0.14, textureVisibility: 1.1 } },
  { id: 'riso-sunset', name: 'Riso Sunset', values: { stock: 'paper-ivory', method: 'Risograph', limitedPalette: 0.9, inkA: '#ff5a36', inkB: '#ffc21a', registration: 1.4, variation: 0.5, blackDensity: 0.5 } },
  { id: 'screen-poster', name: 'Screen Poster', values: { stock: 'paper-cotton', method: 'Screen Print', limitedPalette: 0.4, contrast: 1.12, saturation: 1.12, registration: 0.9, wear: 0.08, imperfections: 0.06 } },
  { id: 'halftone-offset', name: 'Halftone Offset', values: { stock: 'paper-editorial', method: 'Offset', halftone: 0.7, variation: 0.1, registration: 0.35, contrast: 1.06, saturation: 1.05 } },
  { id: 'newsprint-halftone', name: 'Newsprint Halftone', values: { stock: 'paper-newsprint', method: 'Newsprint', halftone: 0.55, absorption: 1, saturation: 0.82, registration: 0.7, wear: 0.1, imperfections: 0.1 } },
  { id: 'photocopy', name: 'Photocopy', values: { stock: 'paper-newsprint', method: 'Newsprint', saturation: 0, contrast: 1.35, limitedPalette: 0, stipple: 0.55, dropout: 0.12, variation: 0.6, scanEnabled: true, scanGrain: 0.5, scanStreak: 0.5, scanEdge: 0.5, scanSoftness: 0.15 } },
  { id: 'faded-archive', name: 'Faded Archive', values: { stock: 'paper-archive', method: 'Offset', saturation: 0.78, contrast: 0.94, wear: 0.4, imperfections: 0.25, halftone: 0.2, scanEnabled: true, scanCast: 0.4, scanEdge: 0.45, scanGrain: 0.35 } },
  { id: 'crumpled-proof', name: 'Crumpled Proof', values: { stock: 'paper-crumpled', method: 'Fine Art', wear: 0.3, imperfections: 0.15, distort: 0.8, foldVisibility: 1.2, wrinkle: 1.3, scanEnabled: true, scanGrain: 0.2, scanSoftness: 0.12 } },
  { id: 'midnight-press', name: 'Midnight Press', values: { stock: 'paper-carbon', method: 'Screen Print', underbase: 0.6, inkDensity: 1.1, blackDensity: 0.6, registration: 0.5, variation: 0.3, relief: 0.9 } },
];

export function finishFromPreset(preset: FinishPreset, base?: Partial<PrintFinish>): PrintFinish {
  const method = preset.values.method ?? 'Fine Art';
  return createPrintFinish({ ...METHOD_DEFAULTS[method], ...preset.values, enabled: true, scope: base?.scope ?? 'composition', intensity: base?.intensity ?? 1 });
}

/** Validates a stored finish; unknown fields are dropped and missing ones filled from the defaults. */
export function normalizePrintFinish(value: unknown): { ok: true; print: PrintFinish } | { ok: false; error: string } {
  if (!value || typeof value !== 'object') return { ok: false, error: 'Print Finish data must be an object.' };
  const input = value as Record<string, unknown>;
  if (input.version !== PRINT_FINISH_VERSION) return { ok: false, error: `Unsupported Print Finish version: ${String(input.version)}.` };
  const print = { ...DEFAULT_PRINT_FINISH } as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_PRINT_FINISH)) {
    if (key === 'stockParams' || !(key in input)) continue;
    const fallback = (DEFAULT_PRINT_FINISH as unknown as Record<string, unknown>)[key];
    const next = input[key];
    if (typeof fallback === 'number' && typeof next === 'number' && Number.isFinite(next)) print[key] = next;
    else if (typeof fallback === 'boolean' && typeof next === 'boolean') print[key] = next;
    else if (typeof fallback === 'string' && typeof next === 'string') print[key] = next;
    else if (fallback === null && (next === null || typeof next === 'number' || typeof next === 'string')) print[key] = next;
    else return { ok: false, error: `Print Finish setting “${key}” has an invalid value.` };
  }
  print.stockParams = sanitizeParams(input.stockParams);
  if (typeof input.stockSeed === 'number' && Number.isFinite(input.stockSeed)) print.stockSeed = input.stockSeed;
  const result = print as unknown as PrintFinish;
  if (!PRINT_METHODS.includes(result.method)) return { ok: false, error: 'Print method is not recognised.' };
  if (!GENERATOR_BY_ID.paper.presets.some((preset) => preset.id === result.stock)) return { ok: false, error: 'Paper stock is not recognised.' };
  if (result.scope !== 'composition' && result.scope !== 'artwork') return { ok: false, error: 'Print scope is not recognised.' };
  return { ok: true, print: result };
}

function sanitizeParams(value: unknown): ParameterValues {
  const out: ParameterValues = {};
  if (!value || typeof value !== 'object') return out;
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string' || typeof item === 'boolean' || (typeof item === 'number' && Number.isFinite(item))) out[key] = item;
  }
  return out;
}
