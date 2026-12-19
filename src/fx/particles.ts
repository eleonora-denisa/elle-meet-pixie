import { rand } from '../util/math';

type Kind = 'dust' | 'heart' | 'spark' | 'z' | 'trail';

interface P {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  vr: number;
  depth: number;
  seed: number;
}

const PINK = '#FF1493';

function sprite(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  return c;
}

function heartPath(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  g.beginPath();
  g.moveTo(cx, cy + s * 0.35);
  g.bezierCurveTo(cx - s * 0.95, cy - s * 0.25, cx - s * 0.45, cy - s * 0.95, cx, cy - s * 0.42);
  g.bezierCurveTo(cx + s * 0.45, cy - s * 0.95, cx + s * 0.95, cy - s * 0.25, cx, cy + s * 0.35);
  g.closePath();
}

/** four-point star — the same sparkle as in Pixie's eyes */
function starPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, k = 0.18) {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * k;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
}

export class Particles {
  private g: CanvasRenderingContext2D;
  private ps: P[] = [];
  private w = 0;
  private h = 0;
  private dpr = 1;
  private heart: HTMLCanvasElement;
  private star: HTMLCanvasElement;
  private dot: HTMLCanvasElement;
  pointer = { x: -9999, y: -9999, vx: 0, vy: 0 };
  reducedMotion = false;
  rave = 0;
  beat = 0;
  dizzyAt: { x: number; y: number; r: number } | null = null;
  private time = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
    this.heart = sprite(96, (g, s) => {
      const grad = g.createLinearGradient(0, s * 0.15, s, s * 0.85);
      grad.addColorStop(0, '#FFC2E2');
      grad.addColorStop(0.45, '#FF85C8');
      grad.addColorStop(1, PINK);
      g.shadowColor = PINK;
      g.shadowBlur = s * 0.14;
      heartPath(g, s / 2, s * 0.56, s * 0.38);
      g.fillStyle = grad;
      g.fill();
      g.shadowBlur = 0;
      g.globalAlpha = 0.85;
      g.fillStyle = '#FFF5FC';
      g.beginPath();
      g.ellipse(s * 0.38, s * 0.38, s * 0.07, s * 0.04, -0.6, 0, Math.PI * 2);
      g.fill();
    });
    this.star = sprite(64, (g, s) => {
      g.shadowColor = '#FF85C8';
      g.shadowBlur = s * 0.2;
      starPath(g, s / 2, s / 2, s * 0.34);
      g.fillStyle = '#FFF5FC';
      g.fill();
    });
    this.dot = sprite(32, (g, s) => {
      const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      r.addColorStop(0, 'rgba(255,194,226,1)');
      r.addColorStop(0.35, 'rgba(255,133,200,0.45)');
      r.addColorStop(1, 'rgba(255,20,147,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, s, s);
    });
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    const target = Math.round(Math.min(90, (w * h) / 16000) * (this.reducedMotion ? 0.5 : 1));
    this.ps = this.ps.filter((p) => p.kind !== 'dust');
    for (let i = 0; i < target; i++) this.ps.push(this.makeDust(true));
  }

  private makeDust(anywhere: boolean): P {
    const depth = Math.random();
    return {
      kind: 'dust',
      x: rand(0, this.w),
      y: anywhere ? rand(0, this.h) : this.h + 10,
      vx: rand(-4, 4),
      vy: -rand(4, 14) * (0.4 + depth),
      life: 0,
      max: rand(12, 30),
      size: 2 + depth * 5,
      rot: 0,
      vr: 0,
      depth,
      seed: Math.random() * 100,
    };
  }

  hearts(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      this.ps.push({
        kind: 'heart', x: x + rand(-14, 14), y: y + rand(-8, 8), vx: rand(-60, 60), vy: rand(-170, -90),
        life: 0, max: rand(1.3, 2.1), size: rand(18, 34), rot: rand(-0.4, 0.4), vr: rand(-1, 1), depth: 1, seed: Math.random() * 10,
      });
    }
  }

  sparkles(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(80, 260);
      this.ps.push({
        kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rand(0.5, 1.1),
        size: rand(10, 24), rot: rand(0, 1), vr: rand(-3, 3), depth: 1, seed: 0,
      });
    }
  }

  zzz(x: number, y: number) {
    this.ps.push({ kind: 'z', x, y, vx: 18, vy: -34, life: 0, max: 3.2, size: rand(18, 26), rot: -0.2, vr: 0.1, depth: 1, seed: Math.random() * 10 });
  }

  trail(x: number, y: number) {
    if (this.reducedMotion) return;
    this.ps.push({ kind: 'trail', x: x + rand(-6, 6), y: y + rand(-6, 6), vx: rand(-12, 12), vy: rand(-30, 4), life: 0, max: rand(0.45, 0.8), size: rand(6, 12), rot: rand(0, 1), vr: rand(-4, 4), depth: 1, seed: 0 });
  }

  update(dt: number) {
    this.time += dt;
    const { x: mx, y: my } = this.pointer;
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i];
      p.life += dt;
      if (p.kind === 'dust') {
        // dust drifts up and gently parts around the cursor
        const dx = p.x - mx;
        const dy = p.y - my;
        const d2 = dx * dx + dy * dy;
        if (d2 < 140 * 140 && d2 > 1) {
          const f = (1 - Math.sqrt(d2) / 140) * 260 * (0.3 + p.depth);
          p.vx += (dx / Math.sqrt(d2)) * f * dt;
          p.vy += (dy / Math.sqrt(d2)) * f * dt;
        }
        p.vx *= 1 - dt * 0.8;
        p.vy = p.vy * (1 - dt * 0.8) - (4 + p.depth * 8) * dt * 0.8;
        p.x += (p.vx + Math.sin(this.time * 0.6 + p.seed) * 6) * dt * (this.reducedMotion ? 0.3 : 1);
        p.y += p.vy * dt * (this.reducedMotion ? 0.3 : 1);
        if (p.y < -20 || p.x < -20 || p.x > this.w + 20) Object.assign(p, this.makeDust(false));
        continue;
      }
      if (p.life > p.max) {
        this.ps.splice(i, 1);
        continue;
      }
      if (p.kind === 'heart') {
        p.vx *= 1 - dt * 1.5;
        p.vy *= 1 - dt * 0.6;
        p.x += (p.vx + Math.sin(p.life * 5 + p.seed) * 30) * dt;
        p.y += p.vy * dt;
      } else if (p.kind === 'spark' || p.kind === 'trail') {
        p.vx *= 1 - dt * 3.2;
        p.vy *= 1 - dt * 3.2;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else {
        p.x += (p.vx + Math.sin(p.life * 2 + p.seed) * 12) * dt;
        p.y += p.vy * dt;
      }
      p.rot += p.vr * dt;
    }
  }

  draw() {
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    if (this.rave > 0) this.drawLasers();
    g.globalCompositeOperation = 'lighter';
    for (const p of this.ps) {
      const t = p.life / p.max;
      if (p.kind === 'dust') {
        const tw = 0.55 + 0.45 * Math.sin(this.time * (1 + p.depth) + p.seed * 3);
        g.globalAlpha = (0.12 + p.depth * 0.4) * tw * (1 + this.beat * 0.8);
        const s = p.size * (1 + this.beat * 0.4);
        g.drawImage(this.dot, p.x - s, p.y - s, s * 2, s * 2);
      } else if (p.kind === 'heart') {
        g.globalCompositeOperation = 'source-over';
        const pop = Math.min(1, p.life / 0.15);
        g.globalAlpha = (1 - t) ** 1.3;
        const s = p.size * (0.5 + 0.5 * pop) * (1 + Math.sin(p.life * 10) * 0.05);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.drawImage(this.heart, -s, -s, s * 2, s * 2);
        g.restore();
        g.globalCompositeOperation = 'lighter';
      } else if (p.kind === 'spark' || p.kind === 'trail') {
        g.globalAlpha = (1 - t) * (p.kind === 'trail' ? 0.7 : 1);
        const s = p.size * (1 - t * 0.5);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.drawImage(this.star, -s, -s, s * 2, s * 2);
        g.restore();
      } else if (p.kind === 'z') {
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = Math.sin(Math.min(1, t) * Math.PI) * 0.9;
        g.fillStyle = '#FFC2E2';
        g.font = `italic ${p.size * (0.8 + t * 0.6)}px "Instrument Serif", serif`;
        g.fillText('z', p.x, p.y);
        g.globalCompositeOperation = 'lighter';
      }
    }
    if (this.dizzyAt) this.drawDizzy();
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  private drawDizzy() {
    const g = this.g;
    const { x, y, r } = this.dizzyAt!;
    for (let i = 0; i < 5; i++) {
      const a = this.time * 3.2 + (i * Math.PI * 2) / 5;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r * 0.28;
      const front = Math.sin(a) > 0;
      g.globalAlpha = front ? 1 : 0.45;
      const s = front ? 16 : 11;
      g.drawImage(this.star, px - s, py - s, s * 2, s * 2);
    }
  }

  private drawLasers() {
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const colors = ['255,20,147', '200,90,255', '255,133,200', '120,220,255'];
    const n = this.reducedMotion ? 2 : 6;
    for (let i = 0; i < n; i++) {
      const fromLeft = i % 2 === 0;
      const ox = fromLeft ? -20 : this.w + 20;
      const oy = this.h * (0.08 + (i % 3) * 0.06);
      const speed = this.reducedMotion ? 0.05 : 0.6 + i * 0.13;
      const a = (fromLeft ? 0.35 : Math.PI - 0.35) + Math.sin(this.time * speed + i) * 0.45 * (fromLeft ? 1 : -1);
      const len = Math.hypot(this.w, this.h);
      const c = colors[i % colors.length];
      const alpha = this.rave * (0.1 + this.beat * 0.22);
      const grad = g.createLinearGradient(ox, oy, ox + Math.cos(a) * len, oy + Math.sin(a) * len);
      grad.addColorStop(0, `rgba(${c},${alpha * 2})`);
      grad.addColorStop(1, `rgba(${c},0)`);
      g.strokeStyle = grad;
      g.lineWidth = 2 + this.beat * 3;
      g.beginPath();
      g.moveTo(ox, oy);
      g.lineTo(ox + Math.cos(a) * len, oy + Math.sin(a) * len);
      g.stroke();
    }
    g.restore();
  }
}
