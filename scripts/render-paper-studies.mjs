/**
 * Paper comparison studies: lighting on/off, texture intensity, folded vs unfolded.
 * Writes sheets to art-review/paper/studies/. Needs the dev server on 127.0.0.1:4173.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const out = new URL('../art-review/paper/studies/', import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
await page.goto('http://127.0.0.1:4173');
try {
  const sheets = await page.evaluate(async () => {
    const [{ renderExport }, { GENERATOR_BY_ID, mergePreset }] = await Promise.all([import('/src/core/export/exportArtwork.ts'), import('/src/core/generators/index.ts')]);
    const layer = { id: 'a', name: 'a', kind: 'artwork', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0 };
    const size = 1600, crop = 560, cropAt = [520, 420];
    const toImage = async (blob) => { const image = new Image(); image.src = URL.createObjectURL(blob); await image.decode(); return image; };
    const render = async (id, overrides) => {
      const preset = GENERATOR_BY_ID.paper.presets.find((item) => item.id === `paper-${id}`);
      return toImage(await renderExport({ generator: 'paper', params: { ...mergePreset(preset), ...overrides }, seed: preset.seed, width: size, height: size, layers: [layer], format: 'png', quality: 1, filename: 'x.png', backgroundOnly: false }));
    };
    // each column: full frame (scaled) over a native-resolution crop
    const compose = async (columns, title) => {
      const full = 520, pad = 28, gap = 20, label = 36;
      const canvas = document.createElement('canvas');
      canvas.width = pad * 2 + columns.length * crop + (columns.length - 1) * gap;
      canvas.height = pad * 2 + 44 + full + gap + crop + label;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#101011'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#d8d6d0'; ctx.font = '500 18px Inter, Helvetica, sans-serif';
      ctx.fillText(title, pad, pad + 14);
      columns.forEach((column, index) => {
        const x = pad + index * (crop + gap), y = pad + 44;
        ctx.drawImage(column.image, 0, 0, size, size, x, y, crop, full);
        ctx.drawImage(column.image, cropAt[0], cropAt[1], crop, crop, x, y + full + gap, crop, crop);
        ctx.fillText(column.label, x, y + full + gap + crop + 26);
      });
      return canvas.toDataURL('image/png');
    };
    const result = {};
    result['lighting'] = await compose([
      { label: 'Ivory · lighting on', image: await render('ivory', {}) }, { label: 'Ivory · lighting off', image: await render('ivory', { lightIntensity: 0 }) },
      { label: 'Carbon · lighting on', image: await render('carbon', {}) }, { label: 'Carbon · lighting off', image: await render('carbon', { lightIntensity: 0 }) },
    ], 'Surface lighting enabled / disabled (native-resolution crops below)');
    result['texture-intensity'] = await compose([
      { label: 'Ivory · subtle (tooth 0.2, fibres 0.1, relief 0.2)', image: await render('ivory', { tooth: 0.2, fibreVisibility: 0.1, relief: 0.2 }) },
      { label: 'Ivory · default', image: await render('ivory', {}) },
      { label: 'Ivory · strong (tooth 0.9, fibres 0.6, relief 0.9)', image: await render('ivory', { tooth: 0.9, fibreVisibility: 0.6, relief: 0.9, fibreDensity: 0.6 }) },
    ], 'Texture intensity');
    result['folds'] = await compose([
      { label: 'Folded · unfolded (folds off)', image: await render('folded', { foldEnabled: false }) },
      { label: 'Folded · two folds', image: await render('folded', {}) },
      { label: 'Folded · three folds, deeper', image: await render('folded', { foldCount: 3, foldDepth: 0.85, foldWear: 0.8 }) },
    ], 'Folded and unfolded');
    return result;
  });
  for (const [name, dataUrl] of Object.entries(sheets)) {
    await writeFile(fileURLToPath(new URL(`${name}.png`, out)), Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
    console.log(name);
  }
} finally { await browser.close(); }
