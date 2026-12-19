import { test, expect } from '@playwright/test';
import { open, at, mood } from './helpers';

test('loads cleanly with WebGL and branded UI', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#stage')).toBeVisible();
  await expect(page.locator('h1')).toHaveAttribute('aria-label', 'Meet Pixie');
  await expect(page.locator('.credit')).toContainText('an interactive experience by elle.exe');
  await expect(page.locator('#still')).toBeHidden();
  await expect(page.locator('.ui')).toHaveCSS('opacity', '1', { timeout: 5000 });
  const webgl2 = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  expect(webgl2).toBe(true);
  expect(errors).toEqual([]);
});

test('moving the cursor completes the first hint', async ({ page }) => {
  await open(page);
  for (const [x, y] of [[200, 200], [1200, 300], [300, 700], [1100, 650]]) await page.mouse.move(x, y, { steps: 12 });
  await expect(page.locator('[data-hint="move"]')).toHaveClass(/done/);
});

test('petting makes her purr', async ({ page }) => {
  await open(page);
  const [x, y] = await at(page, 700, 330);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 0; i < 8; i++) {
    await page.mouse.move(x + 90, y, { steps: 6 });
    await page.mouse.move(x - 90, y, { steps: 6 });
  }
  await expect.poll(() => mood(page)).toBe('purring');
  await page.mouse.up();
  await expect(page.locator('[data-hint="pet"]')).toHaveClass(/done/);
});

test('a single pass over her head is not petting', async ({ page }) => {
  await open(page);
  const [x0, y] = await at(page, 300, 330);
  const [x1] = await at(page, 1100, 330);
  await page.mouse.move(x0, y);
  await page.mouse.move(x1, y, { steps: 25 });
  expect(await mood(page)).not.toBe('purring');
});

test('clicks escalate from boop to annoyed to dizzy', async ({ page }) => {
  await open(page);
  const [x, y] = await at(page, 725, 820);
  await page.mouse.click(x, y);
  await expect(page.locator('#bubble')).toContainText('boop');
  for (let i = 0; i < 6; i++) await page.mouse.click(x, y, { delay: 20 });
  await expect(page.locator('[data-hint="click"]')).toHaveClass(/done/);
  await expect.poll(() => mood(page), { timeout: 3000 }).toBe('annoyed');
  for (let i = 0; i < 5; i++) await page.mouse.click(x, y, { delay: 20 });
  await expect.poll(() => mood(page), { timeout: 3000 }).toBe('dizzy');
});

test('poking an eye makes her complain', async ({ page }) => {
  await open(page);
  const [x, y] = await at(page, 548, 681);
  await page.mouse.click(x, y);
  await expect(page.locator('#bubble')).toContainText('not the eye');
});

test('the forehead star is the secret DJ mode', async ({ page }) => {
  await open(page);
  const [x, y] = await at(page, 533, 445);
  await page.mouse.click(x, y);
  await expect.poll(() => mood(page)).toBe('dj mode');
  await expect(page.locator('[data-hint="secret"]')).toHaveClass(/done/);
  await expect(page.locator('#bubble')).toContainText('dj pixie');
});

test('sound toggle is explicit and accessible', async ({ page }) => {
  await open(page);
  const btn = page.locator('#sound');
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(btn).toContainText('on');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
});

test('keyboard: boop, pet and the typed secret', async ({ page }) => {
  await open(page);
  await page.locator('#pixie').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#bubble')).toContainText('boop');
  await page.keyboard.press('p');
  await page.keyboard.press('p');
  await expect.poll(() => mood(page)).toMatch(/pleased|purring/);
  await page.keyboard.type('pixie');
  await expect.poll(() => mood(page)).toBe('dj mode');
});

test('falls asleep when ignored and wakes up again', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  await expect.poll(() => mood(page), { timeout: 60_000, intervals: [2000] }).toBe('asleep');
  await page.mouse.move(400, 400);
  await page.mouse.move(700, 420, { steps: 5 });
  await expect(page.locator('#bubble')).toContainText("you're back");
});

test('reduced motion skips the intro', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.locator('#intro')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/is-intro/, { timeout: 5000 });
  await expect.poll(() => page.evaluate(() => window.__pixie?.mood())).toBe('curious');
  await ctx.close();
});
