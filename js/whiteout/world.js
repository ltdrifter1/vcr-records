/* WHITEOUT — the mountain.
   One endless run, assembled from seeded sections. The height of every
   vertex comes from one analytic function; physics reads the same grid the
   mesh is drawn from, so what you see is what you ride. */
import * as THREE from "../vendor/three.module.min.js";

export const CH = 40; // chunk length downhill, metres
export const ROW = 2; // metres between mesh rows
export const ROWS = CH / ROW;
export const SLOPE = 0.3;

/* Lateral vertex columns, relative to the meander line: fine where you ride,
   coarse out on the valley walls. */
const UCOL = (() => {
  const a = [-124, -104, -88, -74, -64, -56];
  for (let u = -50; u <= 50; u += 2.5) a.push(u);
  a.push(56, 64, 74, 88, 104, 124);
  return a;
})();
const NCOL = UCOL.length;
const FINE0 = 6;
const NV = (ROWS + 1) * NCOL;

function colIndex(u) {
  if (u <= -50) {
    for (let i = FINE0 - 1; i >= 0; i--) if (u >= UCOL[i]) return i;
    return 0;
  }
  if (u >= 50) {
    for (let i = NCOL - 2; i >= FINE0 + 40; i--) if (u >= UCOL[i]) return i;
    return FINE0 + 40;
  }
  return FINE0 + Math.floor((u + 50) / 2.5);
}

/* --- seeded randomness ---------------------------------------------------- */
export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash2(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  const top = a + (b - a) * u;
  return top + (c + (d - c) * u - top) * v;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sstep = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/* --- palette (authored in sRGB, stored linear) ----------------------------- */
const col = (hex) => new THREE.Color(hex);
export const PAL = {
  fog: col(0xb3bbbe),
  skyTop: col(0x8a959b),
  snow: col(0xe6ebec),
  snowShade: col(0x9eadb5),
  snowDirty: col(0xb3b0a2),
  ice: col(0xb4cad4),
  dye: col(0x4f7f98),
  pine: col(0x1c3327),
  pine2: col(0x274231),
  pineTip: col(0xbfcccb),
  trunk: col(0x33281f),
  rock: col(0x565c5f),
  rock2: col(0x6b7072),
  wood: col(0x4a3a2f),
  wood2: col(0x3a2d25),
  woodLight: col(0x7a6450),
  dark: col(0x15191a),
  glass: col(0x6f8a94),
};

/* --- prop geometry ---------------------------------------------------------- */
export function paint(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 3);
  const tmp = new THREE.Color();
  // face-wise so a colour can depend on the face centre
  for (let i = 0; i < p.count; i += 3) {
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    for (let k = 0; k < 3; k++) {
      fn(tmp, p.getX(i + k), p.getY(i + k), p.getZ(i + k), cx, cy, cz);
      c[(i + k) * 3] = tmp.r; c[(i + k) * 3 + 1] = tmp.g; c[(i + k) * 3 + 2] = tmp.b;
    }
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}
export function merge(geos) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), colr = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3);
    colr.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("color", new THREE.BufferAttribute(colr, 3));
  out.computeVertexNormals();
  return out;
}
export const flat = (c) => (t) => t.copy(c);

function treeGeo() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.15, 0.24, 1.7, 5);
  trunk.translate(0, 0.85, 0);
  parts.push(paint(trunk, flat(PAL.trunk)));
  const tiers = [[2.0, 0.9, 3.0, PAL.pine], [1.5, 2.7, 2.7, PAL.pine2], [0.98, 4.3, 2.7, PAL.pine2]];
  tiers.forEach(([r, y0, h, base], i) => {
    const cone = new THREE.ConeGeometry(r, h, 6, 1, true);
    cone.rotateY(i * 0.52);
    cone.translate(0, y0 + h / 2, 0);
    parts.push(paint(cone, (t, x, y) => {
      const k = sstep(((y - y0) / h - 0.45) / 0.55) * (0.35 + i * 0.16);
      t.copy(base).lerp(PAL.pineTip, k);
    }));
  });
  return merge(parts);
}
function rockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const j = 0.72 + 0.5 * hash2(Math.round(x * 50), Math.round(y * 50) + Math.round(z * 50) * 7, 11);
    p.setXYZ(i, x * j, y * j * 0.72 + 0.22, z * j);
  }
  return merge([paint(g, (t, x, y, z, cx, cy) => {
    if (cy > 0.42) t.copy(PAL.snow);
    else t.copy(PAL.rock).lerp(PAL.rock2, hash2(Math.round(cx * 9), Math.round(cy * 9), 5));
  })]);
}
function logGeo() {
  const g = new THREE.CylinderGeometry(0.42, 0.42, 1, 6);
  g.rotateZ(Math.PI / 2);
  g.translate(0, 0.3, 0);
  return merge([paint(g, (t, x, y, z, cx, cy) => {
    if (Math.abs(cx) > 0.49) t.copy(PAL.woodLight);
    else if (cy > 0.5) t.copy(PAL.snow);
    else t.copy(PAL.wood2);
  })]);
}
export function box(w, h, d, x, y, z, fn) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paint(g, fn);
}
function cabinGeo() {
  const parts = [];
  // walls
  parts.push(box(5.2, 3.0, 6.2, 0, 1.5, 0, (t, x, y, z, cx, cy, cz) => {
    const plank = hash2(Math.round(y * 2.2), Math.round(cx * 3 + cz * 5), 3);
    t.copy(PAL.wood).lerp(PAL.wood2, plank);
  }));
  // gable ends
  for (const s of [1, -1]) {
    const g = new THREE.BufferGeometry();
    const z = 3.1 * s;
    const v = s > 0 ? [-2.6, 3, z, 2.6, 3, z, 0, 4.7, z] : [2.6, 3, z, -2.6, 3, z, 0, 4.7, z];
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v), 3));
    parts.push(paint(g, flat(PAL.wood2)));
  }
  // roof slabs, snow loaded
  for (const s of [1, -1]) {
    const g = new THREE.BoxGeometry(3.7, 0.3, 7.2);
    g.rotateZ(-0.58 * s);
    g.translate(1.42 * s, 3.9, 0);
    parts.push(paint(g, (t, x, y, z, cx, cy) => t.copy(PAL.snow).lerp(PAL.snowShade, s > 0 ? 0.1 : 0.45)));
  }
  parts.push(box(1.0, 1.9, 0.12, 0.95, 0.95, 3.13, flat(PAL.dark)));
  parts.push(box(1.0, 0.85, 0.12, -1.15, 1.75, 3.13, flat(PAL.glass)));
  parts.push(box(0.12, 0.85, 1.1, -2.63, 1.75, -0.6, flat(PAL.glass)));
  parts.push(box(0.12, 0.85, 1.1, 2.63, 1.75, 0.8, flat(PAL.dark)));
  parts.push(box(0.62, 1.7, 0.62, 1.5, 4.3, -1.6, (t, x, y, z, cx, cy) => t.copy(cy > 5.1 ? PAL.snow : PAL.rock)));
  return merge(parts);
}
/* The buried cabin: its snow-loaded roof is the ramp. Origin sits at the foot
   of the drop, straight under the lip. Model -z is downhill. */
function cabinKickerGeo() {
  const parts = [];
  parts.push(box(5.6, 6.3, 3.1, 0, 1.2, -0.75, (t, x, y, z, cx, cy, cz) => {
    const plank = hash2(Math.round(y * 2.2), Math.round(cx * 3 + cz * 5), 3);
    t.copy(PAL.wood).lerp(PAL.wood2, plank);
  }));
  // eave: snow on top, dark fascia on the edges
  parts.push(box(6.8, 0.34, 3.6, 0, 4.52, -1.45, (t, x, y, z, cx, cy) => t.copy(cy > 4.65 ? PAL.snow : PAL.dark)));
  parts.push(box(1.0, 1.9, 0.12, -1.2, 0.95, -2.33, flat(PAL.dark)));
  parts.push(box(1.1, 0.9, 0.12, 1.2, 1.9, -2.33, flat(PAL.glass)));
  // stovepipe through the drift
  parts.push(box(0.42, 2.4, 0.42, 2.95, 5.2, -0.1, (t, x, y, z, cx, cy) => t.copy(cy > 6.3 ? PAL.snow : PAL.dark)));
  return merge(parts);
}

export function snowTexture() {
  const N = 64;
  const cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const cx = cv.getContext("2d");
  const img = cx.createImageData(N, N);
  const r = mulberry32(1998);
  for (let i = 0; i < N * N; i++) {
    const big = vnoise((i % N) / 9, Math.floor(i / N) / 9, 4);
    let v = 214 + r() * 34 + big * 10;
    if (r() < 0.035) v -= 46; // grit
    if (r() < 0.02) v = 255; // sparkle
    img.data[i * 4] = v - 4; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = Math.min(255, v + 4); img.data[i * 4 + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const ZONE_NAMES = {
  start: "THE DROP",
  open: "POWDER FIELD",
  glade: "PINE GLADES",
  park: "KICKER LINE",
  narrows: "THE NARROWS",
  cabins: "GHOST CABINS",
  rocks: "ROCK GARDEN",
  split: "THE FORK",
};

const T_TREE = 0, T_ROCK = 1, T_LOG = 2, T_CABIN = 3, T_CABINKICK = 4;
export const OB = { TREE: T_TREE, ROCK: T_ROCK, LOG: T_LOG, CABIN: T_CABIN, CABINKICK: T_CABINKICK };

export class World {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.snowTex = snowTexture();
    this.terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: this.snowTex });
    const propMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

    const mk = (geo, cap) => {
      const m = new THREE.InstancedMesh(geo, propMat, cap);
      m.frustumCulled = false;
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);
      return m;
    };
    this.inst = [mk(treeGeo(), 3200), mk(rockGeo(), 400), mk(logGeo(), 80), mk(cabinGeo(), 32), mk(cabinKickerGeo(), 24)];
    // per-tree tint
    this.inst[0].instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3200 * 3).fill(1), 3);
    this.inst[0].instanceColor.setUsage(THREE.DynamicDrawUsage);

    // shared topology for every terrain chunk
    const idx = new Uint16Array(ROWS * (NCOL - 1) * 6);
    let k = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < NCOL - 1; c++) {
        const a = r * NCOL + c, b = a + 1, cc = a + NCOL, d = cc + 1;
        idx[k++] = a; idx[k++] = b; idx[k++] = cc;
        idx[k++] = b; idx[k++] = d; idx[k++] = cc;
      }
    }
    this.index = new THREE.BufferAttribute(idx, 1);
    this.pool = [];
    this.chunks = new Map();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._s = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._c = new THREE.Color();
    this.reset(1);
  }

  reset(seed) {
    this.seed = seed | 0;
    this.rng = mulberry32(this.seed);
    const R = this.rng;
    this.ph = [R() * 6.28, R() * 6.28, R() * 6.28, R() * 6.28, R() * 6.28];
    this.sections = [];
    this._hint = 0;
    this.feat = new Map();
    this.obs = new Map();
    this.zones = [];
    for (const ch of this.chunks.values()) { ch.mesh.visible = false; this.pool.push(ch); }
    this.chunks.clear();
    this._dirty = true;
    this._ensureSections(400);
  }

  /* --- course shape ------------------------------------------------------- */
  diffAt(d) { return d <= 0 ? 0 : 1 - Math.exp(-d / 3200); }
  speedScale(d) { return 1 + 0.42 * this.diffAt(d); }

  base(d) {
    const env = sstep((d - 60) / 320);
    if (env <= 0) return 0;
    const p = this.ph;
    return env * (24 * Math.sin(d / 173 + p[0]) + 13 * Math.sin(d / 71 + p[1]) + 4 * Math.sin(d / 29 + p[2]));
  }
  yBase(d) {
    const p = this.ph;
    return -SLOPE * d + 5 * Math.sin(d / 83 + p[3]) + 2 * Math.sin(d / 31 + p[4]);
  }
  secAt(d) {
    const S = this.sections;
    let i = this._hint;
    if (i >= S.length) i = S.length - 1;
    while (i > 0 && d < S[i].d0) i--;
    while (i < S.length - 1 && d >= S[i].d1) i++;
    this._hint = i;
    return S[i];
  }
  hwAt(d) {
    const s = this.secAt(d);
    if (s.i === 0) return s.hw;
    const t = (d - s.d0) / 40;
    if (t >= 1) return s.hw;
    const prev = this.sections[s.i - 1];
    return prev.hw + (s.hw - prev.hw) * sstep(t);
  }
  mainOff(d) {
    const s = this.secAt(d);
    if (!s.off) return 0;
    const k = Math.sin((Math.PI * (d - s.d0)) / (s.d1 - s.d0));
    return s.off * k * k;
  }
  cutActive(d) {
    const s = this.secAt(d);
    return s.type === "split" && d > s.d0 + 40 && d < s.d1 - 40;
  }
  /* Signed distance to the edge of rideable snow: negative inside the run. */
  edge(u, d) {
    let e = Math.abs(u - this.mainOff(d)) - this.hwAt(d);
    if (e > 0 && this.cutActive(d)) e = Math.min(e, Math.abs(u) - 3.4);
    return e;
  }
  /* The line a careful rider would take (run-relative u). */
  lineAt(d) {
    const s = this.secAt(d);
    let u = this.mainOff(d);
    if (s.sp) u += s.sp.a * Math.sin((d - s.d0) / s.sp.l + s.sp.ph) * sstep((d - s.d0) / 30) * sstep((s.d1 - d) / 30);
    return u;
  }

  _kick(f, u, d) {
    if (d < f.d0 || d > f.d1 + 1e-4) return 0;
    const lat = f.hwk - Math.abs(u - f.u);
    if (lat <= 0) return 0;
    const t = (d - f.d0) / (f.d1 - f.d0);
    const s = lat >= f.edge ? 1 : sstep(lat / f.edge);
    return f.H * Math.pow(t, f.p) * s;
  }

  /* Analytic height in run-relative coordinates. */
  ha(u, d) {
    const e = this.edge(u, d);
    let y = this.yBase(d);
    const amp = e < -4 ? 0.4 : e > 2 ? 1 : 0.4 + 0.6 * ((e + 4) / 6);
    y += amp * (1.1 * (vnoise(u / 13, d / 13, this.seed) - 0.5) + 0.22 * (vnoise(u / 3.7, d / 3.7, this.seed + 7) - 0.5));
    y += 0.7 * (vnoise(u / 31, d / 31, this.seed + 3) - 0.5);
    if (e > 0) y += (0.75 * e * e) / (e + 4) + 0.012 * e * e;
    const F = this.feat.get(Math.floor(d / CH));
    if (F) for (let i = 0; i < F.length; i++) y += this._kick(F[i], u, d);
    return y;
  }

  /* Height the rider actually stands on: bilinear over the drawn grid. */
  heightAt(x, d) {
    const ci = Math.floor(d / CH);
    const ch = this.chunks.get(ci);
    if (!ch) return this.ha(x - this.base(d), d);
    const rf = (d - ci * CH) / ROW;
    let r = Math.floor(rf);
    if (r >= ROWS) r = ROWS - 1;
    const t = rf - r;
    const bx = ch.bx[r] + (ch.bx[r + 1] - ch.bx[r]) * t;
    const u = clamp(x - bx, -123.9, 123.9);
    const c = colIndex(u);
    const a = (u - UCOL[c]) / (UCOL[c + 1] - UCOL[c]);
    const h = ch.h, i = r * NCOL + c;
    const top = h[i] + (h[i + 1] - h[i]) * a;
    const bot = h[i + NCOL] + (h[i + NCOL + 1] - h[i + NCOL]) * a;
    return top + (bot - top) * t;
  }
  edgeAt(x, d) { return this.edge(x - this.base(d), d); }

  /* --- sections ------------------------------------------------------------ */
  _ensureSections(untilD) {
    while (!this.sections.length || this.sections[this.sections.length - 1].d1 < untilD) this._addSection();
  }
  _addSection() {
    const R = this.rng;
    const S = this.sections;
    const prev = S[S.length - 1];
    const d0 = prev ? prev.d1 : -200;
    const diff = this.diffAt(d0);
    let type = "start";
    if (prev) {
      const w = {
        open: 2.6 - 1.2 * diff,
        park: 2.4,
        glade: 2.0 + diff,
        cabins: 1.7,
        narrows: d0 > 500 ? 1 + 1.3 * diff : 0,
        rocks: d0 > 400 ? 0.9 + diff : 0,
        split: d0 > 350 ? 1.3 : 0,
      };
      if (S.length === 1) { w.glade = 0; w.cabins = 0; }
      w[prev.type] = 0;
      let tot = 0;
      for (const k in w) tot += w[k];
      let pick = R() * tot;
      for (const k in w) { pick -= w[k]; if (pick <= 0) { type = k; break; } }
    }
    const len = {
      start: 440, open: 220 + R() * 100, park: 250 + R() * 90, glade: 230 + R() * 110, cabins: 230 + R() * 70,
      narrows: 170 + R() * 80, rocks: 200 + R() * 80, split: 270 + R() * 40,
    }[type];
    const s = { i: S.length, type, d0, d1: d0 + Math.round(len / CH) * CH, hw: 28, off: 0, sp: null, cutDone: false, diff };
    switch (type) {
      case "start": s.hw = 30; break;
      case "open": s.hw = 27 + R() * 8; break;
      case "park": s.hw = 19; break;
      case "glade": s.hw = 26 + R() * 6; s.sp = { a: s.hw * 0.42, l: 40 + R() * 22, ph: R() * 6.28 }; break;
      case "cabins": s.hw = 24; break;
      case "narrows": s.hw = Math.max(5, 8.2 - 3.2 * diff); break;
      case "rocks": s.hw = 23; s.sp = { a: s.hw * 0.4, l: 44 + R() * 20, ph: R() * 6.28 }; break;
      case "split": s.hw = 13; s.off = (R() < 0.5 ? -1 : 1) * (32 + R() * 4); break;
    }
    S.push(s);
    this._populate(s);
  }

  _bucket(map, ci) {
    let a = map.get(ci);
    if (!a) { a = []; map.set(ci, a); }
    return a;
  }
  _blocked(u, d, pad) {
    const Z = this.zones;
    for (let i = Z.length - 1; i >= 0; i--) {
      const z = Z[i];
      if (z.d1 < d - 400) break;
      if (d > z.d0 - pad && d < z.d1 + pad && u > z.u0 - pad && u < z.u1 + pad) return true;
    }
    return false;
  }
  _kicker(u, lip, L, w, H, kind) {
    const d1 = Math.round(lip / ROW) * ROW;
    const f = { u, d0: d1 - L, d1, hwk: kind === "lip" ? 400 : w / 2, edge: kind === "lip" ? 1 : 1.6, H, p: kind === "lip" ? 1.7 : 2, kind };
    for (let ci = Math.floor(f.d0 / CH); ci <= Math.floor(d1 / CH); ci++) this._bucket(this.feat, ci).push(f);
    const half = kind === "lip" ? 400 : w / 2 + 2.5;
    this.zones.push({ u0: u - half, u1: u + half, d0: f.d0 - 8, d1: d1 + 34 + H * 17 });
    if (kind === "cabin") this._ob({ t: T_CABINKICK, u, d: d1, r: 0, h: 0, s: 1, rot: 0 });
    return f;
  }
  _ob(o) {
    o.x = this.base(o.d) + o.u;
    o.y = 0;
    o.flag = 0; // 1 near, 2 over, 4 scored, 8 hit
    this._bucket(this.obs, Math.floor(o.d / CH)).push(o);
    return o;
  }
  _free(u, d, gap) {
    const ci = Math.floor(d / CH);
    for (let c = ci - 1; c <= ci + 1; c++) {
      const a = this.obs.get(c);
      if (!a) continue;
      for (let i = 0; i < a.length; i++) {
        const o = a[i];
        if (o.t === T_CABINKICK) continue;
        const du = o.u - u, dd = o.d - d;
        const need = gap + o.r;
        if (du * du + dd * dd < need * need) return false;
      }
    }
    return true;
  }
  _tree(u, d, s) {
    return this._ob({ t: T_TREE, u, d, r: 0.42 + 0.14 * s, h: 5.2 * s, s, rot: this.rng() * 6.28, tint: 0.78 + this.rng() * 0.34 });
  }
  _rock(u, d, rad) {
    return this._ob({ t: T_ROCK, u, d, r: rad * 0.86, h: rad * 0.8, s: rad, rot: this.rng() * 6.28 });
  }
  _log(u, d, len) {
    return this._ob({ t: T_LOG, u, d, r: 0.5, h: 0.78, s: 1, len, rot: (this.rng() - 0.5) * 0.16 });
  }

  _populate(s) {
    const R = this.rng;
    const len = s.d1 - s.d0, diff = s.diff, hw = s.hw;
    const rd = () => s.d0 + R() * len;
    const inside = (pad) => (R() * 2 - 1) * (hw - pad);

    /* features first so their landings can be kept clear */
    if (s.type === "start") {
      this._kicker(0, 172, 13, 13, 2.3, "k");
    } else if (s.type === "open") {
      const n = 1 + (R() < 0.6 ? 1 : 0);
      for (let i = 0; i < n; i++) this._kicker(0, s.d0 + (len * (i + 0.45)) / (n + 0.4), 26, 0, 1.7 + R() * 1.2, "lip");
      const k = 1 + (R() < 0.5 ? 1 : 0);
      for (let i = 0; i < k; i++) {
        const H = 2.2 + 1.2 * diff + R() * 0.8;
        this._kicker(inside(8) * 0.6, s.d0 + 60 + ((len - 110) * (i + R() * 0.6)) / k, 11 + H * 1.2, 9, H, "k");
      }
    } else if (s.type === "park") {
      const n = Math.max(2, Math.floor((len - 70) / 88));
      for (let i = 0; i < n; i++) {
        const H = 3.0 + 1.7 * diff + R() * 0.7;
        this._kicker((i % 2 ? 4 : -4) * (R() < 0.5 ? 1 : -1), s.d0 + 74 + i * 88, 12 + H * 1.3, 11, H, "k");
      }
    } else if (s.type === "glade" || s.type === "rocks") {
      const d = s.d0 + len * (0.4 + R() * 0.2);
      this._kicker(this.lineAt(d), d, 13, 8, 2.1 + diff, "k");
    } else if (s.type === "narrows") {
      this._kicker(this.mainOff(s.d0 + len / 2), s.d0 + len * 0.55, 12, hw * 2 - 1, 1.8 + 0.8 * diff, "k");
    } else if (s.type === "cabins") {
      const n = 2 + (R() < 0.5 ? 1 : 0);
      for (let i = 0; i < n; i++) this._kicker((R() * 2 - 1) * 11, s.d0 + 60 + ((len - 110) * (i + 0.2 + R() * 0.4)) / n, 15, 7.5, 4.0, "cabin");
    } else if (s.type === "split") {
      const d = s.d0 + len * 0.5;
      this._kicker(this.mainOff(d), d, 14, 10, 2.8 + diff, "k");
    }

    /* obstacles on the run */
    const put = (fn, u, d, pad, gap) => {
      if (this._blocked(u, d, pad)) return null;
      if (!this._free(u, d, gap)) return null;
      return fn(u, d);
    };
    if (s.type === "open") {
      for (let i = 0, n = Math.round(2 + 6 * diff); i < n; i++) put((u, d) => this._rock(u, d, 0.9 + R() * 0.9), inside(2), rd(), 1, 5);
      for (let i = 0, n = Math.round(1 + 5 * diff); i < n; i++) put((u, d) => this._tree(u, d, 0.7 + R() * 0.5), inside(2), rd(), 1, 5);
    } else if (s.type === "glade") {
      const clear = 4.6 - 2.3 * diff;
      const n = Math.round((0.007 + 0.011 * diff) * len * hw * 2);
      for (let i = 0; i < n; i++) {
        const d = rd(), u = inside(0.5);
        if (Math.abs(u - (this.lineAt(d) - this.mainOff(d))) < clear) continue;
        put((uu, dd) => this._tree(uu, dd, 0.62 + R() * 0.6), u, d, 0.5, 3.2);
      }
    } else if (s.type === "rocks") {
      const clear = 4.2 - 1.8 * diff;
      const n = Math.round((0.0045 + 0.006 * diff) * len * hw * 2);
      for (let i = 0; i < n; i++) {
        const d = rd(), u = inside(0.5);
        if (Math.abs(u - (this.lineAt(d) - this.mainOff(d))) < clear) continue;
        put((uu, dd) => (R() < 0.82 ? this._rock(uu, dd, 0.8 + R() * 1.3) : this._tree(uu, dd, 0.6 + R() * 0.4)), u, d, 0.5, 3.4);
      }
    } else if (s.type === "narrows") {
      for (let d = s.d0 + 46; d < s.d1 - 8; d += 11 + R() * 9) {
        const side = R() < 0.5 ? -1 : 1;
        this._rock(this.mainOff(d) + side * (this.hwAt(d) + 0.5 + R() * 0.8), d, 1.0 + R() * 0.8);
      }
      if (diff > 0.3) {
        for (let i = 0, n = 1 + (R() < diff ? 1 : 0); i < n; i++) {
          const d = s.d0 + 60 + R() * (len - 100), side = R() < 0.5 ? -1 : 1;
          put((u, dd) => this._log(u, dd, hw), side * hw * 0.5, d, 1, 6);
        }
      }
    } else if (s.type === "cabins") {
      for (let i = 0, n = 1 + (R() < 0.3 + diff ? 1 : 0); i < n; i++) {
        for (let tries = 0; tries < 6; tries++) {
          const u = inside(5), d = s.d0 + 50 + R() * (len - 80);
          if (put((uu, dd) => this._ob({ t: T_CABIN, u: uu, d: dd, r: 4.2, hx: 2.7, hd: 3.2, h: 4.6, s: 1, rot: 0 }), u, d, 4, 9)) break;
        }
      }
      for (let i = 0, n = 1 + Math.round(R() * 2); i < n; i++) put((u, d) => this._log(u, d, 7 + R() * 5), inside(7), rd(), 5, 8);
      for (let i = 0, n = Math.round(6 + 10 * diff); i < n; i++) put((u, d) => this._tree(u, d, 0.7 + R() * 0.6), inside(1), rd(), 1, 4.5);
    } else if (s.type === "park") {
      for (let i = 0, n = Math.round(4 * diff); i < n; i++) put((u, d) => this._rock(u, d, 0.9 + R() * 0.6), inside(1), rd(), 1, 5);
    } else if (s.type === "split") {
      if (diff > 0.12) {
        const n = 1 + (R() < diff ? 1 : 0);
        for (let i = 0; i < n; i++) this._log(0, s.d0 + len * (0.36 + 0.3 * i + R() * 0.06), 7.4);
      }
    }

    /* the forest that walls the run in */
    const wall = (count, eOf, sOf) => {
      for (let i = 0; i < count; i++) {
        const d = rd(), side = R() < 0.5 ? -1 : 1;
        const u = this.mainOff(d) + side * (this.hwAt(d) + eOf());
        if (Math.abs(u) > 120) continue;
        const e = this.edge(u, d);
        if (e < 1.3) continue;
        this._tree(u, d, sOf(e));
      }
    };
    wall(Math.round(len * 1.9), () => 1.3 + R() * R() * 26, () => 0.75 + R() * 0.75);
    wall(Math.round(len * 1.0), () => 26 + R() * 76, (e) => 1.0 + R() * 0.9 + e / 90);
    if (s.type === "split") {
      // the island between the fork and the cut
      for (let i = 0, n = Math.round(len * 1.5); i < n; i++) {
        const d = rd();
        const off = this.mainOff(d);
        const u = off * R();
        if (this.edge(u, d) < 1.3) continue;
        this._tree(u, d, 0.75 + R() * 0.7);
      }
    }
  }

  /* --- chunks ---------------------------------------------------------------- */
  _newChunk() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NV * 3), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(NV * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(NV * 2), 2));
    geo.setIndex(this.index);
    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return { ci: 0, mesh, geo, h: new Float32Array(NV), bx: new Float32Array(ROWS + 1) };
  }
  _build(ci) {
    const ch = this.pool.pop() || this._newChunk();
    ch.ci = ci;
    const pos = ch.geo.attributes.position.array, colr = ch.geo.attributes.color.array, uv = ch.geo.attributes.uv.array;
    const d0 = ci * CH;
    const F = this.feat.get(ci);
    const c = this._c;
    for (let r = 0; r <= ROWS; r++) {
      const d = d0 + r * ROW;
      const bx = this.base(d);
      ch.bx[r] = bx;
      for (let k = 0; k < NCOL; k++) {
        const u = UCOL[k];
        const i = r * NCOL + k;
        const y = this.ha(u, d);
        ch.h[i] = y;
        pos[i * 3] = bx + u; pos[i * 3 + 1] = y; pos[i * 3 + 2] = -d;
        uv[i * 2] = (bx + u) / 7; uv[i * 2 + 1] = d / 7;
        // snow colour
        const e = this.edge(u, d);
        c.copy(PAL.snow);
        const dirt = vnoise(u / 11, d / 11, this.seed + 21);
        if (dirt > 0.58) c.lerp(PAL.snowDirty, Math.min(0.5, (dirt - 0.58) * 2.2));
        if (e > -1) c.lerp(PAL.snowShade, clamp((e + 1) / 7, 0, 0.85));
        let onK = 0, lipK = 0;
        if (F) {
          for (let f = 0; f < F.length; f++) {
            const ff = F[f];
            const v = this._kick(ff, u, d);
            if (v > 0.05) {
              onK = Math.max(onK, Math.min(1, v / ff.H + 0.25));
              if (ff.kind === "k" && d >= ff.d1 - ROW - 0.01 && ff.hwk - Math.abs(u - ff.u) > 0.6) lipK = 1;
            }
          }
        }
        if (onK) c.lerp(PAL.ice, 0.55 * onK);
        if (lipK) c.lerp(PAL.dye, 0.8);
        const j = 0.955 + 0.09 * hash2(k, Math.round(d), this.seed + 5);
        colr[i * 3] = c.r * j; colr[i * 3 + 1] = c.g * j; colr[i * 3 + 2] = c.b * j;
      }
    }
    ch.geo.attributes.position.needsUpdate = true;
    ch.geo.attributes.color.needsUpdate = true;
    ch.geo.attributes.uv.needsUpdate = true;
    ch.mesh.visible = true;
    this.chunks.set(ci, ch);
    // seat this chunk's props on the snow, and shade the ground under the pines
    const O = this.obs.get(ci);
    if (O) {
      for (let i = 0; i < O.length; i++) {
        const o = O[i];
        if (o.t === T_CABINKICK) o.y = this.heightAt(o.x, o.d + ROW + 0.4);
        else if (o.t === T_CABIN) o.y = Math.min(this.heightAt(o.x, o.d + 3), this.heightAt(o.x, o.d - 3)) - 0.1;
        else o.y = this.heightAt(o.x, o.d);
        if (o.t === T_TREE && Math.abs(o.u) < 50) {
          const r = clamp(Math.round((o.d - d0) / ROW), 0, ROWS);
          const k = clamp(Math.round((o.u + 50) / 2.5) + FINE0, 0, NCOL - 1);
          const i3 = (r * NCOL + k) * 3;
          colr[i3] *= 0.74; colr[i3 + 1] *= 0.78; colr[i3 + 2] *= 0.82;
        }
      }
    }
    this._dirty = true;
  }

  /* Keep the mountain built around a point. Returns true when anything changed. */
  update(d, budget) {
    const c0 = Math.floor((d - 70) / CH), c1 = Math.floor((d + 330) / CH);
    this._ensureSections((c1 + 3) * CH);
    for (const [ci, ch] of this.chunks) {
      if (ci < c0 || ci > c1) { ch.mesh.visible = false; this.pool.push(ch); this.chunks.delete(ci); this._dirty = true; }
    }
    let built = 0;
    for (let ci = c0; ci <= c1; ci++) {
      if (!this.chunks.has(ci)) {
        this._build(ci);
        if (++built >= budget) break;
      }
    }
    if (this._dirty) {
      this._instances();
      this._dirty = false;
      for (const k of this.obs.keys()) if (k < c0 - 2) { this.obs.delete(k); this.feat.delete(k); }
    }
  }

  _instances() {
    const n = [0, 0, 0, 0, 0];
    const m = this._m, q = this._q, e = this._e, s = this._s, p = this._p;
    const treeCol = this.inst[0].instanceColor.array;
    for (const [ci] of this.chunks) {
      const O = this.obs.get(ci);
      if (!O) continue;
      for (let i = 0; i < O.length; i++) {
        const o = O[i];
        const mesh = this.inst[o.t];
        const k = n[o.t];
        if (k >= mesh.instanceMatrix.count) continue;
        p.set(o.x, o.y, -o.d);
        if (o.t === T_TREE) { p.y -= 0.35; e.set(0, o.rot, 0); s.set(o.s, o.s, o.s); treeCol[k * 3] = treeCol[k * 3 + 1] = treeCol[k * 3 + 2] = o.tint; }
        else if (o.t === T_ROCK) { e.set(0, o.rot, 0); s.set(o.s, o.s, o.s); }
        else if (o.t === T_LOG) { e.set(0, o.rot, 0); s.set(o.len, 1, 1); }
        else { e.set(0, o.rot, 0); s.set(1, 1, 1); }
        q.setFromEuler(e);
        m.compose(p, q, s);
        mesh.setMatrixAt(k, m);
        n[o.t]++;
      }
    }
    for (let t = 0; t < 5; t++) {
      this.inst[t].count = n[t];
      this.inst[t].instanceMatrix.needsUpdate = true;
    }
    this.inst[0].instanceColor.needsUpdate = true;
  }

  /* Obstacles in the chunk at d and its neighbours. */
  near(d, out) {
    out.length = 0;
    const ci = Math.floor(d / CH);
    for (let c = ci - 1; c <= ci + 1; c++) {
      const a = this.obs.get(c);
      if (a) out.push(a);
    }
    return out;
  }
}
