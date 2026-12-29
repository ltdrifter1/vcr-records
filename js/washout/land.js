/* WASHOUT — ground. One engine for both maps: a survey of heights, trails and roads cut
   into it, second growth stood up where the canopy survey says there is some, and the
   rest of the country out to the horizon in coarser and coarser grids.
   x is metres east, d metres north, y up; three's z is -d. The source (cumberland.js or
   island.js) answers base(x,d), can(x,d), tint(x,d,out) and hands over its ways. */
import * as THREE from "../vendor/three.module.min.js";
import { K, C, PAL, hash2, vnoise, sstep, mulberry32, lambert, capFog, inst, floorTex, dirtTex, firGeo, cedarGeo, alderGeo, regenGeo, fernGeo, bushGeo, stumpGeo, cutGeo, logGeo, rockGeo } from "./kit.js";

export const TREE = 0, ROCK = 1, LOG = 2, WALL = 3, STUMP = 4;
export const CS = 64;
const CELL = 16, NEAR = 4, STEP = 3.2, GN = CS / STEP;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ckey = (i, j) => (i + 32768) * 65536 + (j + 32768);

/* What each sort of way is: half width, how far its banks reach, who wins at a crossing,
   how far its grade is smoothed, sample spacing. */
export const KIND = {
  trail: { hw: 0.8, bk: 1.3, bs: 0.9, pr: 1, sm: 5, st: 1, lift: 0.015 },
  path: { hw: 0.6, bk: 1.1, bs: 0.9, pr: 0.9, sm: 6, st: 1.5, lift: 0.01 },
  track: { hw: 2.3, bk: 2.2, bs: 0.95, pr: 3, sm: 16, st: 3, lift: 0.02 },
  main: { hw: 4, bk: 3, bs: 0.95, pr: 4, sm: 34, st: 4, lift: 0.025 },
  alley: { hw: 1.9, bk: 1.5, bs: 1, pr: 3, sm: 14, st: 3, lift: 0.022 },
  street: { hw: 3.6, bk: 2.4, bs: 1, pr: 5, sm: 24, st: 3, lift: 0.03 },
  avenue: { hw: 4.6, bk: 2.8, bs: 1, pr: 6, sm: 28, st: 3, lift: 0.035 },
  highway: { hw: 5.2, bk: 4, bs: 1.1, pr: 7, sm: 50, st: 5, lift: 0.04 },
  creek: { hw: 1, bk: 2.4, bs: 0.8, pr: 0.2, sm: 10, st: 4, lift: 0 },
};
export const paved = (k) => k === "street" || k === "avenue" || k === "highway";
export const roadish = (k) => paved(k) || k === "main" || k === "track" || k === "alley";

/* round the corners off a surveyed line, then walk it at an even step */
export function resample(p, step) {
  const n = p.length / 2, out = [p[0], p[1]];
  if (n < 2) return out;
  const at = (i, k) => p[clamp(i, 0, n - 1) * 2 + k], fine = [];
  for (let i = 0; i < n - 1; i++) {
    const L = Math.hypot(at(i + 1, 0) - at(i, 0), at(i + 1, 1) - at(i, 1)), m = Math.max(1, Math.ceil(L / Math.max(0.8, step * 0.6)));
    // centripetal-ish: scale the tangents so a long straight does not bulge into a short bend
    const tan = (a, b, c, k) => { const l0 = Math.hypot(at(b, 0) - at(a, 0), at(b, 1) - at(a, 1)) || 1, l1 = Math.hypot(at(c, 0) - at(b, 0), at(c, 1) - at(b, 1)) || 1, u = (at(b, k) - at(a, k)) / l0, v = (at(c, k) - at(b, k)) / l1; return a === b || b === c || a < 0 || c > n - 1 ? (b + 1 <= n - 1 && b === i ? (at(i + 1, k) - at(i, k)) / L : (at(i + 1, k) - at(i, k)) / L) : (u * l1 + v * l0) / (l0 + l1); };
    const a0 = tan(i - 1, i, i + 1, 0) * L, a1 = tan(i - 1, i, i + 1, 1) * L, b0 = tan(i, i + 1, i + 2, 0) * L, b1 = tan(i, i + 1, i + 2, 1) * L;
    for (let j = 0; j < m; j++) { const t = j / m, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2; fine.push(h0 * at(i, 0) + h1 * a0 + h2 * at(i + 1, 0) + h3 * b0, h0 * at(i, 1) + h1 * a1 + h2 * at(i + 1, 1) + h3 * b1); }
  }
  fine.push(at(n - 1, 0), at(n - 1, 1));
  let run = 0;
  for (let i = 2; i < fine.length; i += 2) {
    let x0 = fine[i - 2], d0 = fine[i - 1]; const x1 = fine[i], d1 = fine[i + 1]; let l = Math.hypot(x1 - x0, d1 - d0);
    while (run + l >= step) { const k = (step - run) / l; x0 += (x1 - x0) * k; d0 += (d1 - d0) * k; out.push(x0, d0); l = Math.hypot(x1 - x0, d1 - d0); run = 0; }
    run += l;
  }
  const e = out.length;
  if (run < step * 0.4 && e > 4) { out[e - 2] = at(n - 1, 0); out[e - 1] = at(n - 1, 1); } else if (run > 0.01) out.push(at(n - 1, 0), at(n - 1, 1));
  return out;
}

export class Way {
  constructor(kind, name, pts, land, o = {}) {
    const k = KIND[kind];
    this.kind = kind; this.n = name || ""; this.o = o; this.k = k; this.hw = o.hw || k.hw; this.bk = k.bk; this.bs = k.bs; this.pr = k.pr;
    const p = resample(pts, k.st), n = (this.N = p.length / 2);
    this.X = new Float64Array(n); this.D = new Float64Array(n); this.S = new Float32Array(n); this.Y = new Float32Array(n); this.B = new Float32Array(n); this.Kv = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.X[i] = p[i * 2]; this.D[i] = p[i * 2 + 1]; if (i) this.S[i] = this.S[i - 1] + Math.hypot(this.X[i] - this.X[i - 1], this.D[i] - this.D[i - 1]); }
    this.len = this.S[n - 1];
    // the grade: the ground under it, evened out, but pinned at both ends so junctions meet
    const raw = new Float32Array(n), cum = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) { raw[i] = land.src.base(this.X[i], this.D[i]); cum[i + 1] = cum[i] + raw[i]; }
    const R = Math.max(1, Math.round(k.sm / k.st));
    for (let i = 0; i < n; i++) { const r = Math.min(R, i, n - 1 - i); this.Y[i] = (cum[i + r + 1] - cum[i - r]) / (2 * r + 1); }
    if (kind === "creek") for (let i = 0; i < n; i++) this.Y[i] = Math.min(raw[i], this.Y[i]) - 1.1;
    // curvature: + is turning right
    const m = Math.max(1, Math.round(3 / k.st));
    for (let i = m; i < n - m; i++) {
      const a = Math.atan2(this.X[i] - this.X[i - m], this.D[i] - this.D[i - m]), b = Math.atan2(this.X[i + m] - this.X[i], this.D[i + m] - this.D[i]); let q = b - a; if (q > Math.PI) q -= 6.28318; if (q < -Math.PI) q += 6.28318;
      this.Kv[i] = q / (m * k.st);
    }
    this.fx = [];
    if (kind === "trail" && land.src.crew) { this._berms(1); land.src.crew(this, land); } else if (kind === "trail" || kind === "path") this._build(o.g ?? 1, land); else if (kind === "track" && land.o.wide) this._bars(land);
  }
  /* waterbars: humps across an old grade to throw the water off it. More of them where it is steep */
  _bars(land) {
    const [ax, ad] = land.src.off(), R = mulberry32((Math.round(this.X[0] + ax) * 31 + Math.round(this.D[0] + ad) * 17) >>> 0), st = this.k.st; let i = Math.round((50 + 90 * R()) / st);
    while (i < this.N - 50 / st) { const g = Math.abs(this.Y[Math.min(this.N - 1, i + 8)] - this.Y[i]) / (8 * st); let b = 0; for (let j = Math.max(0, i - 6); j < Math.min(this.N, i + 10); j++) b = Math.max(b, Math.abs(this.Kv[j])); if (b < 0.03) { const h = 0.5 + 0.35 * R(); this.Y[i] += h; this.Y[i + 1] += h * 0.45; this.Y[i - 1] += h * 0.42; if (i > 2) this.Y[i - 2] -= 0.12; this.fx.push({ s: this.S[i], k: "bar", h }); } i += Math.round((g > 0.07 ? 55 + 70 * R() : 130 + 190 * R()) / st); }
  }
  /* what the trail crew added: berms on the corners, rollers, tables, drops */
  _berms(k) { const n = this.N, B = this.B, m = Math.round(2 / this.k.st); for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - m); j <= Math.min(n - 1, i + m); j++) { s += this.Kv[j]; c++; } B[i] = clamp((s / c) * 5.5, -0.5, 0.5) * k; } }
  _build(g, land) {
    const n = this.N, st = this.k.st, R = mulberry32(((this.X[0] * 13 + this.D[0] * 7 + this.len) | 0) >>> 0), named = this.kind === "trail";
    this._berms(named ? 1 : 0.6);
    if (!named) return;
    const slope = (i, l) => { const a = Math.min(n - 1, i + Math.round(l / st)); return (this.Y[a] - this.Y[i]) / Math.max(1, this.S[a] - this.S[i]); };
    const bend = (i, l) => { let q = 0; for (let j = i; j < Math.min(n, i + l / st); j++) q = Math.max(q, Math.abs(this.Kv[j])); return q; };
    const free = (i, l) => { for (let j = i; j < Math.min(n, i + l / st); j += 4) { const e = land.waysNear(this.X[j], this.D[j], this); if (e) return false; } return true; };
    let s = 26 + R() * 14;
    while (s < this.len - 34) {
      const i = Math.round(s / st), dn = -slope(i, 22), b = bend(i - 6 / st, 26);
      if (dn > 0.015 && b < 0.13 && free(i - 4, 30)) {
        const r = R(), big = g >= 2 ? 1.25 : g === 1 ? 1 : 0.7;
        if (r < 0.46) { // table: up, across, down
          const h = (0.95 + 0.45 * R()) * big, up = 4.6, fl = 3 + 4 * R() * big, dw = 6.5;
          this._add(s, up + fl + dw, (u) => (u < up ? h * Math.pow(u / up, 1.55) : u < up + fl ? h * (1 - 0.12 * ((u - up) / fl)) : h * 0.88 * (1 - sstep((u - up - fl) / dw))));
          this.fx.push({ s: s + up, k: "table", h }); s += up + fl + dw + 16 + R() * 34;
        } else if (r < 0.7 && dn > 0.05) { // drop: a lip, then nothing
          const h = (0.55 + 0.5 * R()) * big;
          this._add(s, 17, (u) => (u < 5 ? h * sstep(u / 5) * 0.8 : u < 6 ? h : u < 7 ? -h * 0.35 : -h * 0.35 * (1 - sstep((u - 7) / 10))));
          this.fx.push({ s: s + 6, k: "drop", h }); s += 17 + 18 + R() * 30;
        } else { // rollers, to pump
          const N_ = 3 + ((R() * 3) | 0), wl = 5.2;
          this._add(s, N_ * wl, (u) => 0.26 * big * (1 - Math.cos((u / wl) * 6.28318)));
          this.fx.push({ s, k: "rollers", h: 0.4 }); s += N_ * wl + 12 + R() * 26;
        }
      } else s += 7;
    }
  }
  _add(s0, len, f) { const st = this.k.st; for (let i = Math.ceil(s0 / st); i <= Math.min(this.N - 1, (s0 + len) / st); i++) this.Y[i] += f(Math.max(0, this.S[i] - s0)); }
  /* where on it is this point: index, distance along, distance off (right is +) */
  find(x, d, out, hint = -1, span = 40) {
    let b = 1e18, bi = 0, bu = 0; const i0 = hint < 0 ? 0 : Math.max(0, hint - span), i1 = hint < 0 ? this.N - 2 : Math.min(this.N - 2, hint + span);
    for (let i = i0; i <= i1; i++) { const ax = this.X[i], ad = this.D[i], ex = this.X[i + 1] - ax, ed = this.D[i + 1] - ad, l = ex * ex + ed * ed || 1, u = clamp(((x - ax) * ex + (d - ad) * ed) / l, 0, 1), px = ax + ex * u - x, pd = ad + ed * u - d, q = px * px + pd * pd; if (q < b) { b = q; bi = i; bu = u; } }
    const ex = this.X[bi + 1] - this.X[bi], ed = this.D[bi + 1] - this.D[bi];
    out.i = bi; out.u = bu; out.s = this.S[bi] + (this.S[bi + 1] - this.S[bi]) * bu; out.t = Math.sqrt(b) * ((x - this.X[bi]) * ed - (d - this.D[bi]) * ex >= 0 ? 1 : -1); out.th = Math.atan2(ex, ed); out.way = this;
    return out;
  }
  at(s, out) {
    const f = clamp(s / this.k.st, 0, this.N - 1.001); let i = f | 0;
    while (i > 0 && this.S[i] > s) i--; while (i < this.N - 2 && this.S[i + 1] < s) i++;
    const u = clamp((s - this.S[i]) / (this.S[i + 1] - this.S[i] || 1), 0, 1);
    out.x = this.X[i] + (this.X[i + 1] - this.X[i]) * u; out.d = this.D[i] + (this.D[i + 1] - this.D[i]) * u; out.th = Math.atan2(this.X[i + 1] - this.X[i], this.D[i + 1] - this.D[i]); out.i = i;
    return out;
  }
}

/* --- one ring of country: a square grid round the rider with a hole where something finer is ------- */
class Shell {
  constructor(land, cell, n, up, mat) {
    this.land = land; this.cell = cell; this.n = n; this.up = up; this.gen = null; this.cx = this.cd = 1e9;
    const v = (n + 1) * (n + 1), g = (this.geo = new THREE.BufferGeometry());
    this.P = new Float32Array(v * 3); this.Q = new Float32Array(v * 3); this.sP = new Float32Array(v * 3); this.sQ = new Float32Array(v * 3);
    g.setAttribute("position", new THREE.BufferAttribute(this.P, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.Q, 3));
    this.idx = new Uint32Array(n * n * 6); g.setIndex(new THREE.BufferAttribute(this.idx, 1)); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; land.group.add(this.mesh);
  }
  want(x, d) { const q = this.cell * 8; return [Math.round(x / q) * q, Math.round(d / q) * q]; }
  *build(cx, cd) {
    const { n, cell, sP, sQ, land } = this, src = land.src, h = (n * cell) / 2, c = new THREE.Color(), near = cell <= 16;
    for (let j = 0, k = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++, k += 3) {
        const x = cx - h + i * cell, d = cd - h + j * cell; let y = src.base(x, d); const t = src.can(x, d); src.tint(x, d, c, t, y);
        let lift = t > 2.5 ? t * this.up : 0;
        if (near && land.wayNear(x, d, 7)) { lift = 0; c.lerp(K.gravel, 0.55); }
        const w = src.wet ? src.wet(x, d) : -1e9; if (w > -1e8) { y = w; lift = 0; c.copy(src.sea); }
        const r = 0.9 + 0.2 * hash2(i * 3 + (cx / cell) * 3, j * 3 + (cd / cell) * 3, 2);
        sP[k] = x - cx; sP[k + 1] = y + lift + (lift ? (hash2(Math.round(x), Math.round(d), 5) - 0.5) * lift * 0.5 : 0) - land.drop(cell); sP[k + 2] = -(d - cd); sQ[k] = c.r * r; sQ[k + 1] = c.g * r; sQ[k + 2] = c.b * r;
      }
      if (j % 4 === 3) yield;
    }
    this.P.set(sP); this.Q.set(sQ); this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
    this.cx = cx; this.cd = cd; this.mesh.position.set(cx, 0, -cd); this.hole = ""; this.geo.boundingSphere = null;
  }
  /* leave out what is drawn finer */
  cut(x0, d0, x1, d1) {
    const key = x0 + "," + d0 + "," + x1 + "," + d1; if (this.hole === key || this.cx > 1e8) return; this.hole = key;
    const { n, cell, idx } = this, h = (n * cell) / 2; let k = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.cx - h + i * cell, d = this.cd - h + j * cell;
      if (x >= x0 && x + cell <= x1 && d >= d0 && d + cell <= d1) continue;
      const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, e = c + 1;
      if ((i + j) & 1) { idx[k++] = a; idx[k++] = b; idx[k++] = e; idx[k++] = a; idx[k++] = e; idx[k++] = c; } else { idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = b; idx[k++] = e; idx[k++] = c; }
    }
    this.geo.index.needsUpdate = true; this.geo.setDrawRange(0, k);
  }
}

const Q = { way: null, w: 0, t: 0, i: 0, u: 0 };

export class Land {
  constructor(scene, src, o = {}) {
    this.src = src; this.o = o; src.land = this;
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.cells = new Map(); this.ways = []; this.chunks = new Map(); this.ob = new Map(); this.queue = [];
    this.q = Q;
    const ft = floorTex(), dt = dirtTex();
    this.groundMat = lambert({ map: ft }); this.ribMat = lambert({ map: dt, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    this.propMat = lambert(); this.treeMat = lambert(); this.leafMat = lambert({ side: THREE.DoubleSide });
    this.farMat = capFog(lambert(), o.fogCap || "0.94");
    this.geo = { fir: firGeo(), firL: firGeo(1), cedar: cedarGeo(), cedarL: cedarGeo(1), alder: alderGeo(), alderL: alderGeo(1), regen: regenGeo(), fern: fernGeo(), bush: bushGeo(), weed: bushGeo(0x5a7a3c, 0xb0609a), stump: stumpGeo(), cut: cutGeo(), log: logGeo(), rock: rockGeo() };
    this.shells = [16, 64, 256].map((c, i) => new Shell(this, c, i ? 128 : 144, [0.82, 0.85, 0.9][i], this.farMat));
    if (o.wide) this.shells.push(new Shell(this, 1024, 128, 0.9, this.farMat));
    this.center = [1e9, 1e9]; this.trees = 0;
  }
  drop(c) { return c === 16 ? 0.7 : c === 64 ? 3 : c === 256 ? 10 : 30; }

  /* --- ways ------------------------------------------------------------------------------------- */
  add(w) {
    w.id = this.ways.push(w) - 1;
    const r = w.hw + (w.kind === "trail" || w.kind === "path" ? 4.5 : w.kind === "creek" ? 6 : 15);
    for (let i = 0; i < w.N; i++) {
      const a = Math.floor((w.X[i] - r) / CELL), b = Math.floor((w.X[i] + r) / CELL), c = Math.floor((w.D[i] - r) / CELL), e = Math.floor((w.D[i] + r) / CELL);
      for (let p = a; p <= b; p++) for (let q = c; q <= e; q++) {
        const k = ckey(p, q); let L = this.cells.get(k); if (!L) this.cells.set(k, (L = []));
        const l = L[L.length - 1]; if (l && l.w === w && i <= l.b + 2) l.b = i; else L.push({ w, a: Math.max(0, i - 1), b: i });
      }
    }
    return w;
  }
  drop_(w) { w.dead = true; }
  /* is some way (not this one) close to here */
  waysNear(x, d, not, r = 5) { const L = this.cells.get(ckey(Math.floor(x / CELL), Math.floor(d / CELL))); if (!L) return null; for (const e of L) if (e.w !== not && e.w.kind !== "creek") for (let i = e.a; i <= e.b; i += 2) if (Math.abs(e.w.X[i] - x) < r + e.w.hw && Math.abs(e.w.D[i] - d) < r + e.w.hw) return e.w; return null; }
  wayNear(x, d, r) { const L = this.cells.get(ckey(Math.floor(x / CELL), Math.floor(d / CELL))); if (!L) return false; for (const e of L) if (roadish(e.w.kind)) for (let i = e.a; i <= e.b; i++) { const p = e.w.X[i] - x, q = e.w.D[i] - d; if (p * p + q * q < r * r) return true; } return false; }

  /* --- the surface everything rides on ------------------------------------------------------------ */
  heightAt(x, d) {
    let y = this.src.base(x, d);
    Q.way = null; Q.w = 0; Q.t = 1e9;
    const L = this.cells.get(ckey(Math.floor(x / CELL), Math.floor(d / CELL)));
    if (L) {
      let sw = 0, sy = 0, mw = 0, mq = 0;
      for (let li = 0; li < L.length; li++) {
        const e = L[li], w = e.w, X = w.X, D = w.D, end = Math.min(e.b, w.N - 2); if (w.dead) continue;
        let b = 1e18, bi = 0, bu = 0;
        for (let i = e.a; i <= end; i++) {
          const ax = X[i], ad = D[i], ex = X[i + 1] - ax, ed = D[i + 1] - ad, px = x - ax, pd = d - ad; let u = (px * ex + pd * ed) / (ex * ex + ed * ed || 1); if (u < 0) u = 0; else if (u > 1) u = 1;
          const qx = px - ex * u, qd = pd - ed * u, q = qx * qx + qd * qd; if (q < b) { b = q; bi = i; bu = u; }
        }
        const t = Math.sqrt(b), hw = w.hw; if (t > hw + 15) continue;
        const Yb = w.Y[bi] + (w.Y[bi + 1] - w.Y[bi]) * bu, off = Yb - y, bank = w.bk + Math.abs(off) * w.bs;
        let k = t <= hw ? 1 : 1 - (t - hw) / bank; if (k <= 0) continue; k = k * k * (3 - 2 * k);
        const sd = (x - X[bi]) * (D[bi + 1] - D[bi]) - (d - D[bi]) * (X[bi + 1] - X[bi]) >= 0 ? t : -t;
        let yb = Yb; const B = w.B[bi] + (w.B[bi + 1] - w.B[bi]) * bu, kd = w.kind;
        if (kd === "trail" || kd === "path") { const c = sd < -hw - 0.7 ? -hw - 0.7 : sd > hw + 0.7 ? hw + 0.7 : sd; yb += -B * c + 0.05 * Math.min(1.4, (t * t) / (hw * hw)) - 0.05; } else if (kd !== "creek") yb -= 0.022 * Math.min(t, hw + 1);
        const ww = k * k * w.pr; sw += ww; sy += ww * yb; if (k > mw) mw = k;
        const mm = k * w.pr; if (kd !== "creek" && (mm > mq || (mm === mq && t < Math.abs(Q.t)))) { mq = mm; Q.way = w; Q.w = k; Q.t = sd; Q.i = bi; Q.u = bu; }
      }
      if (sw > 0) y += (sy / sw - y) * mw;
    }
    return this.src.top ? this.src.top(x, d, y) : y;
  }

  /* --- chunks ------------------------------------------------------------------------------------- */
  reset() {
    for (const c of this.chunks.values()) this._free(c);
    this.chunks.clear(); this.ob.clear(); this.queue = []; this.center = [1e9, 1e9];
    for (const s of this.shells) { s.gen = null; s.cx = s.cd = 1e9; s.geo.setDrawRange(0, 0); }
  }
  clearWays() { this.ways = []; this.cells.clear(); }
  update(x, d, ms = 3, all = false) {
    const ci = Math.floor(x / CS), cj = Math.floor(d / CS), t0 = performance.now(), late = () => !all && performance.now() - t0 > ms;
    if (ci !== this.center[0] || cj !== this.center[1]) {
      this.center = [ci, cj];
      for (const [k, c] of this.chunks) if (Math.abs(c.i - ci) > NEAR + 1 || Math.abs(c.j - cj) > NEAR + 1) { this._free(c); this.chunks.delete(k); }
      this.queue = [];
      for (let i = -NEAR; i <= NEAR; i++) for (let j = -NEAR; j <= NEAR; j++) if (!this.chunks.has(ckey(ci + i, cj + j))) this.queue.push([ci + i, cj + j, i * i + j * j]);
      this.queue.sort((a, b) => b[2] - a[2]);
    }
    while (this.queue.length && !late()) { const [i, j] = this.queue.pop(); this.chunks.set(ckey(i, j), this._chunk(i, j)); }
    for (const c of this.chunks.values()) {
      const r = Math.max(Math.abs((c.i + 0.5) * CS - x), Math.abs((c.j + 0.5) * CS - d)), lod = r < 105 ? 0 : 1;
      if (lod !== c.lod) { c.lod = lod; for (const m of c.tr) m.geometry = lod ? this.geo[m.kind + "L"] || this.geo[m.kind] : this.geo[m.kind]; for (const m of c.un) m.visible = !lod; }
    }
    // rings of coarser country, one row at a time
    for (const s of this.shells) {
      const [wx, wd] = s.want(x, d);
      if (!s.gen && (wx !== s.cx || wd !== s.cd)) { s.gen = s.build(wx, wd); }
      while (s.gen && !late()) if (s.gen.next().done) s.gen = null;
    }
    const ready = !this.queue.length, S = this.shells, c0 = (ci - NEAR) * CS, c1 = (ci + NEAR + 1) * CS, e0 = (cj - NEAR) * CS, e1 = (cj + NEAR + 1) * CS;
    if (ready) S[0].cut(c0, e0, c1, e1); else if (S[0].hole === "") S[0].cut(0, 0, 0, 0);
    for (let i = 1; i < S.length; i++) { const p = S[i - 1], h = (p.n * p.cell) / 2; if (p.cx < 1e8) { const o = S[i].cell; S[i].cut(p.cx - h + o * 0.1, p.cd - h + o * 0.1, p.cx + h - o * 0.1, p.cd + h - o * 0.1); } }
  }
  get busy() { return this.queue.length > 0 || this.shells.some((s) => s.gen); }
  _free(c) {
    this.group.remove(c.g); c.g.traverse((m) => { if (m.isInstancedMesh) m.dispose(); else if (m.geometry && m.own) m.geometry.dispose(); });
    for (const k of c.keys) this.ob.delete(k);
    if (this.src.free) this.src.free(c);
  }
  _ob(c, o) { const k = ckey(Math.floor(o.x / CELL), Math.floor(o.d / CELL)); let L = this.ob.get(k); if (!L) { this.ob.set(k, (L = [])); c.keys.push(k); } L.push(o); return o; }
  /* everything solid within a cell of here */
  near(x, d, out) { out.length = 0; const a = Math.floor(x / CELL), b = Math.floor(d / CELL); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const L = this.ob.get(ckey(i, j)); if (L) out.push(L); } if (this.extra && this.extra.length) out.push(this.extra); return out; }

  _chunk(ci, cj) {
    const x0 = ci * CS, d0 = cj * CS, src = this.src, g = new THREE.Group(), c = { i: ci, j: cj, g, tr: [], un: [], keys: [], lod: -1, x0, d0 };
    g.position.set(x0, 0, -d0);
    // ground. Nothing that is built on stilts counts until the rider gets there
    this.low = true;
    const n = GN + 1, P = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), H = new Float32Array(n * n), T = new Float32Array(n * n), col_ = new THREE.Color(), idx = new Uint16Array(GN * GN * 6);
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
      const x = x0 + i * STEP, d = d0 + j * STEP; let y = this.heightAt(x, d); const w = Q.way, at = Math.abs(Q.t), t = src.can(x, d);
      src.floor(x, d, col_, t, y);
      if (w) { const r = at - w.hw; if (r < 6) { const ry = w.Y[Q.i] + (w.Y[Math.min(w.N - 1, Q.i + 1)] - w.Y[Q.i]) * Q.u; if (roadish(w.kind) && r < 3.9 && y > ry + 0.1) y = ry + 0.1; y -= 0.3 * (1 - sstep((r - 1.4) / 2.4)); if (roadish(w.kind)) col_.lerp(paved(w.kind) ? K.grass : K.dirt, 0.7 * (1 - sstep((r - 0.5) / 5))); else col_.lerp(K.needle, 0.7 * (1 - sstep((r - 0.2) / 2.2))); } }
      P[k * 3] = i * STEP; P[k * 3 + 1] = y; P[k * 3 + 2] = -j * STEP; H[k] = y; T[k] = t; const r = 0.88 + 0.24 * hash2(Math.round(x * 5), Math.round(d * 5), 1); col[k * 3] = col_.r * r; col[k * 3 + 1] = col_.g * r; col[k * 3 + 2] = col_.b * r; uv[k * 2] = x / 7; uv[k * 2 + 1] = d / 7;
    }
    for (let j = 0, k = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const a = j * n + i, b = a + 1, e = a + n, f = e + 1; if ((i + j) & 1) { idx[k++] = a; idx[k++] = b; idx[k++] = f; idx[k++] = a; idx[k++] = f; idx[k++] = e; } else { idx[k++] = a; idx[k++] = b; idx[k++] = e; idx[k++] = b; idx[k++] = f; idx[k++] = e; } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(geo, this.groundMat); m.own = true; g.add(m);
    this._ribbons(c); this._grow(c, T);
    if (src.decor) src.decor(c, this);
    this.low = false;
    this.group.add(g);
    return c;
  }
  /* trails and roads: strips laid on the real surface, finer than the ground round them */
  _ribbons(c) {
    const { x0, d0 } = c, seen = new Set(), pos = [], col = [], uv = [], idx = [], cc = new THREE.Color();
    for (let i = 0; i < CS / CELL; i++) for (let j = 0; j < CS / CELL; j++) { const L = this.cells.get(ckey(c.i * (CS / CELL) + i, c.j * (CS / CELL) + j)); if (L) for (const e of L) if (!e.w.dead) seen.add(e.w); }
    for (const w of seen) {
      if (w.kind === "creek") continue;
      const hw = w.hw, single = w.kind === "trail" || w.kind === "path", half = single ? [[0], [hw * 0.62], [hw + 0.55], [hw + 1.5]] : w.o.walk ? [[0.17, "line"], [0.2, "tar"], [hw + 0.34, "tar"], [hw + 0.35, "kerb"], [hw + 0.6, "walk"], [hw + 3, "walk"], [hw + 3.3, "bank"], [hw + 4.8, "bank"]] : w.kind === "street" ? [[0], [hw + 0.2], [hw + 0.7, "edge"], [hw + 2.6, "bank"], [hw + 4.8, "bank"]] : paved(w.kind) ? [[0.15, "line"], [0.18, "tar"], [hw - 0.42, "tar"], [hw - 0.4, w.kind === "highway" ? "white" : "tar"], [hw - 0.24, w.kind === "highway" ? "white" : "tar"], [hw - 0.22, "tar"], [hw + 0.2, "tar"], [hw + 0.9, "edge"], [hw + 2.6, "bank"], [hw + 4.8, "bank"]] : [[0], [hw * 0.28], [hw * 0.66], [hw + 0.3], [hw + 1.4], [hw + 2.8, "bank"], [hw + 4.8, "bank"]],
        cols = [...half.slice().reverse().map(([t, k]) => [-t, k]), ...(half[0][0] ? half : half.slice(1))];
      const m = cols.length; let prev = -1, lastI = -9;
      for (let i = 0; i < w.N; i++) {
        const nx = i < w.N - 1 ? (w.X[i] + w.X[i + 1]) / 2 : w.X[i], nd = i < w.N - 1 ? (w.D[i] + w.D[i + 1]) / 2 : w.D[i], inside = nx >= x0 && nx < x0 + CS && nd >= d0 && nd < d0 + CS && i < w.N - 1;
        if (!inside && lastI !== i - 1) continue;
        // a row across the way at i
        const a = Math.max(0, i - 1), b = Math.min(w.N - 1, i + 1), tx = w.X[b] - w.X[a], td = w.D[b] - w.D[a], tl = Math.hypot(tx, td) || 1, rx = td / tl, rd = -tx / tl, base = pos.length / 3;
        for (let q = 0; q < m; q++) {
          const [t, tag] = cols[q], x = w.X[i] + rx * t, d = w.D[i] + rd * t, e = q === 0 || q === m - 1; let y = this.heightAt(x, d) + (e ? -0.42 : w.k.lift + (single ? 0 : 0.01)); const o = Q.way; if (o && o !== w && o.kind !== "creek" && o.pr >= w.pr && Math.abs(Q.t) < o.hw + 0.9 && (tag === "bank" || o.pr > w.pr)) y -= tag === "bank" ? 0.5 : 0.05; // somebody else's road: tuck under it
          if (tag === "bank") { this.src.floor(x, d, cc, this.src.can(x, d), y); if (!paved(w.kind)) cc.lerp(K.dirt, e ? 0.15 : 0.4); } else this.src.surface(w, t, w.S[i], cc, tag, m);
          if (tag === "walk" || tag === "kerb") y += 0.13;
          const s = 0.9 + 0.2 * hash2(i, q, w.id); pos.push(x - x0, y, -(d - d0)); col.push(cc.r * s, cc.g * s, cc.b * s); uv.push(t / 2.2, w.S[i] / 4.4);
        }
        if (prev >= 0 && lastI === i - 1) for (let q = 0; q < m - 1; q++) { const a0 = prev + q, b0 = base + q; idx.push(a0, a0 + 1, b0 + 1, a0, b0 + 1, b0); }
        prev = base; lastI = inside ? i : -9;
      }
    }
    if (!idx.length) return;
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, this.ribMat); mesh.own = true; mesh.renderOrder = 1; c.g.add(mesh);
  }
  /* what grows here, and what fell over */
  _grow(c) {
    const { x0, d0 } = c, src = this.src, S = 6, sets = {}, M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), put = (k, x, y, d, sx, sy, sz, ry, rx = 0, rz = 0) => { (sets[k] = sets[k] || []).push(M.compose(p.set(x - x0, y, -(d - d0)), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz)).toArray()); };
    const clear = (r) => { const w = Q.way; return !w || Math.abs(Q.t) > w.hw + (roadish(w.kind) ? 1.4 : 0.55) + r; };
    const i0 = Math.ceil(x0 / S), i1 = Math.ceil((x0 + CS) / S), j0 = Math.ceil(d0 / S), j1 = Math.ceil((d0 + CS) / S), ov = this.o.scale || 1, [ax, ad] = src.off ? src.off() : [0, 0];
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
      const I = i + Math.round(ax / S), J = j + Math.round(ad / S), a = hash2(I, J, 21), b = hash2(I, J, 22), r = hash2(I, J, 23), r2 = hash2(I, J, 24), x = i * S + (a - 0.5) * 5, d = j * S + (b - 0.5) * 5;
      if (x < x0 || x >= x0 + CS || d < d0 || d >= d0 + CS) continue;
      const can = src.can(x, d), h = src.tree(x, d, can, r), y0 = this.heightAt(x, d), wq = Q.way, wt = Math.abs(Q.t), y = y0 - 0.1;
      if (src.wet && src.wet(x, d) > -1e8) continue;
      if (src.blocked && src.blocked(x, d, 3)) continue;
      if (h > 7) {
        const R = 0.09 + h * 0.0135; if (!clear(R + 0.35)) continue;
        const road = wq && roadish(wq.kind) && wt < 13, wetK = vnoise((x + ax) / 60, (d + ad) / 60, 31), kind = (road && r2 < 0.55 && h < 24) || (h < 15 && r2 < 0.2 && y < 700) ? "alder" : wetK > 0.56 && r2 < 0.75 && y < 750 ? "cedar" : "fir", w = kind === "fir" ? h * (0.9 + 0.35 * r2) * (y > 850 ? 0.72 : 1) : h * (0.95 + 0.3 * r2);
        put(kind, x, y, d, w, h, w, a * 6.28, (b - 0.5) * 0.05, (r - 0.5) * 0.05);
        this._ob(c, { t: TREE, x, d, y, r: R, h, s: 1, w: w * 0.13, up: kind === "fir" ? 0.36 * h : kind === "cedar" ? 0.13 * h : 0.45 * h, flag: 0 });
      } else if (h > 1.2) { if (clear(0.7)) { put("regen", x, y, d, h, h, h, a * 6.28); if (h > 3.5) this._ob(c, { t: TREE, x, d, y, r: 0.12, h, s: 1, w: h * 0.25, up: 0, flag: 0 }); } }
      // under them
      const under = can > 5, low = y < 900;
      if (r2 > 0.3 && low && clear(0.25)) put("fern", x + 1.6 * (a - 0.5), y0 - 0.05, d + 1.6, 0.75 + 0.7 * r, 0.7 + 0.55 * a, 0.75 + 0.7 * r, r * 6.28);
      for (let k = 0; k < 3; k++) {
        const u = hash2(I * 3 + k, J, 40), v = hash2(I, J * 3 + k, 41), X = i * S + (u - 0.5) * S, D = j * S + (v - 0.5) * S, z = hash2(I * 3 + k, J * 5, 42);
        if (X < x0 || X >= x0 + CS || D < d0 || D >= d0 + CS || z > (under ? 0.5 : 0.62)) continue;
        const Y = this.heightAt(X, D); if (src.wet && src.wet(X, D) > -1e8) continue; if (src.blocked && src.blocked(X, D, 1)) continue; if (!clear(0.12)) continue;
        if (under) put(z < 0.34 && low ? "fern" : "bush", X, Y - 0.06, D, 0.6 + 0.7 * u, 0.55 + 0.6 * v, 0.6 + 0.7 * u, z * 40);
        else if (!src.lawn || !src.lawn(X, D)) put(z < 0.08 && low ? "weed" : "bush", X, Y - 0.08, D, 0.5 + 0.8 * u, 0.5 + 0.7 * v, 0.5 + 0.8 * u, z * 40);
      }
      const z = hash2(I, J, 25);
      if (src.lawn && src.lawn(x, d)) continue;
      if (z < (src.stumps || 0.028) && under && low) { if (clear(1.5)) { const k = 0.7 + 0.5 * r; put("stump", x + 2, this.heightAt(x + 2, d) - 0.1, d, k, k * (0.8 + 0.5 * a), k, r * 6.28); if (clear(1.3 * k)) this._ob(c, { t: STUMP, x: x + 2, d, y: y0, r: 1.05 * k, h: 1.5 * k, s: 1, flag: 0 }); } }
      else if (z < 0.09 && !under && src.block) { if (clear(0.5)) { put("cut", x, y0, d, 0.8 + r, 0.8 + a, 0.8 + r, r * 6); this._ob(c, { t: STUMP, x, d, y: y0, r: 0.4, h: 0.55, s: 1, flag: 0 }); } }
      else if (z < 0.13) {
        const L = 4 + 9 * r, sn = Math.sin(a * 6.28), cs = Math.cos(a * 6.28), X = x + sn * L * 0.5, D = d + cs * L * 0.5; let ok = true;
        for (const f of [-0.55, 0, 0.55]) { this.heightAt(X + sn * L * f, D + cs * L * f); if (!clear(0.6)) ok = false; }
        if (ok) { const ya = this.heightAt(X - sn * L * 0.45, D - cs * L * 0.45), yb = this.heightAt(X + sn * L * 0.45, D + cs * L * 0.45), k = 0.6 + 0.8 * r2; put("log", X, (ya + yb) / 2 - 0.05, D, L, k, k, a * 6.28 - Math.PI / 2, 0, 0); const l = sets.log, mm = M.compose(p.set(X - x0, (ya + yb) / 2 - 0.05, -(D - d0)), q.setFromEuler(e.set(0, a * 6.28 - Math.PI / 2, Math.atan2(yb - ya, L * 0.9), "YXZ")), s.set(L, k, k)); l[l.length - 1] = mm.toArray(); }
      } else if (z < 0.17 + (y > 800 ? 0.1 : 0)) { const k = 0.35 + 1.1 * r * r; if (clear(k)) { put("rock", x, y0 - 0.1, d, k * (0.9 + 0.5 * a), k, k * (0.9 + 0.5 * b), r2 * 6.28); if (k > 0.5) this._ob(c, { t: ROCK, x, d, y: y0, r: k * 0.95, h: k * 0.8, s: 1, flag: 0 }); } }
    }
    const big = { fir: 1, cedar: 1, alder: 1, regen: 1 };
    for (const k in sets) {
      const L = sets[k], m = new THREE.InstancedMesh(this.geo[k], k === "fern" ? this.leafMat : k === "log" || k === "rock" || k === "stump" || k === "cut" ? this.propMat : this.treeMat, L.length);
      L.forEach((a, i) => m.instanceMatrix.array.set(a, i * 16)); m.kind = k;
      const hs = this.o.hs || 30; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(CS / 2, this.src.base(x0 + CS / 2, d0 + CS / 2) + hs / 3, -CS / 2), 62 + (big[k] ? hs * 0.6 : 8));
      c.g.add(m); (big[k] ? c.tr : c.un).push(m);
    }
  }
}
