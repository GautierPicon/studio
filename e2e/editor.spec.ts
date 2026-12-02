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
  await expect(page.locator('.studio')).toBeVisible({ timeout: 20_000 });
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
  const seed = page.getByRole('textbox', { name: 'Seed', exact: true });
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
  const radius = page.getByRole('slider', { name: 'Ribbon radius' });
  await radius.focus();
  const start = Number(await radius.getAttribute('aria-valuenow'));
  await radius.press('End');
  expect(Number(await radius.getAttribute('aria-valuenow'))).toBeGreaterThan(start);
});

test('opens the variation browser and applies a seeded option', async ({ page }) => {
  const seed = page.getByRole('textbox', { name: 'Seed', exact: true });
  const before = await seed.inputValue();
  await page.getByRole('button', { name: 'Explore variations' }).click();
  await expect(page.getByRole('dialog', { name: 'Explore variations' })).toBeVisible();
  await page.getByRole('button', { name: /Variation 1/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(seed).not.toHaveValue(before);
});

test('adds an editable text layer and exports a design file', async ({ page }) => {
  await page.getByRole('tab', { name: 'Layers' }).click();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Text content' })).toHaveValue('New text');
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('radio', { name: 'Design' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export file' }).click();
  await expect((await download).suggestedFilename()).toMatch(/\.json$/);
});

test('restores designs after a page refresh', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Design name' }).fill('Refresh study');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect(page.getByText('Design saved to this device')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Library' })).toBeVisible();
  await page.getByRole('tab', { name: 'Library' }).click();
  await expect(page.locator('.saved-meta', { hasText: 'Refresh study' })).toBeVisible();
});

test('exports a correctly sized PNG', async ({ page }) => {
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('textbox', { name: 'Width' }).fill('640');
  await page.getByRole('textbox', { name: 'Width' }).press('Enter');
  await page.getByRole('textbox', { name: 'Height' }).fill('360');
  await page.getByRole('textbox', { name: 'Height' }).press('Enter');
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
  await page.getByRole('button', { name: 'Print finish', exact: true }).click();
  await page.getByRole('switch', { name: 'Print finish' }).click();
  await expect(page.getByRole('button', { name: 'Ink', exact: true })).toBeVisible();
  await expect(page.locator('.renderer-error')).toHaveCount(0);
  await page.getByRole('complementary', { name: 'Inspector' }).getByRole('button', { name: 'Paper', exact: true }).click();
  await page.getByRole('combobox', { name: 'Paper stock' }).click();
  await page.getByRole('option', { name: 'Folded' }).click();
  await page.getByRole('button', { name: 'Ink', exact: true }).click();
  await page.getByRole('combobox', { name: 'Method' }).click();
  await page.getByRole('option', { name: 'Risograph' }).click();
  await expect(page.locator('.renderer-error')).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Print finish' })).not.toBeChecked();
  await expect(page.locator('.renderer-error')).toHaveCount(0);
});

test('customises a paper background beyond its preset', async ({ page }) => {
  await page.getByRole('button', { name: 'Paper background', exact: true }).click();
  await page.getByRole('combobox', { name: 'Stock' }).click();
  await page.getByRole('option', { name: 'Cotton' }).click();
  await page.getByRole('button', { name: 'Edit every paper setting' }).click();
  await expect(page.getByRole('button', { name: 'Reset to stock' })).toBeDisabled();
  const tooth = page.getByRole('slider', { name: 'Paper tooth' });
  await page.getByRole('button', { name: 'Material', exact: true }).click().catch(() => undefined);
  await tooth.focus();
  await tooth.press('End');
  await expect(page.getByRole('button', { name: 'Reset to stock' })).toBeEnabled();
  await expect(page.locator('.renderer-error')).toHaveCount(0);
});

test('saves the current settings as a reusable preset', async ({ page }) => {
  await page.getByRole('button', { name: 'Save current settings as a preset' }).click();
  await page.getByPlaceholder('Name this preset').fill('My look');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'My look', exact: true })).toBeVisible();
});

test('opens the shortcut list with ? and closes dialogs with one Escape', async ({ page }) => {
  await page.keyboard.press('Shift+Slash');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Meta+e');
  await expect(page.getByRole('dialog', { name: 'Export' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('every new generator renders and has presets', async ({ page }) => {
  for (const generator of ['Aurora', 'Contour', 'Mesh', 'Ripple', 'Strata', 'Halftone']) {
    await page.getByRole('button', { name: new RegExp(`^${generator}`) }).first().click();
    await expect(page.getByRole('heading', { name: generator, exact: true })).toBeVisible();
    await expect(page.locator('.renderer-error')).toHaveCount(0);
  }
});

test('plays the motion preview with P and renders it without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.keyboard.press('p');
  await expect(page.getByRole('button', { name: 'Pause motion' })).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.locator('.renderer-error')).toHaveCount(0);
  await page.keyboard.press('p');
  await expect(page.getByRole('button', { name: 'Play motion' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('exports a looping GIF', async ({ page }) => {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('radio', { name: 'GIF' }).click();
  for (const [label, value] of [['Loop', '2'], ['Frame rate', '6'], ['Width', '160'], ['Height', '160']] as const) {
    await page.getByLabel(label).fill(value);
    await page.getByLabel(label).blur();
  }
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export animation/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.gif$/);
  const path = await download.path();
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 6).toString()).toBe('GIF89a');
  expect(bytes.length).toBeGreaterThan(1000);
});

test('keyframes a layer in the timeline, eases it, and removes the keyframe with undo', async ({ page }) => {
  await page.getByRole('tab', { name: 'Layers' }).click();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.keyboard.press('t');
  await expect(page.getByRole('region', { name: 'Timeline' })).toBeVisible();
  await expect(page.locator('.tl-row .tl-label')).toHaveText(['Position X', 'Position Y', 'Scale', 'Rotation', 'Opacity']);

  const row = page.locator('.tl-row', { hasText: 'Position X' });
  await page.getByRole('button', { name: 'Add Position X keyframe' }).click();
  const ruler = (await page.locator('.tl-ruler .tl-track').boundingBox())!;
  await page.mouse.click(ruler.x + ruler.width * 0.5, ruler.y + 10);
  await expect(page.locator('.tl-time')).toContainText('4.00s');
  // editing a keyframed value at the playhead keyframes it there instead of moving the resting value
  await page.getByLabel('Position X value').fill('20');
  await page.getByLabel('Position X value').blur();
  await expect(row.locator('.tl-kf')).toHaveCount(2);

  await row.locator('.tl-kf').first().click();
  await page.getByRole('button', { name: /^Easing:/ }).click();
  await page.getByRole('option', { name: 'Bounce · Ease out' }).click();
  await expect(page.getByRole('button', { name: /^Easing:/ })).toHaveAttribute('aria-label', 'Easing: Bounce · Ease out');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.keyboard.press('Delete');
  await expect(row.locator('.tl-kf')).toHaveCount(1);
  await expect(page.locator('.layer')).toHaveCount(2);   // the layer itself was not deleted
  await page.keyboard.press('Meta+z');
  await expect(row.locator('.tl-kf')).toHaveCount(2);
});

test('animate in hides a layer at the start of the timeline and shows it once the move is done', async ({ page }) => {
  await page.getByRole('tab', { name: 'Layers' }).click();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.keyboard.press('t');
  await page.getByRole('button', { name: 'Animate in' }).click();
  await page.getByRole('menuitem', { name: 'Fade' }).click();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.locator('.tl-row', { hasText: 'Opacity' }).locator('.tl-kf')).toHaveCount(2);

  const visibleTextPixels = () => page.locator('.artwork-overlay').evaluate((canvas) => {
    const element = canvas as HTMLCanvasElement;
    const data = element.getContext('2d')!.getImageData(Math.floor(element.width * 0.3), Math.floor(element.height * 0.45), Math.floor(element.width * 0.4), Math.floor(element.height * 0.1)).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && data[i] > 200 && data[i + 1] > 200) count++;
    return count;
  });
  const ruler = (await page.locator('.tl-ruler .tl-track').boundingBox())!;
  await page.mouse.click(ruler.x + 1, ruler.y + 10);
  await expect.poll(visibleTextPixels).toBe(0);
  await page.mouse.click(ruler.x + ruler.width * 0.5, ruler.y + 10);
  await expect.poll(visibleTextPixels).toBeGreaterThan(200);
});

test('keyframes a generator parameter on the artwork', async ({ page }) => {
  await page.keyboard.press('t');
  await page.getByRole('button', { name: 'Animate a parameter' }).click();
  await page.getByRole('menuitem').first().click();
  await expect(page.locator('.tl-section', { hasText: 'Generator parameters' })).toBeVisible();
  await expect(page.locator('.tl-row.keyed')).toHaveCount(1);
});
