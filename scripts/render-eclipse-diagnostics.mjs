import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const outputDirectory = new URL('../art-review/eclipse/', import.meta.url);
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:4173');

try {
  const images = await page.evaluate(async () => {
    const [{ renderExport }, { GENERATOR_BY_ID }] = await Promise.all([
      import('/src/core/export/exportArtwork.ts'),
      import('/src/core/generators/index.ts'),
    ]);
    const generator = GENERATOR_BY_ID.eclipse;
    const params = { ...generator.defaults };
    const makeImage = async (eclipsePass) => {
      const blob = await renderExport({
        generator: 'eclipse', params, seed: 58291,
        width: 1600, height: 1600,
        layers: [{ id: 'art', name: 'Eclipse study', kind: 'artwork', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0 }],
        format: 'png', quality: 1, filename: `eclipse-${eclipsePass}`, backgroundOnly: false,
        eclipsePass, eclipseTreatment: 0,
      });
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    };
    const result = {};
    for (const pass of ['geometry', 'gradient', 'grain', 'final']) result[`${pass}.png`] = await makeImage(pass);

    const crop = async (dataUrl, filename, sx, sy, size) => {
      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      canvas.getContext('2d').drawImage(image, sx, sy, size, size, 0, 0, size, size);
      result[filename] = canvas.toDataURL('image/png');
    };
    await crop(result['final.png'], 'final-detail.png', 480, 480, 640);
    await crop(result['grain.png'], 'grain-detail.png', 340, 330, 520);
    return result;
  });

  for (const [name, dataUrl] of Object.entries(images)) {
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    await writeFile(fileURLToPath(new URL(name, outputDirectory)), Buffer.from(base64, 'base64'));
  }
} finally {
  await browser.close();
}
