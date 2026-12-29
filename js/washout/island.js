/* WASHOUT — Vancouver Island, all of it. Heights, tree cover, satellite colour, every
   mapped road, lake and river, cut into 8 km tiles that arrive as you ride toward them.
   What is real and what is filled in is written down in the README. */
import * as THREE from "../vendor/three.module.min.js";
import { Land, Way, KIND, paved, roadish, WALL, TREE, CS } from "./land.js";
import { K, C, PAL, hash2, vnoise, sstep, box, flat, paint, merge, boards, rig, lambert } from "./kit.js";
import { Cumberland } from "./cumberland.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const T = 200, S = 40, TM = T * S, N = 800, KINDS = ["highway", "avenue", "street", "main", "track", "alley", "path", "street"];
export const ISLE = { w: 384000, d: 291200, tx: 48, ty: 37 };
const URL_ = "/data/washout/island/";
const inPoly = (P, x, d) => { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if (P[i + 1] > d !== P[j + 1] > d && x < ((P[j] - P[i]) * (d - P[i + 1])) / (P[j + 1] - P[i + 1]) + P[i]) c = !c; return c; };
const gunzip = async (b) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
async function pixels(bytes, w, h) { const im = await createImageBitmap(new Blob([bytes], { type: "image/webp" })), cv = document.createElement("canvas"); cv.width = w; cv.height = h; const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(im, 0, 0, w, h); return cx.getImageData(0, 0, w, h).data; }
const LUT = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LUT[i] = c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }

export class Island {
  constructor(scene) {
    this.ready = false; this.name = "island"; this.sea = C(0x3f5f66); this.block = true;
    this.world = new Land(scene, this, { hs: 50, wide: true, fogCap: "0.9" }); this.group = this.world.group; this.live = new THREE.Group(); this.group.add(this.live);
    this.ox = this.od = 0; this.H = new Float32Array(N * N); this.Cn = new Uint8Array(N * N); this.R = new Uint8Array(N * N * 3); this.own = new Int32Array(16).fill(-1);
    this.tiles = new Map(); this.town = new Set(); this.traffic = []; this.raw = []; this.medLen = {}; this.trails = []; this.sx = 0;
    const m = lambert({ color: 0xffffff }), g = new THREE.PlaneGeometry(90000, 90000, 1, 1); g.rotateX(-Math.PI / 2); paint(g, flat(this.sea)); this.ocean = new THREE.Mesh(g, m); this.ocean.frustumCulled = false; this.group.add(this.ocean);
    this.watMat = lambert(); this.signs = new Map();
  }
  async load() {
    if (this.ready) return; if (this._p) return this._p;
    this._p = (async () => {
      const get = async (u, t) => { const r = await fetch(URL_ + u + "?v=1"); if (!r.ok) throw new Error(u); return t ? r.json() : r.arrayBuffer(); };
      const [m, h, far] = await Promise.all([get("island.json", 1), get("heights.bin"), get("far.webp")]);
      this.m = m; this.have = new Set(m.tiles); const o = m.over, a = new Uint8Array(await gunzip(h)), n = o.nx * o.ny; this.O = new Float32Array(n);
      for (let j = 0, k = 0; j < o.ny; j++) for (let i = 0; i < o.nx; i++, k++) { const z = a[k] | (a[k + n] << 8), r = (z >>> 1) ^ -(z & 1), p = i ? this.O[k - 1] : 0, q = j ? this.O[k - o.nx] : 0, w = i && j ? this.O[k - o.nx - 1] : 0; this.O[k] = r + p + q - w; }
      for (let k = 0; k < n; k++) this.O[k] = this.O[k] / o.k - 12;
      this.OC = await pixels(far, o.nx, o.ny); this.ready = true;
    })();
    this._p.catch(() => { this._p = null; }); return this._p;
  }
  /* --- tiles --------------------------------------------------------------------------------------- */
  key(tx, ty) { return tx * 64 + ty; }
  async tile(tx, ty) {
    const k = this.key(tx, ty); if (this.tiles.has(k)) return this.tiles.get(k).p; if (!this.have.has(k)) return null;
    const t = { tx, ty, ways: [], lakes: [], rivers: [], bridges: [], on: false }; this.tiles.set(k, t);
    t.p = (async () => {
      const r = await fetch(URL_ + tx + "_" + ty + ".bin?v=1"); if (!r.ok) throw new Error("tile"); const buf = await r.arrayBuffer(), gz = new Uint32Array(buf, 0, 1)[0], px = await pixels(new Uint8Array(buf, 4 + gz), T, T), a = await gunzip(new Uint8Array(buf, 4, gz));
      const hd = new Uint32Array(a, 0, 10), B = new Uint8Array(a, 40), n = T * T; let o = hd[0]; const names = ["", ...JSON.parse(new TextDecoder().decode(B.subarray(o, o + hd[1])))]; o += hd[1];
      t.h = new Float32Array(n); const q = new Int32Array(n);
      for (let j = 0, i = 0; j < T; j++) for (let c = 0; c < T; c++, i++) { const z = B[i] | (B[i + n] << 8), v = (z >>> 1) ^ -(z & 1); q[i] = v + (c ? q[i - 1] : 0) + (j ? q[i - T] : 0) - (c && j ? q[i - T - 1] : 0); t.h[i] = q[i] / 2 - 12; }
      t.c = B.slice(n * 2, n * 3); t.px = px;
      let e; const var_ = () => { let v = 0, s = 1, b; do { b = B[o++]; v += (b & 127) * s; s *= 128; } while (b & 128); return v % 2 ? -(v + 1) / 2 : v / 2; }, poly = () => { const m = var_(), P = new Float64Array(m * 2); let x = 0, y = 0; for (let i = 0; i < m; i++) { x += var_(); y += var_(); P[i * 2] = tx * TM + x / 2; P[i * 2 + 1] = ty * TM + y / 2; } return P; };
      for (let i = 0; i < hd[2]; i++) { const kd = B[o++], w = { k: kd, n: names[var_()], P: poly() }; let x0 = 1e9, x1 = -1e9, d0 = 1e9, d1 = -1e9; for (let j = 0; j < w.P.length; j += 2) { x0 = Math.min(x0, w.P[j]); x1 = Math.max(x1, w.P[j]); d0 = Math.min(d0, w.P[j + 1]); d1 = Math.max(d1, w.P[j + 1]); } Object.assign(w, { x0, x1, d0, d1 }); t.ways.push(w); }
      for (let i = 0; i < hd[4]; i++) { const l = { n: names[var_()], y: var_() / 10, P: poly(), holes: [] }; for (let h = var_(); h > 0; h--) l.holes.push(poly()); l.x0 = l.d0 = 1e9; l.x1 = l.d1 = -1e9; for (let j = 0; j < l.P.length; j += 2) { l.x0 = Math.min(l.x0, l.P[j]); l.x1 = Math.max(l.x1, l.P[j]); l.d0 = Math.min(l.d0, l.P[j + 1]); l.d1 = Math.max(l.d1, l.P[j + 1]); } t.lakes.push(l); }
      for (let i = 0; i < hd[6]; i++) { const kd = B[o++], w = { r: kd, n: names[var_()], P: poly() }; w.x0 = w.d0 = 1e9; w.x1 = w.d1 = -1e9; for (let j = 0; j < w.P.length; j += 2) { w.x0 = Math.min(w.x0, w.P[j]); w.x1 = Math.max(w.x1, w.P[j]); w.d0 = Math.min(w.d0, w.P[j + 1]); w.d1 = Math.max(w.d1, w.P[j + 1]); } t.rivers.push(w); }
      for (let i = 0; i < hd[8]; i++) { const x = tx * TM + var_() / 2, d = ty * TM + var_() / 2, th = (B[o++] / 128) * Math.PI; t.bridges.push({ x, d, th, k: B[o++], r: B[o++] }); }
      t.ok = true; return t;
    })();
    t.p.catch(() => { this.tiles.delete(k); }); return t.p;
  }
  /* lay a tile into the window the ground is read from */
  _lay(t) {
    const sx = (t.tx & 3) * T, sy = (t.ty & 3) * T, slot = (t.tx & 3) + (t.ty & 3) * 4;
    for (let j = 0; j < T; j++) { const o = (sy + j) * N + sx, i = j * T; this.H.set(t.h.subarray(i, i + T), o); this.Cn.set(t.c.subarray(i, i + T), o); for (let c = 0; c < T; c++) { const p = (i + c) * 4, q = (o + c) * 3; this.R[q] = t.px[p]; this.R[q + 1] = t.px[p + 1]; this.R[q + 2] = t.px[p + 2]; } }
    this.own[slot] = this.key(t.tx, t.ty); t.on = true; this._lakes(t);
  }
  _lakes(t) {
    if (!t.lakes.length) return; const P = [], bx = t.tx * TM, bd = t.ty * TM;
    for (const l of t.lakes) {
      const s = new THREE.Shape(), ring = (p, q) => { for (let i = 0; i < p.length; i += 2) i ? q.lineTo(p[i] - bx, p[i + 1] - bd) : q.moveTo(p[0] - bx, p[1] - bd); return q; }; ring(l.P, s); for (const h of l.holes) s.holes.push(ring(h, new THREE.Path()));
      const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, l.y, 0); P.push(paint(g, (c, x, y, z, cx, cy, cz) => c.copy(this.sea).multiplyScalar(0.92 + 0.2 * hash2(Math.round(cx), Math.round(cz), 2))));
    }
    t.mesh = new THREE.Mesh(merge(P), this.watMat); t.mesh.position.set(bx - this.ox, 0, -(bd - this.od)); this.group.add(t.mesh);
  }
  _tiles(gx, gd, r = 9000) {
    const need = []; for (let tx = Math.floor((gx - r) / TM); tx <= Math.floor((gx + r) / TM); tx++) for (let ty = Math.floor((gd - r) / TM); ty <= Math.floor((gd + r) / TM); ty++) if (this.have.has(this.key(tx, ty))) need.push([tx, ty]);
    return need;
  }
  /* go there: loads what is needed first. gx, gd are island metres */
  async open(gx, gd) {
    await this.load(); const L = this._tiles(gx, gd, 5000); await Promise.all(L.map(([a, b]) => this.tile(a, b)));
    for (const t of this.tiles.values()) { if (t.mesh) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh = null; } t.on = false; } this.own.fill(-1);
    this.ox = Math.round(gx / 1200) * 1200; this.od = Math.round(gd / 1200) * 1200; // a multiple of every grid in use, so the trees stay put
    this.world.clearWays(); this.world.reset(); this.town.clear(); this.raw = []; this.live.children.slice().forEach((m) => this.live.remove(m)); this.traffic = []; this.world.extra = []; for (const s of this.signs.values()) this.group.remove(s); this.signs.clear();
    for (const [a, b] of L) { const t = this.tiles.get(this.key(a, b)); if (t && t.ok) this._on(t); }
    this._ways(gx - this.ox, gd - this.od, 1e9, 760);
  }
  _on(t) { this._lay(t); for (const w of t.ways) { w.w = null; this.raw.push(w); } for (const w of t.rivers) { w.w = null; w.river = 1; this.raw.push(w); } }
  _off(t) { if (t.mesh) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh = null; } const own = new Set([...t.ways, ...t.rivers]); for (const w of own) if (w.w) { w.w.dead = true; w.w = null; } this.raw = this.raw.filter((w) => !own.has(w)); t.on = false; this.tiles.delete(this.key(t.tx, t.ty)); }
  /* turn lines on a map into roads with a grade, a little before you get to them */
  _ways(x, d, ms, r = 900) {
    const t0 = performance.now(), gx = x + this.ox, gd = d + this.od, L = [];
    for (const w of this.raw) { if (w.w) continue; const q = Math.max(w.x0 - gx, gx - w.x1, w.d0 - gd, gd - w.d1, 0); if (q < r) L.push([q, w]); }
    L.sort((a, b) => a[0] - b[0]); let n = 0;
    for (const [, w] of L) {
      const p = new Array(w.P.length); for (let i = 0; i < p.length; i += 2) { p[i] = w.P[i] - this.ox; p[i + 1] = w.P[i + 1] - this.od; }
      const k = w.river ? "creek" : KINDS[w.k], o = w.river ? { hw: w.r ? 7 : 1.4 } : { resi: w.k === 7, hw: w.k === 7 ? 3.1 : w.k === 4 ? 2 + 0.7 * hash2(p[0] | 0, p[1] | 0, 3) : 0 }, y = new Way(k, w.n, p, this.world, this.opt ? this.opt(w, o) : o); w.w = y; y.raw = w; if (this.made) this.made(y); this.world.add(y); n++;
      if (w.k === 7 || w.k === 1) for (let i = 0; i < y.N; i += 8) { const a = Math.floor(y.X[i] / 48), b = Math.floor(y.D[i] / 48); for (let q = -1; q <= 1; q++) for (let e = -1; e <= 1; e++) this.town.add((a + q) * 65536 + b + e); }
      if (!w.river) this._sign(y);
      if (performance.now() - t0 > ms) break;
    }
    return n;
  }
  /* names at both ends of a road, and a kilometre board every thousand metres on the mainlines */
  _sign(w) {
    const S_ = [], put = (s, t, o) => { const p = w.at(s, {}), sn = Math.sin(p.th), cs = Math.cos(p.th); S_.push({ t, x: p.x + cs * (w.hw + 1.9), d: p.d - sn * (w.hw + 1.9), sn, cs, ...o }); };
    if (w.n && w.len > 60 && w.kind !== "highway") { const nm = w.n.toUpperCase().replace("FOREST SERVICE ROAD", "FSR").replace(/ ROAD$/, " RD").replace(/ STREET$/, " ST").slice(0, 26), st = w.kind === "main" ? { bg: "#e0b13a", fg: "#171a16", w: 1.7, up: 1.6 } : paved(w.kind) ? { bg: "#1f5a3c", w: 1.1, up: 2.2 } : { w: 1.3 }; put(9, nm, st); if (w.len > 500) put(w.len - 9, nm, st); }
    if (w.kind === "main") for (let s = 500; s < w.len - 40; s += 1000) put(s, "KM " + (1 + Math.floor(s / 1000)), { bg: "#e8e6d8", fg: "#171a16", w: 0.8, up: 1.5 });
    if (S_.length) { const b = boards(S_.map((s) => ({ g: -1, ...s })), (x, d) => this.world.heightAt(x, d), this.world.propMat); this.group.add(b); this.signs.set(w, b); w.sg = 1; }
  }
  /* --- the ground ------------------------------------------------------------------------------------ */
  off() { return [this.ox, this.od]; }
  _has(i, j) { const tx = Math.floor(i / T), ty = Math.floor(j / T); return this.own[(tx & 3) + (ty & 3) * 4] === tx * 64 + ty; }
  _over(gx, gd) { const o = this.m.over, u = clamp(gx / o.step - 0.5, 0, o.nx - 1.001), v = clamp(gd / o.step - 0.5, 0, o.ny - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * o.nx + i, O = this.O; return (O[k] * (1 - f) + O[k + 1] * f) * (1 - g) + (O[k + o.nx] * (1 - f) + O[k + o.nx + 1] * f) * g; }
  base(x, d) {
    const gx = x + this.ox, gd = d + this.od, u = gx / S - 0.5, v = gd / S - 0.5, i = Math.floor(u), j = Math.floor(v);
    if (!this._has(i - 1, j - 1) || !this._has(i + 2, j + 2) || !this._has(i - 1, j + 2) || !this._has(i + 2, j - 1)) return this._over(gx, gd);
    const f = u - i, g = v - j, H = this.H, f2 = f * f, f3 = f2 * f, a0 = (-f3 + 2 * f2 - f) / 2, a1 = (3 * f3 - 5 * f2 + 2) / 2, a2 = (-3 * f3 + 4 * f2 + f) / 2, a3 = (f3 - f2) / 2, g2 = g * g, g3 = g2 * g, b0 = (-g3 + 2 * g2 - g) / 2, b1 = (3 * g3 - 5 * g2 + 2) / 2, b2 = (-3 * g3 + 4 * g2 + g) / 2, b3 = (g3 - g2) / 2;
    const row = (q) => { const o = ((((j + q) % N) + N) % N) * N; return a0 * H[o + (((i - 1) % N) + N) % N] + a1 * H[o + (i % N)] + a2 * H[o + ((i + 1) % N)] + a3 * H[o + ((i + 2) % N)]; }, y = b0 * row(-1) + b1 * row(0) + b2 * row(1) + b3 * row(2);
    if (y < 0.4) return y; // the survey is a point every 40 m; the lumps between are ours
    return y + Math.min(1, (y - 0.4) / 3) * (1.5 * (vnoise(gx / 23, gd / 23, 3) - 0.5) + 0.5 * (vnoise(gx / 8, gd / 8, 4) - 0.5));
  }
  can(x, d) {
    const u = (x + this.ox) / S - 0.5, v = (d + this.od) / S - 0.5, i = Math.floor(u), j = Math.floor(v); if (!this._has(i, j)) { const o = this.m.over, k = (clamp((o.ny - 1 - (d + this.od) / o.step) | 0, 0, o.ny - 1) * o.nx + clamp(((x + this.ox) / o.step) | 0, 0, o.nx - 1)) * 4, g = this.OC[k + 1], r = this.OC[k]; return g > r + 8 && g < 118 ? 12 : 0; }
    const f = u - i, g = v - j, q = (a, b) => (this._has(a, b) ? this.Cn[(b % N) * N + (a % N)] : this.Cn[(j % N) * N + (i % N)]); return 2 * ((q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g);
  }
  sat(x, d, c) {
    const u = (x + this.ox) / S - 0.5, v = (d + this.od) / S - 0.5, i = Math.floor(u), j = Math.floor(v);
    if (!this._has(i, j) || !this._has(i + 1, j + 1)) { const o = this.m.over, a = clamp(((x + this.ox) / o.step) | 0, 0, o.nx - 1), b = clamp((o.ny - 1 - (d + this.od) / o.step) | 0, 0, o.ny - 1), k = (b * o.nx + a) * 4; return c.setRGB(LUT[this.OC[k]], LUT[this.OC[k + 1]], LUT[this.OC[k + 2]]); }
    const f = u - i, g = v - j, k00 = ((j % N) * N + (i % N)) * 3, k10 = ((j % N) * N + ((i + 1) % N)) * 3, k01 = (((j + 1) % N) * N + (i % N)) * 3, k11 = (((j + 1) % N) * N + ((i + 1) % N)) * 3, R = this.R, m = (e) => (LUT[R[k00 + e]] * (1 - f) + LUT[R[k10 + e]] * f) * (1 - g) + (LUT[R[k01 + e]] * (1 - f) + LUT[R[k11 + e]] * f) * g;
    return c.setRGB(m(0), m(1), m(2));
  }
  tint(x, d, c, can, y) { this.sat(x, d, c); if (y < 0.3) c.copy(this.sea); else if (can > 3) c.lerp(K.fir || (K.fir = C(0x33532f)), 0.25); c.multiplyScalar(1.12); }
  floor(x, d, c, can, y) {
    this.sat(x, d, c); if (y < 0.6) return c.copy(K.stone).multiplyScalar(0.8);
    if (can > 4) c.lerp(this._f || (this._f = C(0x4b4a2c)), 0.55).lerp(K.moss, 0.5 * sstep((vnoise(x / 9, d / 9, 4) - 0.35) * 2.2)).lerp(K.needle, 0.45 * sstep((vnoise(x / 5, d / 5, 8) - 0.45) * 3)).multiplyScalar(0.95);
    else c.multiplyScalar(1.25).lerp(this.lawn(x, d) ? K.lawn : K.slash, 0.28 + 0.2 * vnoise(x / 12, d / 12, 4));
  }
  surface(w, t, s, c, q, m) { if (w.kind === "main") { const a = Math.abs(t), rut = a > w.hw * 0.22 && a < w.hw * 0.75; c.copy(rut ? K.gravel2 : K.gravel).lerp(K.dust, 0.25 + 0.3 * vnoise(s / 40, w.id, 3)); if (a > w.hw + 1) c.lerp(K.grass, 0.4); } else if (w.kind === "track") { const a = Math.abs(t), u = vnoise(s / 60, w.id, 5), rut = a > w.hw * 0.25 && a < w.hw * 0.8; c.copy(rut ? K.gravel2 : K.dirt).lerp(K.gravel, 0.4); if (!rut && a < w.hw * 0.4 && u > 0.38) c.lerp(K.grass, 0.75); if (a > w.hw + 0.2) c.lerp(K.grass, 0.55 + 0.4 * u); } else Cumberland.prototype.surface.call(this, w, t, s, c, q, m); }
  tree(x, d, can, r) {
    if (can < 0.8) return 0; const p = clamp(can / 7, 0, 0.94); if (this.lawn(x, d) && r > 0.35) return 0;
    if (r > p) return can < 6 && r < p + 0.4 ? 1.6 + 2.6 * r : 0; const q = r / p; return can < 4 && q < 0.7 ? 2.5 + can * 1.2 * q : Math.min(58, Math.max(5, can * (0.95 + 0.55 * q)));
  }
  lawn(x, d) { return this.town.has(Math.floor(x / 48) * 65536 + Math.floor(d / 48)); }
  lakeAt(x, d) { const gx = x + this.ox, gd = d + this.od, t = this.tiles.get(this.key(Math.floor(gx / TM), Math.floor(gd / TM))); if (t && t.ok) for (const l of t.lakes) if (gx > l.x0 && gx < l.x1 && gd > l.d0 && gd < l.d1 && inPoly(l.P, gx, gd)) { let isle = false; for (const h of l.holes) if (inPoly(h, gx, gd)) isle = true; if (!isle) return l.y; } return 0; }
  blocked(x, d, r) { return false; }

  /* --- on the way -------------------------------------------------------------------------------------- */
  decor(c, land) {
    const P = [], done = new Set();
    // somewhere to live, down the streets that have names on the map. The streets are real, the houses are not
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const e of land.cells.get((c.i * 4 + i + 32768) * 65536 + (c.j * 4 + j + 32768)) || []) if (!e.w.dead && e.w.o.resi) done.add(e.w);
    for (const w of done) for (let s = 14; s < w.len - 8; s += 23) for (const e of [-1, 1]) {
      const h = hash2(Math.round(w.X[0] + this.ox) + (s | 0), Math.round(w.D[0] + this.od) + e, 6); if (h > 0.8) continue; const p = w.at(s, this._o || (this._o = {})), sn = Math.sin(p.th), cs = Math.cos(p.th), x = p.x + cs * e * (w.hw + 11 + 3 * h), d = p.d - sn * e * (w.hw + 11 + 3 * h);
      if (x < c.x0 || x >= c.x0 + CS || d < c.d0 || d >= c.d0 + CS) continue; land.heightAt(x, d); if (land.q.way && Math.abs(land.q.t) < land.q.way.hw + 7.5) continue;
      const a = Math.atan2(cs, sn), y = this.base(x, d), b = { i: (h * 1e5) | 0, x, d, hx: 5 + 3 * h, hd: 4 + h, a, k: 0, st: h < 0.3 ? 2 : 1, f: e > 0 ? 0 : 2, y: y + 0.4, lo: y - 1.6 }; b.wall = b.st > 1 ? 5.2 : 3; b.h = b.wall + 3; b.fr = b.hd;
      const g = Cumberland.prototype._house(b); g.translate(x - c.x0, b.lo, -(d - c.d0)); P.push(g); land._ob(c, { t: WALL, x, d, y, hx: b.hx, hd: b.hd, cs: Math.cos(a), sn: Math.sin(a), h: b.h, r: 9, s: 1, flag: 0 });
    }
    const gx = c.x0 + this.ox, gd = c.d0 + this.od;
    for (const t of this.tiles.values()) if (t.on) for (const b of t.bridges) if (b.x >= gx && b.x < gx + CS && b.d >= gd && b.d < gd + CS) {
      const x = b.x - this.ox, d = b.d - this.od, hw = KIND[KINDS[b.k]].hw + 0.5, len = b.r ? 26 : 12, y = land.heightAt(x, d), G = []; const conc = b.k < 3, cl = conc ? K.kerb : K.plank2;
      for (const e of [-1, 1]) { G.push(box(conc ? 0.4 : 0.42, conc ? 0.8 : 0.4, len, e * hw, 0.35, 0, flat(cl))); G.push(box(0.5, 0.9, len, e * (hw - 0.3), -0.65, 0, flat(conc ? K.gravel : K.bark))); if (!conc) for (let z = -len / 2 + 1; z < len / 2; z += 3.2) G.push(box(0.16, 0.7, 0.16, e * hw, 0.4, z, flat(C(0xd9b23c)))); }
      const g = merge(G); g.rotateY(-b.th); g.translate(x - c.x0, y, -(d - c.d0)); P.push(g);
    }
    if (P.length) { const m = new THREE.Mesh(merge(P), land.propMat); m.own = true; m.geometry.computeBoundingSphere(); c.g.add(m); }
  }
  /* loaded logging trucks on the mainlines, everybody else on the pavement */
  _truck(kind) {
    if (kind === "log") {
      const p = [], cab = C([0xb8402c, 0x2f5f8a, 0xe7e2d0, 0x3f6b46][(Math.random() * 4) | 0]), b = (w, h, l, x, y, z, c) => p.push(box(l, h, w, z, y, x, flat(c)));
      b(2.4, 1.5, 1.9, 0, 1.75, 6.9, cab); b(2.5, 1.9, 2, 0, 2.6, 5, cab); b(2.2, 0.8, 0.1, 0, 3, 6.02, C(0x31403f)); b(2.6, 0.5, 14.6, 0, 1.05, 0.2, K.black); for (const z of [6.7, 3.4, 2.2, -3.4, -4.6, -5.8]) for (const e of [-1, 1]) b(0.5, 1.05, 1.05, e * 1.05, 0.53, z, K.black);
      for (const z of [3, -5.4]) for (const e of [-1, 1]) b(0.14, 2.6, 0.16, e * 1.35, 2.5, z, C(0x8a8f88)); b(0.16, 1.3, 0.16, 1.2, 4.1, 4.1, C(0xa8aca4));
      let n = 0; for (const [y, k] of [[1.65, 4], [2.25, 4], [2.85, 3], [3.4, 2]]) for (let i = 0; i < k; i++) { const g = new THREE.CylinderGeometry(0.3, 0.34, 11.5 + (n++ % 3) * 0.7, 7); g.rotateZ(Math.PI / 2); g.translate(-1.4, y, (i - (k - 1) / 2) * 0.64); p.push(paint(g, (c, x, yy, z, cx) => c.copy(Math.abs(cx + 1.4) > 5.4 ? C(0xc79a62) : K.bark))); }
      return { g: merge(p), L: 16.4, W: 2.9, H: 4 };
    }
    const r = rig(kind, 20 + ((Math.random() * 20) | 0)); return { g: merge(r.p), L: r.L, W: r.W, H: r.H };
  }
  _traffic(x, d, dt) {
    const Wd = this.world, T_ = this.traffic, o = this._to || (this._to = {}); this.tw = (this.tw || 0) - dt;
    if (this.tw <= 0 && T_.length < 7) {
      this.tw = 1.2; const L = Wd.ways.filter((w) => !w.dead && (w.kind === "main" || w.kind === "highway" || w.kind === "avenue") && w.len > 250), near = []; for (const w of L) { for (let i = 0; i < w.N; i += 20) { const q = Math.hypot(w.X[i] - x, w.D[i] - d); if (q > 190 && q < 420) { near.push([w, i]); break; } } }
      if (near.length) { const [w, i] = near[(Math.random() * near.length) | 0], main = w.kind === "main"; if (T_.filter((t) => t.w === w).length < (main ? 2 : 3)) { const kd = main ? (Math.random() < 0.6 ? "log" : "pickup") : ["suv", "pickup", "sprinter", "motorhome", "oldvan", "log"][(Math.random() * 6) | 0], k = this._truck(kd), m = new THREE.Mesh(k.g, Wd.propMat); this.live.add(m); T_.push({ w, s: w.S[i], dir: Math.random() < 0.5 ? 1 : -1, v0: main ? (kd === "log" ? 13 : 17) : 20, vv: 12, over: 0, m, kd, k, o: { kd, t: WALL, x: 0, d: 0, y: 0, hx: k.L / 2, hd: k.W / 2, cs: 1, sn: 0, h: k.H, r: k.L / 2, s: 1, flag: 0, car: 1, live: 1 } }); } }
    }
    for (let i = T_.length - 1; i >= 0; i--) {
      const t = T_[i];
      if (t.o.x) { // drivers look out: hang back behind you, pull over and crawl when you are coming the other way
        const sn = Math.sin(t.o.th), cs = Math.cos(t.o.th), f = (x - t.o.x) * sn + (d - t.o.d) * cs - t.k.L / 2, r = Math.abs((x - t.o.x) * cs - (d - t.o.d) * sn), me = this.rv || 0, go = Math.cos((this.rp || 0) - t.o.th) * me; let v = t.v0;
        if (f > -2 && f < 16 + t.vv * 1.6 && r < 3.6) v = go > -1 ? Math.min(v, Math.max(0, go + (f - 9) * 0.5)) : Math.min(v, 4); t.over += ((f > 0 && f < 70 && go < -3 ? 1 : 0) - t.over) * Math.min(1, dt * 2);
        t.vv += Math.max(-16 * dt, Math.min(4 * dt, v - t.vv));
      }
      t.s += t.dir * t.vv * dt; const far = t.o.x && Math.hypot(t.o.x - x, t.o.d - d) > 560; if (t.s < 1 || t.s > t.w.len - 1 || t.w.dead || far) { const p = t.w.dead || far ? null : this._next(t); if (!p) { this.live.remove(t.m); t.m.geometry.dispose(); T_.splice(i, 1); continue; } }
      t.w.at(t.s, o); const th = o.th + (t.dir < 0 ? Math.PI : 0), sn = Math.sin(th), cs = Math.cos(th), off = t.w.hw * 0.46 + Math.max(0, Math.min(1.3, t.w.hw + 0.9 - t.k.W / 2 - t.w.hw * 0.46)) * t.over, cx = o.x + cs * off, cd = o.d - sn * off, y = Wd.heightAt(cx, cd), hl = t.k.L * 0.36, y1 = Wd.heightAt(cx + sn * hl, cd + cs * hl), y0 = Wd.heightAt(cx - sn * hl, cd - cs * hl);
      t.m.position.set(cx, (y + y0 + y1) / 3, -cd); t.m.rotation.set(0, Math.PI / 2 - th, Math.atan2(y1 - y0, hl * 2), "YXZ"); Object.assign(t.o, { x: cx, d: cd, y, cs: sn, sn: cs, th }); t.o.slow = t.vv < 2;
    }
    Wd.extra = T_.map((t) => t.o);
  }
  _next(t) { const e = t.dir > 0 ? t.w.N - 1 : 0, x = t.w.X[e], d = t.w.D[e]; for (const w of this.world.ways) if (!w.dead && w !== t.w && roadish(w.kind) && w.hw >= 2.6) { if (Math.hypot(w.X[0] - x, w.D[0] - d) < 9) { t.w = w; t.s = 2; t.dir = 1; return w; } if (Math.hypot(w.X[w.N - 1] - x, w.D[w.N - 1] - d) < 9) { t.w = w; t.s = w.len - 2; t.dir = -1; return w; } } return null; }

  update(x, d, ms, t, dt = 0.016) {
    this.sx -= dt; const gx = x + this.ox, gd = d + this.od;
    if (this.sx <= 0) {
      this.sx = 0.5; for (const [a, b] of this._tiles(gx, gd)) { const q = this.tiles.get(this.key(a, b)); if (!q) this.tile(a, b).catch(() => {}); else if (q.ok && !q.on) { this._on(q); break; } }
      for (const q of [...this.tiles.values()]) if (q.on && Math.max(q.tx * TM - gx, gx - (q.tx + 1) * TM, q.ty * TM - gd, gd - (q.ty + 1) * TM) > 11500) this._off(q);
      const Wd = this.world; if (Wd.ways.length > 60 && Wd.ways.filter((w) => w.dead || Math.max(w.raw.x0 - gx, gx - w.raw.x1, w.raw.d0 - gd, gd - w.raw.d1) > 1800).length > Wd.ways.length * 0.45) this._prune(gx, gd);
      this._ways(x, d, 5);
    }
    this.world.update(x, d, ms, t === 0); this.ocean.position.set(x, 0, -d); if (!this.quiet) this._traffic(x, d, dt);
  }
  _prune(gx, gd) { const keep = []; for (const w of this.world.ways) { if (!w.dead && Math.max(w.raw.x0 - gx, gx - w.raw.x1, w.raw.d0 - gd, gd - w.raw.d1) < 1500) keep.push(w); else { w.raw.w = null; w.dead = true; const s = this.signs.get(w); if (s) { this.group.remove(s); this.signs.delete(w); } } } this.world.clearWays(); for (const w of keep) this.world.add(w); }
  /* the closest bit of road to a point on the map: that is where you get dropped */
  snap(gx, gd, ok = (k) => k !== 6) {
    let b = 1e18, o = null; for (const t of this.tiles.values()) if (t.ok) for (const w of t.ways) { if (!ok(w.k)) continue; for (let i = 0; i < w.P.length - 2; i += 2) { const ax = w.P[i], ad = w.P[i + 1], ex = w.P[i + 2] - ax, ed = w.P[i + 3] - ad, u = clamp(((gx - ax) * ex + (gd - ad) * ed) / (ex * ex + ed * ed || 1), 0, 1), q = (ax + ex * u - gx) ** 2 + (ad + ed * u - gd) ** 2; if (q < b) { b = q; o = { x: ax + ex * u, d: ad + ed * u, th: Math.atan2(ex, ed), w }; } } }
    return o;
  }
  /* get to the road closest to a spot on the map. Nothing within reach: null, and you stay where you were */
  async place(gx, gd) {
    await this.load(); for (const r of [3000, 9000, 20000]) {
      await Promise.all(this._tiles(gx, gd, r).map(([a, b]) => this.tile(a, b))); const n = this.snap(gx, gd); if (!n) continue;
      await this.open(n.x, n.d); return this.snap(n.x, n.d);
    }
    return null;
  }
  party() { return null; }
  cheer() {}
  heightAt(x, d) { return this.world.heightAt(x, d); }
  get q() { return this.world.q; }
  near(x, d, out) { return this.world.near(x, d, out); }
  reset() { this.world.reset(); }
  speedScale() { return 1; }
}
