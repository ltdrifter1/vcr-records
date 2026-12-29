/* WHITEOUT — everybody else. One crowd, drawn as a handful of instanced parts, so the lift
   lines, the fires, the RV park and the lodge can all be full of people for the price of
   ten draw calls. A heading is the same as the rider's: sin to x, cos to north. */
import * as THREE from "../vendor/three.module.min.js";
import { hash2, paint, merge, box, flat } from "./world.js";

const C = (h) => new THREE.Color(h), W1 = C(0xffffff), BLACK = C(0x14181a), DARK = C(0x23292b);
const MAX = 230, SIZE = 1.12;
const JACKET = [0xc9512f, 0x2f7f8a, 0xdcb24a, 0x7b4f9a, 0x4f8a4c, 0x35526e, 0xd8d6c8, 0x8a2f3c, 0x3a3f42, 0xd97f9a, 0x6b7f3a, 0x2c3f6b].map(C);
const PANTS = [0x2a3236, 0x4a4438, 0x6b6a58, 0x35526e, 0x7a4a2e, 0x8c8f88, 0x2f4a3a, 0x1d2224].map(C);
const HAT = [0xc9512f, 0x23292b, 0xdcb24a, 0xe7e4d8, 0x2f7f8a, 0x7b4f9a, 0x8a2f3c, 0x4f8a4c].map(C);
const SKIN = [0xe0b394, 0xc98f6b, 0x9a6544, 0x6e4530, 0xf0cdb2].map(C);
const FUR = [0x2a2522, 0x9a6a3a, 0xd9cdb4].map(C);
const h = (s, k) => hash2(s, k, 7);
const pick = (a, s, k) => a[(h(s, k) * a.length) | 0];

/* Limbs hang from their joint, so a rotation swings them. */
const limb = (w, l, tipCol, tip) => merge([box(w, l, w * 1.1, 0, -l / 2, 0, flat(W1)), box(w * 1.12, tip, w * 1.5, 0, -l - tip / 2 + 0.03, -w * 0.15, flat(tipCol))]);

export class Crowd {
  constructor(group, mat) {
    const inst = (geo, n = MAX) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); group.add(m); return m; };
    this.m = {
      leg: inst(limb(0.19, 0.68, BLACK, 0.16), MAX * 2), arm: inst(limb(0.14, 0.5, BLACK, 0.12), MAX * 2),
      body: inst(merge([box(0.5, 0.64, 0.3, 0, 0.32, 0, flat(W1)), box(0.42, 0.16, 0.36, 0, 0.04, 0, flat(W1)), box(0.3, 0.12, 0.28, 0, 0.66, 0.03, flat(C(0xb9b9b9)))])),
      face: inst(merge([box(0.25, 0.26, 0.25, 0, 0.13, 0, flat(W1)), box(0.27, 0.09, 0.05, 0, 0.16, -0.125, flat(BLACK))])),
      hat: inst(merge([box(0.29, 0.14, 0.29, 0, 0.29, 0, flat(W1)), box(0.31, 0.06, 0.31, 0, 0.23, 0, flat(C(0xc4c4c4))), box(0.09, 0.09, 0.09, 0, 0.39, 0, flat(W1))])),
      board: inst(merge([box(0.28, 0.04, 1.5, 0, 0, 0, flat(W1)), box(0.26, 0.09, 0.12, 0, 0.05, -0.27, flat(BLACK)), box(0.26, 0.09, 0.12, 0, 0.05, 0.27, flat(BLACK))])),
      skis: inst(merge([box(0.09, 0.035, 1.7, -0.14, 0, -0.1, flat(W1)), box(0.09, 0.035, 1.7, 0.14, 0, -0.1, flat(W1))])),
      cup: inst(merge([box(0.09, 0.13, 0.09, 0, 0, 0, flat(C(0xc2352b))), box(0.075, 0.02, 0.075, 0, 0.07, 0, flat(C(0xe9c46a)))])),
      jay: inst(merge([box(0.055, 0.055, 0.2, 0, 0, -0.09, flat(C(0xfbf8ee))), box(0.085, 0.085, 0.075, 0, 0, -0.22, flat(C(0xff5a1a)))]), 60),
      dog: inst(merge([box(0.2, 0.22, 0.6, 0, 0.4, 0, flat(W1)), box(0.18, 0.2, 0.22, 0, 0.58, -0.36, flat(W1)), box(0.1, 0.09, 0.14, 0, 0.54, -0.52, flat(DARK)), box(0.05, 0.09, 0.05, 0.07, 0.72, -0.32, flat(DARK)), box(0.05, 0.09, 0.05, -0.07, 0.72, -0.32, flat(DARK)),
        ...[[-0.07, -0.22], [0.07, -0.22], [-0.07, 0.22], [0.07, 0.22]].map(([x, z]) => box(0.06, 0.32, 0.06, x, 0.16, z, flat(W1))), box(0.05, 0.05, 0.26, 0, 0.6, 0.38, flat(W1))]), 12),
    };
    this.at = []; // where everyone is standing this frame
    this.smoke = new Puffs(group);
    this.B = new THREE.Matrix4(); this.T = new THREE.Matrix4(); this.L = new THREE.Matrix4(); this.R = new THREE.Matrix4(); this.e = new THREE.Euler(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.J = new THREE.Vector3();
  }
  begin(dt = 0) { this.dt = dt; for (const k in this.m) this.m[k].count = 0; this.at.length = 0; }
  _put(k, M, c) { const m = this.m[k]; if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M); m.setColorAt(m.count++, c); }
  _j(k, base, x, y, z, rx, ry, rz, c) { this.L.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz)), this.s.set(1, 1, 1)); this._put(k, this.L.premultiply(base), c); }
  /* do: stand, wave, cheer, dance, drink, smoke, pass, sit, ride, walk. gear: board, ski or nothing. */
  add(x, y, d, a, seed, t, act = "stand", o = {}) {
    if (this.m.body.count >= MAX) return;
    const k = h(seed, 1) * 6.3, S = SIZE * (0.93 + 0.13 * h(seed, 2)) * (o.k ?? 1);
    let hop = 0, lean = 0.05, sway = 0.03 * Math.sin(t * 1.1 + k), tw = 0.15 * Math.sin(t * 0.7 + k), al = 0.12, ar = 0.12, zl = 0.13, zr = 0.13, ll = 0, lr = 0, nod = 0, look = 0.5 * Math.sin(t * 0.5 + k * 2), wide = 0, jay = false;
    if (act === "wave") { ar = 0.1; zr = 2.75 + 0.3 * Math.sin(t * 11 + k); al = 0.3; hop = 0.05 * Math.abs(Math.sin(t * 7)); look = 0; }
    else if (act === "cheer") { zl = 2.7 + 0.25 * Math.sin(t * 13 + k); zr = 2.7 - 0.25 * Math.sin(t * 12 + k * 2); hop = 0.28 * Math.abs(Math.sin(t * 8 + k)); lean = -0.08; look = 0; }
    else if (act === "flinch") { lean = -0.35; al = 1.5; ar = 1.5; zl = zr = 0.3; look = 0; }
    else if (act === "dance") {
      // on the beat, more or less, each in their own way
      const b = t * 6.6 + (h(seed, 3) < 0.7 ? 0 : 0.5), w = (h(seed, 4) * 4) | 0;
      hop = 0.13 * Math.abs(Math.sin(b)); sway = 0.16 * Math.sin(b); tw = 0.4 * Math.sin(b * 0.5 + k); nod = 0.2 * Math.abs(Math.sin(b)); wide = 0.05;
      if (w === 0) { zl = 2.6 + 0.3 * Math.sin(b); zr = 2.6 - 0.3 * Math.sin(b); } else if (w === 1) { ar = 1.7 + 0.7 * Math.sin(b * 2); al = 0.5; } else if (w === 2) { al = 1.2 + 0.7 * Math.sin(b); ar = 1.2 - 0.7 * Math.sin(b); } else { zr = 2.8; ar = 0.3 * Math.sin(b); al = 0.7; }
      ll = 0.28 * Math.sin(b); lr = -ll;
    } else if (act === "drink") { const u = (t * 0.16 + h(seed, 5)) % 1; ar = u < 0.16 ? 2.1 : 1.05; nod = u < 0.16 ? -0.35 : 0; }
    else if (act === "smoke" || act === "ridesmoke") {
      // up, hold it, and let it go over everybody
      const u = (t * 0.19 + h(seed, 5)) % 1, up = u < 0.3; ar = up ? 2.25 : 0.9; zr = up ? -0.42 : 0.1; nod = u > 0.4 && u < 0.6 ? 0.4 : up ? 0.05 : 0; look *= up ? 0 : 0.5; jay = true;
      if (act === "ridesmoke") { lean = -0.24; al = 0.3; ll = lr = 0.24; }
      if (u > 0.4 && u < 0.6 && Math.random() < this.dt * 44) this.smoke.add(x + Math.sin(a) * 0.35, y + 1.72 * S, d + Math.cos(a) * 0.35, Math.sin(a) * 0.9, 0.5, Math.cos(a) * 0.9);
      else if (Math.random() < this.dt * 6) this.smoke.add(x + Math.sin(a) * 0.5, y + 1.2 * S, d + Math.cos(a) * 0.5, 0, 0.45, 0);
    } else if (act === "pass") { ar = 1.45; zr = o.side > 0 ? 0.75 : -0.55; look = o.side > 0 ? -0.8 : 0.8; jay = true; }
    else if (act === "sit") { ll = lr = 1.45; hop = 0; lean = -0.12 + 0.1 * Math.sin(t * 0.8 + k); al = ar = 0.75 + 0.05 * Math.sin(t + k); zl = zr = -0.05; nod = 0.25 * (o.puff || 0) * (1 + Math.sin(t * 0.9 + k)); look *= 0.7; }
    else if (act === "drinkski") { al = ar = 1.75; zl = zr = 0.1; const q = o.tip || 0; nod = -0.4 * q; }
    else if (act === "ride") { lean = -0.24; ar = 0.75; zr = -0.1; al = 0.3; ll = 0.24; lr = 0.24; }
    else if (act === "walk") { const b = t * 7.5 + k; ll = 0.5 * Math.sin(b); lr = -ll; al = -0.4 * Math.sin(b); ar = -al; hop = 0.04 * Math.abs(Math.cos(b)); lean = 0.1; look = 0; }
    if (o.face !== undefined) look = o.face;
    const B = this.B.compose(this.p.set(x, y + hop * S, -d), this.q.setFromEuler(this.e.set(0, -a, 0)), this.s.set(S, S, S)), pc = pick(PANTS, seed, 11), jc = o.col || pick(JACKET, seed, 12);
    const g = o.gear === "any" ? (h(seed, 6) < 0.62 ? "board" : "skis") : o.gear, by = g ? 0.05 : 0;
    // on a board the feet go across it
    this._j("leg", B, -0.12 - wide, 0.84 + by, 0, ll, 0, -wide, o.legs || pc); this._j("leg", B, 0.12 + wide, 0.84 + by, 0, lr, 0, wide, o.legs || pc);
    this.T.compose(this.p.set(0, 0.8 + by, 0), this.q.setFromEuler(this.e.set(-lean, tw, sway)), this.s.set(1, 1, 1)).premultiply(B);
    const T = this.T;
    this._put("body", T, jc);
    const ac = o.bare ? pick(SKIN, seed, 13) : jc;
    this._j("arm", T, -0.31, 0.58, 0, al, 0, -zl, ac); this._j("arm", T, 0.31, 0.58, 0, ar, 0, zr, ac);
    if (jay) { this.J.set(0, -0.6, -0.09).applyEuler(this.e.set(ar, 0, zr)); this._j("jay", T, 0.31 + this.J.x, 0.58 + this.J.y, this.J.z, 0, 0, 0, W1); }
    this._j("face", T, 0, 0.7, 0, -nod, look, 0, pick(SKIN, seed, 13)); this._j("hat", T, 0, 0.7, 0, -nod, look, 0, o.hat || pick(HAT, seed, 14));
    if (act === "drink" || o.cup) this._j("cup", T, 0.31, 0.58 - 0.6 * Math.cos(ar), -0.6 * Math.sin(ar) - 0.05, 0, 0, 0, W1);
    if (g === "board") this._j("board", B, 0, 0.02, 0, 0, 0.35, 0, pick(HAT, seed, 15)); else if (g === "skis") this._j("skis", B, 0, 0.02, 0, 0, 0, 0, pick(HAT, seed, 15));
    if (!o.ghost) this.at.push(x, d, y);
  }
  dog(x, y, d, a, seed, t) {
    const run = Math.sin(t * 9 + seed);
    this.L.compose(this.p.set(x, y + 0.06 * Math.abs(run), -d), this.q.setFromEuler(this.e.set(0.06 * run, -a, 0)), this.s.set(1.15, 1.15, 1.15));
    this._put("dog", this.L, FUR[seed % 3]);
  }
  /* the nearest body within r, or -1 */
  near(x, d, r) { let b = -1, q = r * r; for (let i = 0; i < this.at.length; i += 3) { const e = (this.at[i] - x) ** 2 + (this.at[i + 1] - d) ** 2; if (e < q) { q = e; b = i; } } return b; }
  end() { this.smoke.step(this.dt); for (const k in this.m) { const m = this.m[k]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
}

/* never bigger than this many pixels, however close to the lens it drifts */
export const capSize = (m, px) => { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <logdepthbuf_vertex>", "gl_PointSize = min( gl_PointSize, " + px + " );\n#include <logdepthbuf_vertex>"); }; m.customProgramCacheKey = () => "cap" + px; };
/* Smoke: goes up slowly, spreads out, hangs about. */
export class Puffs {
  constructor(group, n = 420) {
    this.n = n; this.i = 0; this.pos = new Float32Array(n * 3).fill(-9999); this.v = new Float32Array(n * 3); this.life = new Float32Array(n);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x7f9098, size: 0.4, sizeAttenuation: true, transparent: true, opacity: 0.55, depthWrite: false, fog: true }));
    capSize(this.pts.material, "6.0");
    this.pts.frustumCulled = false; group.add(this.pts);
  }
  add(x, y, d, vx, vy, vd) {
    const i = this.i, j = i * 3; this.i = (i + 1) % this.n; this.life[i] = 2.2 + 1.6 * Math.random();
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = -d; this.v[j] = vx + 0.4 * (Math.random() - 0.5); this.v[j + 1] = vy + 0.2 * Math.random(); this.v[j + 2] = -vd + 0.4 * (Math.random() - 0.5);
  }
  step(dt) {
    const p = this.pos, v = this.v;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      const j = i * 3; if ((this.life[i] -= dt) <= 0) { p[j + 1] = -9999; continue; }
      const q = 1 - Math.min(1, dt * 1.3); v[j] = v[j] * q + 0.35 * dt; v[j + 2] *= q;
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
  }
}

/* Fires: three tongues each, never the same height twice, on a pool of their own light. */
export class Fires {
  constructor(group) {
    const cone = (r, hh, a, b) => { const g = new THREE.ConeGeometry(r, hh, 5, 1, true); g.translate(0, hh / 2, 0); return paint(g, (t, x, y) => t.copy(C(a)).lerp(C(b), y / hh)); };
    const geo = merge([cone(0.42, 1, 0xf2622a, 0xe03a1c), cone(0.26, 0.72, 0xffb347, 0xf2622a), cone(0.14, 0.4, 0xfff0b0, 0xffc04a)]);
    this.fl = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true }), 60);
    this.fl.frustumCulled = false; this.fl.count = 0;
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const cx = cv.getContext("2d"), gr = cx.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,150,60,1)"); gr.addColorStop(0.4, "rgba(230,95,35,0.42)"); gr.addColorStop(1, "rgba(200,60,20,0)");
    cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    const pl = new THREE.PlaneGeometry(1, 1); pl.rotateX(-Math.PI / 2);
    this.glow = new THREE.InstancedMesh(pl, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 20);
    this.glow.frustumCulled = false; this.glow.count = 0;
    group.add(this.fl, this.glow);
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3(); this.Y = new THREE.Vector3(0, 1, 0);
  }
  draw(list, t, dim) {
    let n = 0, g = 0;
    for (const f of list) {
      if (f.k < 0.05) continue;
      for (let i = 0; i < 3; i++) {
        const u = t * (7 + i * 2.3) + i * 2 + f.x, hh = (0.75 + 0.3 * Math.sin(u) + 0.16 * Math.sin(u * 2.7)) * f.k * (1.35 - i * 0.22);
        this.fl.setMatrixAt(n++, this.M.compose(this.P.set(f.x + 0.2 * Math.cos(i * 2.1), f.y + 0.1, -(f.d + 0.2 * Math.sin(i * 2.1))), this.Q.setFromAxisAngle(this.Y, u * 0.6), this.S.set(f.k * 0.95, hh, f.k * 0.95)));
      }
      const w = (7 + 4.5 * dim + 0.5 * Math.sin(t * 9 + f.x)) * f.k;
      this.glow.setMatrixAt(g++, this.M.compose(this.P.set(f.x, f.y + 0.16, -f.d), this.Q.identity(), this.S.set(w, 1, w)));
    }
    this.fl.count = n; this.glow.count = g;
    this.fl.instanceMatrix.needsUpdate = this.glow.instanceMatrix.needsUpdate = true;
    this.glow.material.opacity = 0.32 + 0.5 * dim;
  }
}
