import type { DesignDocument, GeneratorId, ParameterValues, DesignLayer } from '../../types/design';
import { GENERATOR_BY_ID } from '../../core/generators';
import { legacyIdFor } from '../../core/generators/legacy';
import { isLayerKeyframes } from '../../core/animation/keyframes';
import { isLayerMotion } from '../../core/animation/layerMotion';
import { normalizeAnimation } from '../../core/animation/motion';
import { normalizePrintFinish } from '../../core/print/printFinish';

const DB_NAME = 'elaris-studio';
const STORE_NAME = 'designs';
const AUTOSAVE_ID = '__autosave__';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open local design storage.'));
  });
}

export interface StoredDesign {
  id: string;
  document: DesignDocument;
}

export async function saveDesign(document: DesignDocument): Promise<string> {
  const database = await openDatabase();
  const key = `${document.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design'}-${document.savedAt}`;
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put({ id: key, document } satisfies StoredDesign);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to save this design.'));
  });
  database.close();
  return key;
}

export async function listDesigns(): Promise<StoredDesign[]> {
  const database = await openDatabase();
  const result = await new Promise<StoredDesign[]>((resolve, reject) => {
    const request = database.transaction(STORE_NAME).objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result as StoredDesign[]);
    request.onerror = () => reject(request.error ?? new Error('Unable to read saved designs.'));
  });
  database.close();
  return result.filter((item) => item.id !== AUTOSAVE_ID).sort((a, b) => b.document.savedAt.localeCompare(a.document.savedAt));
}

export async function deleteDesign(id: string): Promise<void> {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to remove this design.'));
  });
  database.close();
}

export async function saveAutosave(document: DesignDocument): Promise<void> {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put({ id: AUTOSAVE_ID, document } satisfies StoredDesign);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to autosave this design.'));
  });
  database.close();
}

export async function loadAutosave(): Promise<{ document: DesignDocument | null; error?: string }> {
  const database = await openDatabase();
  const stored = await new Promise<StoredDesign | undefined>((resolve, reject) => {
    const request = database.transaction(STORE_NAME).objectStore(STORE_NAME).get(AUTOSAVE_ID);
    request.onsuccess = () => resolve(request.result as StoredDesign | undefined);
    request.onerror = () => reject(request.error ?? new Error('Unable to read the autosave.'));
  });
  database.close();
  if (!stored) return { document: null };
  const validation = validateDesign(stored.document);
  return validation.ok ? { document: validation.document } : { document: null, error: validation.errors.join(' ') };
}

export type ValidationResult = { ok: true; document: DesignDocument } | { ok: false; errors: string[] };

export function validateDesign(value: unknown): ValidationResult {
  if (!value || typeof value !== 'object') return { ok: false, errors: ['Design file must contain a JSON object.'] };
  const original = value as Record<string, unknown>;
  const migrated = migrateDesignValue(original);
  if (!migrated.ok) return { ok: false, errors: [migrated.error] };
  const input = migrated.value as Partial<DesignDocument>;
  const errors: string[] = [];
  if (input.schemaVersion !== 1) errors.push(`Unsupported design schema version: ${String(input.schemaVersion)}.`);
  if (typeof input.name !== 'string' || !input.name.trim()) errors.push('Design name is missing.');
  if (typeof input.generator !== 'string' || !(input.generator in GENERATOR_BY_ID)) errors.push('Generator identifier is not recognised.');
  if (typeof input.seed !== 'number' || !Number.isFinite(input.seed)) errors.push('Seed must be a finite number.');
  if (typeof input.width !== 'number' || input.width < 16 || input.width > 32768) errors.push('Canvas width must be between 16 and 32768.');
  if (typeof input.height !== 'number' || input.height < 16 || input.height > 32768) errors.push('Canvas height must be between 16 and 32768.');
  if (!input.params || typeof input.params !== 'object' || Array.isArray(input.params)) errors.push('Parameter data must be an object.');
  if (!Array.isArray(input.layers) || input.layers.length === 0) errors.push('At least one layer is required.');
  else if (!input.layers.every((layer) => isValidLayer(layer))) errors.push('One or more layers contain invalid data.');
  if (errors.length) return { ok: false, errors };
  const generator = input.generator as GeneratorId;
  const params = input.params as ParameterValues;
  const layers = input.layers as DesignLayer[];
  const unknownParams = Object.keys(params).filter((key) => !(key in GENERATOR_BY_ID[generator].defaults));
  if (unknownParams.length) return { ok: false, errors: [`Unknown parameter data: ${unknownParams.join(', ')}.`] };
  const normalizedParams: ParameterValues = { ...GENERATOR_BY_ID[generator].defaults };
  Object.assign(normalizedParams, params);
  if (generator === 'eclipse') {
    const savedFalloff = typeof params.falloff === 'number' ? params.falloff : 0.54;
    if (!Object.hasOwn(params, 'gradientFalloff1')) normalizedParams.gradientFalloff1 = savedFalloff;
    if (!Object.hasOwn(params, 'gradientFalloff2')) normalizedParams.gradientFalloff2 = savedFalloff;
  }
  const invalidParams = validateParameterValues(generator, normalizedParams);
  if (invalidParams.length) return { ok: false, errors: invalidParams };
  if (!layers.every((layer) => isValidLayer(layer) && layer.opacity >= 0 && layer.opacity <= 1 && layer.scale > 0 && layer.scale <= 100 && layer.x >= 0 && layer.x <= 1 && layer.y >= 0 && layer.y <= 1 && LAYER_BLEND_MODES.includes(layer.blendMode))) {
    return { ok: false, errors: ['Layer position, scale, opacity, or blend mode is outside supported bounds.'] };
  }
  const document: DesignDocument = { ...(input as DesignDocument), params: normalizedParams };
  if (input.printFinish === null || input.printFinish === undefined) delete document.printFinish;
  else {
    const print = normalizePrintFinish(input.printFinish);
    if (!print.ok) return { ok: false, errors: [print.error] };
    document.printFinish = print.print;
  }
  if (input.animation === null || input.animation === undefined) delete document.animation;
  else {
    const motion = normalizeAnimation(input.animation);
    if (!motion.ok) return { ok: false, errors: [motion.error] };
    document.animation = motion.animation;
  }
  return { ok: true, document };
}

/** Generator configuration version written into new documents. Version 1 is the pre-redesign Midnight, Lunar and Solar. */
export const CURRENT_GENERATOR_VERSION = 2;

/** Designs without a generator version predate the redesign: pin them to the frozen v1 generators. */
function migrateGeneratorVersion(input: Record<string, unknown>): Record<string, unknown> {
  if (input.generatorVersion !== undefined || typeof input.generator !== 'string') return input;
  const legacy = legacyIdFor(input.generator);
  return legacy ? { ...input, generator: legacy, generatorVersion: 1 } : input;
}

function migrateDesignValue(raw: Record<string, unknown>): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  const version = raw.schemaVersion;
  const input = migrateGeneratorVersion(raw);
  if (version === 1) return { ok: true, value: input };
  if (version === 0) return { ok: true, value: { ...input, schemaVersion: 1 } };
  return { ok: false, error: `Unsupported design schema version: ${String(version)}.` };
}

const LAYER_BLEND_MODES = ['normal', 'multiply', 'screen', 'overlay', 'soft-light', 'hard-light', 'darken', 'lighten', 'difference'] as const;

export function validateParameterValues(generator: GeneratorId, params: ParameterValues): string[] {
  const definition = GENERATOR_BY_ID[generator];
  const errors: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'number' && !Number.isFinite(value)) errors.push(`${key} must be finite.`);
  }
  for (const parameter of definition.parameters) {
    const value = params[parameter.id];
    if (value === undefined) continue;
    if (parameter.kind === 'color' && (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value))) errors.push(`${parameter.label} must be a six-digit hex colour.`);
    else if (parameter.kind === 'toggle' && typeof value !== 'boolean') errors.push(`${parameter.label} must be a boolean.`);
    else if (parameter.kind === 'select' && (typeof value !== 'string' || !parameter.options?.includes(value))) errors.push(`${parameter.label} is not a supported option.`);
    else if ((parameter.kind === 'number' || parameter.kind === 'slider') && typeof value !== 'number') errors.push(`${parameter.label} must be numeric.`);
    else if (typeof value === 'number' && parameter.min !== undefined && parameter.max !== undefined && (value < parameter.min || value > parameter.max)) errors.push(`${parameter.label} must be between ${parameter.min} and ${parameter.max}.`);
  }
  for (const colorKey of ['background', 'color1', 'color2', 'color3']) {
    const value = params[colorKey];
    if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) errors.push(`${colorKey} must be a six-digit hex colour.`);
  }
  if (typeof params.gradientType !== 'string' || !['linear', 'radial', 'angular'].includes(params.gradientType)) errors.push('Gradient type is not supported.');
  if (typeof params.gradientRotation !== 'number' || params.gradientRotation < 0 || params.gradientRotation > 360) errors.push('Gradient rotation must be between 0 and 360 degrees.');
  if (typeof params.stopCount !== 'number' || !Number.isInteger(params.stopCount) || params.stopCount < 2 || params.stopCount > 4) errors.push('Gradient stop count must be between two and four.');
  const positions = [params.stop0, params.stop1, params.stop2, params.stop3];
  if (positions.some((value) => typeof value !== 'number' || value < 0 || value > 1) || positions.some((value, index) => index > 0 && typeof value === 'number' && typeof positions[index - 1] === 'number' && value <= (positions[index - 1] as number))) errors.push('Gradient stop positions must increase from zero to one.');
  for (let index = 0; index < 4; index++) {
    const opacity = params[`stopOpacity${index}`];
    if (typeof opacity !== 'number' || opacity < 0 || opacity > 1) errors.push(`Gradient stop ${index + 1} opacity must be between zero and one.`);
  }
  return [...new Set(errors)];
}

function isValidLayer(value: unknown): value is DesignLayer {
  if (!value || typeof value !== 'object') return false;
  const layer = value as Partial<DesignLayer>;
  return typeof layer.id === 'string' && typeof layer.name === 'string'
    && ['artwork', 'text', 'solid', 'shape', 'texture', 'image', 'logo', 'group'].includes(String(layer.kind))
    && (layer.parentId === undefined || typeof layer.parentId === 'string') && (layer.maskId === undefined || typeof layer.maskId === 'string') && (layer.motion === undefined || isLayerMotion(layer.motion)) && (layer.keyframes === undefined || isLayerKeyframes(layer.keyframes))
    && typeof layer.visible === 'boolean' && typeof layer.locked === 'boolean'
    && typeof layer.opacity === 'number' && typeof layer.x === 'number' && typeof layer.y === 'number'
    && typeof layer.scale === 'number' && typeof layer.rotation === 'number'
    && ((layer.kind !== 'image' && layer.kind !== 'logo') || (typeof layer.source === 'string' && layer.source.length <= 28_000_000));
}

export function createDocument(snapshot: Omit<DesignDocument, 'schemaVersion' | 'savedAt'>): DesignDocument {
  return { ...snapshot, schemaVersion: 1, generatorVersion: snapshot.generatorVersion ?? (snapshot.generator.endsWith('-v1') ? 1 : CURRENT_GENERATOR_VERSION), savedAt: new Date().toISOString() };
}
