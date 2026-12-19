import { expect, type Page } from '@playwright/test';

declare global {
  interface Window {
    __pixie: {
      fps: number;
      mood: () => string;
      hints: () => string[];
      dpr: () => number;
      toScreen: (x: number, y: number) => [number, number];
    };
  }
}

/** Load the page, collect console errors and wait until Pixie is awake. */
export async function open(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__pixie, null, { timeout: 20_000 });
  await page.keyboard.press('Escape'); // skip the intro
  await expect.poll(() => page.evaluate(() => window.__pixie.mood()), { timeout: 20_000 }).not.toBe('waking up');
  return errors;
}

/** Artwork coordinates → CSS pixels. */
export const at = (page: Page, x: number, y: number) => page.evaluate(([a, b]) => window.__pixie.toScreen(a, b), [x, y]);

export const mood = (page: Page) => page.evaluate(() => window.__pixie.mood());
