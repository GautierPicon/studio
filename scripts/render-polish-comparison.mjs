/**
 * Builds before/after comparison sheets (same seeds and compositions) from
 * art-review/polish/before/<generator>/ and art-review/<generator>/, including 1:1 detail crops.
 * Needs no dev server.
 */
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = new URL('../art-review/', import.meta.url);
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const dataUrl = async (url) => `data:image/png;base64,${(await readFile(url)).toString('base64')}`;

try {
  for (const generator of ['midnight', 'lunar', 'solar']) {
    const before = new URL(`polish/before/${generator}/`, root);
    const after = new URL(`${generator}/`, root);
    const names = (await readdir(before)).filter((name) => /^0\d-.*\.png$/.test(name) && !name.includes('detail')).sort();
    const rows = [];
    for (const name of names) {
      const base = name.replace('.png', '');
      rows.push({
        label: base.replace(/^\d+-/, ''),
        before: await dataUrl(new URL(name, before)), after: await dataUrl(new URL(name, after)),
        beforeDetail: await dataUrl(new URL(`${base}-detail.png`, before)), afterDetail: await dataUrl(new URL(`${base}-detail.png`, after)),
      });
    }
    const sheet = await page.evaluate(async (rows) => {
      const load = async (src) => { const image = new Image(); image.src = src; await image.decode(); return image; };
      const full = 560, detail = 560, pad = 32, gap = 24, labelH = 40;
      const rowH = full + gap + detail + labelH + gap * 2;
      const canvas = document.createElement('canvas');
      canvas.width = pad * 2 + full * 2 + gap;
      canvas.height = pad * 2 + rows.length * rowH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d0d0e'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#d8d6d0'; ctx.font = '500 20px Inter, Helvetica, sans-serif';
      for (const [index, row] of rows.entries()) {
        const y = pad + index * rowH;
        ctx.fillText(`${row.label}   ·   before  |  after`, pad, y + 24);
        const [b, a, bd, ad] = await Promise.all([load(row.before), load(row.after), load(row.beforeDetail), load(row.afterDetail)]);
        ctx.drawImage(b, pad, y + labelH, full, full); ctx.drawImage(a, pad + full + gap, y + labelH, full, full);
        ctx.drawImage(bd, 0, 0, bd.width, bd.height, pad, y + labelH + full + gap, detail, detail);
        ctx.drawImage(ad, 0, 0, ad.width, ad.height, pad + full + gap, y + labelH + full + gap, detail, detail);
      }
      return canvas.toDataURL('image/png');
    }, rows);
    const out = new URL(`polish/comparison-${generator}.png`, root);
    await writeFile(fileURLToPath(out), Buffer.from(sheet.slice(sheet.indexOf(',') + 1), 'base64'));
    console.log(`${generator}: ${fileURLToPath(out)}`);
  }
} finally {
  await browser.close();
}
