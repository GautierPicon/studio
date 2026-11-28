import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const outputDirectory = new URL('../art-review/eclipse/comparison/', import.meta.url);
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
    const preset = generator.presets.find((item) => item.name === 'Near Orbit');
    if (!preset) throw new Error('The Near Orbit preset was not found.');
    const params = mergePreset(preset);
    const labels = [
      '01-current',
      '02-tonal-range',
      '03-nonlinear-falloff',
      '04-fine-grain',
      '05-ink-density',
      '06-combined',
    ];
    const artworkLayer = {
      id: 'art', name: 'Near Orbit study', kind: 'artwork', visible: true, locked: false,
      opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0,
    };
    const results = [];

    for (const [treatment, label] of labels.entries()) {
      const blob = await renderExport({
        generator: 'eclipse', params, seed: preset.seed,
        width: 1600, height: 1600, layers: [artworkLayer],
        format: 'png', quality: 1, filename: `${label}.png`, backgroundOnly: false,
        eclipseTreatment: treatment,
      });
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });

      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      const detail = document.createElement('canvas');
      detail.width = 640;
      detail.height = 640;
      detail.getContext('2d').drawImage(image, 440, 480, 640, 640, 0, 0, 640, 640);
      results.push({ label, dataUrl, detailUrl: detail.toDataURL('image/png') });
    }

    const sheet = document.createElement('canvas');
    const columns = 3;
    const imageSize = 520;
    const padding = 38;
    const labelHeight = 56;
    const gap = 28;
    const rows = Math.ceil(results.length / columns);
    sheet.width = padding * 2 + columns * imageSize + (columns - 1) * gap;
    sheet.height = padding * 2 + rows * (imageSize + labelHeight) + (rows - 1) * gap;
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#eeede9';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.fillStyle = '#202120';
    ctx.font = '500 19px Inter, Helvetica, sans-serif';
    ctx.textBaseline = 'alphabetic';

    for (const [index, result] of results.entries()) {
      const image = new Image();
      image.src = result.dataUrl;
      await image.decode();
      const col = index % columns;
      const row = Math.floor(index / columns);
      const x = padding + col * (imageSize + gap);
      const y = padding + row * (imageSize + labelHeight + gap);
      ctx.drawImage(image, x, y, imageSize, imageSize);
      ctx.fillText(result.label, x + 2, y + imageSize + 34);
    }

    return {
      outputs: results.map(({ label, dataUrl, detailUrl }) => ({ label, dataUrl, detailUrl })),
      contactSheet: sheet.toDataURL('image/png'),
    };
  });

  for (const { label, dataUrl, detailUrl } of files.outputs) {
    const artwork = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const detail = detailUrl.slice(detailUrl.indexOf(',') + 1);
    await writeFile(fileURLToPath(new URL(`${label}.png`, outputDirectory)), Buffer.from(artwork, 'base64'));
    await writeFile(fileURLToPath(new URL(`${label}-detail.png`, outputDirectory)), Buffer.from(detail, 'base64'));
  }
  const contactSheet = files.contactSheet.slice(files.contactSheet.indexOf(',') + 1);
  await writeFile(fileURLToPath(new URL('contact-sheet.png', outputDirectory)), Buffer.from(contactSheet, 'base64'));
} finally {
  await browser.close();
}
