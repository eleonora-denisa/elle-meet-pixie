import { EYES, IMG, RIG } from './rig';

const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const v2 = (v: readonly number[]) => `vec2(${f(v[0])}, ${f(v[1])})`;

export const VERT = /* glsl */ `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

/**
 * Everything happens in *image space* (pixels of the original 1254² artwork).
 * For each screen pixel we compute the inverse puppet warp (where in the
 * original artwork this pixel comes from), then re-render the eyes
 * procedurally on top of the warped texture.
 */
export const FRAG = /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D uTex;
uniform sampler2D uMask;
uniform vec2  uRes;
uniform vec2  uOrigin;   // device px of the image's top-left corner
uniform float uScale;    // image px per device px
uniform float uTime;
uniform vec3  uBg;

uniform vec2  uTurn;     // parallax head turn (image px)
uniform float uTilt;     // head tilt (rad)
uniform vec2  uSquash;   // body scale x / y
uniform vec2  uEar;      // ear rotation (rad), left / right
uniform vec4  uPaw;      // paw offsets: xy left, zw right
uniform vec3  uPet;      // xy pet position, z strength
uniform vec2  uPetVel;

uniform vec4  uIris;     // iris offsets from painted position: xy left, zw right
uniform float uDilate;
uniform vec2  uLidTop;   // 0 open → 1 closed (per eye)
uniform vec2  uLidBot;   // 0 → 1 lower lid raised
uniform float uHappy;    // arch of the lower lid (^^)
uniform float uBlush;
uniform float uGlow;     // neon star intensity
uniform float uRave;
uniform float uBeat;
uniform float uReveal;   // intro light reveal 0 → 1
uniform float uExposure;

out vec4 outColor;

const float IMG = ${f(IMG)};
const float FLOOR = ${f(RIG.floorY)};

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float falloff(vec2 d, float r) { return 1.0 - smoothstep(0.0, r, length(d)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec2 earWarp(vec2 p, vec2 pivot, vec2 center, float radius, float ang) {
  float w = falloff(p - center, radius);
  w = w * w * (3.0 - 2.0 * w);
  return pivot + rot(-ang * w) * (p - pivot);
}

/** inverse puppet warp: screen-space image coord → source coord in the artwork */
vec2 warp(vec2 q) {
  vec2 p = q;
  vec2 base = vec2(690.0, FLOOR);
  p = base + (p - base) / uSquash;
  vec2 neck = ${v2(RIG.neck)};
  p = neck + rot(-uTilt) * (p - neck);
  float dome = 1.0 - smoothstep(0.0, 1.0, length((p - vec2(690.0, 640.0)) / vec2(600.0, 560.0)));
  p -= uTurn * dome;
  p = earWarp(p, ${v2(RIG.ears[0].pivot)}, ${v2(RIG.ears[0].center)}, ${f(RIG.ears[0].radius)}, uEar.x);
  p = earWarp(p, ${v2(RIG.ears[1].pivot)}, ${v2(RIG.ears[1].center)}, ${f(RIG.ears[1].radius)}, uEar.y);
  float wl = falloff(p - ${v2(RIG.paws[0].center)}, ${f(RIG.paws[0].radius)});
  float wr = falloff(p - ${v2(RIG.paws[1].center)}, ${f(RIG.paws[1].radius)});
  p -= uPaw.xy * smoothstep(0.0, 1.0, wl);
  p -= uPaw.zw * smoothstep(0.0, 1.0, wr);
  p -= uPetVel * uPet.z * falloff(p - uPet.xy, 110.0);
  return p;
}

// Explicit LOD everywhere: implicit derivatives are undefined inside divergent
// branches and produced stray mip-level seams on some GPUs (seen on Metal).
float gLod = 0.0;
vec3 tex(vec2 p, float bias) {
  vec2 uv = p / IMG;
  float inside = step(0.0, uv.x) * step(0.0, uv.y) * step(uv.x, 1.0) * step(uv.y, 1.0);
  return textureLod(uTex, uv, max(0.0, gLod + bias)).rgb * inside;
}

vec3 eye(vec3 col, vec2 p, float m, float md, float shade, vec2 c, vec2 r, vec2 irisO, vec2 irisR,
         vec2 off, float lidT, float lidB, vec2 furOff) {
  vec2 e = (p - c) / r;
  float topShade = smoothstep(0.35, -1.0, e.y);
  // sclera: soft porcelain pink, darker under the upper lid and at the rim
  vec3 lit = vec3(0.88, 0.66, 0.77);
  vec3 dark = vec3(0.36, 0.13, 0.22);
  float s = clamp(shade * 1.15, 0.0, 1.0) * (1.0 - 0.62 * topShade);
  vec3 sc = mix(dark, lit, s);
  // glossy rim highlight on the lower outer edge of the eyeball
  sc += vec3(0.35, 0.22, 0.3) * smoothstep(0.55, 0.95, length(e)) * smoothstep(0.0, 0.6, e.y) * 0.5;

  vec2 ic = irisO + off;
  vec2 d = p - ic;
  float k = length(d / (irisR * uDilate));
  vec3 iris = textureLod(uTex, (irisO + d / uDilate) / IMG, max(0.0, gLod - log2(uDilate))).rgb;
  // pupil deepens slightly when dilated
  iris *= mix(1.0, 0.75, smoothstep(1.0, 1.25, uDilate) * smoothstep(0.75, 0.2, k));
  sc *= 1.0 - 0.5 * smoothstep(1.35, 1.0, k);
  vec3 ec = mix(sc, iris, smoothstep(1.0, 0.965, k));
  ec *= 1.0 - 0.28 * topShade * smoothstep(0.3, 0.9, shade);
  // a fixed specular glint that does not move with the iris: sells the glass dome
  vec2 g = (p - (c + r * vec2(-0.38, -0.42))) / (r * vec2(0.16, 0.11));
  ec += vec3(1.0, 0.9, 0.97) * 0.35 * exp(-dot(g, g) * 2.0);

  // eyelids made from Pixie's own fur. Both lids travel to one lash line that
  // curves down (‿, blink / sleep) or arches up (∩, happy ^^).
  float t = clamp(e.x, -1.0, 1.0);
  float arc = sqrt(max(1.0 - t * t, 0.0));
  float line = c.y + r.y * (0.18 + 0.5 * arc * (1.0 - 2.0 * uHappy));
  float yU = mix(c.y - r.y * 1.3, line, lidT);
  float yL = mix(c.y + r.y * 1.3, line, lidB);

  ec *= 1.0 - 0.55 * smoothstep(22.0, 0.0, p.y - yU) * step(yU, p.y) * smoothstep(0.0, 0.08, lidT);
  float lid = 0.0;
  vec3 lidCol = vec3(0.0);
  // the lid is a patch of clean forehead fur, translated (never stretched or mirrored)
  vec3 fur = tex(p + furOff, 0.6);
  if (p.y < yU) {
    lidCol = fur * mix(0.7, 1.0, smoothstep(0.0, 34.0, yU - p.y));
    lid = 1.0;
  } else if (p.y > yL) {
    lidCol = fur * mix(0.76, 0.96, smoothstep(0.0, 26.0, p.y - yL));
    lid = 1.0;
  }
  // lash line where the lids meet (thick in the middle, tapering at the corners)
  float closed = smoothstep(0.75, 1.0, min(lidT, lidB));
  float thick = 1.5 + 4.5 * arc;
  float lash = smoothstep(thick, thick * 0.4, abs(p.y - line)) * closed * smoothstep(1.08, 0.9, abs(e.x));
  float upperLash = smoothstep(7.0, 0.0, yU - p.y) * step(p.y, yU) * (1.0 - closed);
  lidCol = mix(lidCol, lidCol * vec3(0.3, 0.1, 0.18), max(upperLash * 0.85, 0.0));
  ec = mix(ec, lidCol, lid);
  // fully closed: lids also cover the painted rim just outside the socket
  float cover = max(m, smoothstep(0.03, 0.5, md) * closed * lid);
  vec3 res = mix(col, ec, cover);
  res = mix(res, res * vec3(0.25, 0.08, 0.15), lash * max(m, md));
  return res;
}

vec3 pixie(vec2 q, float bias, bool withEyes) {
  vec2 p = warp(q);
  vec3 col = tex(p, bias);
  if (withEyes) {
    vec4 m = textureLod(uMask, p / IMG, 0.0);
    bool nearL = m.a > 0.002 && p.x < 740.0;
    bool nearR = m.a > 0.002 && p.x >= 740.0;
    if (nearL) {
      col = eye(col, p, m.r, m.a, m.b, ${v2(EYES[0].center)}, ${v2(EYES[0].radius)}, ${v2(EYES[0].iris)},
                ${v2(EYES[0].irisR)}, uIris.xy, uLidTop.x, uLidBot.x, vec2(232.0, -232.0));
    }
    if (nearR) {
      col = eye(col, p, m.g, m.a, m.b, ${v2(EYES[1].center)}, ${v2(EYES[1].radius)}, ${v2(EYES[1].iris)},
                ${v2(EYES[1].irisR)}, uIris.zw, uLidTop.y, uLidBot.y, vec2(-92.0, -298.0));
    }
    // blush
    vec2 b0 = (p - ${v2(RIG.cheeks[0])}) / vec2(80.0, 48.0);
    vec2 b1 = (p - ${v2(RIG.cheeks[1])}) / vec2(70.0, 44.0);
    col += vec3(1.0, 0.18, 0.5) * uBlush * 0.32 * (exp(-dot(b0, b0) * 1.6) + exp(-dot(b1, b1) * 1.6));
  }
  // neon stars on the ear-cups breathe with uGlow, pulse with the beat in DJ mode
  float lum = max(col.r, max(col.g, col.b));
  float neon = smoothstep(0.55, 0.95, lum);
  float cupW = falloff(p - ${v2(RIG.cups[0])}, 95.0) + falloff(p - ${v2(RIG.cups[1])}, 95.0);
  float starW = falloff(p - ${v2(RIG.star.center)}, 80.0);
  col += col * neon * (cupW * (uGlow + uBeat * 1.4) + starW * uGlow * 0.6);
  // rim light on the fur silhouette during DJ mode (only where the blurred
  // artwork is dark, i.e. the outer fur edge — never on the face or eyes)
  if (uRave > 0.0) {
    float blurLum = dot(tex(p, 5.0), vec3(0.4, 0.4, 0.2));
    float edge = smoothstep(0.03, 0.14, lum) * smoothstep(0.3, 0.1, blurLum);
    float w = 0.5 + 0.5 * sin(uTime * 1.6 + p.y / 160.0 + p.x / 300.0);
    vec3 rim = mix(vec3(1.0, 0.08, 0.58), mix(vec3(0.62, 0.3, 1.0), vec3(0.35, 0.85, 1.0), w), w);
    col += rim * edge * uRave * (0.8 + uBeat * 0.8);
  }
  return col;
}

void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = (fc - uOrigin) * uScale;
  gLod = log2(max(uScale, 1e-4));

  vec3 col;
  if (q.y <= FLOOR + 2.0) {
    col = pixie(q, 0.0, true);
  } else {
    // glossy black floor: blurred mirror image that fades with distance
    float dy = q.y - FLOOR;
    vec2 mq = vec2(q.x + sin(q.y * 0.045 + uTime * 0.8) * 1.5, FLOOR - dy);
    col = pixie(mq, 1.5 + dy / 90.0, false) * 0.3 * (1.0 - smoothstep(0.0, 300.0, dy));
  }

  // cinematic reveal from Pixie's eyes outwards
  float rd = length((q - vec2(700.0, 720.0)) / vec2(1.0, 0.92)) / 820.0;
  float edge = uReveal * 1.35;
  float vis = smoothstep(edge, edge - 0.3, rd);
  col *= vis * uExposure;
  col += vec3(1.0, 0.08, 0.58) * vis * (1.0 - vis) * 0.9 * step(uReveal, 0.999);

  // stage: deep black, soft pink key light behind Pixie, floor horizon glow
  vec2 sp = (fc - uOrigin) * uScale;
  float halo = exp(-dot((sp - vec2(690.0, 640.0)) / 760.0, (sp - vec2(690.0, 640.0)) / 760.0) * 2.0);
  vec3 bg = uBg + vec3(0.22, 0.01, 0.1) * halo * (0.55 + 0.45 * uReveal) * (1.0 + uBeat * 0.6);
  float horizon = exp(-abs(sp.y - FLOOR) / 14.0) * exp(-pow((sp.x - 690.0) / 620.0, 2.0));
  bg += vec3(1.0, 0.1, 0.55) * horizon * 0.09 * uReveal;
  vec2 uv = fc / uRes;
  bg *= 1.0 - 0.55 * smoothstep(0.35, 1.05, length((uv - 0.5) * vec2(uRes.x / uRes.y, 1.0)));

  col = bg + col * (1.0 - bg);
  col += (hash(fc + fract(uTime) * 91.0) - 0.5) * 0.018; // film grain / dither
  outColor = vec4(col, 1.0);
}
`;
