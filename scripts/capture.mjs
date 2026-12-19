// Captures real screenshots of the running app for the README.
// Usage: npm run build && npm run preview  (in another terminal), then: node scripts/capture.mjs
import { chromium, devices } from '@playwright/test';

const APP = process.env.APP_URL ?? 'http://127.0.0.1:4173/';
const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
const browser = await chromium.launch({
  args: process.platform === 'darwin' ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

async function ready(page) {
  await page.goto(APP);
  await page.waitForFunction(() => !!window.__pixie);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__pixie.mood() !== 'waking up');
  await page.waitForTimeout(1500);
}
const at = (page, x, y) => page.evaluate(([a, b]) => window.__pixie.toScreen(a, b), [x, y]);

const desk = await browser.newPage({ viewport: { width: 1440, height: 900 } });

// intro frame
await desk.goto(APP);
await desk.waitForFunction(() => !!window.__pixie);
await desk.waitForTimeout(1900);
await desk.screenshot({ path: OUT + 'intro.png' });

// hero: eyes following the cursor
await ready(desk);
await desk.mouse.move(1180, 180, { steps: 10 });
await desk.waitForTimeout(900);
await desk.screenshot({ path: OUT + 'hero.png' });

// looking down-left
await desk.mouse.move(250, 760, { steps: 10 });
await desk.waitForTimeout(900);
await desk.screenshot({ path: OUT + 'look-left.png' });

// petting → purring
let [x, y] = await at(desk, 700, 330);
await desk.mouse.move(x, y);
await desk.mouse.down();
for (let i = 0; i < 8; i++) {
  await desk.mouse.move(x + 90, y, { steps: 5 });
  await desk.mouse.move(x - 90, y, { steps: 5 });
}
await desk.mouse.up();
await desk.waitForTimeout(400);
await desk.screenshot({ path: OUT + 'purring.png' });

// paws hunting the cursor
await ready(desk);
[x, y] = await at(desk, 640, 1080);
for (let i = 0; i < 14; i++) await desk.mouse.move(x + Math.sin(i) * 120, y + Math.cos(i) * 30, { steps: 4 });
await desk.waitForTimeout(300);
await desk.screenshot({ path: OUT + 'hunting.png' });

// dizzy
await ready(desk);
[x, y] = await at(desk, 725, 820);
for (let i = 0; i < 12; i++) await desk.mouse.click(x, y, { delay: 15 });
await desk.mouse.move(1300, 200);
await desk.waitForTimeout(500);
await desk.screenshot({ path: OUT + 'dizzy.png' });

// secret DJ mode
await ready(desk);
[x, y] = await at(desk, 533, 445);
await desk.mouse.click(x, y);
await desk.mouse.move(1300, 150);
await desk.waitForTimeout(2600);
await desk.screenshot({ path: OUT + 'dj-mode.png' });

// mobile
const mob = await browser.newPage({ ...devices['iPhone 13'] });
await ready(mob);
await mob.waitForTimeout(800);
await mob.screenshot({ path: OUT + 'mobile.png' });
[x, y] = await at(mob, 725, 820);
await mob.touchscreen.tap(x, y);
await mob.waitForTimeout(350);
await mob.screenshot({ path: OUT + 'mobile-boop.png' });

await browser.close();
console.log('saved to', OUT);
