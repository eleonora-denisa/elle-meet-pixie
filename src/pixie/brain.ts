import { EYES, RIG, inBody, inHead, inPawZone, onEye, onStar, type Vec2 } from './rig';
import type { PoseUniforms } from './renderer';
import { Spring } from '../util/spring';
import { clamp, damp, rand } from '../util/math';

export type Mood =
  | 'waking up'
  | 'curious'
  | 'pleased'
  | 'purring'
  | 'surprised'
  | 'playful'
  | 'hunting'
  | 'annoyed'
  | 'dizzy'
  | 'sleepy'
  | 'asleep'
  | 'dj mode';

export type HintId = 'move' | 'pet' | 'click' | 'secret';

export type PixieEvent =
  | { type: 'hearts'; at: Vec2; count: number }
  | { type: 'sparkles'; at: Vec2; count: number }
  | { type: 'zzz'; at: Vec2 }
  | { type: 'dizzy'; on: boolean }
  | { type: 'say'; text: string }
  | { type: 'sound'; name: 'boop' | 'pat' | 'hey' | 'chirp' | 'yawn' }
  | { type: 'purr'; level: number }
  | { type: 'secret'; on: boolean }
  | { type: 'hint'; id: HintId }
  | { type: 'mood'; mood: Mood };

const BPM = 124;

export class PixieBrain {
  emit: (e: PixieEvent) => void = () => {};
  reducedMotion = false;

  /** pointer in artwork space */
  pointer: Vec2 = [RIG.face[0], RIG.face[1] - 120];
  pointerActive = false;
  pointerDown = false;
  private lastInput = 0;
  private downAt = 0;
  private moved = 0;
  private travel = 0;
  private strokeDir = 0;
  private reversals: number[] = [];

  // gaze & head
  private gx = new Spring(RIG.face[0], 320, 30);
  private gy = new Spring(RIG.face[1], 320, 30);
  private hx = new Spring(0, 42, 10);
  private hy = new Spring(0, 42, 10);
  private tilt = new Spring(0, 38, 8);
  private idleTarget: Vec2 = [RIG.face[0], RIG.face[1]];
  private nextSaccade = 0;
  private micro: Vec2 = [0, 0];
  private nextMicro = 0;

  // face
  private lidT = new Spring(1, 260, 26);
  private lidB = new Spring(1, 260, 26);
  private happy = 0;
  private blush = 0;
  private dilate = new Spring(1, 120, 9);
  private blinkStart = -1;
  private nextBlink = 2.5;
  private doubleBlink = false;
  private pokedEye = -1;
  private pokeUntil = 0;

  // body
  private ears = [new Spring(0, 210, 9), new Spring(0, 210, 9)];
  private nextTwitch = 3;
  private squashY = new Spring(1, 280, 12);
  private paws = [
    [new Spring(0, 150, 13), new Spring(0, 150, 13)],
    [new Spring(0, 150, 13), new Spring(0, 150, 13)],
  ];
  private swipeUntil = [0, 0];
  private nextSwipe = 0;
  private lastCatch = 0;

  // feelings
  affection = 0;
  private purrLevel = 0;
  private clicks: number[] = [];
  private annoyedUntil = 0;
  private dizzyUntil = 0;
  private surprisedUntil = 0;
  private huntUntil = 0;
  private raveStart = -1;
  private raveUntil = 0;
  private lastBeat = -1;
  private nextHeart = 0;
  private nextZ = 0;
  private wasAsleep = false;
  mood: Mood = 'waking up';
  awake = false;
  private wakeAt = 0;
  private time = 0;
  private petVel: Vec2 = [0, 0];
  private petAmt = 0;
  private hints = new Set<HintId>();

  wake(t: number) {
    this.awake = true;
    this.wakeAt = t;
    this.lastInput = t;
    this.lidT.target = 0;
    this.lidB.target = 0;
    this.ears[0].impulse(-3);
    this.ears[1].impulse(3);
    this.dilate.impulse(1.5);
  }

  private hint(id: HintId) {
    if (this.hints.has(id)) return;
    this.hints.add(id);
    this.emit({ type: 'hint', id });
  }

  private wakeUp() {
    if (!this.wasAsleep) return;
    this.wasAsleep = false;
    this.surprisedUntil = this.time + 1.3;
    this.dilate.impulse(4);
    this.squashY.impulse(-0.9);
    this.ears[0].impulse(-5);
    this.ears[1].impulse(5);
    this.emit({ type: 'say', text: "oh! you're back ♡" });
    this.emit({ type: 'sound', name: 'chirp' });
  }

  // ───────────────────────────── input ─────────────────────────────

  pointerMove(p: Vec2, pressed: boolean) {
    const dx = p[0] - this.pointer[0];
    const dy = p[1] - this.pointer[1];
    const dist = Math.hypot(dx, dy);
    this.pointer = p;
    this.pointerDown = pressed;
    if (!this.pointerActive) {
      this.pointerActive = true;
      return;
    }
    this.lastInput = this.time;
    this.wakeUp();
    this.travel += dist;
    if (this.travel > 900) this.hint('move');
    if (pressed) this.moved += dist;

    // petting: stroke the top of the head (hover counts, pressing counts more)
    // hovering only counts as petting when it is a back-and-forth stroke
    const dir = Math.sign(dx);
    if (dir !== 0 && Math.abs(dx) > 2 && dir !== this.strokeDir) {
      if (this.strokeDir !== 0) this.reversals.push(this.time);
      this.strokeDir = dir;
    }
    this.reversals = this.reversals.filter((r) => this.time - r < 1.2);
    const stroking = pressed || this.reversals.length >= 2;
    if (this.awake && dist > 0.5 && stroking && (inHead(p) || (pressed && inBody(p)))) {
      const gain = pressed ? 0.0024 : 0.0016;
      this.affection = Math.min(2.2, this.affection + dist * gain);
      this.petAmt = Math.min(1, this.petAmt + dist * 0.01);
      this.petVel = [clamp(dx * 0.9, -22, 22), clamp(dy * 0.9, -22, 22)];
      if (this.affection > 0.35 && this.time > this.nextHeart) {
        this.nextHeart = this.time + rand(0.12, 0.3);
        this.emit({ type: 'hearts', at: [p[0], p[1] - 20], count: 1 });
      }
    }

    // a cursor moving near the paws is prey
    if (this.awake && inPawZone(p) && dist > 1.5) {
      if (this.huntUntil < this.time) this.nextSwipe = this.time + rand(0.5, 0.9);
      this.huntUntil = this.time + 1.4;
    }
  }

  pointerLeave() {
    this.pointerActive = false;
  }

  pointerDownAt(p: Vec2) {
    this.pointerDown = true;
    this.downAt = this.time;
    this.moved = 0;
    this.pointerMove(p, true);
  }

  pointerUp(p: Vec2) {
    this.pointerDown = false;
    const tap = this.moved < 14 && this.time - this.downAt < 0.45;
    if (tap) this.tap(p);
    this.moved = 0;
  }

  /** a click or tap at an artwork position */
  tap(p: Vec2) {
    this.lastInput = this.time;
    if (this.wasAsleep) {
      this.wakeUp();
      return;
    }
    if (!this.awake) return;
    if (onStar(p)) {
      this.startRave();
      return;
    }
    if (!inBody(p)) {
      // she looks at where something happened and twitches the nearer ear
      this.idleTarget = p;
      this.ears[p[0] < RIG.face[0] ? 0 : 1].impulse(p[0] < RIG.face[0] ? -4 : 4);
      return;
    }

    this.clicks = this.clicks.filter((c) => this.time - c < 2.2);
    this.clicks.push(this.time);
    const n = this.clicks.length;
    if (n >= 3) this.hint('click');

    const eye = onEye(p);
    if (eye >= 0) {
      this.pokedEye = eye;
      this.pokeUntil = this.time + 0.6;
      this.ears[0].impulse(-4);
      this.ears[1].impulse(4);
      this.squashY.impulse(-0.6);
      this.emit({ type: 'say', text: 'hey! not the eye' });
      this.emit({ type: 'sound', name: 'hey' });
    } else if (inPawZone(p)) {
      const i = p[0] < RIG.face[0] ? 0 : 1;
      this.paws[i][1].impulse(-900);
      this.paws[i][0].impulse((p[0] - RIG.paws[i].center[0]) * 4);
      this.emit({ type: 'hearts', at: RIG.paws[i].center, count: 3 });
      this.emit({ type: 'say', text: 'high five ✦' });
      this.emit({ type: 'sound', name: 'pat' });
    } else {
      this.squashY.impulse(-1.4);
      this.dilate.impulse(3);
      this.ears[0].impulse(-2.5);
      this.ears[1].impulse(2.5);
      this.emit({ type: 'sparkles', at: p, count: 7 });
      this.emit({ type: 'hearts', at: p, count: 2 });
      this.emit({ type: 'sound', name: 'boop' });
      if (n === 1) this.emit({ type: 'say', text: 'boop!' });
    }

    if (n >= 11) {
      if (this.dizzyUntil < this.time) {
        this.emit({ type: 'say', text: 'too many boops @_@' });
        this.emit({ type: 'dizzy', on: true });
      }
      this.dizzyUntil = this.time + 3.2;
      this.clicks = [];
    } else if (n >= 7) {
      if (this.annoyedUntil < this.time) this.emit({ type: 'say', text: 'hmph.' });
      this.annoyedUntil = this.time + 2.6;
    } else if (n >= 4) {
      this.swipeAt(p);
      if (n === 4) this.emit({ type: 'say', text: "i'll get you!" });
    }
  }

  pet(amount: number) {
    this.lastInput = this.time;
    this.wakeUp();
    this.affection = Math.min(2.2, this.affection + amount);
    this.emit({ type: 'hearts', at: [RIG.face[0], 330], count: 3 });
  }

  look(dx: number, dy: number) {
    this.lastInput = this.time;
    this.wakeUp();
    this.pointerActive = false;
    this.idleTarget = [
      clamp(this.idleTarget[0] + dx, RIG.face[0] - 700, RIG.face[0] + 700),
      clamp(this.idleTarget[1] + dy, 100, 1300),
    ];
    this.nextSaccade = this.time + 6;
  }

  private swipeAt(p: Vec2) {
    const i = p[0] < RIG.face[0] ? 0 : 1;
    this.swipeUntil[i] = this.time + 0.2;
    const c = RIG.paws[i].center;
    this.paws[i][0].target = clamp((p[0] - c[0]) * 0.35, -70, 70);
    this.paws[i][1].target = clamp((p[1] - c[1]) * 0.35 - 70, -110, 0);
    this.emit({ type: 'sound', name: 'pat' });
    if (Math.hypot(p[0] - c[0], p[1] - c[1]) < 150 && this.time - this.lastCatch > 2.5) {
      this.lastCatch = this.time;
      this.emit({ type: 'say', text: 'got you ♡' });
      this.emit({ type: 'hearts', at: c, count: 4 });
    }
  }

  startRave() {
    if (this.raveUntil > this.time) return;
    this.raveStart = this.time;
    this.raveUntil = this.time + 15;
    this.lastBeat = -1;
    this.wasAsleep = false;
    this.emit({ type: 'secret', on: true });
    this.emit({ type: 'say', text: 'secret unlocked: dj pixie ♫' });
    this.emit({ type: 'sparkles', at: RIG.star.center, count: 18 });
    this.hint('secret');
  }

  // ───────────────────────────── update ─────────────────────────────

  update(dt: number, t: number): PoseUniforms {
    this.time = t;
    const rm = this.reducedMotion;
    const raving = this.raveUntil > t;
    if (this.raveStart >= 0 && !raving) {
      this.raveStart = -1;
      this.emit({ type: 'secret', on: false });
      this.lastInput = t;
    }
    if (this.dizzyUntil > 0 && this.dizzyUntil < t) {
      this.dizzyUntil = 0;
      this.emit({ type: 'dizzy', on: false });
    }

    // ── mood ──
    const idle = t - this.lastInput;
    const dizzy = this.dizzyUntil > t;
    const annoyed = this.annoyedUntil > t;
    const surprised = this.surprisedUntil > t;
    const hunting = this.huntUntil > t && this.pointerActive;
    this.affection = Math.max(0, this.affection - dt * (this.affection > 1.2 ? 0.22 : 0.14));
    let mood: Mood;
    if (!this.awake) mood = 'waking up';
    else if (raving) mood = 'dj mode';
    else if (dizzy) mood = 'dizzy';
    else if (annoyed) mood = 'annoyed';
    else if (surprised) mood = 'surprised';
    else if (this.affection > 0.8) mood = 'purring';
    else if (this.affection > 0.3) mood = 'pleased';
    else if (hunting) mood = 'hunting';
    else if (this.clicks.length >= 4 && t - this.clicks[this.clicks.length - 1] < 2) mood = 'playful';
    else if (idle > 30) mood = 'asleep';
    else if (idle > 22) mood = 'sleepy';
    else mood = 'curious';
    if (mood !== this.mood) {
      if (mood === 'purring') this.hint('pet');
      if (mood === 'asleep') {
        this.wasAsleep = true;
        this.emit({ type: 'sound', name: 'yawn' });
      }
      this.mood = mood;
      this.emit({ type: 'mood', mood });
    }

    // ── gaze target ──
    let target: Vec2;
    if (this.pointerActive && idle < 6) {
      target = this.pointer;
    } else {
      if (t > this.nextSaccade) {
        this.nextSaccade = t + rand(1.1, 3.2);
        this.idleTarget = [RIG.face[0] + rand(-650, 650), RIG.face[1] + rand(-380, 320)];
      }
      target = this.idleTarget;
    }
    if (t > this.nextMicro) {
      this.nextMicro = t + rand(0.35, 1.1);
      this.micro = [rand(-9, 9), rand(-6, 6)];
    }
    let tx = target[0] + this.micro[0];
    let ty = target[1] + this.micro[1];
    if (dizzy) {
      tx = RIG.face[0] + Math.cos(t * 9) * 500;
      ty = RIG.face[1] + Math.sin(t * 9) * 360;
    }
    this.gx.target = tx;
    this.gy.target = ty;
    this.gx.step(dt);
    this.gy.step(dt);
    const gaze: Vec2 = [this.gx.value, this.gy.value];

    const iris: [number, number, number, number] = [0, 0, 0, 0];
    EYES.forEach((e, i) => {
      const dx = gaze[0] - e.center[0];
      const dy = gaze[1] - e.center[1];
      const len = Math.hypot(dx, dy) + 240;
      let ox = e.center[0] + (dx / len) * e.range[0] * 1.9;
      let oy = e.center[1] + (dy / len) * e.range[1] * 1.9;
      ox = clamp(ox, e.center[0] - e.range[0], e.center[0] + e.range[0]);
      oy = clamp(oy, e.center[1] - e.range[1], e.center[1] + e.range[1]);
      iris[i * 2] = ox - e.iris[0];
      iris[i * 2 + 1] = oy - e.iris[1];
    });

    // ── head ──
    const fx = gaze[0] - RIG.face[0];
    const fy = gaze[1] - RIG.face[1];
    const fl = Math.hypot(fx, fy) + 520;
    const headAmt = rm ? 0.5 : 1;
    this.hx.target = (fx / fl) * 26 * headAmt;
    this.hy.target = (fy / fl) * 16 * headAmt;
    let tilt = (fx / fl) * 0.05 * headAmt;
    if (!rm) tilt += Math.sin(t * 0.55) * 0.012 + Math.sin(t * 0.21) * 0.008;
    if (mood === 'pleased' || mood === 'purring') {
      // lean into the hand that pets her
      tilt += clamp((this.pointer[0] - RIG.face[0]) / 900, -1, 1) * 0.06;
    }
    if (mood === 'annoyed') tilt -= clamp((this.pointer[0] - RIG.face[0]) / 900, -1, 1) * 0.05;
    if (mood === 'asleep') {
      tilt += 0.05;
      this.hy.target += 14;
    }
    if (dizzy) tilt += Math.sin(t * 7) * 0.06;

    // ── DJ mode: bob to the beat ──
    let beat = 0;
    let rave = 0;
    if (raving) {
      const since = t - this.raveStart;
      rave = Math.min(1, since / 0.6, (this.raveUntil - t) / 0.8);
      const beats = (since * BPM) / 60;
      const bi = Math.floor(beats);
      const ph = beats - bi;
      beat = Math.exp(-ph * 5) * rave;
      if (bi !== this.lastBeat) {
        this.lastBeat = bi;
        if (!rm) {
          this.squashY.impulse(-0.55);
          this.ears[bi % 2].impulse(bi % 2 ? 3 : -3);
        }
        if (bi % 4 === 0) this.emit({ type: 'sparkles', at: [RIG.face[0] + rand(-400, 400), rand(150, 500)], count: 4 });
      }
      if (!rm) {
        tilt += (bi % 2 ? 1 : -1) * 0.045 * Math.sin(ph * Math.PI) * rave;
        this.hy.target += beat * 10;
      }
    }
    this.tilt.target = tilt;
    this.hx.step(dt);
    this.hy.step(dt);
    this.tilt.step(dt);

    // ── lids ──
    let lt = 0;
    let lb = 0;
    let hap = 0;
    let dil = 1;
    let blush = 0;
    switch (mood) {
      case 'waking up':
        lt = 1;
        lb = 1;
        break;
      case 'pleased':
        lt = 0.42;
        lb = 0.18;
        blush = 0.5;
        break;
      case 'purring':
        lt = 1;
        lb = 1;
        hap = 1;
        blush = 1;
        break;
      case 'surprised':
        dil = 1.28;
        break;
      case 'hunting':
        lt = 0.14;
        dil = 1.32;
        break;
      case 'playful':
        dil = 1.2;
        break;
      case 'annoyed':
        lt = 0.5;
        lb = 0.16;
        dil = 0.86;
        break;
      case 'dizzy':
        lt = 0.22;
        break;
      case 'sleepy':
        lt = 0.62;
        lb = 0.1;
        break;
      case 'asleep':
        lt = 1;
        lb = 1;
        break;
      case 'dj mode': {
        const bar = Math.floor(((t - this.raveStart) * BPM) / 60 / 8) % 2;
        if (bar === 1) {
          lt = 1;
          lb = 1;
          hap = 1;
        }
        dil = 1.15;
        blush = 0.6;
        break;
      }
      default:
        break;
    }
    this.happy = damp(this.happy, hap, 14, dt);
    this.blush = damp(this.blush, blush, 4, dt);
    this.lidT.target = lt;
    this.lidB.target = lb;
    this.lidT.step(dt);
    this.lidB.step(dt);
    this.dilate.target = dil;
    this.dilate.step(dt);

    // blinking: fast close, slower open, sometimes a double blink
    if (this.awake && t > this.nextBlink && lt < 0.9) {
      this.blinkStart = t;
      this.nextBlink = t + (this.doubleBlink ? 0.22 : rand(2.2, 5.8));
      this.doubleBlink = !this.doubleBlink && Math.random() < 0.22;
    }
    let blink = 0;
    if (this.blinkStart >= 0) {
      const b = (t - this.blinkStart) / 0.17;
      if (b >= 1) this.blinkStart = -1;
      else blink = b < 0.38 ? b / 0.38 : 1 - (b - 0.38) / 0.62;
    }
    const lidTop: Vec2 = [Math.max(this.lidT.value, blink), Math.max(this.lidT.value, blink)];
    const lidBot: Vec2 = [Math.max(this.lidB.value, blink), Math.max(this.lidB.value, blink)];
    if (this.pokeUntil > t) {
      lidTop[this.pokedEye] = 1;
      lidBot[this.pokedEye] = 1;
      const other = 1 - this.pokedEye;
      lidTop[other] = Math.max(lidTop[other], 0.45);
    }

    // ── ears: idle twitches, flatten when annoyed, relax when happy ──
    if (this.awake && t > this.nextTwitch && !rm) {
      this.nextTwitch = t + rand(2.5, 7);
      const i = Math.random() < 0.5 ? 0 : 1;
      this.ears[i].impulse((i ? 1 : -1) * rand(2.5, 5));
      if (Math.random() < 0.3) this.ears[1 - i].impulse((i ? -1 : 1) * rand(1.5, 3));
    }
    let earOut = 0;
    if (mood === 'annoyed') earOut = 0.32;
    else if (mood === 'purring' || mood === 'pleased') earOut = 0.1;
    else if (mood === 'asleep' || mood === 'sleepy') earOut = 0.14;
    else if (mood === 'hunting') earOut = -0.06;
    else if (mood === 'dizzy') earOut = 0.2 + Math.sin(t * 6) * 0.08;
    this.ears[0].target = -earOut;
    this.ears[1].target = earOut;
    this.ears.forEach((e) => e.step(dt));

    // ── paws: hunting the cursor ──
    if (hunting && t > this.nextSwipe && !rm) {
      this.nextSwipe = t + rand(0.9, 1.7);
      this.swipeAt(this.pointer);
    }
    for (let i = 0; i < 2; i++) {
      const [px, py] = this.paws[i];
      if (this.swipeUntil[i] < t) {
        const c = RIG.paws[i].center;
        const near = hunting && Math.abs(this.pointer[0] - c[0]) < 260;
        px.target = near ? clamp((this.pointer[0] - c[0]) * 0.1, -22, 22) : 0;
        py.target = near ? -14 : 0;
        if (raving && !rm) py.target = -beat * 18 * (i === this.lastBeat % 2 ? 1 : 0.2);
      }
      px.step(dt);
      py.step(dt);
    }

    // ── breathing & squash ──
    this.squashY.step(dt);
    const breathRate = mood === 'asleep' ? 4.6 : 3.4;
    const breathAmp = rm ? 0.002 : mood === 'asleep' ? 0.014 : 0.0075;
    const breath = Math.sin((t * Math.PI * 2) / breathRate) * breathAmp;
    const sy = this.squashY.value * (1 + breath);
    const sx = 1 + (1 - this.squashY.value) * 0.6 - breath * 0.3;

    // ── zzz, purr ──
    if (mood === 'asleep' && t > this.nextZ) {
      this.nextZ = t + 1.5;
      this.emit({ type: 'zzz', at: [930, 330] });
    }
    const purr = mood === 'purring' ? 1 : mood === 'pleased' ? 0.35 : mood === 'asleep' ? 0.2 : 0;
    if (Math.abs(purr - this.purrLevel) > 0.01) {
      this.purrLevel = purr;
      this.emit({ type: 'purr', level: purr });
    }

    this.petAmt = damp(this.petAmt, 0, 3, dt);
    const awake = this.awake ? 1 : 0;
    const sinceWake = t - this.wakeAt;
    const glow = 0.22 + Math.sin(t * 1.6) * 0.1 + (mood === 'purring' ? 0.35 : 0) + (awake && sinceWake < 1 ? (1 - sinceWake) * 0.8 : 0);

    return {
      turn: [this.hx.value, this.hy.value],
      tilt: this.tilt.value,
      squash: [sx, sy],
      ear: [this.ears[0].value, this.ears[1].value],
      paw: [this.paws[0][0].value, this.paws[0][1].value, this.paws[1][0].value, this.paws[1][1].value],
      pet: [this.pointer[0], this.pointer[1], rm ? 0 : this.petAmt],
      petVel: this.petVel,
      iris,
      dilate: this.dilate.value,
      lidTop,
      lidBot,
      happy: this.happy,
      blush: this.blush,
      glow,
      rave,
      beat,
      reveal: 1,
      exposure: 1,
    };
  }
}
