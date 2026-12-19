<div align="center">

<img src="docs/preview.webp" width="100%" alt="Animated preview of Meet Pixie: a fluffy pink cyber kitten with chrome headphones follows the cursor with her eyes, purrs with happy closed eyes when petted, and starts a DJ light show when her forehead star is clicked.">

# Meet Pixie

**A fluffy pink cyber kitten who lives in your browser.**<br>
She follows your cursor, loves being petted, hunts your pointer with her paws and hides a secret.

*an interactive experience by **elle.exe** — pretty things. powerful code.*

### [▶ Play with Pixie — live demo](https://eleonora-denisa.github.io/elle-meet-pixie/)

<sub>Desktop and mobile · best with sound on</sub>

</div>

---

## About

Meet Pixie is project **no. 001** of [elle.exe](https://github.com/eleonora-denisa), an independent creative technology brand by Denisa Eleonora Lupu.
Pixie is the brand's mascot. This project turns her original illustration into a small digital pet: there's no 3D model, but she still blinks, breathes, looks around, reacts and has moods.

## What you can do

| Try this | What Pixie does |
| --- | --- |
| **Move your cursor** | Both eyes track it independently, so she goes cross-eyed when you get close to her nose. Her head turns and tilts after the cursor, a little behind it. |
| **Pet her** — stroke back and forth over her head (hold the button or just hover) | Her eyes close into happy `^^` arches, she blushes, leans into your hand and purrs, and hearts float up. |
| **Click / tap her** | Boop: she squashes, her pupils widen and her ears perk up. Click repeatedly and she gets playful (paw swipes), then annoyed (flattened ears, narrowed eyes), then dizzy. |
| **Poke an eye** | That eye shuts, the other one narrows, and she complains. |
| **Wiggle the cursor near her paws** | Hunting mode: her pupils dilate and she tracks the cursor with her paws, then swipes at it. |
| **Tap a paw** | High five. |
| **Leave her alone** | After about 30 seconds she gets sleepy, falls asleep (`z z z`) and breathes more slowly. Move the cursor to wake her. |
| **Find the secret** | *(spoiler)* Click the chrome star on her forehead, or type `pixie`, for **DJ mode**: rim lights, lasers, and her head bobbing to a synthesized 124 BPM beat. |

There's also a "things to try" checklist that ticks itself off as you discover these. Pixie's current mood is shown live in the status line.

**Sound** is off by default. The `sound` toggle enables a purr, little chirps and boops, and the DJ beat. Every sound is generated live with the Web Audio API; there are no audio files.

**Keyboard:** Tab to Pixie, then use `Enter`/`Space` to boop, `P` to pet and the arrow keys to make her look around. Typing `pixie` anywhere opens the secret.

## Screenshots

<table>
<tr>
<td width="50%"><img src="docs/screenshots/hero.webp" alt="Pixie looking up at the cursor"></td>
<td width="50%"><img src="docs/screenshots/purring.webp" alt="Pixie purring with happy closed eyes while being petted, hearts floating up"></td>
</tr>
<tr>
<td><img src="docs/screenshots/hunting.webp" alt="Pixie hunting the cursor with dilated pupils, saying got you"></td>
<td><img src="docs/screenshots/dj-mode.webp" alt="Secret DJ mode with lasers and rim lighting"></td>
</tr>
<tr>
<td><img src="docs/screenshots/intro.webp" alt="Cinematic intro: light reveals the sleeping Pixie"></td>
<td><img src="docs/screenshots/dizzy.webp" alt="Pixie dizzy after too many boops"></td>
</tr>
</table>

<p align="center"><img src="docs/screenshots/mobile.webp" width="32%" alt="Mobile layout"> <img src="docs/screenshots/mobile-boop.webp" width="32%" alt="Mobile: tapping Pixie shows boop!"></p>

All screenshots are real captures of the running app (`npm run capture`).

## How it works

The only source material is a single flat 2D illustration (`pixie.png`, 1254×1254). Rather than replace Pixie with a generic 3D cat, the project brings the original artwork to life in a **WebGL2 fragment shader** that acts as a 2.5D puppet rig:

1. **Inverse puppet warp.** For every screen pixel the shader works out which pixel of the original artwork should appear there. Small, smoothly weighted deformations (rotation around a neck pivot, a dome-shaped parallax for head turns, ear rotations around their bases, paw lifts, squash and stretch, breathing, and fur pushed under your cursor) make the flat image move like a soft body.
2. **Procedural eyes.** The eye sockets were extracted from the artwork with a small image-segmentation script ([`tools/extract_eye_masks.py`](tools/extract_eye_masks.py)). Inside them, the shader re-renders the eyes:
   - a porcelain sclera;
   - the *original painted iris*, sampled and moved with gaze, so the sparkles stay authentic;
   - pupil dilation, contact shadows and a fixed glass highlight.
3. **Eyelids made from her own fur.** Blinks, sleep and the happy `^^` squint use a patch of Pixie's own forehead fur as eyelids. A lash line curves down (`‿`) for sleep and arches up (`∩`) when she's happy.
4. **Behaviour.** A small state machine ([`src/pixie/brain.ts`](src/pixie/brain.ts)) drives 15 damped springs (gaze with micro-saccades, head, ears, paws, lids, squash) and the moods: curious, pleased, purring, surprised, playful, hunting, annoyed, dizzy, sleepy, asleep and DJ mode.
5. **Stage.** The same shader draws a glossy black floor that reflects her, a soft pink key light, a vignette and film grain. A Canvas 2D layer adds floating dust that moves away from the cursor, hearts, sparkles in the four-point star shape from her eyes, `z z z` and DJ lasers.

## Tech stack

- **TypeScript** + **Vite** (no UI framework, no 3D engine; the whole app is about 40 KB of JS before gzip)
- **WebGL2 / GLSL ES 3.0** for the character rig and stage
- **Canvas 2D** for particles
- **Web Audio API** for all sound (synthesized)
- **Playwright** for end-to-end tests, screenshots and the demo recording
- **Python** (Pillow, NumPy, SciPy) for the offline asset pipeline
- Fonts: Instrument Serif and JetBrains Mono (self-hosted via Fontsource, SIL OFL)

## Run it locally

Requires Node.js 20+.

```sh
git clone https://github.com/eleonora-denisa/elle-meet-pixie.git
cd elle-meet-pixie
npm install
npm run dev          # http://127.0.0.1:5173
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type-check and build the production site into `dist/` |
| `npm run preview` | Serve the production build at http://127.0.0.1:4173 |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm test` | Playwright end-to-end tests (builds and serves the app automatically; run `npx playwright install chromium` once first) |
| `npm run capture` | Re-capture the README screenshots (with `npm run preview` running) |
| `npm run record` | Record a scripted 1080×1920 demo video (with `npm run preview` running) |

`debug.html` (dev server only) renders fixed poses from URL parameters, for example `/debug.html?lt=1&lb=1&hap=1`, which helps with tuning the rig.

### Rebuilding the image assets

The web assets in `public/assets/` are generated from the original brand files:

```sh
python3 -m venv .venv && .venv/bin/pip install pillow numpy scipy
.venv/bin/python tools/build_assets.py <path-to-branding-folder>
```

## Tests

The Playwright suite (`tests/`) runs on desktop Chromium and an emulated Pixel 7. It checks:

- the page loads with WebGL2 and no console errors;
- cursor tracking;
- petting, and that a single pass over her head *doesn't* count as petting;
- click escalation (boop → annoyed → dizzy), eye pokes and the secret;
- the sound toggle;
- keyboard controls;
- falling asleep and waking up;
- reduced motion;
- touch tap and drag;
- the mobile layout.

## Accessibility

- **`prefers-reduced-motion`:** no intro, and idle sway, lasers and particles are toned down. Eye tracking stays, because it's driven by your own movement.
- **Keyboard:** everything is reachable from the keyboard, and the focus ring is visible.
- **Sound:** off by default, behind an explicit `aria-pressed` toggle.
- **Screen readers:** Pixie's speech is announced through a polite live region.
- **Fallback:** without WebGL2, a still portrait is shown instead.

## Performance

- The full-screen shader runs at about 60 fps on an Apple-silicon laptop GPU (measured in headless Chromium with ANGLE/Metal).
- The pixel ratio is capped at 2 and lowered automatically if the frame rate stays below 45 fps.
- The loop pauses while the tab is hidden.
- The total transfer is about 0.5 MB, most of it the 294 KB WebP artwork.

## Limitations and what would make Pixie even better

- She's a **2.5D puppet, not a 3D model.** Head turns are limited to a few degrees, because the warp can't reveal parts of her that the illustration doesn't show. A true 3D Pixie would need a sculpted, groomed and rigged model (Blender with a fur/hair system), which wasn't available.
- Her **eyelids, irises and sclera are reconstructed** from the single illustration. A layered source file (separate eyes, eyelids, ears, paws and headphones on transparent layers) would allow cleaner blinks, bigger ear and paw movement, and new expressions such as a tongue-out *mlem*.
- The **mouth** isn't animated because the artwork doesn't show one. Meows are therefore represented by chirps and speech bubbles.
- Sounds are synthesized. A professionally recorded purr and meow would add realism.

## Credits and license

- **Concept, design and code:** Denisa Eleonora Lupu / **elle.exe**.
- **Code** is released under the [MIT License](LICENSE).
- **Pixie** (character design and artwork) and the **elle.exe logo** are original brand assets © elle.exe. All rights reserved. They are **not** covered by the MIT License and may not be reused in other projects or products. See [ASSETS-LICENSE.md](ASSETS-LICENSE.md).
- Fonts: Instrument Serif and JetBrains Mono under the SIL Open Font License 1.1.

<div align="center">
<br>
<sub>made with ♡ by <b>elle.exe</b> · pretty things. powerful code. · TikTok <a href="https://www.tiktok.com/@elle.exe12">@elle.exe12</a></sub>
</div>
