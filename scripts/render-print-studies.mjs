/**
 * Print Finish validation studies: original vs printed, native-resolution detail crop, comparison and contact sheet.
 *   node scripts/render-print-studies.mjs [--size 1600 | --wide] [--only a,b] [--out dir]
 * Needs the dev server on 127.0.0.1:4173.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const wide = args.includes('--wide');
const size = Number(option('size', 1600));
const only = option('only', '')?.split(',').filter(Boolean);
const [width, height] = wide ? [3840, 2160] : [size, size];
const outDir = new URL(`${(option('out', null) ?? `../art-review/print/${wide ? '4k' : size}`).replace(/\/?$/, '/')}`, option('out', null) ? `file://${process.cwd()}/` : import.meta.url);
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
await page.goto('http://127.0.0.1:4173');

const studies = [
  { name: '1-horizon-editorial', generator: 'horizon', preset: 'horizon-blue-dusk', finish: 'editorial-matte' },
  { name: '2-horizon-folded', generator: 'horizon', preset: 'horizon-blue-dusk', finish: 'folded-poster' },
  { name: '3-midnight-cotton', generator: 'midnight', preset: 'midnight-blue-ribbon', finish: 'fine-art-print' },
  { name: '4-midnight-carbon', generator: 'midnight', preset: 'midnight-blue-ribbon', finish: 'dark-edition' },
  { name: '5-solar-crumpled', generator: 'solar', preset: 'solar-corona-burn', finish: 'fine-art-print', override: { stock: 'paper-crumpled' } },
  { name: '6-leak-folded', generator: 'leak', preset: 'leak-edge-burn', finish: 'folded-poster' },
  { name: '7-eclipse-screenprint', generator: 'eclipse', preset: null, finish: 'screen-printed' },
  { name: '8-lunar-newsprint', generator: 'lunar', preset: 'lunar-totality', finish: 'independent-magazine' },
  { name: '9-release-poster', generator: 'horizon', preset: 'horizon-blue-dusk', finish: 'folded-poster', text: true, crop: [0.5, 0.52] },
  { name: '10-riso', generator: 'solar', preset: 'solar-afterglow', finish: 'riso-edition' },
  { name: '11-offset-archive', generator: 'midnight', preset: 'midnight-silver-veil', finish: 'archive-print' },
].filter((study) => !only?.length || only.includes(study.name) || only.some((o) => study.name.includes(o)));

try {
  const results = [];
  for (const study of studies) {
    const out = await page.evaluate(async ({ study, width, height }) => {
      const [{ renderExport }, { GENERATOR_BY_ID, mergePreset }, finishModule] = await Promise.all([
        import('/src/core/export/exportArtwork.ts'), import('/src/core/generators/index.ts'), import('/src/core/print/printFinish.ts'),
      ]);
      const generator = GENERATOR_BY_ID[study.generator];
      const preset = study.preset ? generator.presets.find((p) => p.id === study.preset) : generator.presets[0];
      const params = mergePreset(preset);
      const base = { id: 'a', name: 'a', visible: true, locked: false, opacity: 1, blendMode: 'normal', x: 0.5, y: 0.5, scale: 1, rotation: 0 };
      const layers = [{ ...base, kind: 'artwork' }];
      if (study.text) {
        layers.push({ ...base, id: 't1', kind: 'text', x: 0.5, y: 0.5, content: 'v0.1', color: '#f4efe6', fontFamily: 'Manrope, sans-serif', fontSize: 340 * (Math.min(width, height) / 1600), fontWeight: 500, letterSpacing: -6, align: 'center' });
        layers.push({ ...base, id: 't2', kind: 'text', x: 0.5, y: 0.66, content: 'ELARIS  ·  ALPHA RELEASE', color: '#f4efe6', fontFamily: 'DM Mono, monospace', fontSize: 40 * (Math.min(width, height) / 1600), fontWeight: 400, letterSpacing: 8, align: 'center' });
      }
      const finishPreset = finishModule.FINISH_PRESETS.find((f) => f.id === study.finish);
      const print = { ...finishModule.finishFromPreset(finishPreset), ...(study.override ?? {}) };
      const toUrl = (blob) => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(blob); });
      await document.fonts.ready;
      const config = { generator: study.generator, params, seed: preset.seed, width, height, layers, format: 'png', quality: 1, filename: 'x.png', backgroundOnly: false };
      const original = await renderExport(config);
      const printed = await renderExport({ ...config, print });
      const load = async (blob) => { const i = new Image(); i.src = URL.createObjectURL(blob); await i.decode(); return i; };
      const [oi, pi] = await Promise.all([load(original), load(printed)]);
      const crop = Math.min(720, width, height);
      const [cx, cy] = study.crop ?? [0.5, 0.45];
      const sx = Math.max(0, Math.min(width - crop, Math.round(cx * width - crop / 2)));
      const sy = Math.max(0, Math.min(height - crop, Math.round(cy * height - crop / 2)));
      const detail = document.createElement('canvas'); detail.width = crop; detail.height = crop;
      detail.getContext('2d').drawImage(pi, sx, sy, crop, crop, 0, 0, crop, crop);
      const originalDetail = document.createElement('canvas'); originalDetail.width = crop; originalDetail.height = crop;
      originalDetail.getContext('2d').drawImage(oi, sx, sy, crop, crop, 0, 0, crop, crop);
      // comparison: original | printed on top, matching native-resolution crops below
      const panel = 640, gap = 16, label = 30;
      const cmp = document.createElement('canvas'); cmp.width = panel * 2 + gap * 3; cmp.height = panel * 2 + gap * 3 + label * 2;
      const g = cmp.getContext('2d'); g.fillStyle = '#0f0f10'; g.fillRect(0, 0, cmp.width, cmp.height);
      const fit = (img) => { const s = Math.min(panel / img.width, panel / img.height); return [img.width * s, img.height * s]; };
      const [fw, fh] = fit(oi);
      g.drawImage(oi, gap, gap + label, fw, fh); g.drawImage(pi, gap * 2 + panel, gap + label, fw, fh);
      g.drawImage(originalDetail, 0, 0, crop, crop, gap, gap * 2 + label * 2 + panel, panel, panel);
      g.drawImage(detail, 0, 0, crop, crop, gap * 2 + panel, gap * 2 + label * 2 + panel, panel, panel);
      g.fillStyle = '#d8d6d0'; g.font = '500 16px Inter, Helvetica, sans-serif';
      g.fillText(`${study.name} · original`, gap, gap + 18); g.fillText(`printed · ${finishPreset.name}`, gap * 2 + panel, gap + 18);
      return { original: await toUrl(original), printed: await toUrl(printed), detail: detail.toDataURL('image/png'), comparison: cmp.toDataURL('image/png'), label: finishPreset.name };
    }, { study, width, height });
    for (const key of ['original', 'printed', 'detail', 'comparison']) {
      await writeFile(fileURLToPath(new URL(`${study.name}-${key}.png`, outDir)), Buffer.from(out[key].slice(out[key].indexOf(',') + 1), 'base64'));
    }
    results.push({ name: study.name, label: out.label, printed: out.printed });
    console.log(study.name);
  }
  if (!wide && results.length > 1) {
    const sheet = await page.evaluate(async (results) => {
      const cols = 4, tile = 400, pad = 28, label = 44, gap = 20;
      const rows = Math.ceil(results.length / cols);
      const c = document.createElement('canvas'); c.width = pad * 2 + cols * tile + (cols - 1) * gap; c.height = pad * 2 + rows * (tile + label) + (rows - 1) * gap;
      const g = c.getContext('2d'); g.fillStyle = '#0f0f10'; g.fillRect(0, 0, c.width, c.height); g.font = '500 16px Inter, Helvetica, sans-serif';
      for (const [i, r] of results.entries()) {
        const img = new Image(); img.src = r.printed; await img.decode();
        const x = pad + (i % cols) * (tile + gap), y = pad + Math.floor(i / cols) * (tile + label + gap);
        g.drawImage(img, x, y, tile, tile); g.fillStyle = '#d8d6d0'; g.fillText(`${r.name}  ·  ${r.label}`, x, y + tile + 26);
      }
      return c.toDataURL('image/png');
    }, results);
    await writeFile(fileURLToPath(new URL('contact-sheet.png', outDir)), Buffer.from(sheet.slice(sheet.indexOf(',') + 1), 'base64'));
  }
} finally { await browser.close(); }
