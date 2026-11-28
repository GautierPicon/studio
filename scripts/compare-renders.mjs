/** Pixel-diffs two directories of same-named PNGs: node scripts/compare-renders.mjs <dirA> <dirB> */
import { readdir, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
const [a, b] = process.argv.slice(2);
const names = (await readdir(a)).filter((n) => n.endsWith('.png'));
const browser = await chromium.launch(); const page = await browser.newPage();
for (const name of names) {
  const load = async (dir) => `data:image/png;base64,${(await readFile(`${dir}/${name}`).catch(() => Buffer.alloc(0))).toString('base64')}`;
  const r = await page.evaluate(async ([x, y]) => {
    const px = async (src) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
    const [p, q] = await Promise.all([px(x), px(y)]); let max = 0, over = 0;
    for (let i = 0; i < p.length; i += 4) { const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); if (d > max) max = d; if (d > 1) over++; }
    return { max, over };
  }, [await load(a), await load(b)]).catch((e) => ({ error: e.message.slice(0, 60) }));
  console.log(name.padEnd(34), JSON.stringify(r));
}
await browser.close();
