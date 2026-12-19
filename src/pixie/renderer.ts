import { FRAG, VERT } from './shader';
import { IMG, type Vec2 } from './rig';

export interface PoseUniforms {
  turn: Vec2;
  tilt: number;
  squash: Vec2;
  ear: Vec2;
  paw: [number, number, number, number];
  pet: [number, number, number];
  petVel: Vec2;
  iris: [number, number, number, number];
  dilate: number;
  lidTop: Vec2;
  lidBot: Vec2;
  happy: number;
  blush: number;
  glow: number;
  rave: number;
  beat: number;
  reveal: number;
  exposure: number;
}

export interface Layout {
  /** CSS px of the image's top-left corner */
  x: number;
  y: number;
  /** CSS px size of the full 1254² artwork */
  size: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

export function computeLayout(w: number, h: number): Layout {
  const portrait = w < 760 || h > w * 1.15;
  const size = portrait ? Math.min(w * 1.16, h * 0.64) : Math.min(h * 0.9, w * 0.54);
  const cx = w / 2;
  const cy = portrait ? h * 0.4 : h * 0.455;
  return { x: cx - size / 2, y: cy - size / 2, size };
}

export class PixieRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private prog!: WebGLProgram;
  private loc = new Map<string, WebGLUniformLocation | null>();
  layout: Layout = { x: 0, y: 0, size: 1 };
  dpr = 1;
  maxDpr = 2;

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
  }

  static create(canvas: HTMLCanvasElement): PixieRenderer | null {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const r = new PixieRenderer(canvas, gl);
    try {
      r.initProgram();
    } catch (err) {
      console.error(err);
      return null;
    }
    return r;
  }

  private compile(type: number, src: string): WebGLShader {
    const gl = this.gl;
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(`Shader compile failed: ${gl.getShaderInfoLog(sh)}`);
    }
    return sh;
  }

  private initProgram() {
    const gl = this.gl;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, this.compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, this.compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Program link failed: ${gl.getProgramInfoLog(prog)}`);
    }
    this.prog = prog;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  }

  async load(pixieSrc: string, maskSrc: string) {
    const [pix, mask] = await Promise.all([loadImage(pixieSrc), loadImage(maskSrc)]);
    this.upload(0, pix, true);
    this.upload(1, mask, false);
    const gl = this.gl;
    gl.uniform1i(this.u('uTex'), 0);
    gl.uniform1i(this.u('uMask'), 1);
  }

  private upload(unit: number, img: HTMLImageElement, mips: boolean) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mips) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
  }

  private u(name: string) {
    if (!this.loc.has(name)) this.loc.set(name, this.gl.getUniformLocation(this.prog, name));
    return this.loc.get(name)!;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.layout = computeLayout(w, h);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  /** CSS px → artwork px */
  toImage(x: number, y: number): Vec2 {
    const k = IMG / this.layout.size;
    return [(x - this.layout.x) * k, (y - this.layout.y) * k];
  }

  /** artwork px → CSS px */
  toScreen(p: Vec2): Vec2 {
    const k = this.layout.size / IMG;
    return [this.layout.x + p[0] * k, this.layout.y + p[1] * k];
  }

  render(time: number, s: PoseUniforms) {
    const gl = this.gl;
    const d = this.dpr;
    gl.uniform2f(this.u('uRes'), this.canvas.width, this.canvas.height);
    gl.uniform2f(this.u('uOrigin'), this.layout.x * d, this.layout.y * d);
    gl.uniform1f(this.u('uScale'), IMG / (this.layout.size * d));
    gl.uniform1f(this.u('uTime'), time);
    gl.uniform3f(this.u('uBg'), 9 / 255, 9 / 255, 9 / 255);
    gl.uniform2f(this.u('uTurn'), s.turn[0], s.turn[1]);
    gl.uniform1f(this.u('uTilt'), s.tilt);
    gl.uniform2f(this.u('uSquash'), s.squash[0], s.squash[1]);
    gl.uniform2f(this.u('uEar'), s.ear[0], s.ear[1]);
    gl.uniform4f(this.u('uPaw'), ...s.paw);
    gl.uniform3f(this.u('uPet'), ...s.pet);
    gl.uniform2f(this.u('uPetVel'), s.petVel[0], s.petVel[1]);
    gl.uniform4f(this.u('uIris'), ...s.iris);
    gl.uniform1f(this.u('uDilate'), s.dilate);
    gl.uniform2f(this.u('uLidTop'), s.lidTop[0], s.lidTop[1]);
    gl.uniform2f(this.u('uLidBot'), s.lidBot[0], s.lidBot[1]);
    gl.uniform1f(this.u('uHappy'), s.happy);
    gl.uniform1f(this.u('uBlush'), s.blush);
    gl.uniform1f(this.u('uGlow'), s.glow);
    gl.uniform1f(this.u('uRave'), s.rave);
    gl.uniform1f(this.u('uBeat'), s.beat);
    gl.uniform1f(this.u('uReveal'), s.reveal);
    gl.uniform1f(this.u('uExposure'), s.exposure);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
