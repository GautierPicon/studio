/**
 * Renders the analogue generators (Horizon, Light Leak) as editor-free PNGs plus a labelled contact sheet.
 *
 *   node scripts/render-analogue.mjs [midnight|lunar|solar|horizon|leak|all] [--size 1600] [--preset <id>] [--out <dir>]
 *
 * Needs the Vite dev server on 127.0.0.1:4173.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const option = (name, fallback) => { const index = args.indexOf(`--${name}`); return index >= 0 ? args[index + 1] : fallback; };
const target = args.find((arg) => !arg.startsWith('--') && ['paper', 'midnight', 'lunar', 'solar', 'horizon', 'leak', 'midnight-v1', 'lunar-v1', 'solar-v1', 'all'].includes(arg)) ?? 'all';
const size = Number(option('size', 1600));
const onlyPreset = option('preset', null);
const overrides = Object.fromEntries(args.flatMap((a, i) => args[i - 1] === '--set' ? [a.split('=')] : []).map(([k, v]) => [k, Number(v)]));
const wide = args.includes('--wide');
const outputRoot = option('out', null);
const generators = target === 'all' ? ['midnight', 'lunar', 'solar', 'horizon', 'leak'] : [target];

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
page.on('console', (message) => { if (message.type() === 'error') console.error(message.text()); });
await page.goto('http://127.0.0.1:4173');
const save = async (url, dataUrl) => writeFile(fileURLToPath(url), Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));

try {
  for (const generatorId of generators) {
    const directory = outputRoot ? new URL(`${outputRoot.replace(/\/?$/, '/')}`, `file://${process.cwd()}/`) : new URL(`../art-review/${generatorId}/`, import.meta.url);
    await mkdir(directory, { recursive: true });
    const result = await page.evaluate(async ({ generatorId, size, onlyPreset, overrides, wide }) => {
      const [{ renderExport }, { GENERATOR_BY_ID, mergePreset }] = await Promise.all([
        import('/src/core/export/exportArtwork.ts'),
        import('/src/core/generators/index.ts'),
      ]);
      const generator = GENERATOR_BY_ID[generatorId];
      const layer = { id: 'art', name: generator.name, kind: 'artwork', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0 };
      const toDataUrl = (blob) => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
      const presets = generator.presets.filter((preset) => !onlyPreset || preset.id === onlyPreset);
      const files = [];
      if (wide) {
        const out = [];
        for (const preset of presets) {
          const blob = await renderExport({ generator: generatorId, params: { ...mergePreset(preset), ...overrides }, seed: preset.seed, width: 3840, height: 2160, layers: [layer], format: 'png', quality: 1, filename: `${preset.id}.png`, backgroundOnly: false });
          out.push({ filename: `4k-${preset.id}.png`, dataUrl: await toDataUrl(blob), detail: null });
        }
        return { files: out, sheet: null };
      }
      for (const [index, preset] of presets.entries()) {
        const blob = await renderExport({ generator: generatorId, params: { ...mergePreset(preset), ...overrides }, seed: preset.seed, width: size, height: size, layers: [layer], format: 'png', quality: 1, filename: `${preset.id}.png`, backgroundOnly: false });
        const dataUrl = await toDataUrl(blob);
        // 1:1 detail crop (640 px) around the busiest region: the block with most luminance variation.
        const image = new Image(); image.src = dataUrl; await image.decode();
        const full = document.createElement('canvas'); full.width = image.width; full.height = image.height;
        const fullCtx = full.getContext('2d'); fullCtx.drawImage(image, 0, 0);
        const crop = Math.min(640, size), grid = 8, block = Math.floor(size / grid);
        let best = { score: -1, x: 0, y: 0 };
        for (let gy = 0; gy < grid; gy++) for (let gx = 0; gx < grid; gx++) {
          const data = fullCtx.getImageData(gx * block, gy * block, block, block).data;
          let mean = 0, count = 0; for (let i = 0; i < data.length; i += 16) { mean += data[i] + data[i + 1] + data[i + 2]; count++; }
          mean /= count; let variance = 0; for (let i = 0; i < data.length; i += 16) { const v = data[i] + data[i + 1] + data[i + 2] - mean; variance += v * v; }
          if (variance > best.score) best = { score: variance, x: gx * block + block / 2, y: gy * block + block / 2 };
        }
        const cx = Math.max(0, Math.min(size - crop, Math.round(best.x - crop / 2))), cy = Math.max(0, Math.min(size - crop, Math.round(best.y - crop / 2)));
        const detail = document.createElement('canvas'); detail.width = crop; detail.height = crop;
        detail.getContext('2d').drawImage(full, cx, cy, crop, crop, 0, 0, crop, crop);
        const base = `${String(index + 1).padStart(2, '0')}-${preset.id}`;
        files.push({ name: preset.name, filename: `${base}.png`, dataUrl, detail: { filename: `${base}-detail.png`, dataUrl: detail.toDataURL('image/png') } });
      }
      const columns = 3, tile = 520, pad = 38, label = 56, gap = 28;
      const rows = Math.ceil(files.length / columns);
      const sheet = document.createElement('canvas');
      sheet.width = pad * 2 + columns * tile + (columns - 1) * gap;
      sheet.height = pad * 2 + rows * (tile + label) + (rows - 1) * gap;
      const ctx = sheet.getContext('2d');
      ctx.fillStyle = '#0d0d0e'; ctx.fillRect(0, 0, sheet.width, sheet.height);
      ctx.fillStyle = '#d8d6d0'; ctx.font = '500 22px Inter, Helvetica, sans-serif';
      for (const [index, file] of files.entries()) {
        const image = new Image(); image.src = file.dataUrl; await image.decode();
        const x = pad + (index % columns) * (tile + gap), y = pad + Math.floor(index / columns) * (tile + label + gap);
        ctx.drawImage(image, x, y, tile, tile); ctx.fillText(file.name, x + 2, y + tile + 34);
      }
      return { files, sheet: sheet.toDataURL('image/png') };
    }, { generatorId, size, onlyPreset, overrides, wide });
    for (const file of result.files) { await save(new URL(file.filename, directory), file.dataUrl); if (file.detail) await save(new URL(file.detail.filename, directory), file.detail.dataUrl); }
    if (!onlyPreset && !wide) await save(new URL('contact-sheet.png', directory), result.sheet);
    console.log(`${generatorId}: ${result.files.length} image(s) -> ${fileURLToPath(directory)}`);
  }
} finally {
  await browser.close();
}
