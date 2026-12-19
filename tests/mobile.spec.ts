import { test, expect } from '@playwright/test';
import { open, at, mood } from './helpers';

test('touch: tap to boop, drag to pet', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('[data-hint="move"] .txt')).toHaveText('drag your finger');
  const [x, y] = await at(page, 725, 820);
  await page.touchscreen.tap(x, y);
  await expect(page.locator('#bubble')).toContainText('boop');

  // a touch drag across her head, dispatched as pointer events like a real finger
  const [hx, hy] = await at(page, 700, 330);
  await page.evaluate(([cx, cy]) => {
    const fire = (type: string, x: number) =>
      window.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: cy, pointerType: 'touch', buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
    fire('pointerdown', cx);
    for (let i = 0; i < 160; i++) fire('pointermove', cx + Math.sin(i / 4) * 60);
    fire('pointerup', cx);
  }, [hx, hy]);
  await expect.poll(() => mood(page)).toMatch(/pleased|purring/);
  expect(errors).toEqual([]);
});

test('mobile layout keeps UI inside the viewport', async ({ page }) => {
  await open(page);
  const vw = page.viewportSize()!.width;
  for (const sel of ['.titleblock', '.hints', '.bar']) {
    const box = (await page.locator(sel).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vw + 0.5);
  }
});
