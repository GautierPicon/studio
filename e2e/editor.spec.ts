import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function artworkSignature(page: import('@playwright/test').Page): Promise<string> {
  return page.locator('.artwork-canvas').evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    const gl = canvas.getContext('webgl2')!;
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let hash = 2166136261;
    for (let index = 0; index < pixels.length; index += 4 * 29) hash = Math.imul(hash ^ pixels[index], 16777619);
    return (hash >>> 0).toString(16);
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('renders the Midnight artwork and switches generators', async ({ page }) => {
  await expect(page.locator('.artwork-canvas')).toBeVisible();
  await expect(page.locator('.renderer-error')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Midnight', exact: true })).toBeVisible();
  await expect(page).toHaveScreenshot('midnight-editor.png', { animations: 'disabled', maxDiffPixelRatio: 0.025 });
  for (const generator of ['Lunar', 'Eclipse', 'Solar']) {
    await page.getByRole('button', { name: new RegExp(`^${generator}`) }).first().click();
    await expect(page.getByRole('heading', { name: generator, exact: true })).toBeVisible();
    await expect(page.locator('.renderer-error')).toHaveCount(0);
  }
});

test('updates parameters and randomizes the saved seed', async ({ page }) => {
  const seed = page.locator('#seed-input');
  const before = await seed.inputValue();
  const initialArtwork = await artworkSignature(page);
  await page.getByRole('button', { name: 'Randomise', exact: true }).click();
  await expect(seed).not.toHaveValue(before);
  await expect.poll(() => artworkSignature(page)).not.toBe(initialArtwork);
  const randomizedSeed = await seed.inputValue();
  const randomizedArtwork = await artworkSignature(page);
  await seed.fill(String(Number(randomizedSeed) + 131072));
  await seed.press('Enter');
  await expect.poll(() => artworkSignature(page)).not.toBe(randomizedArtwork);
  await seed.fill(randomizedSeed);
  await seed.press('Enter');
  await expect.poll(() => artworkSignature(page)).toBe(randomizedArtwork);
  const horizon = page.getByRole('slider', { name: 'Ribbon radius' });
  await horizon.evaluate((element) => {
    const input = element as HTMLInputElement;
    input.value = '0.72';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(horizon).toHaveValue('0.72');
});

test('opens the variation browser and applies a seeded option', async ({ page }) => {
  const seed = page.locator('#seed-input');
  const before = await seed.inputValue();
  await page.getByRole('button', { name: 'Presets' }).click();
  await page.getByRole('button', { name: 'Explore variations' }).click();
  await expect(page.getByRole('dialog', { name: 'Choose a variation' })).toBeVisible();
  await page.getByRole('button', { name: /Variation 1/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(seed).not.toHaveValue(before);
});

test('adds an editable text layer and exports a design file', async ({ page }) => {
  await page.getByRole('button', { name: 'Layers' }).click();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Text content' })).toHaveValue('New text');
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('button', { name: 'Design JSON' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export file' }).click();
  await expect((await download).suggestedFilename()).toMatch(/\.json$/);
});

test('restores designs after a page refresh', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Design name' }).fill('Refresh study');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect(page.getByText('Design saved to this device')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Saved' }).click();
  await expect(page.locator('.saved-meta', { hasText: 'Refresh study' })).toBeVisible();
});

test('exports a correctly sized PNG', async ({ page }) => {
  await page.getByRole('button', { name: 'Export' }).click();
  const dimensions = page.locator('.export-size-row input[type="number"]');
  await dimensions.nth(0).fill('640');
  await dimensions.nth(1).fill('360');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export file' }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).not.toBeNull();
  const png = await readFile(path!);
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(png.readUInt32BE(16)).toBe(640);
  expect(png.readUInt32BE(20)).toBe(360);
});

test('shows a recovery message when WebGL 2 is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if (type === 'webgl2') return null;
      return getContext.call(this, type as '2d', ...args as []);
    };
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Preview unavailable' })).toBeVisible();
  await expect(page.getByText(/WebGL 2 is unavailable/)).toBeVisible();
});

test('enables Print Finish, changes stock and method, and removes it again', async ({ page }) => {
  test.setTimeout(120_000);
  // a small canvas keeps the software-GL print preview quick in CI
  await page.evaluate(async () => { const { useEditorStore } = await import('/src/store/editorStore.ts'); useEditorStore.getState().setCanvasSize(480, 480, true); });
  await page.getByRole('button', { name: 'Enable Print Finish' }).click();
  await expect(page.getByLabel('Print method')).toBeVisible();
  await expect(page.locator('.renderer-error')).toHaveCount(0);
  await page.getByLabel('Paper stock').selectOption('paper-folded');
  await page.getByLabel('Print method').selectOption('Risograph');
  await page.getByRole('checkbox', { name: 'Scan treatment' }).check();
  await expect(page.locator('.renderer-error')).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Enable Print Finish' })).toBeVisible();
  await expect(page.locator('.renderer-error')).toHaveCount(0);
});
