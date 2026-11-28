import { ArtworkRenderer } from '../renderer/renderer';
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

export function drawDesignLayers(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  designWidth: number,
  designHeight: number,
  layers: DesignLayer[],
  includeText = true,
  artworkCanvas?: HTMLCanvasElement,
): void {
  const scale = Math.min(width / designWidth, height / designHeight);
  for (const layer of layers) {
    if (!layer.visible || (layer.kind === 'text' && !includeText)) continue;
    context.save();
    context.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
    context.globalCompositeOperation = blendModes[layer.blendMode];
    context.translate(layer.x * width, layer.y * height);
    context.rotate(layer.rotation * Math.PI / 180);
    context.scale(layer.scale, layer.scale);
    if (layer.kind === 'artwork' && artworkCanvas) {
      context.drawImage(artworkCanvas, -width / 2, -height / 2, width, height);
    } else if (layer.kind === 'solid') {
      context.fillStyle = layer.color ?? '#000000';
      context.fillRect(-width * 1.5, -height * 1.5, width * 3, height * 3);
    } else if (layer.kind === 'shape') {
      context.fillStyle = layer.color ?? '#ffffff';
      context.beginPath();
      context.arc(0, 0, Math.min(width, height) * 0.16, 0, Math.PI * 2);
      context.fill();
    } else if (layer.kind === 'text') {
      const fontSize = Math.max(1, (layer.fontSize ?? 120) * scale);
      context.fillStyle = layer.color ?? '#ffffff';
      context.textAlign = layer.align ?? 'center';
      context.textBaseline = 'middle';
      context.font = `${layer.fontWeight ?? 500} ${fontSize}px ${layer.fontFamily ?? 'sans-serif'}`;
      if ('letterSpacing' in context) context.letterSpacing = `${(layer.letterSpacing ?? 0) * scale}px`;
      const lines = (layer.content ?? '').split('\n');
      const lineHeight = fontSize * 1.16;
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
}

function toBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('The browser could not create this image export.')), mime, quality);
  });
}

export async function renderExport(config: ExportConfig, onProgress?: (progress: number) => void): Promise<Blob> {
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
  const glCanvas = document.createElement('canvas');
  const renderer = new ArtworkRenderer(glCanvas);
  const tileEdge = Math.min(renderer.maxTextureSize, 2048);
  const tiles = createTilePlan(config.width, config.height, tileEdge);
  try {
    for (const [index, tile] of tiles.entries()) {
        const { x, y, width: tileWidth, height: tileHeight } = tile;
        renderer.render({
          generator: config.generator, params: config.params, seed: config.seed,
          eclipsePass: config.eclipsePass,
          eclipseTreatment: config.eclipseTreatment,
          width: tileWidth, height: tileHeight, fullWidth: config.width, fullHeight: config.height,
          origin: [x / config.width, y / config.height], tileSize: [tileWidth / config.width, tileHeight / config.height],
        });
        const pixels = renderer.readPixels();
        artworkContext.putImageData(new ImageData(pixels, tileWidth, tileHeight), x, y);
        onProgress?.((index + 1) / tiles.length);
    }
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  renderer.dispose();
  await document.fonts?.ready;
  await waitForLayerAssets(config.layers);
  const compositionLayers = config.backgroundOnly ? config.layers.filter((layer) => layer.kind === 'artwork') : config.layers;
  drawDesignLayers(context, config.width, config.height, config.width, config.height, compositionLayers, true, generatedArtwork);
  const mime = config.format === 'jpeg' ? 'image/jpeg' : config.format === 'webp' ? 'image/webp' : 'image/png';
  return toBlob(output, mime, config.quality);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
