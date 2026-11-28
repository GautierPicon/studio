import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const outputDirectory = new URL('../art-review/', import.meta.url);
await mkdir(outputDirectory, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1320, height: 920 }, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:4173');
await page.waitForFunction(() => document.fonts.status === 'loaded');

try {
  for (const size of [{ label: 'Square', suffix: '', width: 512, height: 512 }, { label: 'Landscape', suffix: '-landscape', width: 768, height: 432 }]) {
    const sheets = await page.evaluate(async ({ width, height }) => {
      const [{ renderExport }, { GENERATORS, mergePreset }, { createVariations }, { stableSeed }] = await Promise.all([
        import('/src/core/export/exportArtwork.ts'),
        import('/src/core/generators/index.ts'),
        import('/src/core/random/variations.ts'),
        import('/src/core/random/prng.ts'),
      ]);
      const renderArtwork = async (generator, name, seed, params, width, height) => {
        const blob = await renderExport({
          generator: generator.id,
          params,
          seed,
          width,
          height,
          layers: [{ id: 'art', name, kind: 'artwork', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0 }],
          format: 'png',
          quality: 1,
          filename: `${generator.id}-${seed}`,
          backgroundOnly: false,
        });
        return await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
      };
      const results = [];
      for (const generator of GENERATORS) {
        const artworks = [];
        for (const preset of generator.presets) {
          const data = await renderArtwork(generator, preset.name, preset.seed, mergePreset(preset), width, height);
          artworks.push({ name: preset.name, seed: preset.seed, data });
        }
        results.push({ id: generator.id, name: generator.name, artworks });

        if (width === 512) {
          const base = generator.presets[0];
          const variations = createVariations(generator.id, base.seed, mergePreset(base), [], 6);
          const alternatives = [];
          for (const [index, variation] of variations.entries()) {
            const name = `Variation ${index + 1}`;
            const data = await renderArtwork(generator, name, variation.seed, variation.params, width, height);
            alternatives.push({ name, seed: variation.seed, data });
          }
          results.push({ id: generator.id, suffix: '-variations', name: `${generator.name} · seeded variations`, artworks: alternatives });

          const seedStudies = [];
          for (let index = 0; index < 6; index++) {
            const seed = stableSeed(base.seed, index + 24);
            const data = await renderArtwork(generator, `Seed ${index + 1}`, seed, mergePreset(base), width, height);
            seedStudies.push({ name: `Seed ${index + 1}`, seed, data });
          }
          results.push({ id: generator.id, suffix: '-seed-studies', name: `${generator.name} · same settings, new seeds`, artworks: seedStudies });
        }
      }
      return results;
    }, size);

    for (const sheet of sheets) {
      await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
        *{box-sizing:border-box}html,body{margin:0;background:#e7e7e4;color:#252629;font:12px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
        main{width:1320px;padding:28px}.heading{display:flex;align-items:baseline;gap:14px;margin:0 0 19px}.heading h1{margin:0;font-size:18px;font-weight:600;letter-spacing:-.03em}.heading span{color:#777;font:10px ui-monospace,monospace}
        .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.tile{min-width:0}.tile img{display:block;width:100%;aspect-ratio:${size.width}/${size.height};object-fit:cover}.caption{display:flex;justify-content:space-between;padding-top:6px;color:#4c4e50;font-size:10px}.caption span:last-child{font:9px ui-monospace,monospace;color:#838486}
      </style></head><body><main><header class="heading"><h1>${sheet.name}</h1><span>ART REVIEW · EXPORTED ${size.width} × ${size.height} PNG · ${size.label.toUpperCase()}</span></header><section class="grid">${sheet.artworks.map((art) => `<figure class="tile"><img alt="${art.name}" src="${art.data}"><figcaption class="caption"><span>${art.name}</span><span>${art.seed}</span></figcaption></figure>`).join('')}</section></main></body></html>`);
      await page.locator('.grid img').last().waitFor({ state: 'visible' });
      await page.screenshot({ path: fileURLToPath(new URL(`${sheet.id}${sheet.suffix ?? ''}${size.suffix}.png`, outputDirectory)), fullPage: true });
    }
  }
} finally {
  await browser.close();
}
