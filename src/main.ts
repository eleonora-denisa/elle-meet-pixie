import './styles.css';
import { PixieRenderer } from './pixie/renderer';
import { PixieBrain, type HintId, type Mood } from './pixie/brain';
import { RIG, inBody, inHead, inPawZone, type Vec2 } from './pixie/rig';
import { Particles } from './fx/particles';
import { Sound } from './audio/sound';
import { clamp, smooth } from './util/math';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = window.matchMedia('(pointer: coarse)').matches;

const stage = $<HTMLCanvasElement>('stage');
const renderer = PixieRenderer.create(stage);

if (coarse) {
  document.querySelectorAll<HTMLElement>('[data-touch]').forEach((el) => {
    el.textContent = el.dataset.touch ?? el.textContent;
  });
}

if (!renderer) {
  stage.remove();
  $('still').hidden = false;
  $('fallback').hidden = false;
  $('intro').remove();
  document.body.classList.remove('is-intro');
  $('mood').textContent = 'resting (still mode)';
} else {
  start(renderer).catch((err) => {
    console.error(err);
    $('fallback').hidden = false;
  });
}

async function start(r: PixieRenderer) {
  const brain = new PixieBrain();
  brain.reducedMotion = reducedMotion;
  const fx = new Particles($<HTMLCanvasElement>('fx'));
  fx.reducedMotion = reducedMotion;
  const sound = new Sound();

  const bubble = $('bubble');
  const moodEl = $('mood');
  const cursor = $('cursor');
  const cursorLabel = cursor.querySelector('.label') as HTMLElement;
  const focusTarget = $<HTMLButtonElement>('pixie');
  const soundBtn = $<HTMLButtonElement>('sound');

  // ── layout ──
  const resize = () => {
    r.resize();
    fx.resize(window.innerWidth, window.innerHeight, r.dpr);
    const [x0, y0] = r.toScreen([230, 120]);
    const [x1, y1] = r.toScreen([1130, 1150]);
    Object.assign(focusTarget.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
  };
  resize();
  window.addEventListener('resize', resize);
  await r.load('./assets/pixie.webp', './assets/eye-mask.png');

  // ── speech bubble ──
  let bubbleTimer = 0;
  const say = (text: string) => {
    bubble.textContent = text;
    const [bx, by] = r.toScreen([1000, 210]);
    const maxX = window.innerWidth - bubble.offsetWidth - 16;
    bubble.style.setProperty('--bx', `${clamp(bx, 16, maxX)}px`);
    bubble.style.setProperty('--by', `${Math.max(64, by)}px`);
    bubble.classList.add('show');
    window.clearTimeout(bubbleTimer);
    bubbleTimer = window.setTimeout(() => bubble.classList.remove('show'), 1900);
  };

  // ── hints ──
  const done = new Set<HintId>();
  const markHint = (id: HintId) => {
    if (done.has(id)) return;
    done.add(id);
    const li = document.querySelector(`[data-hint="${id}"]`);
    li?.classList.add('done', 'just');
    $('hint-count').textContent = `${done.size}/4`;
    if (done.size === 4) {
      window.setTimeout(() => {
        say('you found everything. pixie loves you ♡');
        const [hx, hy] = r.toScreen(RIG.face);
        fx.hearts(hx, hy - 120, 14);
      }, 1400);
    }
  };

  // ── brain → world ──
  let dizzy = false;
  brain.emit = (e) => {
    switch (e.type) {
      case 'hearts': {
        const [x, y] = r.toScreen(e.at);
        fx.hearts(x, y, e.count);
        break;
      }
      case 'sparkles': {
        const [x, y] = r.toScreen(e.at);
        fx.sparkles(x, y, reducedMotion ? Math.ceil(e.count / 2) : e.count);
        break;
      }
      case 'zzz': {
        const [x, y] = r.toScreen(e.at);
        fx.zzz(x, y);
        break;
      }
      case 'dizzy':
        dizzy = e.on;
        if (!e.on) fx.dizzyAt = null;
        break;
      case 'say':
        say(e.text);
        break;
      case 'sound':
        sound.play(e.name);
        break;
      case 'purr':
        sound.purr(e.level);
        break;
      case 'secret':
        if (e.on) sound.startBeat();
        else sound.stopBeat();
        break;
      case 'hint':
        markHint(e.id);
        break;
      case 'mood':
        moodEl.textContent = e.mood;
        break;
    }
  };

  // ── sound toggle ──
  soundBtn.addEventListener('click', async () => {
    const on = !sound.enabled;
    await sound.setEnabled(on);
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.querySelector('b')!.textContent = on ? 'on' : 'off';
    if (on && brain.mood === 'dj mode') sound.startBeat();
  });

  // ── pointer ──
  let cx = -100;
  let cy = -100;
  let tx = -100;
  let ty = -100;
  let lastTrail = 0;
  let trailCount = 0;
  const isUi = (el: EventTarget | null) => el instanceof Element && !!el.closest('a, button:not(#pixie)');

  const cursorLabelFor = (p: Vec2): string => {
    if (!brain.awake) return '';
    if (brain.mood === 'asleep') return 'shh…';
    if (inHead(p)) return 'pet';
    if (inPawZone(p)) return 'play';
    if (inBody(p)) return 'boop';
    return '';
  };

  if (!coarse) document.body.classList.add('has-cursor');

  window.addEventListener('pointermove', (ev) => {
    const p = r.toImage(ev.clientX, ev.clientY);
    brain.pointerMove(p, ev.buttons > 0 && !isUi(ev.target));
    fx.pointer.x = ev.clientX;
    fx.pointer.y = ev.clientY;
    tx = ev.clientX;
    ty = ev.clientY;
    if (cx < -50) {
      cx = tx;
      cy = ty;
    }
    const label = isUi(ev.target) ? '' : cursorLabelFor(p);
    cursor.classList.toggle('hot', !!label);
    cursorLabel.textContent = label;
    cursor.classList.add('on');
    const now = performance.now();
    if (inBody(p) && now - lastTrail > 45 && Math.hypot(ev.movementX, ev.movementY) > 6) {
      lastTrail = now;
      if (++trailCount % 2 === 0) fx.trail(ev.clientX, ev.clientY);
    }
  });
  window.addEventListener('pointerdown', (ev) => {
    if (isUi(ev.target)) return;
    if (introRunning) skipIntro();
    brain.pointerDownAt(r.toImage(ev.clientX, ev.clientY));
    cursor.classList.add('press');
  });
  window.addEventListener('pointerup', (ev) => {
    cursor.classList.remove('press');
    if (isUi(ev.target)) return;
    brain.pointerUp(r.toImage(ev.clientX, ev.clientY));
  });
  window.addEventListener('pointercancel', () => {
    brain.pointerDown = false;
  });
  document.documentElement.addEventListener('pointerleave', () => {
    brain.pointerLeave();
    cursor.classList.remove('on');
    fx.pointer.x = fx.pointer.y = -9999;
  });

  // ── keyboard ──
  let typed = '';
  window.addEventListener('keydown', (ev) => {
    if (introRunning) skipIntro();
    if (ev.target instanceof HTMLButtonElement && ev.target !== focusTarget) return;
    const k = ev.key.toLowerCase();
    if (k.length === 1) {
      typed = (typed + k).slice(-5);
      if (typed === 'pixie') brain.startRave();
    }
    if (document.activeElement !== focusTarget) return;
    if (k === 'enter' || k === ' ') {
      ev.preventDefault();
      brain.tap([RIG.face[0] + (Math.random() - 0.5) * 120, RIG.face[1] - 40]);
    } else if (k === 'p') {
      brain.pet(0.7);
    } else if (k.startsWith('arrow')) {
      ev.preventDefault();
      const d = 140;
      brain.look(k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0, k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0);
    }
  });

  // ── intro ──
  const intro = $('intro');
  let introRunning = !reducedMotion;
  let introT = 0;
  const introStart = performance.now();
  const INTRO = { reveal0: 1.15, reveal1: 2.75, wake: 2.55, ui: 2.85, end: 3.3 };
  const skipIntro = () => {
    if (!introRunning) return;
    introT = Math.max(introT, INTRO.wake);
  };
  if (reducedMotion) {
    intro.remove();
    document.body.classList.remove('is-intro');
  }

  // ── frame loop ──
  let last = performance.now();
  let t = 0;
  let woke = false;
  let frames = 0;
  let frameAcc = 0;
  let slowWindows = 0;

  // read-only hooks used by the Playwright test-suite
  const debug = {
    fps: 0,
    mood: () => brain.mood as Mood,
    hints: () => [...done],
    dpr: () => r.dpr,
    toScreen: (x: number, y: number) => r.toScreen([x, y]),
  };
  (window as unknown as { __pixie: typeof debug }).__pixie = debug;

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;

    let reveal = 1;
    let exposure = 1;
    if (introRunning) {
      // wall-clock based so slow devices still get the UI on time
      introT = Math.max(introT, (now - introStart) / 1000);
      reveal = smooth((introT - INTRO.reveal0) / (INTRO.reveal1 - INTRO.reveal0));
      // a filament flicker as the light comes on
      exposure = introT < INTRO.reveal0 + 0.5 ? 0.55 + 0.45 * Math.abs(Math.sin(introT * 37)) : 1;
      if (introT > INTRO.ui) document.body.classList.remove('is-intro');
      if (introT > INTRO.end) {
        introRunning = false;
        intro.remove();
      }
    } else {
      document.body.classList.remove('is-intro');
    }
    if (!woke && (!introRunning || introT > INTRO.wake)) {
      woke = true;
      brain.wake(t);
      const [sx, sy] = r.toScreen(RIG.star.center);
      if (!reducedMotion) fx.sparkles(sx, sy, 6);
    }

    const pose = brain.update(dt, t);
    pose.reveal = reveal;
    pose.exposure = exposure;
    fx.rave = pose.rave;
    fx.beat = pose.beat;
    if (dizzy) {
      const [dx, dy] = r.toScreen([700, 200]);
      fx.dizzyAt = { x: dx, y: dy, r: r.layout.size * 0.2 };
    }
    r.render(t, pose);
    fx.update(dt);
    fx.draw();

    // custom cursor follows with a soft lag
    cx += (tx - cx) * Math.min(1, dt * 22);
    cy += (ty - cy) * Math.min(1, dt * 22);
    cursor.style.transform = `translate(${cx}px, ${cy}px)`;

    // adaptive resolution: drop pixel ratio if the GPU struggles
    frames++;
    frameAcc += dt;
    if (frameAcc > 2) {
      debug.fps = Math.round(frames / frameAcc);
      if (debug.fps < 45 && r.maxDpr > 1) {
        if (++slowWindows >= 2) {
          r.maxDpr = Math.max(1, r.maxDpr - 0.5);
          resize();
          slowWindows = 0;
        }
      } else slowWindows = 0;
      frames = 0;
      frameAcc = 0;
    }
    if (!document.hidden) requestAnimationFrame(frame);
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      last = performance.now();
      requestAnimationFrame(frame);
    }
  });
  requestAnimationFrame(frame);
}
