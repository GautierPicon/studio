/** Renders other generators over Paper substrates through the real export path (art-review/paper/substrate.png). */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.goto('http://127.0.0.1:4173');
try {
  const sheet = await page.evaluate(async () => {
    const [{ renderExport }, { GENERATOR_BY_ID, mergePreset }, { useEditorStore }] = await Promise.all([import('/src/core/export/exportArtwork.ts'), import('/src/core/generators/index.ts'), import('/src/store/editorStore.ts')]);
    const cases = [['lunar', 'lunar-totality', 'paper-ivory'], ['lunar', 'lunar-waning-crescent', 'paper-cotton'], ['eclipse', null, 'paper-pulp'], ['midnight', 'midnight-blue-ribbon', 'paper-carbon']];
    const canvas = document.createElement('canvas'); canvas.width = 4 * 500 + 5 * 20; canvas.height = 540;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#101011'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const [index, [generator, presetId, paper]] of cases.entries()) {
      const preset = presetId ? GENERATOR_BY_ID[generator].presets.find((p) => p.id === presetId) : GENERATOR_BY_ID[generator].presets[0];
      useEditorStore.setState({ generator, seed: preset.seed, params: mergePreset(preset), layers: [{ id: 'layer-artwork', name: 'Art', kind: 'artwork', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0 }] });
      useEditorStore.getState().setPaperBackground(paper);
      const layers = useEditorStore.getState().layers;
      const blob = await renderExport({ generator, params: mergePreset(preset), seed: preset.seed, width: 1000, height: 1000, layers, format: 'png', quality: 1, filename: 'x.png', backgroundOnly: false });
      const image = new Image(); image.src = URL.createObjectURL(blob); await image.decode();
      ctx.drawImage(image, 20 + index * 520, 20, 500, 500);
    }
    return canvas.toDataURL('image/png');
  });
  await writeFile(fileURLToPath(new URL('../art-review/paper/substrate.png', import.meta.url)), Buffer.from(sheet.slice(sheet.indexOf(',') + 1), 'base64'));
} finally { await browser.close(); }
