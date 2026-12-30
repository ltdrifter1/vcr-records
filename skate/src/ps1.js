/* The console. Vertex snapping, part-affine texturing, 15-bit ordered dither, then a tired CRT. */

import { dpr as density } from "../../js/play/pace.js";
import {
  ClampToEdgeWrapping, DoubleSide, FrontSide, LinearFilter, LinearSRGBColorSpace, Mesh, NearestFilter, OrthographicCamera,
  BufferAttribute, BufferGeometry, RepeatWrapping, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
  CanvasTexture, NoColorSpace,
} from "../vendor/three.min.js";

export const FOG = [0.7, 0.745, 0.72];

/* Shared by every material so one write per frame is enough. */
export const U = {
  uGrid: { value: new Vector2(240, 135) },
  uFog: { value: new Vector3(...FOG) },
  uFogR: { value: new Vector2(26, 92) },
  uSun: { value: new Vector3(-0.42, 0.74, 0.52).normalize() },
};

const VERT = `
attribute vec3 aCol;
uniform vec2 uGrid; uniform vec2 uFogR;
#ifdef LIT
uniform vec3 uSun; uniform float uLight;
#endif
#ifdef SCROLL
uniform vec2 uOffset;
#endif
varying vec3 vCol; varying vec2 vUv; varying vec3 vAff; varying float vFog;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec4 cp = projectionMatrix * mv;
  if (cp.w > 0.0) { vec2 s = floor(cp.xy / cp.w * uGrid + 0.5) / uGrid; cp.xy = s * cp.w; }
  gl_Position = cp;
  vUv = uv;
  #ifdef SCROLL
  vUv += uOffset;
  #endif
  vAff = vec3(vUv * cp.w, cp.w);
  vCol = aCol;
  #ifdef LIT
  vec3 n = normalize(mat3(modelMatrix) * normal);
  float d = dot(n, uSun);
  vCol *= (0.62 + 0.16 * n.y + 0.5 * max(d, 0.0)) * uLight;
  #endif
  vFog = clamp((-mv.z - uFogR.x) / (uFogR.y - uFogR.x), 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
uniform sampler2D map; uniform vec3 uFog; uniform float uWarp; uniform float uAlpha;
#ifdef DUAL
uniform sampler2D map2; uniform float uMix;
#endif
varying vec3 vCol; varying vec2 vUv; varying vec3 vAff; varying float vFog;
const mat4 B = mat4(0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
float bayer(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); return (B[q.x][q.y] + 0.5) / 16.0; }
void main() {
  vec2 uv = mix(vUv, vAff.xy / vAff.z, uWarp);
  vec4 t = texture2D(map, uv, -0.6);
  #ifdef DUAL
  t = mix(t, texture2D(map2, uv, -0.6), uMix);
  #endif
  #ifdef CUT
  if (t.a < 0.5) discard;
  #endif
  vec3 c = t.rgb * vCol;
  #ifndef NOFOG
  c = mix(c, uFog, vFog * vFog * FOGMAX);
  #endif
  c = floor(clamp(c, 0.0, 1.0) * 31.0 + bayer(gl_FragCoord.xy)) / 31.0;
  gl_FragColor = vec4(c, t.a * uAlpha);
}`;

export function material(map, o = {}) {
  const defines = { FOGMAX: o.far ? "0.7" : "1.0" }; // landmarks never quite go
  if (o.lit) defines.LIT = 1;
  if (o.cut) defines.CUT = 1;
  if (o.nofog) defines.NOFOG = 1;
  if (o.scroll) defines.SCROLL = 1;
  if (o.second) defines.DUAL = 1;
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    defines,
    uniforms: {
      map: { value: map },
      ...(o.second ? { map2: { value: o.second }, uMix: { value: 0 } } : {}),
      uWarp: { value: o.warp === undefined ? 0.45 : o.warp },
      uAlpha: { value: o.alpha === undefined ? 1 : o.alpha },
      uLight: { value: 1 },
      uOffset: { value: new Vector2() },
      ...U,
    },
    side: o.double ? DoubleSide : FrontSide,
    transparent: !!o.blend,
    depthWrite: o.depthWrite === undefined ? !o.blend : o.depthWrite,
    depthTest: o.depthTest === undefined ? true : o.depthTest,
    /* Layers of ground a hair apart: snapping vertices to pixels would let the lower one through, so say who wins. */
    polygonOffset: !!(o.decal || o.under),
    polygonOffsetFactor: o.decal ? -2 : o.under || 0,
    polygonOffsetUnits: o.decal ? -4 : (o.under || 0) * 3,
  });
}

const NEAREST_MIP = 1004; // three's NearestMipmapNearestFilter: hard pixels up close, calm at a distance

export function pixelTexture(canvas, o = {}) {
  const t = new CanvasTexture(canvas);
  t.magFilter = NearestFilter;
  t.minFilter = o.mips ? NEAREST_MIP : NearestFilter;
  t.generateMipmaps = !!o.mips;
  t.colorSpace = NoColorSpace;
  t.wrapS = t.wrapT = o.clamp ? ClampToEdgeWrapping : RepeatWrapping;
  return t;
}

/* ------------------------------------------------------------------ */

const CRT_FRAG = `
precision highp float;
uniform sampler2D uScene; uniform sampler2D uUi;
uniform vec2 uRes, uSceneRes, uUiRes;
uniform float uTime, uGlitch, uScan, uFade, uFlash, uCrt;
varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 sharp(vec2 uv, vec2 res, vec2 out_) {
  vec2 p = uv * res, i = floor(p) + 0.5, f = p - i;
  vec2 k = max(out_ / res, 1.0);
  f = clamp(f * k, -0.5, 0.5);
  return (i + f) / res;
}
void main() {
  vec2 uv = vUv;
  float line = floor(uv.y * uSceneRes.y);
  float j = hash(vec2(line * 0.37, floor(uTime * 24.0)));
  float band = smoothstep(0.86, 1.0, sin(uv.y * 9.0 + uTime * 21.0) * 0.5 + 0.5 + j * 0.12);
  uv.x += uGlitch * ((j - 0.5) * 0.05 + band * 0.06);
  uv.x += (hash(vec2(line, floor(uTime * 12.0))) - 0.5) * 0.00045 * uCrt;

  vec2 suv = sharp(uv, uSceneRes, uRes);
  float bleed = (0.45 + uGlitch * 5.0) / uSceneRes.x * uCrt;
  vec3 c;
  c.r = texture2D(uScene, suv + vec2(bleed, 0.0)).r;
  c.g = texture2D(uScene, suv).g;
  c.b = texture2D(uScene, suv - vec2(bleed, 0.0)).b;

  /* Tape grade: milk in the blacks, green in the mids, nothing fully saturated */
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(l), c, 0.95);
  c = c * vec3(0.965, 1.0, 0.972) + vec3(0.02, 0.026, 0.026);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.4) * 1.08 + 0.006;

  vec2 uuv = sharp(vec2(vUv.x + uGlitch * (j - 0.5) * 0.02, vUv.y), uUiRes, uRes);
  vec4 ui = texture2D(uUi, uuv);
  float ghost = texture2D(uUi, uuv - vec2(1.0 / uUiRes.x, 0.0)).a * 0.12 * uCrt;
  c = mix(c, c * 0.6, ghost * (1.0 - ui.a));
  c = c * (1.0 - ui.a) + ui.rgb;

  c += uFlash;
  float sl = sin(vUv.y * uSceneRes.y * 6.28318);
  c *= 1.0 - uScan * (0.5 + 0.5 * sl);
  c += (hash(vUv * uRes + fract(uTime) * 91.7) - 0.5) * (0.035 * uCrt + uGlitch * 0.2);
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * 0.3 * uCrt;
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

export class Console {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false });
    this.gl.outputColorSpace = LinearSRGBColorSpace;
    this.gl.autoClear = false;
    this.gl.setPixelRatio(1);
    this.rt = new WebGLRenderTarget(480, 270, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true, stencilBuffer: false, generateMipmaps: false, colorSpace: NoColorSpace });
    this.ui = document.createElement("canvas");
    this.uiTex = new CanvasTexture(this.ui);
    this.uiTex.minFilter = this.uiTex.magFilter = LinearFilter;
    this.uiTex.generateMipmaps = false;
    this.uiTex.colorSpace = NoColorSpace;
    this.uiTex.premultiplyAlpha = true;
    this.u = {
      uScene: { value: this.rt.texture }, uUi: { value: this.uiTex },
      uRes: { value: new Vector2() }, uSceneRes: { value: new Vector2() }, uUiRes: { value: new Vector2() },
      uTime: { value: 0 }, uGlitch: { value: 0 }, uScan: { value: 0.16 }, uFade: { value: 1 }, uFlash: { value: 0 }, uCrt: { value: 1 },
    };
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.post = new Scene();
    const m = new Mesh(g, new ShaderMaterial({
      vertexShader: "varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: CRT_FRAG, uniforms: this.u, depthTest: false, depthWrite: false,
    }));
    m.frustumCulled = false;
    this.post.add(m);
    this.cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.crt = true;
  }

  /* 3D at ~272 lines, interface at 360. Everything is laid out in interface pixels. */
  resize() {
    const dpr = density();
    const w = Math.max(320, this.canvas.clientWidth), h = Math.max(240, this.canvas.clientHeight);
    let pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    const cap = Math.min(1, 1600 / ph);
    pw = Math.round(pw * cap); ph = Math.round(ph * cap);
    const aspect = w / h;
    this.gl.setSize(pw, ph, false);
    const sh = 272, sw = Math.round((sh * aspect) / 2) * 2;
    this.rt.setSize(sw, sh);
    U.uGrid.value.set(sw / 2, sh / 2);
    this.uiH = 360;
    this.uiW = Math.round(360 * aspect);
    const min = this.narrow ? 430 : 560; // most screens need the width; the game itself and its first menus can be read closer up
    if (this.uiW < min) { this.uiW = min; this.uiH = Math.round(min / aspect); }
    this.ui.width = this.uiW;
    this.ui.height = this.uiH;
    this.uiTex.dispose();
    this.u.uRes.value.set(pw, ph);
    this.u.uSceneRes.value.set(sw, sh);
    this.u.uUiRes.value.set(this.uiW, this.uiH);
    this.u.uScan.value = this.crt ? (ph / sh >= 2.4 ? 0.11 : 0.05) : 0;
    this.u.uCrt.value = this.crt ? 1 : 0;
    this.aspect = aspect;
    this.scale = h / this.uiH;
    return this;
  }

  render(scene, camera, time, passes) {
    this.u.uTime.value = time % 1000;
    this.gl.setRenderTarget(this.rt);
    this.gl.setClearColor(0xb3beb8, 1);
    this.gl.clear(true, true, false);
    this.gl.render(scene, camera);
    if (passes) for (const [s, c] of passes) { this.gl.clear(false, true, false); this.gl.render(s, c); }
    this.gl.setRenderTarget(null);
    this.gl.render(this.post, this.cam);
  }
}
