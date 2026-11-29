import { GENERATOR_BY_ID, mergePreset } from '../generators';
import { ArtworkRenderer, renderThumbnail } from '../renderer/renderer';
import { printShaderParams, printStockSeed, type PrintFinish } from '../print/printFinish';
import { maskSourceIds } from '../layers/tree';
import type { DesignLayer, GeneratorId, ParameterValues } from '../../types/design';

export interface ExportConfig {
  generator: GeneratorId;
  params: ParameterValues;
  seed: number;
  width: number;
  height: number;
  layers: DesignLayer[];
  format: 'png' | 'jpeg' | 'webp';
  quality: number;
  filename: string;
  backgroundOnly: boolean;
  eclipsePass?: 'geometry' | 'gradient' | 'grain' | 'final';
  eclipseTreatment?: number;
  /** Print Finish applied to the composition (or just the artwork layer). Never mutates the design. */
  print?: PrintFinish | null;
  /** One frame of an animation: the loop position, whole-picture motion and grain offset. `params` should already be animated. */
  frame?: { phase: number; motion: { style: number; amount: number; flow: number }; grainShift: [number, number] };
}

/**
 * GPU contexts and rendered substrates shared across the frames of one animated export, so a
 * 200-frame render compiles its shaders once instead of 200 times.
 */
export class ExportSession {
  private artworkRenderer?: ArtworkRenderer;
  private printRenderer?: ArtworkRenderer;
  readonly papers = new Map<string, ImageBitmap>();
  get renderer() { return this.artworkRenderer ??= new ArtworkRenderer(document.createElement('canvas')); }
  get print() { return this.printRenderer ??= new ArtworkRenderer(document.createElement('canvas')); }
  dispose() {
    this.artworkRenderer?.dispose();
    this.printRenderer?.dispose();
    this.papers.forEach((bitmap) => bitmap.close());
    this.papers.clear();
  }
}

export interface ExportTile { x: number; y: number; width: number; height: number; }

export function createTilePlan(width: number, height: number, maxEdge: number): ExportTile[] {
  if (!Number.isInteger(width) || !Number.isInteger(height) || !Number.isInteger(maxEdge) || width < 1 || height < 1 || maxEdge < 1) {
    throw new Error('Export dimensions and tile limit must be positive whole numbers.');
  }
  const tiles: ExportTile[] = [];
  for (let y = 0; y < height; y += maxEdge) {
    for (let x = 0; x < width; x += maxEdge) tiles.push({ x, y, width: Math.min(maxEdge, width - x), height: Math.min(maxEdge, height - y) });
  }
  return tiles;
}

const blendModes: Record<DesignLayer['blendMode'], GlobalCompositeOperation> = {
  normal: 'source-over', multiply: 'multiply', screen: 'screen', overlay: 'overlay', 'soft-light': 'soft-light',
  'hard-light': 'hard-light', darken: 'darken', lighten: 'lighten', difference: 'difference',
};

const imageCache = new Map<string, HTMLImageElement>();

function getLayerImage(source: string): HTMLImageElement {
  const existing = imageCache.get(source);
  if (existing) return existing;
  const image = new Image();
  image.onload = () => window.dispatchEvent(new Event('elaris-asset-loaded'));
  image.src = source;
  imageCache.set(source, image);
  return image;
}

export async function waitForLayerAssets(layers: DesignLayer[]): Promise<void> {
  await Promise.all(layers.flatMap((layer) => {
    if ((layer.kind !== 'image' && layer.kind !== 'logo') || !layer.source) return [];
    const image = getLayerImage(layer.source);
    if (image.complete && image.naturalWidth > 0) return [];
    if (image.complete) return [Promise.reject(new Error(`Could not load the ${layer.kind} layer “${layer.name}”.`))];
    return [new Promise<void>((resolve, reject) => {
      image.addEventListener('load', () => resolve(), { once: true });
      image.addEventListener('error', () => reject(new Error(`Could not load the ${layer.kind} layer “${layer.name}”.`)), { once: true });
    })];
  }));
}

/** Layers that go through Print Finish; the rest are composited normally afterwards. Paper substrates never do. */
export function splitPrintLayers(layers: DesignLayer[], print: PrintFinish): { printed: DesignLayer[]; rest: DesignLayer[] } {
  const candidates = layers.filter((layer) => !isPaperLayer(layer));
  const printed = candidates.filter((layer) => print.scope === 'composition' || layer.kind === 'artwork');
  return { printed, rest: candidates.filter((layer) => !printed.includes(layer)) };
}

let previewPrintRenderer: ArtworkRenderer | null = null;
/** Runs the print pass at preview size. The returned canvas is reused: draw it immediately. */
export function renderPrintPreview(flat: HTMLCanvasElement, print: PrintFinish, width: number, height: number): HTMLCanvasElement {
  if (!previewPrintRenderer) previewPrintRenderer = new ArtworkRenderer(document.createElement('canvas'));
  previewPrintRenderer.setArtwork(flat);
  previewPrintRenderer.render({ generator: 'paper', params: printShaderParams(print), seed: printStockSeed(print), width, height, print: true });
  return previewPrintRenderer.canvas;
}

/** Texture layers whose source is a Paper preset id (e.g. `paper-ivory`) render that stock as a full-canvas substrate. */
export const PAPER_SOURCE_PREFIX = 'paper-';
export const isPaperLayer = (layer: DesignLayer): boolean => layer.kind === 'texture' && !!layer.source?.startsWith(PAPER_SOURCE_PREFIX);
export type PaperLookup = (layer: DesignLayer, width: number, height: number) => CanvasImageSource | undefined;

/** The stock a paper layer renders: its preset, then the layer's own overrides. */
export function paperSpec(layer: DesignLayer): { seed: number; params: ParameterValues } | undefined {
  const preset = GENERATOR_BY_ID.paper.presets.find((item) => item.id === layer.source);
  if (!preset) return undefined;
  return { seed: layer.seed ?? preset.seed, params: { ...mergePreset(preset), ...layer.params } };
}

const paperPreviewCache = new Map<string, HTMLCanvasElement>();
/** Synchronous preview renderer for paper layers; cached per stock and size. */
export const previewPaperLookup: PaperLookup = (layer, width, height) => {
  const spec = paperSpec(layer);
  if (!spec) return undefined;
  const key = `${layer.source}:${spec.seed}:${JSON.stringify(layer.params ?? {})}:${width}x${height}`;
  let canvas = paperPreviewCache.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    renderThumbnail({ generator: 'paper', seed: spec.seed, params: spec.params, width, height }, canvas);
    if (paperPreviewCache.size > 12) paperPreviewCache.delete(paperPreviewCache.keys().next().value as string);
    paperPreviewCache.set(key, canvas);
  }
  return canvas;
};

/** Draws a shape layer centred on the origin. Size is a fraction of the shorter canvas side. */
export function drawShape(context: CanvasRenderingContext2D, layer: DesignLayer, width: number, height: number): void {
  const size = (layer.size ?? 0.32) * Math.min(width, height);
  const half = size / 2;
  const weight = Math.max(1, (layer.thickness ?? 0.08) * size);
  const colour = layer.color ?? '#ffffff';
  context.fillStyle = colour;
  context.strokeStyle = colour;
  context.beginPath();
  switch (layer.shape ?? 'circle') {
    case 'square': context.rect(-half, -half, size, size); context.fill(); break;
    case 'rounded': {
      const r = size * 0.22;
      context.moveTo(-half + r, -half);
      context.arcTo(half, -half, half, half, r); context.arcTo(half, half, -half, half, r);
      context.arcTo(-half, half, -half, -half, r); context.arcTo(-half, -half, half, -half, r);
      context.closePath(); context.fill(); break;
    }
    case 'ring': context.lineWidth = weight; context.arc(0, 0, half - weight / 2, 0, Math.PI * 2); context.stroke(); break;
    case 'triangle': context.moveTo(0, -half); context.lineTo(half, half * 0.8); context.lineTo(-half, half * 0.8); context.closePath(); context.fill(); break;
    case 'line': context.rect(-half, -weight / 2, size, weight); context.fill(); break;
    default: context.arc(0, 0, half, 0, Math.PI * 2); context.fill();
  }
}

interface DrawEnv {
  width: number;
  height: number;
  scale: number;
  layers: DesignLayer[];
  includeText: boolean;
  artworkCanvas?: HTMLCanvasElement;
  paperFor?: PaperLookup;
  masks: Set<string>;
}

const newCanvas = (env: DrawEnv) => {
  const canvas = document.createElement('canvas');
  canvas.width = env.width;
  canvas.height = env.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The browser could not allocate a compositing layer.');
  return { canvas, context };
};

/** Draws one layer's own content, transformed, with no opacity or blend applied. */
function drawContent(context: CanvasRenderingContext2D, layer: DesignLayer, env: DrawEnv): void {
  const { width, height, scale, artworkCanvas, paperFor } = env;
  context.save();
  context.translate(layer.x * width, layer.y * height);
  context.rotate(layer.rotation * Math.PI / 180);
  context.scale(layer.scale, layer.scale);
  if (layer.kind === 'artwork' && artworkCanvas) {
    context.drawImage(artworkCanvas, -width / 2, -height / 2, width, height);
  } else if (isPaperLayer(layer)) {
    const paper = paperFor?.(layer, width, height);
    if (paper) context.drawImage(paper, -width / 2, -height / 2, width, height);
  } else if (layer.kind === 'solid') {
    context.fillStyle = layer.color ?? '#000000';
    context.fillRect(-width * 1.5, -height * 1.5, width * 3, height * 3);
  } else if (layer.kind === 'shape') {
    drawShape(context, layer, width, height);
  } else if (layer.kind === 'text') {
    const fontSize = Math.max(1, (layer.fontSize ?? 120) * scale);
    context.fillStyle = layer.color ?? '#ffffff';
    context.textAlign = layer.align ?? 'center';
    context.textBaseline = 'middle';
    context.font = `${layer.fontWeight ?? 500} ${fontSize}px ${layer.fontFamily ?? 'sans-serif'}`;
    if ('letterSpacing' in context) context.letterSpacing = `${(layer.letterSpacing ?? 0) * scale}px`;
    const lines = (layer.content ?? '').split('\n');
    const lineHeight = fontSize * (layer.lineHeight ?? 1.16);
    const startY = -((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => context.fillText(line, 0, startY + index * lineHeight));
  } else if ((layer.kind === 'image' || layer.kind === 'logo') && layer.source) {
    const image = getLayerImage(layer.source);
    if (image.complete && image.naturalWidth > 0) {
      const maxSize = Math.min(width, height) * 0.54;
      const ratio = Math.min(maxSize / image.naturalWidth, maxSize / image.naturalHeight);
      const imageWidth = image.naturalWidth * ratio;
      const imageHeight = image.naturalHeight * ratio;
      context.drawImage(image, -imageWidth / 2, -imageHeight / 2, imageWidth, imageHeight);
    }
  }
  context.restore();
}

/** A layer's content as it would be painted before opacity / blend: groups composite their children. */
function drawBody(context: CanvasRenderingContext2D, layer: DesignLayer, env: DrawEnv): void {
  if (layer.kind === 'group') drawList(context, env.layers.filter((child) => child.parentId === layer.id), env);
  else drawContent(context, layer, env);
}

const isDrawable = (layer: DesignLayer, env: DrawEnv) => layer.visible && !(layer.kind === 'text' && !env.includeText) && !env.masks.has(layer.id);

/**
 * Paints siblings bottom to top. A layer followed by `clip` layers is drawn with them clipped to its shape;
 * groups and masked layers are composited on their own canvas first, then placed with their opacity and blend mode.
 */
function drawList(context: CanvasRenderingContext2D, list: DesignLayer[], env: DrawEnv): void {
  for (let index = 0; index < list.length; index++) {
    const layer = list[index];
    const clips: DesignLayer[] = [];
    while (list[index + 1]?.clip) clips.push(list[++index]);
    if (!isDrawable(layer, env)) continue;
    const mask = layer.maskId ? env.layers.find((item) => item.id === layer.maskId) : undefined;
    const activeClips = clips.filter((clip) => isDrawable(clip, env));
    if (layer.kind !== 'group' && !mask && !activeClips.length) {
      context.save();
      context.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
      context.globalCompositeOperation = blendModes[layer.blendMode];
      drawContent(context, layer, env);
      context.restore();
      continue;
    }
    const surface = newCanvas(env);
    drawBody(surface.context, layer, env);
    if (activeClips.length) {
      const shape = newCanvas(env);
      shape.context.drawImage(surface.canvas, 0, 0);
      for (const clip of activeClips) {
        const piece = newCanvas(env);
        drawBody(piece.context, clip, env);
        piece.context.globalCompositeOperation = 'destination-in';
        piece.context.drawImage(shape.canvas, 0, 0);
        surface.context.save();
        surface.context.globalAlpha = Math.max(0, Math.min(1, clip.opacity));
        surface.context.globalCompositeOperation = blendModes[clip.blendMode];
        surface.context.drawImage(piece.canvas, 0, 0);
        surface.context.restore();
      }
    }
    if (mask) {
      const stencil = newCanvas(env);
      drawBody(stencil.context, mask, env);
      surface.context.globalCompositeOperation = layer.maskInvert ? 'destination-out' : 'destination-in';
      surface.context.drawImage(stencil.canvas, 0, 0);
    }
    context.save();
    context.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
    context.globalCompositeOperation = blendModes[layer.blendMode];
    context.drawImage(surface.canvas, 0, 0);
    context.restore();
  }
}

export function drawDesignLayers(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  designWidth: number,
  designHeight: number,
  layers: DesignLayer[],
  includeText = true,
  artworkCanvas?: HTMLCanvasElement,
  paperFor?: PaperLookup,
): void {
  const ids = new Set(layers.map((layer) => layer.id));
  const env: DrawEnv = { width, height, scale: Math.min(width / designWidth, height / designHeight), layers, includeText, artworkCanvas, paperFor, masks: maskSourceIds(layers) };
  // top level = layers with no (known) parent
  drawList(context, layers.filter((layer) => !layer.parentId || !ids.has(layer.parentId)), env);
}

function toBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('The browser could not create this image export.')), mime, quality);
  });
}

const mimeFor = (format: ExportConfig['format']) => (format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png');

export async function renderExport(config: ExportConfig, onProgress?: (progress: number) => void): Promise<Blob> {
  return toBlob(await renderComposite(config, onProgress), mimeFor(config.format), config.quality);
}

/** Renders the full composition (artwork, Print Finish, layers) to a canvas. Pass a session to reuse GPU state across frames. */
export async function renderComposite(config: ExportConfig, onProgress?: (progress: number) => void, shared?: ExportSession): Promise<HTMLCanvasElement> {
  const session = shared ?? new ExportSession();
  try {
    return await composite(config, session, onProgress);
  } finally {
    if (!shared) session.dispose();
  }
}

async function composite(config: ExportConfig, session: ExportSession, onProgress?: (progress: number) => void): Promise<HTMLCanvasElement> {
  const output = document.createElement('canvas');
  output.width = config.width;
  output.height = config.height;
  const context = output.getContext('2d', { alpha: config.format !== 'jpeg' });
  if (!context) throw new Error('The browser could not allocate an export canvas.');
  if (config.format === 'jpeg') {
    context.fillStyle = typeof config.params.background === 'string' ? config.params.background : '#080b11';
    context.fillRect(0, 0, config.width, config.height);
  }
  const generatedArtwork = document.createElement('canvas');
  generatedArtwork.width = config.width;
  generatedArtwork.height = config.height;
  const artworkContext = generatedArtwork.getContext('2d');
  if (!artworkContext) throw new Error('The browser could not allocate the artwork layer.');
  const renderer = session.renderer;
  const tiles = createTilePlan(config.width, config.height, Math.min(renderer.maxTextureSize, 2048));
  for (const [index, tile] of tiles.entries()) {
    const { x, y, width: tileWidth, height: tileHeight } = tile;
    renderer.render({
      generator: config.generator, params: config.params, seed: config.seed,
      eclipsePass: config.eclipsePass,
      eclipseTreatment: config.eclipseTreatment,
      ...(config.frame ?? {}),
      width: tileWidth, height: tileHeight, fullWidth: config.width, fullHeight: config.height,
      origin: [x / config.width, y / config.height], tileSize: [tileWidth / config.width, tileHeight / config.height],
    });
    artworkContext.putImageData(new ImageData(renderer.readPixels(), tileWidth, tileHeight), x, y);
    onProgress?.((index + 1) / tiles.length);
  }
  await document.fonts?.ready;
  await waitForLayerAssets(config.layers);
  const compositionLayers = config.backgroundOnly ? config.layers.filter((layer) => layer.kind === 'artwork') : config.layers;
  if (config.print?.enabled) {
    // Print Finish: flatten what is being printed, run the print pass over the same tile plan, then
    // put anything outside the print scope (e.g. text, when only the artwork is printed) on top.
    const { printed, rest } = splitPrintLayers(compositionLayers, config.print);
    const flat = document.createElement('canvas');
    flat.width = config.width;
    flat.height = config.height;
    const flatContext = flat.getContext('2d');
    if (!flatContext) throw new Error('The browser could not allocate the print source.');
    drawDesignLayers(flatContext, config.width, config.height, config.width, config.height, printed, true, generatedArtwork);
    const printRenderer = session.print;
    printRenderer.setArtwork(flat);
    const shaderParams = printShaderParams(config.print);
    for (const tile of createTilePlan(config.width, config.height, Math.min(printRenderer.maxTextureSize, 2048))) {
      printRenderer.render({
        generator: 'paper', params: shaderParams, seed: printStockSeed(config.print), print: true,
        width: tile.width, height: tile.height, fullWidth: config.width, fullHeight: config.height,
        origin: [tile.x / config.width, tile.y / config.height], tileSize: [tile.width / config.width, tile.height / config.height],
      });
      context.putImageData(new ImageData(printRenderer.readPixels(), tile.width, tile.height), tile.x, tile.y);
    }
    drawDesignLayers(context, config.width, config.height, config.width, config.height, rest, true, generatedArtwork);
    return output;
  }
  // Paper substrates go through this same tiled export path, then composite beneath the artwork. They never move, so a session keeps them.
  for (const layer of compositionLayers.filter((item) => item.visible && isPaperLayer(item))) {
    const spec = paperSpec(layer);
    const key = `${layer.id}:${layer.source}:${layer.seed ?? ''}:${JSON.stringify(layer.params ?? {})}:${config.width}x${config.height}`;
    if (!spec || session.papers.has(key)) continue;
    const blob = await renderExport({ generator: 'paper', params: spec.params, seed: spec.seed, width: config.width, height: config.height, layers: [{ ...layer, kind: 'artwork', blendMode: 'normal', opacity: 1, x: 0.5, y: 0.5, scale: 1, rotation: 0 }], format: 'png', quality: 1, filename: 'paper.png', backgroundOnly: false });
    session.papers.set(key, await createImageBitmap(blob));
  }
  const paperFor = (layer: DesignLayer) => session.papers.get(`${layer.id}:${layer.source}:${layer.seed ?? ''}:${JSON.stringify(layer.params ?? {})}:${config.width}x${config.height}`);
  drawDesignLayers(context, config.width, config.height, config.width, config.height, compositionLayers, true, generatedArtwork, paperFor);
  return output;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
