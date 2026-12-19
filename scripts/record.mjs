// Records a scripted demo of the running app (for social media + README).
// Usage: npm run preview (in another terminal), then:
//   node scripts/record.mjs vertical <out-dir>   → 1080×1920 webm, full ~40 s take
//   node scripts/record.mjs short    <out-dir>   → 1080×1920 webm, ~20 s cut (TikTok / Reels / Shorts)
//   node scripts/record.mjs frames   <out-dir>   → PNG frames for the README GIF
import { chromium } from '@playwright/test';
import { mkdirSync, renameSync } from 'node:fs';

const [mode = 'vertical', out = 'recordings'] = process.argv.slice(2);
const APP = process.env.APP_URL ?? 'http://127.0.0.1:4173/';
mkdirSync(out, { recursive: true });
const args = process.platform === 'darwin' ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : [];
const browser = await chromium.launch({ args });

const short = mode === 'short';
const vertical = mode === 'vertical' || short;
const T = (full, cut) => (short ? cut : full);
const viewport = vertical ? { width: 540, height: 960 } : { width: 960, height: 600 };
const ctx = await browser.newContext({
  viewport,
  deviceScaleFactor: vertical ? 2 : 1,
  ...(vertical ? { recordVideo: { dir: out, size: { width: 1080, height: 1920 } } } : {}),
});
const page = await ctx.newPage();
const wait = (ms) => page.waitForTimeout(ms);
const at = (x, y) => page.evaluate(([a, b]) => window.__pixie.toScreen(a, b), [x, y]);

let frame = 0;
let shooting = false;
async function shootLoop() {
  while (shooting) {
    await page.screenshot({ path: `${out}/f${String(frame++).padStart(4, '0')}.png` });
  }
}

/** smooth cursor path through artwork-space points */
async function glide(points, ms) {
  const scr = [];
  for (const [x, y] of points) scr.push(await at(x, y));
  // wall-clock based, so the take lasts as long as planned however slow each move is
  const t0 = Date.now();
  for (let done = false; !done; ) {
    const u = Math.min(1, (Date.now() - t0) / ms);
    done = u >= 1;
    const t = u * (scr.length - 1);
    const k = Math.min(scr.length - 2, Math.floor(t));
    const f = t - k;
    const e = f * f * (3 - 2 * f);
    await page.mouse.move(scr[k][0] + (scr[k + 1][0] - scr[k][0]) * e, scr[k][1] + (scr[k + 1][1] - scr[k][1]) * e);
    await wait(16);
  }
}

await page.goto(APP);
await page.waitForFunction(() => !!window.__pixie);
if (!vertical) {
  await page.keyboard.press('Escape');
  await wait(1500);
  shooting = true;
  shootLoop();
} else {
  await wait(T(4200, 3000)); // let the cinematic intro play
}

// 1. eyes follow the cursor
await glide([[1150, 150], [150, 220], [200, 1050], [1150, 1000], [690, 120]], vertical ? T(4200, 2600) : 3200);
// 2. close to her nose → she goes cross-eyed
await glide([[690, 120], [715, 760]], 900);
await wait(T(900, 600));
// 3. petting
const [hx, hy] = await at(700, 330);
await page.mouse.move(hx, hy);
await page.mouse.down();
for (let i = 0; i < T(9, 7); i++) {
  await glide([[620, 330], [790, 320]], 190);
  await glide([[790, 320], [620, 330]], 190);
}
await page.mouse.up();
await wait(T(1200, 800));
// 4. boops
await glide([[700, 330], [725, 820]], 500);
for (let i = 0; i < 3; i++) {
  const [bx, by] = await at(725, 820);
  await page.mouse.click(bx, by);
  await wait(380);
}
// 5. tease the paws
await glide([[725, 820], [560, 1060], [900, 1080], [600, 1100], [860, 1060]], T(2200, 1400));
// 6. the secret
await glide([[860, 1060], [533, 445]], 900);
await wait(250);
const [sx, sy] = await at(533, 445);
await page.mouse.click(sx, sy);
await glide([[533, 445], [1180, 140]], 800);
await wait(vertical ? T(5200, 3600) : 3200);

shooting = false;
await wait(300);
const video = page.video();
const name = short ? 'meet-pixie-demo-short.webm' : 'meet-pixie-demo-vertical.webm';
await ctx.close();
if (video) {
  const p = await video.path();
  renameSync(p, `${out}/${name}`);
  console.log('video:', `${out}/${name}`);
} else console.log('frames:', frame);
await browser.close();
