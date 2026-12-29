/* WASHOUT — Cumberland, BC. The trail map, the village and the hill behind it, from the
   survey in data/washout: every trail, street and building stands where OpenStreetMap has
   it, on the government's elevation, under trees as tall as the canopy survey measured. */
import * as THREE from "../vendor/three.module.min.js";
import { Land, Way, KIND, paved, roadish, WALL, TREE, ROCK, CS } from "./land.js";
import { K, C, PAL, hash2, vnoise, sstep, box, flat, paint, merge, boards, rig, shuttle, parkedBike, lambert } from "./kit.js";
import { Crowd } from "../whiteout/people.js";
import { lookFor } from "../whiteout/figure.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const W = 3600, L = 4100;
export const VILLAGE = { x: 2760, d: 3222 };
const inPoly = (P, x, d) => { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if (P[i + 1] > d !== P[j + 1] > d && x < ((P[j] - P[i]) * (d - P[i + 1])) / (P[j + 1] - P[i + 1]) + P[i]) c = !c; return c; };

/* cubic through a grid, the way the heights were meant to be read */
export function cubic(G, nx, ny, u, v) {
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (a, b) => G[clamp(b, 0, ny - 1) * nx + clamp(a, 0, nx - 1)];
  const w = (t) => { const t2 = t * t, t3 = t2 * t; return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2]; }, a = w(f), b = w(g); let s = 0;
  for (let q = 0; q < 4; q++) s += b[q] * (a[0] * at(i - 1, j + q - 1) + a[1] * at(i, j + q - 1) + a[2] * at(i + 1, j + q - 1) + a[3] * at(i + 2, j + q - 1));
  return s;
}

const HOUSE = [0xb9b7a4, 0x7d8f86, 0xa8694f, 0xd3cbb2, 0x6f7f8c, 0x8c9a72, 0xc9a878, 0x9a5a48, 0xdedbcd, 0x56666a, 0xb48b5a, 0x7a6a78].map(C), ROOF = [0x4a4a47, 0x5b4a40, 0x3c4644, 0x6a3f36, 0x55585a].map(C);
const SHOP = [0xa8503c, 0xd6b160, 0x3f7a78, 0xd8d2bd, 0x7c5442, 0x5e7f56, 0x8a4a5c, 0x4a6c8c].map(C);
const DUNS = "Dunsmuir Avenue";
export const DROPS = [ // where the shuttle will leave you
  { n: "TOP OF THE WORLD", t: "Roughneck", e: 0 }, { n: "BEAR BUNS", t: "Bear Buns", e: 0 }, { n: "TEAPOT", t: "Teapot", e: 0 }, { n: "ALLEN LAKE", t: "Upper Crafty Butcher", e: 0 }, { n: "SPANKER", t: "Spanker", e: 0 },
];

export class Cumberland {
  constructor(scene, o = {}) {
    this.ready = false; this.name = "cumberland"; this.title = "CUMBERLAND"; this.url = "/data/washout/cumberland"; this.home = { n: "THE VILLAGE", x: VILLAGE.x, d: VILLAGE.d }; this.W = W; this.L = L; this.sea = C(0x4d6a68); this.block = false;
    this.world = new Land(scene, this, { hs: 32, ...o });
    this.group = this.world.group;
    this.live = new THREE.Group(); this.group.add(this.live);
    this.crowd = new Crowd(this.live, this.world.propMat);
    this.traffic = []; this.medLen = {}; this.trails = []; this.H = new Map();
  }
  async load() {
    if (this.ready) return;
    if (this._p) return this._p;
    this._p = (async () => {
      const [m, b] = await Promise.all([fetch(this.url + ".json?v=1").then((r) => { if (!r.ok) throw 0; return r.json(); }), fetch(this.url + ".bin?v=1").then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); })]);
      this._make(m, b); this.ready = true;
    })();
    this._p.catch(() => { this._p = null; });
    return this._p;
  }
  _make(m, buf) {
    this.m = m; this.W = (m.near.nx - 1) * 10; this.L = (m.near.ny - 1) * 10; const N = m.near, F = m.far, cn = m.can; let o = 0;
    const nr = new Uint16Array(buf, 0, N.nx * N.ny), fr = new Uint16Array(buf, (o = nr.byteLength), F.n * F.n), pk = new Uint8Array(buf, o + fr.byteLength, (cn.nx * cn.ny) / 2);
    this.G = new Float32Array(nr.length); for (let i = 0; i < nr.length; i++) this.G[i] = nr[i] / N.k + N.off;
    this.F = new Float32Array(fr.length); for (let i = 0; i < fr.length; i++) this.F[i] = fr[i] / F.k;
    this.Cn = new Float32Array(cn.nx * cn.ny); for (let i = 0; i < this.Cn.length; i++) this.Cn[i] = ((i & 1 ? pk[i >> 1] >> 4 : pk[i >> 1] & 15) * cn.k);
    // the lake sits flat, a little under its shore
    const un = (p) => p.map((v) => v / 2);
    this.lake = un(m.lake); this.ponds = m.ponds.map(un);
    this.waters = [this.lake, ...this.ponds].filter((P) => P.length).map((P) => { let lo = 1e9, x0 = 1e9, x1 = -1e9, d0 = 1e9, d1 = -1e9; for (let i = 0; i < P.length; i += 2) { lo = Math.min(lo, this._grid(P[i], P[i + 1])); x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); d0 = Math.min(d0, P[i + 1]); d1 = Math.max(d1, P[i + 1]); } return { P, y: lo - 0.15, x0, x1, d0, d1 }; });
    for (const w of this.waters) for (let j = Math.max(0, Math.floor(w.d0 / 10)); j <= Math.min(N.ny - 1, w.d1 / 10 + 1); j++) for (let i = Math.max(0, Math.floor(w.x0 / 10)); i <= Math.min(N.nx - 1, w.x1 / 10 + 1); i++) if (inPoly(w.P, i * 10, j * 10)) this.G[j * N.nx + i] = w.y - 2.2;
    this._buildings(m);
    // roads first, so the trails know where not to put a jump
    const Wd = this.world, add = (k, n, p, q) => Wd.add(new Way(k, n, un(p), Wd, q));
    this.streets = m.streets.map((s) => { const w = add(s.c === 3 ? "highway" : s.c === 2 ? "avenue" : "street", s.n, s.p, { walk: s.n === DUNS && this._down(s.p) }); w.st = 1; return w; });
    this.streets.forEach((w) => { if (w.o.walk) w.hw = 4.6; });
    m.alleys.forEach((p) => add("alley", "", p)); this.tracks = m.tracks.map((s) => add("track", s.n, s.p));
    this.creeks = m.creeks.map((p) => add("creek", "", p));
    this.trails = m.trails.map((t) => { const w = add("trail", t.n, t.p, { g: t.g, z: t.z, est: t.e, f: t.f, b: t.b }); w.g = t.g; w.z = t.z; w.est = t.e; this.medLen[t.n] = w.len; return w; });
    this.paths = m.paths.map((t) => add("path", t.n, t.p));
    this._water(); this._signs();
    this.town = this.closed ? [] : this._cars();
  }
  _down(p) { let x = 0; for (let i = 0; i < p.length; i += 2) x += p[i] / 2; x /= p.length / 2; return x > 2320 && x < 3060; }

  /* --- what the ground engine asks ---------------------------------------------------------------- */
  _grid(x, d) { return cubic(this.G, this.m.near.nx, this.m.near.ny, x / 10, d / 10); }
  _far(x, d) { const F = this.m.far; return cubic(this.F, F.n, F.n, (x - F.x0) / F.step, (d - F.y0) / F.step); }
  base(x, d) {
    const { W, L } = this, e = Math.min(x, W - x, d, L - d); if (e < 0) { const k = sstep(-e / 260); return this._far(x, d) * k + this._grid(clamp(x, 0, W), clamp(d, 0, L)) * (1 - k); }
    const y = this._grid(x, d); return y + 0.55 * (vnoise(x / 11, d / 11, 3) - 0.5) * (this.lawn(x, d) ? 0.15 : 1);
  }
  can(x, d) {
    if (x < 0 || d < 0 || x >= this.W || d >= this.L) return this._far(x, d) > 1150 ? 3 : 9 + 9 * vnoise(x / 180, d / 180, 7);
    const c = this.m.can; return this.Cn[Math.min(c.ny - 1, (d / 6) | 0) * c.nx + Math.min(c.nx - 1, (x / 6) | 0)];
  }
  tree(x, d, can, r) { return can > 2.6 ? can * (0.8 + 0.34 * r) : can > 1 && r < 0.4 ? 2.2 + 2 * r : 0; }
  lawn(x, d) { return x > 1980 && d > 2930 && this.town_(x, d); }
  town_(x, d) { return d > 3000 - (x - 1980) * 0.02 && x > 2080 && d < 3990; }
  tint(x, d, c, can, y) {
    if (can > 3) c.copy(K.fir || (K.fir = C(0x33532f))).lerp(K.cedar || (K.cedar = C(0x4d6a36)), vnoise(x / 70, d / 70, 5)).multiplyScalar(0.85 + 0.35 * vnoise(x / 25, d / 25, 6));
    else if (y > 1250) c.copy(PAL.rock2).lerp(K.white, 0.4 * sstep((y - 1350) / 150)); else this.floor(x, d, c, can, y);
  }
  floor(x, d, c, can, y) {
    if (can > 4) c.copy(K.floor).lerp(K.moss, sstep((vnoise(x / 9, d / 9, 4) - 0.35) * 2.2)).lerp(K.needle, 0.55 * sstep((vnoise(x / 5, d / 5, 8) - 0.45) * 3));
    else if (this.lawn(x, d)) c.copy(K.lawn).lerp(K.grass, vnoise(x / 14, d / 14, 4));
    else c.copy(K.grass).lerp(K.slash, 0.75 * vnoise(x / 13, d / 13, 4)).lerp(K.moss, 0.4 * vnoise(x / 40, d / 40, 2));
  }
  surface(w, t, s, c, q, m) {
    const a = Math.abs(t), k = w.kind;
    if (k === "trail" || k === "path") { const u = vnoise(s / 6, w.id, 3); c.copy(K.loam).lerp(K.hard, (a < w.hw * 0.7 ? 0.5 : 0.12) + 0.3 * u); if (a > w.hw + 0.8) c.lerp(K.needle, 0.6); }
    else if (k === "track" || k === "alley" || k === "main") { const rut = a > w.hw * 0.25 && a < w.hw * 0.8; c.copy(rut ? K.gravel2 : a < 0.2 ? K.gravel : K.dirt); if (k === "track" && a < 0.2 && vnoise(s / 30, w.id, 5) > 0.45) c.lerp(K.grass, 0.6); if (a > w.hw + 1) c.lerp(K.grass, 0.6); }
    else if (q === "line" || q === "walk" || q === "kerb") c.copy(K[q]); else if (q === "white") c.copy(K.white); else if (q === "edge") c.copy(K.grass).lerp(K.gravel, 0.5);
    else { c.copy(K.tar).lerp(K.tar2, vnoise(s / 8, w.id, 4)); if (k === "street" && a < 0.3) c.lerp(K.tar2, 0.5); }
  }
  wet(x, d) { for (const w of this.waters) if (x > w.x0 && x < w.x1 && d > w.d0 && d < w.d1 && inPoly(w.P, x, d)) return w.y; return -1e9; }
  /* mostly shut: is it raining, how dark is it in here */
  _water() {
    const mat = lambert({ color: 0xffffff }), P = [];
    for (const w of this.waters) { const s = new THREE.Shape(); for (let i = 0; i < w.P.length; i += 2) i ? s.lineTo(w.P[i], w.P[i + 1]) : s.moveTo(w.P[0], w.P[1]); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, w.y, 0); P.push(paint(g, (t, x, y, z, cx, cy, cz) => t.copy(this.sea).multiplyScalar(0.9 + 0.25 * hash2(Math.round(cx), Math.round(cz), 2)))); }
    this.group.add(new THREE.Mesh(merge(P), mat));
  }

  /* --- the village ---------------------------------------------------------------------------------- */
  _buildings(m) {
    const B = m.build, n = B.length / 9; this.B = []; const cell = new Map(); this.bcell = cell;
    const shop = {}; m.shops.forEach((s) => (shop[s.i] = shop[s.i] || s)); this.shops = [];
    for (let i = 0; i < n; i++) {
      const [x, d, l, w, a, k, st, f, s] = B.slice(i * 9, i * 9 + 9), b = { i, x: x / 2, d: d / 2, hx: l / 8, hd: w / 8, a: a / 200, k, st, f, s, sh: shop[i] };
      b.cs = Math.cos(b.a); b.sn = Math.sin(b.a); b.r = Math.hypot(b.hx, b.hd);
      const wall = k === 3 ? 2.3 : k === 2 ? 4.6 + st * 0.8 : k === 1 ? (st > 1 ? 6.6 : 4.4) : k === 4 ? 4.4 : st > 1 ? 5.2 : 3; b.wall = wall; b.h = wall + (k === 1 ? 0.9 : k === 2 ? 0.4 : Math.min(b.hd, b.hx) * (k === 4 ? 1.3 : 0.7));
      let lo = 1e9, hi = -1e9; for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) { const y = this._grid(b.x + b.cs * b.hx * u - b.sn * b.hd * v, b.d + b.sn * b.hx * u + b.cs * b.hd * v); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      b.y = (lo + hi) / 2 + 0.1; b.lo = lo - 0.8;
      // the way out of the front door
      const [fx, fd] = f === 0 ? [-b.sn, b.cs] : f === 2 ? [b.sn, -b.cs] : f === 1 ? [b.cs, b.sn] : [-b.cs, -b.sn], fr = f % 2 ? b.hx : b.hd; b.fx = fx; b.fd = fd; b.px = b.x + fx * (fr + 1.2); b.pd = b.d + fd * (fr + 1.2); b.fr = fr;
      this.B.push(b); if (b.sh) this.shops.push(Object.assign(b.sh, { b }));
      const ck = Math.floor(b.x / CS) + "," + Math.floor(b.d / CS); (cell.get(ck) || cell.set(ck, []).get(ck)).push(b);
    }
  }
  /* is there a house in the way */
  blocked(x, d, r) {
    const i = Math.floor(x / CS), j = Math.floor(d / CS);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const Lq = this.bcell.get(a + "," + b); if (Lq) for (const o of Lq) { const dx = x - o.x, dd = d - o.d; if (Math.abs(dx * o.cs + dd * o.sn) < o.hx + r && Math.abs(-dx * o.sn + dd * o.cs) < o.hd + r) return true; } }
    return false;
  }
  _house(b) {
    const P = [], h0 = hash2(b.i, 3, 7), wallC = b.k === 1 ? SHOP[(hash2(b.i, 5, 1) * 8) | 0] : HOUSE[(h0 * 12) | 0], roofC = ROOF[(hash2(b.i, 9, 2) * 5) | 0], trim = K.white, y0 = b.lo, H = b.wall, { hx, hd } = b, add = (g) => P.push(g);
    const bx = (w, h, dd, x, y, z, c) => add(box(w, h, dd, x, y, z, flat(c)));
    const y = b.y - b.lo; // floor above the lowest corner
    bx(hx * 2, H + y, hd * 2, 0, (H + y) / 2, 0, wallC);
    if (b.k === 1 || b.k === 2) { // flat roof behind a false front
      bx(hx * 2 + 0.3, 0.3, hd * 2 + 0.3, 0, H + y + 0.1, 0, roofC);
    } else { // gable along the long side
      const rh = Math.min(hd, hx) * (b.k === 4 ? 1.3 : 0.7), o = 0.45, v = [], q = (...p) => v.push(...p), A = [-hx - o, H + y - 0.12, hd + o], B = [hx + o, H + y - 0.12, hd + o], E = [-hx - o, H + y + rh, 0], F = [hx + o, H + y + rh, 0], C_ = [-hx - o, H + y - 0.12, -hd - o], D = [hx + o, H + y - 0.12, -hd - o];
      q(...A, ...B, ...F, ...A, ...F, ...E, ...D, ...C_, ...E, ...D, ...E, ...F); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); add(paint(g, flat(roofC)));
      const w = [], e = new THREE.BufferGeometry(); w.push(hx, H + y, hd, hx, H + y, -hd, hx, H + y + rh * 0.97, 0, -hx, H + y, -hd, -hx, H + y, hd, -hx, H + y + rh * 0.97, 0); e.setAttribute("position", new THREE.Float32BufferAttribute(w, 3)); add(paint(e, flat(wallC)));
      if (b.k === 0 && h0 < 0.5) bx(0.6, 1.5, 0.6, hx * 0.4, H + y + rh * 0.8, hd * 0.25, K.kerb);
    }
    // the front: turn it to the street, then put a door and windows in it
    const side = b.f % 2, W2 = side ? hd : hx, rot = [0, -Math.PI / 2, Math.PI, Math.PI / 2][b.f], front = [], fb = (w, h, dd, x, yy, z, c) => front.push(box(w, h, dd, x, yy, z, flat(c))), F_ = b.fr;
    const glass = C(0x3b4a4a), lit = hash2(b.i, 1, 8) < 0.35;
    if (b.k === 1) {
      const top = H + y + 1.1; fb(W2 * 2 + 0.2, 1.6, 0.35, 0, top - 0.5, F_ - 0.1, wallC); fb(W2 * 2 + 0.5, 0.22, 0.5, 0, top + 0.35, F_ - 0.05, trim);
      const nb = Math.max(1, Math.round((W2 * 2) / 4.5)), bw = (W2 * 2) / nb; for (let i = 0; i < nb; i++) { const x = -W2 + bw * (i + 0.5); fb(bw * 0.62, 1.9, 0.12, x - bw * 0.12, y + 1.45, F_ + 0.03, lit ? C(0xd9b56a) : glass); fb(0.95, 2.2, 0.12, x + bw * 0.33, y + 1.1, F_ + 0.03, K.plank2); if (b.st > 1) fb(1.2, 1.5, 0.12, x, y + 4.6, F_ + 0.03, glass); }
      fb(W2 * 2 * 0.94, 0.14, 1.7, 0, y + 2.85, F_ + 0.8, roofC); // awning
    } else if (b.k === 2) { const nb = Math.max(2, Math.round((W2 * 2) / 5)); for (let i = 0; i < nb; i++) fb(2.6, 1.5, 0.12, -W2 + ((W2 * 2) / nb) * (i + 0.5), y + 2.1, F_ + 0.03, glass); fb(1.9, 2.4, 0.14, 0, y + 1.2, F_ + 0.05, K.plank2); }
    else if (b.k === 3) fb(Math.min(2.4, W2 * 1.4), 1.9, 0.1, 0, y + 0.95, F_ + 0.03, trim);
    else {
      fb(1, 2.1, 0.12, W2 * 0.1, y + 1.05, F_ + 0.03, ROOF[3]); for (const x of [-0.55, 0.62]) { fb(1.5, 1.2, 0.1, x * W2, y + 1.55, F_ + 0.03, trim); fb(1.25, 0.95, 0.14, x * W2, y + 1.55, F_ + 0.03, lit ? C(0xd9b56a) : glass); if (b.st > 1) fb(1.2, 1.1, 0.12, x * W2, y + 4.1, F_ + 0.03, glass); }
      if (b.k === 0 && h0 > 0.35) { fb(W2 * 1.2, 0.14, 1.9, 0, y + 2.45, F_ + 0.95, roofC); fb(W2 * 1.2, 0.3, 1.8, 0, y + 0.02, F_ + 0.9, K.plank2); for (const x of [-0.56, 0.56]) fb(0.12, 2.4, 0.12, x * W2, y + 1.2, F_ + 1.75, trim); }
      if (b.k === 4) { fb(1.7, 5, 1.7, 0, H + y + 1.6, F_ - 0.7, wallC); const s = new THREE.ConeGeometry(1.4, 2.6, 4); s.rotateY(Math.PI / 4); s.translate(0, H + y + 5.4, F_ - 0.7); front.push(paint(s, flat(roofC))); }
    }
    for (const g of front) { g.rotateY(-rot); P.push(g); }
    // model x runs along the long side; model z is -north
    const out = merge(P); out.rotateY(b.a); return out;
  }
  decor(c, land) {
    const Lq = this.bcell.get(c.i + "," + c.j); const P = [], M = new THREE.Matrix4();
    if (Lq) for (const b of Lq) {
      const g = this._house(b); g.translate(b.x - c.x0, b.lo, -(b.d - c.d0)); P.push(g);
      land._ob(c, { t: WALL, x: b.x, d: b.d, y: b.y, hx: b.hx, hd: b.hd, cs: b.cs, sn: b.sn, h: b.h, r: b.r, s: 1, flag: 0, b });
      for (let u = -b.hx; b.r > 9 && u <= b.hx; u += 12) for (let v = -b.hd; v <= b.hd; v += 12) { const o = { t: WALL, x: b.x + b.cs * u - b.sn * v, d: b.d + b.sn * u + b.cs * v, same: b }; if (Math.hypot(o.x - b.x, o.d - b.d) > 8) land._ob(c, Object.assign(o, { x0: b.x, d0: b.d, y: b.y, hx: b.hx, hd: b.hd, cs: b.cs, sn: b.sn, h: b.h, r: b.r, s: 1, flag: 0, b })); }
      if (b.k === 0 && hash2(b.i, 4, 4) < 0.3) { // somebody is home
        const kd = ["pickup", "suv", "oldvan", "delica", "pickup"][(hash2(b.i, 2, 6) * 5) | 0], r = rig(kd, 40 + (b.i % 5)), a = Math.atan2(b.fd, b.fx), lx = b.px + b.fx * 2.2 - b.fd * (b.f % 2 ? b.hd : b.hx) * 0.7, ld = b.pd + b.fd * 2.2 + b.fx * (b.f % 2 ? b.hd : b.hx) * 0.7;
        land.heightAt(lx, ld); if (!land.q.way || Math.abs(land.q.t) > land.q.way.hw + 1.4) this._park(c, land, P, r, lx, ld, a);
      }
    }
    for (const w of this.streets) if (w.o.walk || w.n === DUNS) this._kerb(c, land, w, P);
    this._features(c, land, P);
    if (P.length) { const m = new THREE.Mesh(merge(P), land.propMat); m.own = true; m.geometry.computeBoundingSphere(); c.g.add(m); }
  }
  _park(c, land, P, r, x, d, a) { const g = merge(r.p.map((q) => q.clone())), y = land.heightAt(x, d); g.rotateY(a); g.translate(x - c.x0, y, -(d - c.d0)); P.push(g); land._ob(c, { t: WALL, x, d, y, hx: r.L / 2, hd: r.W / 2, cs: Math.cos(a), sn: Math.sin(a), h: r.H, r: 3, s: 1, flag: 0, car: 1 }); }
  /* lamp posts, planters, bike racks and nose-in trucks down the main street */
  _kerb(c, land, w, P) {
    for (let s = 14; s < w.len; s += 13) for (const e of [-1, 1]) {
      const p = w.at(s, this._o || (this._o = {})), sn = Math.sin(p.th), cs = Math.cos(p.th), off = e * (w.hw + 1.1), x = p.x + cs * off, d = p.d - sn * off;
      if (x < c.x0 || x >= c.x0 + CS || d < c.d0 || d >= c.d0 + CS) continue;
      land.heightAt(x, d); if (land.q.way !== w) continue; const y = land.heightAt(x, d) + 0.12, k = (hash2(Math.round(s), e + 2, w.id) * 6) | 0, at = (g) => { g.translate(x - c.x0, y, -(d - c.d0)); P.push(g); };
      if ((s / 13) % 2 < 1) { at(box(0.14, 5, 0.14, 0, 2.5, 0, flat(C(0x2c3a33)))); const l = box(0.9, 0.12, 0.3, -e * 0.4, 5, 0, flat(C(0x2c3a33))); l.rotateY(-p.th); at(l); land._ob(c, { t: TREE, x, d, y, r: 0.12, h: 5, s: 1, w: 0.2, up: 9, flag: 0 }); }
      else if (k === 1) { const g = parkedBike([0xc9512f, 0x2f7f8a, 0xdcb24a][(s | 0) % 3]); g.rotateY(-p.th + Math.PI / 2); at(g); }
      else if (k === 2) { const g = merge([box(1.3, 0.55, 0.6, 0, 0.27, 0, flat(K.plank2)), box(1.1, 0.4, 0.45, 0, 0.7, 0, flat(K.leaf2))]); g.rotateY(-p.th + Math.PI / 2); at(g); }
      if (k > 3 && w.o.walk && !this.closed) { const o2 = e * (w.hw - 1.05), cx = p.x + cs * o2, cd = p.d - sn * o2; if (cx >= c.x0 && cx < c.x0 + CS && cd >= c.d0 && cd < c.d0 + CS) this._park(c, land, P, rig(["pickup", "suv", "delica", "sprinter", "oldvan"][(hash2(s | 0, e + 3, 9) * 5) | 0], 60 + ((s | 0) % 6)), cx, cd, Math.atan2(cs, sn) + (e > 0 ? 0 : Math.PI)); }
    }
  }
  /* wood on the trails: ladder bridges over the wet bits, and skinny logs beside the line */
  _features(c, land, P) {
    if (!this.logs) {
      this.logs = [];
      for (const t of this.trails) { const n = Math.floor(t.len / 260); for (let k = 0; k < n; k++) { const s = 60 + k * 260 + 80 * hash2(t.id, k, 3), p = t.at(s, {}), i = p.i; let str = true; for (let j = i; j < Math.min(t.N, i + 16); j++) if (Math.abs(t.Kv[j]) > 0.06) str = false; if (!str || s > t.len - 40) continue; const e = hash2(t.id, k, 5) < 0.5 ? -1 : 1, sn = Math.sin(p.th), cs = Math.cos(p.th), x0 = p.x + cs * e * 1.9 + sn * 2, d0 = p.d - sn * e * 1.9 + cs * 2, len = 9 + 5 * hash2(t.id, k, 6), x1 = x0 + sn * len, d1 = d0 + cs * len, y0 = this._grid(x0, d0) + 0.55, y1 = this._grid(x1, d1) + 0.75; this.logs.push({ n: "LOG RIDE", x0, d0, y0, y1, len, sn, cs, w: 0.42 }); } }
      this.rails = this.logs;
    }
    for (const l of this.logs) { const mx = l.x0 + l.sn * l.len / 2, md = l.d0 + l.cs * l.len / 2; if (mx < c.x0 || mx >= c.x0 + CS || md < c.d0 || md >= c.d0 + CS) continue; const g = new THREE.CylinderGeometry(0.3, 0.36, l.len, 7); g.rotateX(Math.PI / 2); g.rotateX(Math.atan2(l.y1 - l.y0, l.len)); g.rotateY(-Math.atan2(l.sn, l.cs)); const t = paint(g, (q, x, y, z, cx, cy) => q.copy(cy > 0.12 ? K.plank : K.bark)); t.translate(mx - c.x0, (l.y0 + l.y1) / 2 - 0.3, -(md - c.d0)); P.push(t); }
  }
  _signs() {
    const S = [];
    for (const t of this.trails) { const p = t.at(3, {}), sn = Math.sin(p.th), cs = Math.cos(p.th); S.push({ t: t.n.toUpperCase(), g: t.g, x: p.x + cs * 2.1, d: p.d - sn * 2.1, sn, cs }); }
    this.world.reset(); const trail = boards(S, (x, d) => this.world.heightAt(x, d), this.world.propMat); this.group.add(trail);
    const T = [];
    for (const s of this.shops) { const b = s.b, a = Math.atan2(-b.fx, -b.fd); T.push({ t: s.n, g: -1, bg: ["#22352c", "#6e2f24", "#1f3f4a", "#efe8d2", "#3a2c22"][(hash2(b.i, 7, 7) * 5) | 0], fg: hash2(b.i, 7, 7) > 0.6 && hash2(b.i, 7, 7) < 0.8 ? "#1c1f19" : "#f0ecdf", x: b.x + b.fx * (b.fr + 0.2), d: b.d + b.fd * (b.fr + 0.2), sn: Math.sin(a), cs: Math.cos(a), w: Math.min(3.6, (b.f % 2 ? b.hd : b.hx) * 0.85), up: b.wall - 0.55, bare: 1 }); }
    const seen = {}; for (const w of this.streets) { if (!w.n || seen[w.n]) continue; seen[w.n] = 1; for (const s of [6, w.len / 2, w.len - 6]) { const p = w.at(s, {}), sn = Math.sin(p.th), cs = Math.cos(p.th); T.push({ t: w.n.toUpperCase().replace("STREET", "ST").replace("AVENUE", "AVE").replace("ROAD", "RD"), g: -1, bg: "#1f5a3c", x: p.x + cs * (w.hw + 1.6), d: p.d - sn * (w.hw + 1.6), sn, cs, w: 1, up: 2.3 }); } }
    this.group.add(boards(T, (x, d) => this.world.heightAt(x, d), this.world.propMat, C(0x4a5450)));
  }
  _drives() { return this.streets.filter((w) => w.len > 180 && w.X[0] > 1900); }
  /* cars that crawl round the village, a truck with a bench seat, and people about */
  _cars() {
    const Wd = this.world, list = [], ok = this._drives(), kinds = ["pickup", "suv", "delica", "oldvan", "sprinter", "camper"];
    ok.sort((a, b) => (b.n === DUNS) - (a.n === DUNS) || b.len - a.len);
    for (let i = 0; i < 12; i++) { const w = ok[i % Math.min(ok.length, 9)], r = rig(kinds[i % 6], 80 + i), m = new THREE.Mesh(merge(r.p), Wd.propMat); this.live.add(m); list.push({ w, s: (w.len * ((i * 0.37) % 1)), dir: i % 2 ? 1 : -1, v: 6 + (i % 4), m, r, o: { t: WALL, x: 0, d: 0, y: 0, hx: r.L / 2, hd: r.W / 2, cs: 1, sn: 0, h: r.H, r: 3, s: 1, flag: 0, car: 1, live: 1 } }); }
    const sh = shuttle(); this.van = new THREE.Mesh(sh.geo, Wd.propMat); this.van.visible = false; this.live.add(this.van);
    Wd.extra = list.map((c) => c.o);
    return list;
  }
  update(x, d, ms, t, dt = 0.016) {
    this.world.update(x, d, ms, t === 0); const o = this._p2 || (this._p2 = {}), near = this._busy(x, d);
    for (const c of this.town) {
      c.s += c.dir * c.v * dt * (c.hold > 0 ? 0 : 1); c.hold = Math.max(0, (c.hold || 0) - dt); if (c.s > c.w.len - 4 || c.s < 4) c.dir *= -1; c.s = clamp(c.s, 3, c.w.len - 3);
      c.m.visible = near; if (!near) continue;
      c.w.at(c.s, o); const th = o.th + (c.dir < 0 ? Math.PI : 0), sn = Math.sin(th), cs = Math.cos(th), cx = o.x + cs * 1.9, cd = o.d - sn * 1.9; if (Math.hypot(cx + sn * 5 - x, cd + cs * 5 - d) < 6) c.hold = 0.8;
      const y = this.world.heightAt(cx, cd), y2 = this.world.heightAt(cx + sn * 2, cd + cs * 2); c.m.position.set(cx, y, -cd); c.m.rotation.set(0, Math.PI / 2 - th, Math.atan2(y2 - y, 2), "YXZ"); Object.assign(c.o, { x: cx, d: cd, y, cs: sn, sn: cs, th, flag: c.o.flag });
    }
    this._folk(x, d, t || 0, dt, near);
  }
  _busy(x, d) { return this.town_(x, d) || Math.hypot(x - VILLAGE.x, d - VILLAGE.d) < 1100; }
  /* who is out: on the sidewalk, round the square, and a few at the trailheads */
  _folk(x, d, t, dt, near) {
    const cr = this.crowd; if (!this.folk) this._cast();
    cr.begin(dt); let n = 0;
    for (const p of this.folk) { if (Math.abs(p.x - x) > 90 || Math.abs(p.d - d) > 90 || n > 34) continue; n++; let act = p.wave > 0 ? "cheer" : p.act; p.wave = Math.max(0, (p.wave || 0) - dt); if (Math.hypot(p.x - x, p.d - d) < 2.4) { act = "flinch"; } cr.add(p.x, p.y, p.d, p.a, p.seed, t, act, p.o); }
    cr.end();
  }
  _cast() { // village clothes: nobody in ski goggles in July
    this.folk = []; const Wd = this.world, put = (x, d, a, act, o) => { if (this.blocked(x, d, 0.4)) return; const sd = this.folk.length * 7 + 3; this.folk.push({ x, d, y: Wd.heightAt(x, d) + (Wd.q.way && Wd.q.way.o.walk && Math.abs(Wd.q.t) > Wd.q.way.hw + 0.4 ? 0.13 : 0), a, seed: sd, act, o: { ...o, look: lookFor(sd, hash2(sd, 9, 4) < 0.55 ? 0 : 2) } }); };
    for (const w of this.streets) if (w.o.walk) for (let s = 9; s < w.len; s += 11) for (const e of [-1, 1]) { const h = hash2(Math.round(s), e + 5, 3); if (h > 0.55) continue; const p = w.at(s + h * 8, {}), sn = Math.sin(p.th), cs = Math.cos(p.th), o = e * (w.hw + 1.6 + h * 2); put(p.x + cs * o, p.d - sn * o, h < 0.2 ? p.th + (e > 0 ? -1.57 : 1.57) : p.th + (h < 0.4 ? 0 : 3.14), h < 0.14 ? "drink" : h < 0.3 ? "stand" : h < 0.36 ? "smoke" : "stand"); }
    for (let i = 0; i < 9; i++) { const a = i * 0.7; put(VILLAGE.x + 14 + Math.cos(a) * 5, VILLAGE.d + 18 + Math.sin(a) * 5, -a - 1.57, i % 3 ? "stand" : "drink"); }
    for (const t of this.trails) { const p = t.at(0, {}); if (hash2(t.id, 1, 1) < 0.5) put(p.x + Math.cos(p.th) * 3, p.d - Math.sin(p.th) * 3, p.th - 1.57, "stand"); const q = t.at(t.len * 0.6, {}); if (hash2(t.id, 2, 1) < 0.3) put(q.x + Math.cos(q.th) * 3, q.d - Math.sin(q.th) * 3, q.th - 1.57, "wave"); }
  }
  party(x, d) { let b = null, m = 26 * 26; for (const p of this.folk || []) { const q = (p.x - x) ** 2 + (p.d - d) ** 2; if (q < m) { m = q; b = p; } } return b; }
  cheer(p, s) { for (const q of this.folk) if (Math.hypot(q.x - p.x, q.d - p.d) < 14) q.wave = s; }
  heightAt(x, d) { return this.world.heightAt(x, d); }
  get q() { return this.world.q; }
  near(x, d, out) { return this.world.near(x, d, out); }
  reset() { this.world.reset(); this.world.extra = this.town.map((c) => c.o); }
  speedScale() { return 1; }
  trail(n) { return this.trails.find((t) => t.n === n); }
}
