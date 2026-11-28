import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const outputDirectory = new URL('../art-review/eclipse/options/', import.meta.url);
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1900, height: 1400 }, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:4173');

try {
  const files = await page.evaluate(async () => {
    const [{ renderExport }, { GENERATOR_BY_ID, mergePreset }] = await Promise.all([
      import('/src/core/export/exportArtwork.ts'),
      import('/src/core/generators/index.ts'),
    ]);
    const generator = GENERATOR_BY_ID.eclipse;
    const artworkLayer = {
      id: 'art', name: 'Eclipse study', kind: 'artwork', visible: true, locked: false,
      opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0,
    };
    const results = [];

    for (const [index, preset] of generator.presets.entries()) {
      const blob = await renderExport({
        generator: 'eclipse', params: mergePreset(preset), seed: preset.seed,
        width: 1600, height: 1600, layers: [artworkLayer],
        format: 'png', quality: 1, filename: `${preset.name}.png`, backgroundOnly: false,
      });
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      results.push({ index, name: preset.name, filename: `${String(index + 1).padStart(2, '0')}-${preset.id}.png`, dataUrl });
    }

    const contact = document.createElement('canvas');
    const columns = 3;
    const imageSize = 520;
    const padding = 38;
    const labelHeight = 56;
    const gap = 28;
    const rows = Math.ceil(results.length / columns);
    contact.width = padding * 2 + columns * imageSize + (columns - 1) * gap;
    contact.height = padding * 2 + rows * (imageSize + labelHeight) + (rows - 1) * gap;
    const ctx = contact.getContext('2d');
    ctx.fillStyle = '#e9e8e3';
    ctx.fillRect(0, 0, contact.width, contact.height);
    ctx.fillStyle = '#232422';
    ctx.font = '500 22px Inter, Helvetica, sans-serif';
    ctx.textBaseline = 'alphabetic';

    for (const result of results) {
      const image = new Image();
      image.src = result.dataUrl;
      await image.decode();
      const col = result.index % columns;
      const row = Math.floor(result.index / columns);
      const x = padding + col * (imageSize + gap);
      const y = padding + row * (imageSize + labelHeight + gap);
      ctx.drawImage(image, x, y, imageSize, imageSize);
      ctx.fillText(result.name, x + 2, y + imageSize + 34);
    }
    return {
      files: results.map(({ filename, dataUrl }) => ({ filename, dataUrl })),
      contact: contact.toDataURL('image/png'),
    };
  });

  for (const { filename, dataUrl } of files.files) {
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    await writeFile(fileURLToPath(new URL(filename, outputDirectory)), Buffer.from(base64, 'base64'));
  }
  const contactBase64 = files.contact.slice(files.contact.indexOf(',') + 1);
  await writeFile(fileURLToPath(new URL('contact-sheet.png', outputDirectory)), Buffer.from(contactBase64, 'base64'));
} finally {
  await browser.close();
}
