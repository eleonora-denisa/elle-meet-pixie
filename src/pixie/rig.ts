/**
 * Pixie's rig, measured on the original 1254×1254 artwork (image pixels, y down).
 * Eye sockets come from tools/extract_eye_masks.py; everything else was measured
 * on a gridded render of branding/pixie.png.
 */
export type Vec2 = [number, number];

export const IMG = 1254;

export interface EyeRig {
  /** ellipse approximating the socket (bbox of the extracted mask) */
  center: Vec2;
  radius: Vec2;
  /** iris ellipse as painted in the original */
  iris: Vec2;
  irisR: Vec2;
  /** how far the iris centre may travel from the socket centre */
  range: Vec2;
}

export const EYES: [EyeRig, EyeRig] = [
  { center: [548.5, 681], radius: [140.5, 109], iris: [602, 690], irisR: [83, 105], range: [62, 30] },
  { center: [888.5, 745.5], radius: [96.5, 100.5], iris: [865, 738], irisR: [75, 92], range: [44, 30] },
];

export const RIG = {
  face: [696, 760] as Vec2,
  /** rotation pivot for head tilt (neck, behind the paws) */
  neck: [690, 1080] as Vec2,
  /** contact line with the floor, used for squash and the reflection */
  floorY: 1145,
  ears: [
    { pivot: [430, 410] as Vec2, center: [360, 250] as Vec2, radius: 215 },
    { pivot: [905, 470] as Vec2, center: [1000, 320] as Vec2, radius: 200 },
  ],
  paws: [
    { center: [502, 1003] as Vec2, radius: 205 },
    { center: [866, 1003] as Vec2, radius: 205 },
  ],
  /** chrome star on the forehead — the secret button */
  star: { center: [533, 445] as Vec2, radius: 78 },
  /** neon stars on the headphone ear-cups */
  cups: [[198, 661] as Vec2, [1106, 771] as Vec2],
  cheeks: [[505, 830] as Vec2, [925, 870] as Vec2],
};

/** Rough silhouette tests in image space. */
export function inBody(p: Vec2): boolean {
  const dx = (p[0] - 680) / 470;
  const dy = (p[1] - 690) / 470;
  return dx * dx + dy * dy < 1 && p[1] < 1160;
}

/** Top of the head — the petting zone (above the eyes, between the ears). */
export function inHead(p: Vec2): boolean {
  return inBody(p) && p[1] < 600 && p[1] > 140;
}

export function inPawZone(p: Vec2): boolean {
  return p[1] > 860 && p[1] < 1180 && p[0] > 300 && p[0] < 1080;
}

export function onStar(p: Vec2): boolean {
  return Math.hypot(p[0] - RIG.star.center[0], p[1] - RIG.star.center[1]) < RIG.star.radius;
}

export function onEye(p: Vec2): number {
  for (let i = 0; i < 2; i++) {
    const e = EYES[i];
    const dx = (p[0] - e.center[0]) / e.radius[0];
    const dy = (p[1] - e.center[1]) / e.radius[1];
    if (dx * dx + dy * dy < 0.85) return i;
  }
  return -1;
}
