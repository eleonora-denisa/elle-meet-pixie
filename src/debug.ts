// Dev-only harness: renders fixed poses from URL params for visual QA.
import { PixieRenderer, type PoseUniforms } from './pixie/renderer';

const q = new URLSearchParams(location.search);
const n = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const r = PixieRenderer.create(document.getElementById('c') as HTMLCanvasElement)!;
r.resize();
await r.load('./assets/pixie.webp', './assets/eye-mask.png');
const pose: PoseUniforms = {
  turn: [n('tx', 0), n('ty', 0)], tilt: n('tilt', 0), squash: [1, 1], ear: [n('el', 0), n('er', 0)],
  paw: [n('plx', 0), n('ply', 0), n('prx', 0), n('pry', 0)], pet: [0, 0, 0], petVel: [0, 0],
  iris: [n('ilx', 0), n('ily', 0), n('irx', 0), n('iry', 0)], dilate: n('dil', 1),
  lidTop: [n('lt', 0), n('lt', 0)], lidBot: [n('lb', 0), n('lb', 0)], happy: n('hap', 0), blush: n('blush', 0),
  glow: n('glow', 0.3), rave: n('rave', 0), beat: 0, reveal: n('rev', 1), exposure: 1,
};
r.render(1, pose);
document.title = 'ready';
