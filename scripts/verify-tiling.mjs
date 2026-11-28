/**
 * Verifies that tiled exports match a single-pass render pixel for pixel (no seams, no drift), at 4K.
 *   node scripts/verify-tiling.mjs [generator ...]   (needs the dev server on 127.0.0.1:4173)
 */
import { chromium } from '@playwright/test';

const usePrint = process.argv.includes('--print');
const generators = process.argv.slice(2).filter((a) => a !== '--print').length ? process.argv.slice(2).filter((a) => a !== '--print') : ['midnight', 'lunar', 'solar', 'horizon', 'leak', 'midnight-v1', 'lunar-v1', 'solar-v1'];
const browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
await page.goto('http://127.0.0.1:4173');
try {
  for (const id of generators) {
    const result = await page.evaluate(async ({ id, usePrint }) => {
      const [{ renderExport }, { ArtworkRenderer }, { GENERATOR_BY_ID, mergePreset }] = await Promise.all([
        import('/src/core/export/exportArtwork.ts'), import('/src/core/renderer/renderer.ts'), import('/src/core/generators/index.ts'),
      ]);
      if (usePrint) {
        const finish = await import('/src/core/print/printFinish.ts');
        const preset = GENERATOR_BY_ID[id].presets[0];
        const [width, height] = [3840, 2160];
        const layer = { id: 'a', name: 'a', kind: 'artwork', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0 };
        const base = { generator: id, params: mergePreset(preset), seed: preset.seed, width, height, layers: [layer], format: 'png', quality: 1, filename: 'x.png', backgroundOnly: false };
        const print = finish.finishFromPreset(finish.FINISH_PRESETS.find((f) => f.id === 'folded-poster'));
        const originalBlob = await renderExport(base);
        const bitmap = await createImageBitmap(originalBlob);
        const flat = document.createElement('canvas'); flat.width = width; flat.height = height; flat.getContext('2d').drawImage(bitmap, 0, 0);
        const renderer = new ArtworkRenderer(document.createElement('canvas'));
        renderer.setArtwork(flat);
        renderer.render({ generator: 'paper', params: finish.printShaderParams(print), seed: finish.printStockSeed(print), width, height, print: true });
        const single = renderer.readPixels();
        renderer.dispose();
        const tiledBitmap = await createImageBitmap(await renderExport({ ...base, print }));
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d'); context.drawImage(tiledBitmap, 0, 0);
        const tiled = context.getImageData(0, 0, width, height).data;
        let max = 0, over2 = 0, seam = 0;
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          const d = Math.max(Math.abs(single[i] - tiled[i]), Math.abs(single[i + 1] - tiled[i + 1]), Math.abs(single[i + 2] - tiled[i + 2]));
          if (d > max) max = d; if (d > 2) over2++; if (Math.abs(x - 2048) < 3 || Math.abs(y - 2048) < 3) seam = Math.max(seam, d);
        }
        return { print: true, max, pixelsOver2: over2, seamMax: seam };
      }
      const preset = GENERATOR_BY_ID[id].presets[0];
      const params = mergePreset(preset);
      const [width, height] = [3840, 2160];
      const renderer = new ArtworkRenderer(document.createElement('canvas'));
      renderer.render({ generator: id, params, seed: preset.seed, width, height });
      const single = renderer.readPixels();
      renderer.dispose();
      const layer = { id: 'a', name: 'a', kind: 'artwork', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0 };
      const blob = await renderExport({ generator: id, params, seed: preset.seed, width, height, layers: [layer], format: 'png', quality: 1, filename: 'x.png', backgroundOnly: false });
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d'); context.drawImage(bitmap, 0, 0);
      const tiled = context.getImageData(0, 0, width, height).data;
      let max = 0, over2 = 0, sum = 0, seam = 0, seamCount = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          const d = Math.max(Math.abs(single[i] - tiled[i]), Math.abs(single[i + 1] - tiled[i + 1]), Math.abs(single[i + 2] - tiled[i + 2]));
          if (d > max) max = d; if (d > 2) over2++; sum += d;
          if (Math.abs(x - 2048) < 3 || Math.abs(y - 2048) < 3) { seam = Math.max(seam, d); seamCount++; }
        }
      }
      return { max, pixelsOver2: over2, mean: +(sum / (width * height)).toFixed(5), seamMax: seam };
    }, { id, usePrint });
    console.log(id.padEnd(12), JSON.stringify(result));
  }
} finally { await browser.close(); }
