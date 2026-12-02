import { expect, test, type Page } from '@playwright/test';

test.describe('narrow screens', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  async function auroraSignature(page: Page): Promise<string> {
    return page.locator('.mobile-notice__canvas').evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const gl = canvas.getContext('webgl2')!;
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let hash = 2166136261;
      for (let index = 0; index < pixels.length; index += 4 * 97) hash = Math.imul(hash ^ pixels[index], 16777619);
      return (hash >>> 0).toString(16);
    });
  }

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('shows the desktop-only notice instead of the editor', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /only available on desktop for now/i })).toBeVisible();
    await expect(page.locator('.studio')).toHaveCount(0);
    await expect(page.locator('.artwork-canvas')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('generates a new Aurora background on each page load', async ({ page }) => {
    const canvas = page.locator('.mobile-notice__canvas');
    await expect(canvas).toBeVisible();
    expect(await canvas.evaluate((element) => (element as HTMLCanvasElement).width)).toBeGreaterThan(0);
    const first = await auroraSignature(page);
    await page.reload();
    const second = await auroraSignature(page);
    expect(second).not.toBe(first);
  });
});
