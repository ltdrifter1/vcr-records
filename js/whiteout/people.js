/* WHITEOUT — everybody else. One crowd, dressed from the body kit in figure.js and drawn as
   instanced parts, so the lift lines, the fires, the RV park and the lodge can all be full of
   people. Each of them keeps their own clothes, hair and way of standing about.
   A heading is the same as the rider's: sin to x, cos to north. */
import * as THREE from "../vendor/three.module.min.js";
import { hash2, paint, merge, box, flat } from "./world.js";
import { kit, clothMat, lookFor, headgear, join, block, deck, U, PAT } from "./figure.js";

const C = (h) => new THREE.Color(h), W1 = C(0xffffff), BLACK = C(0x14181a), DARK = C(0x23292b);
const MAX = 230, SIZE = 1.13, FINE = 20;
const FUR = [0x2a2522, 0x9a6a3a, 0xd9cdb4].map(C);
const TOPS = [0xd8452a, 0x17a0a8, 0xf0a820, 0x8a3fb0, 0xe05a8a, 0x15191b, 0xe8e4d8, 0x35a24a].map(C), WOOL = [0x8c3a28, 0x2f5a63, 0xdcb24a, 0x5a4668, 0x23292b, 0x4f5f32].map(C);
const h = (s, k) => hash2(s, k, 7);
const pick = (a, s, k) => a[(h(s, k) * a.length) | 0];

export class Crowd {
  constructor(group, mat) {
    const inst = (geo, n = MAX) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); group.add(m); return m; };
    this.m = {
      cup: inst(merge([box(0.09, 0.13, 0.09, 0, 0, 0, flat(C(0xc2352b))), box(0.075, 0.02, 0.075, 0, 0.07, 0, flat(C(0xe9c46a)))])),
      jay: inst(merge([box(0.05, 0.05, 0.2, 0, 0, -0.09, flat(C(0xfbf8ee))), box(0.08, 0.08, 0.07, 0, 0, -0.22, flat(C(0xff5a1a)))]), 60),
      dog: inst(merge([box(0.2, 0.22, 0.6, 0, 0.4, 0, flat(W1)), box(0.18, 0.2, 0.22, 0, 0.58, -0.36, flat(W1)), box(0.1, 0.09, 0.14, 0, 0.54, -0.52, flat(DARK)), box(0.05, 0.09, 0.05, 0.07, 0.72, -0.32, flat(DARK)), box(0.05, 0.09, 0.05, -0.07, 0.72, -0.32, flat(DARK)),
        ...[[-0.07, -0.22], [0.07, -0.22], [-0.07, 0.22], [0.07, 0.22]].map(([x, z]) => box(0.06, 0.32, 0.06, x, 0.16, z, flat(W1))), box(0.05, 0.05, 0.26, 0, 0.6, 0.38, flat(W1))]), 12),
    };
    // the clothes: every part twice, fine and coarse, each with its own four colours a head
    this.cloth = clothMat();
    this.parts = [0, 1].map((q) => {
      const K = kit(q), o = {}, bind = [block(0.24, 0.07, 0.1, 0, 0.06, -0.27, 4, 0.08), block(0.24, 0.07, 0.1, 0, 0.06, 0.27, 4, 0.08)];
      K.board = join([deck(0.29, -0.78, 0.78, { n: q ? 10 : 6 }), ...(q ? bind : [])]);
      const ski = (x) => { const g = deck(0.095, -1, 0.78, { n: q ? 8 : 4, tail: 0.04, up: 0.12, flatTail: true }); g.translate(x, 0, 0); return g; };
      K.skis = join([ski(-0.14), ski(0.14), ...(q ? [block(0.08, 0.06, 0.34, -0.14, 0.05, 0, 4, 0.08), block(0.08, 0.06, 0.34, 0.14, 0.05, 0, 4, 0.08)] : [])]);
      for (const k in K) {
        const n = /^(thigh|shin|uarm|farm)/.test(k) ? MAX * 2 : MAX, m = new THREE.InstancedMesh(K[k], this.cloth, n), D = new THREE.InstancedInterleavedBuffer(new Float32Array(n * 14), 14);
        ["cA", "cB", "cC", "cD"].forEach((a, i) => K[k].setAttribute(a, new THREE.InterleavedBufferAttribute(D, 3, i * 3))); K[k].setAttribute("pt", new THREE.InterleavedBufferAttribute(D, 2, 12));
        m.frustumCulled = false; m.count = 0; m.visible = false; m.userData.D = D; group.add(m); o[k] = m;
      }
      return o;
    });
    this.looks = new Map(); this.eye = null; this.fr = new THREE.Frustum(); this.sp = new THREE.Sphere(new THREE.Vector3(), 2.4); this.vp = new THREE.Matrix4();
    this.at = []; // where everyone is standing this frame
    this.smoke = new Puffs(group);
    this.B = new THREE.Matrix4(); this.T = new THREE.Matrix4(); this.L = new THREE.Matrix4(); this.R = new THREE.Matrix4(); this.H = new THREE.Matrix4(); this.e = new THREE.Euler(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.J = new THREE.Vector3();
  }
  begin(dt = 0) {
    this.dt = dt; this.n = 0; this.at.length = 0;
    for (const k in this.m) this.m[k].count = 0;
    for (const o of this.parts) for (const k in o) o[k].count = 0;
    if (this.eye) this.fr.setFromProjectionMatrix(this.vp.multiplyMatrices(this.eye.projectionMatrix, this.eye.matrixWorldInverse));
  }
  _put(k, M, c) { const m = this.m[k]; if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M); m.setColorAt(m.count++, c); }
  /* one piece of clothing: where, and the colours it takes off this person */
  _wear(k, M, L, a, b, pt = 0) {
    const m = this.kit[k], i = m.count;
    if (i >= m.instanceMatrix.count) return;
    M.toArray(m.instanceMatrix.array, i * 16);
    const D = m.userData.D.array, j = i * 14;
    D[j] = a.r; D[j + 1] = a.g; D[j + 2] = a.b; D[j + 3] = b.r; D[j + 4] = b.g; D[j + 5] = b.b; D[j + 6] = L.skin.r; D[j + 7] = L.skin.g; D[j + 8] = L.skin.b; D[j + 9] = L.hc.r; D[j + 10] = L.hc.g; D[j + 11] = L.hc.b; D[j + 12] = pt; D[j + 13] = L.s;
    m.count++;
  }
  _at(M, base, x, y, z, rx, ry, rz, ord = "YXZ") { return M.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, ord)), this.s.set(1, 1, 1)).premultiply(base); }
  look(seed) { let L = this.looks.get(seed); if (!L) { if (this.looks.size > 900) this.looks.clear(); this.looks.set(seed, (L = lookFor(seed))); } return L; }
  /* do: stand, wave, cheer, dance, drink, smoke, pass, sit, ride, walk. gear: board, ski or nothing.
     An arm is [forward, out, across the chest, elbow]; a leg is [forward, out, knee]. */
  add(x, y, d, a, seed, t, act = "stand", o = {}) {
    if (this.n >= MAX) return;
    if (!o.ghost) this.at.push(x, d, y);
    const L = o.look || this.look(seed), k = h(seed, 1) * 6.3, S = SIZE * (0.94 + 0.11 * h(seed, 2)) * (o.k ?? 1), mood = h(seed, 30);
    const g = o.gear === "any" ? (h(seed, 6) < (L.t === 1 ? 0.8 : 0.5) ? "board" : "skis") : o.gear, by = g ? 0.05 : 0;
    let hop = 0, lean = 0.04, sway = 0.025 * Math.sin(t * 1.1 + k), tw = 0.12 * Math.sin(t * 0.7 + k), nod = 0.05, look = 0.5 * Math.sin(t * 0.5 + k * 2), jay = false, cup = o.cup, hold = false, drop = 0;
    let al = [0.1, 0.16, 0, 0.3], ar = [0.1, 0.16, 0, 0.3], ll = [0.05, 0.05, 0.08], lr = [0.05, 0.05, 0.08];
    // nobody stands like a fence post: weight on one leg, hands put away somewhere
    const lazy = () => {
      const q = h(seed, 31) < 0.5 ? 1 : -1; sway += 0.05 * q; tw += 0.14 * q; const l = q > 0 ? ll : lr; l[0] = 0.22; l[1] = 0.12; l[2] = 0.34;
      if (mood < 0.3) { al = [-0.1, 0.24, 0.1, 0.75]; ar = [-0.1, 0.24, -0.1, 0.75]; } // pockets
      else if (mood < 0.45) { al = [0.55, 0.1, -0.75, 1.55]; ar = [0.6, 0.1, 0.8, 1.45]; lean = -0.04; } // arms crossed
      else if (mood < 0.62 && !g && !o.ghost) { ar = [0.35, 0.55, 0, 0.9]; hold = true; } // got your board?
      else if (mood < 0.75) { al = [0.1, 0.2, 0, 0.35]; ar = [0.5 + 0.1 * Math.sin(t * 1.7 + k), 0.3, 0.3, 1.35 + 0.25 * Math.sin(t * 2.3 + k)]; } // telling a story
    };
    if (act === "stand") lazy();
    else if (act === "wave") { ar = [0.1, 2.5, 0, 0.5 + 0.45 * Math.sin(t * 11 + k)]; hop = 0.05 * Math.abs(Math.sin(t * 7)); look = 0; nod = 0; }
    else if (act === "cheer") { al = [0.1, 2.55 + 0.2 * Math.sin(t * 13 + k), 0, 0.35]; ar = [0.1, 2.55 - 0.2 * Math.sin(t * 12 + k * 2), 0, 0.35]; hop = 0.26 * Math.abs(Math.sin(t * 8 + k)); const q = 0.5 * (1 - Math.abs(Math.sin(t * 8 + k))); ll[2] = lr[2] = q; ll[0] = lr[0] = q * 0.5; lean = -0.08; look = 0; nod = -0.15; }
    else if (act === "flinch") { lean = -0.3; al = [1.3, 0.1, -0.5, 1.7]; ar = [1.3, 0.1, 0.5, 1.7]; look = 0; nod = 0.3; ll = [0.3, 0.1, 0.5]; }
    else if (act === "dance") {
      // on the beat, more or less, each in their own way
      const b = t * 6.6 + (h(seed, 3) < 0.7 ? 0 : 0.5), w = (h(seed, 4) * 5) | 0, sb = Math.sin(b), q = Math.abs(sb);
      drop = 0.05 + 0.07 * q; sway = 0.13 * sb; tw = 0.4 * Math.sin(b * 0.5 + k); nod = 0.22 * q; look *= 0.5;
      ll = [0.35 + 0.25 * sb, 0.14, 0.6 + 0.35 * sb]; lr = [0.35 - 0.25 * sb, 0.14, 0.6 - 0.35 * sb];
      if (w === 0) { al = [0.2, 2.4 + 0.3 * sb, 0, 0.5 + 0.3 * sb]; ar = [0.2, 2.4 - 0.3 * sb, 0, 0.5 - 0.3 * sb]; } // hands up
      else if (w === 1) { ar = [1.9 + 0.5 * Math.sin(b * 2), 0.2, 0, 0.6]; al = [0.3, 0.3, 0, 1.1]; } // fist
      else if (w === 2) { al = [0.9 + 0.6 * sb, 0.2, 0, 1.4]; ar = [0.9 - 0.6 * sb, 0.2, 0, 1.4]; } // skank
      else if (w === 3) { al = [0.4, 1.3 + 0.4 * Math.sin(b * 0.5), 0, 0.7 + 0.4 * Math.sin(b * 0.5 + 1)]; ar = [0.4, 1.3 - 0.4 * Math.sin(b * 0.5), 0, 0.7 + 0.4 * Math.sin(b * 0.5 + 2)]; tw *= 1.6; nod = -0.2; } // swimming in it
      else { ar = [0.5, 2.5, 0, 0.3]; al = [0.5, 0.3, -0.4, 1.3]; nod = 0.35 * q; hop = 0.12 * q; }
    } else if (act === "drink") { lazy(); hold = false; const u = (t * 0.16 + h(seed, 5)) % 1, q = u < 0.18 ? Math.sin((u / 0.18) * Math.PI) ** 0.5 : 0; ar = [0.3 + 0.95 * q, 0.12, 0.35 + 0.25 * q, 1.35 + 0.75 * q]; nod = -0.3 * q; look *= 1 - q; cup = true; }
    else if (act === "smoke" || act === "ridesmoke") {
      // up, hold it, and let it go over everybody
      if (act === "smoke") lazy(); hold = false;
      const u = (t * 0.19 + h(seed, 5)) % 1, q = clamp01(Math.min(u / 0.06, (0.34 - u) / 0.06)); ar = [0.25 + 1.0 * q, 0.14, 0.3 + 0.36 * q, 1.2 + 0.95 * q]; nod = u > 0.42 && u < 0.62 ? -0.35 : 0.08 * q; look *= 1 - q; jay = true;
      if (act === "ridesmoke") { lean = -0.2; al = [0.3, 0.2, 0, 0.8]; ll = [0.3, 0.06, 0.2]; lr = [0.3, 0.06, 0.2]; }
      if (u > 0.42 && u < 0.62 && Math.random() < this.dt * 44) this.smoke.add(x + Math.sin(a) * 0.35, y + 1.72 * S, d + Math.cos(a) * 0.35, Math.sin(a) * 0.9, 0.7, Math.cos(a) * 0.9);
      else if (Math.random() < this.dt * 6) this.smoke.add(x + Math.sin(a) * 0.4, y + (1.15 + 0.4 * q) * S, d + Math.cos(a) * 0.4, 0, 0.45, 0);
    } else if (act === "pass") { ar = o.side > 0 ? [1.1, 0.5, 0, 0.35] : [1.1, 0.1, 0.8, 0.5]; look = o.side > 0 ? -0.8 : 0.8; jay = true; }
    else if (act === "sit") { ll = [1.42, 0.16, 1.3]; lr = [1.42, 0.16, 1.3]; lean = 0.18 + 0.08 * Math.sin(t * 0.8 + k); const q = h(seed, 32); al = [0.62, 0.16, -0.1, 0.75]; ar = [0.62, 0.16, 0.1, 0.75]; if (q < 0.35) { lean = -0.14; al = [-0.35, 0.35, 0, 0.3]; ar = [-0.35, 0.35, 0, 0.3]; } else if (q < 0.6) lean = 0.42; nod = 0.12 + 0.22 * (o.puff || 0) * (1 + Math.sin(t * 0.9 + k)); look *= 0.7; }
    else if (act === "drinkski") { const q = o.tip || 0; al = [1.15 + 0.35 * q, 0.15, 0, 0.8]; ar = [1.15 + 0.35 * q, 0.15, 0, 0.8]; nod = -0.45 * q; look *= 0.3; }
    else if (act === "ride") { lean = -0.2; ar = [0.75, 0.3, 0.2, 0.9]; al = mood < 0.5 ? [-0.1, 0.22, 0.1, 0.7] : [0.6, 0.2, -0.3, 1]; ll = [0.3, 0.06, 0.2]; lr = [0.3, 0.06, 0.2]; }
    else if (act === "walk") { const b = t * 6.4 + k, c = g ? 0.42 : 1; ll = [0.5 * Math.sin(b) * c + 0.04, 0.03, 0.12 + 0.8 * c * Math.max(0, Math.cos(b))]; lr = [-0.5 * Math.sin(b) * c + 0.04, 0.03, 0.12 + 0.8 * c * Math.max(0, -Math.cos(b))]; al = [-0.45 * Math.sin(b) * c, 0.14, 0, 0.4]; ar = [0.45 * Math.sin(b) * c, 0.14, 0, 0.4]; hop = 0.035 * Math.abs(Math.cos(b)); lean = 0.09; tw = 0.12 * Math.sin(b); look *= 0.3; }
    if (o.face !== undefined) look = o.face;
    // off camera is off camera
    if (this.eye) { this.sp.center.set(x, y + 1, -d); if (!this.fr.intersectsSphere(this.sp)) return; }
    this.n++;
    const fine = this.eye ? Math.hypot(this.eye.position.x - x, this.eye.position.y - y, this.eye.position.z + d) < FINE : true;
    this.kit = this.parts[fine ? 1 : 0];
    const w = L.w * (o.bare ? 0.97 : 1), legs = Math.min(1, Math.cos(ll[0]) * U.THIGH + Math.cos(ll[2] - ll[0]) * U.SHIN, 9), low = act === "sit" ? 0 : Math.max(0, U.THIGH + U.SHIN - Math.max(legs, Math.cos(lr[0]) * U.THIGH + Math.cos(lr[2] - lr[0]) * U.SHIN)) + drop * 0;
    const B = this.B.compose(this.p.set(x, y + (hop - (act === "cheer" ? 0 : low)) * S, -d), this.q.setFromEuler(this.e.set(0, -a, 0, "YXZ")), this.s.set(S * w, S, S * w)), M = this.L, N = this.R, bare = o.bare, top = bare ? "tank" : L.top;
    const pa = bare ? pick(WOOL, seed, 34) : L.la, pp = bare ? 0 : L.lp, ta = bare ? pick(TOPS, seed, 35) : L.a, hip = U.HIP + 0.02 + by;
    for (const [e, l] of [[-1, ll], [1, lr]]) {
      this._at(M, B, 0.105 * e, hip, 0, l[0], 0, l[1] * e); this._wear(bare ? "thighBare" : "thigh", M, L, pa, L.lb, pp);
      this._at(N, M, 0, -U.THIGH, 0, -l[2], 0, 0); this._wear(bare ? "shinBare" : "shin", N, L, pa, L.lb, pp);
    }
    const T = this._at(this.T, B, 0, hip - 0.02, 0, -lean, tw, sway);
    this._wear(top, T, L, ta, L.b, bare ? 0 : L.pat);
    const sl = top === "poncho" ? 0 : L.pat;
    for (const [e, r] of [[-1, al], [1, ar]]) {
      this._at(M, T, 0.2 * e, 0.5, 0.008, r[0], r[2], r[1] * e); this._wear(bare ? "uarmBare" : "uarm", M, L, ta, L.b, sl);
      this._at(N, M, 0, -U.UARM, 0, r[3], 0, 0); this._wear(bare ? "farmBare" : L.glove ? "farm" : "farmSkin", N, L, ta, L.g, sl);
      if (e > 0 && cup) this._put("cup", this._at(this.H, N, 0, -0.33, -0.075, -r[0] - r[3] - (nod < -0.05 ? 0.5 : 0), 0, 0), W1);
      if (e > 0 && jay) this._put("jay", this._at(this.H, N, -0.01, -0.36, -0.05, -1.1, 0, 0), W1);
    }
    if (!bare && fine && (L.x === "beads" || L.x === "pack")) this._wear(L.x, T, L, L.x === "pack" ? L.la : L.ha, L.hb);
    // the head stays level while the body does what it likes
    const E = this._at(this.H, T, 0, U.NECK, -0.005, -nod + lean * 0.8, look, -sway * 0.6);
    E.scale(this.s.set(1.1 / w, 1.1, 1.1 / w));
    for (const [n, c1, c2, pt] of (L.on || (L.on = headgear(L)))) {
      if (!fine && (n === "sunnies" || n === "stache")) continue;
      if (bare && (n === "mask" || n === "goggles" || n === "gogUp" || n === "hood" || n === "helmet" || n === "trucker" || n === L.hat)) continue;
      this._wear(n, E, L, c1, c2, pt);
    }
    if (bare) this._wear(h(seed, 36) < 0.5 ? "beanie" : "pom", E, L, pick(WOOL, seed, 37), pick(TOPS, seed, 38), 0); // toques stay on
    const bc = pick(TOPS, seed, 15), bb = pick(TOPS, seed, 16);
    if (g === "board") { this._at(M, B, 0, 0.0, -0.05, 0, 0.35, 0); this._wear("board", M, L, bc, bb, h(seed, 17) < 0.4 ? PAT.NORDIC : 0); }
    else if (g === "skis") { this._at(M, B, 0, 0.0, -0.05, 0, 0, 0); this._wear("skis", M, L, bc, bb, 0); }
    else if (hold) { this._at(M, B, 0.52, 0.77, -0.16, Math.PI / 2 - 0.08, 0.25, 0, "XYZ"); this._wear(h(seed, 6) < 0.8 || L.t === 1 ? "board" : "skis", M, L, bc, bb, 0); }
  }
  dog(x, y, d, a, seed, t) {
    const run = Math.sin(t * 9 + seed);
    this.L.compose(this.p.set(x, y + 0.06 * Math.abs(run), -d), this.q.setFromEuler(this.e.set(0.06 * run, -a, 0, "XYZ")), this.s.set(1.15, 1.15, 1.15));
    this._put("dog", this.L, FUR[seed % 3]);
  }
  /* the nearest body within r, or -1 */
  near(x, d, r) { let b = -1, q = r * r; for (let i = 0; i < this.at.length; i += 3) { const e = (this.at[i] - x) ** 2 + (this.at[i + 1] - d) ** 2; if (e < q) { q = e; b = i; } } return b; }
  end() {
    this.smoke.step(this.dt);
    for (const k in this.m) { const m = this.m[k]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    // only send the part of each list that has somebody in it
    for (const o of this.parts) for (const k in o) {
      const m = o[k], n = m.count, D = m.userData.D;
      if (!(m.visible = n > 0)) continue;
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
      D.clearUpdateRanges(); D.addUpdateRange(0, n * 14); D.needsUpdate = true;
    }
  }
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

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
