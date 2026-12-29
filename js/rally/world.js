/* DUSTOUT — the roads. WASHOUT's island and WASHOUT's village, closed to traffic: a stage is a
   length of one real mainline with a start, a finish, splits, crests and people on the corners;
   a street is the real grid of the town with shopfronts down the middle of it. */
import * as THREE from "../vendor/three.module.min.js";
import { Island } from "../washout/island.js";
import { Cumberland, VILLAGE } from "../washout/cumberland.js";
import { WALL, CS } from "../washout/land.js";
import { K, C, box, flat, paint, merge, boards, rig, hash2 } from "../washout/kit.js";
import { Crowd } from "../whiteout/people.js";
import { lookFor } from "../whiteout/figure.js";
import { line, notes, crests, lift } from "./notes.js";

const SHOPS = ["RECORDS", "COFFEE", "BIKES", "TACKLE", "HARDWARE", "DINER", "BARBER", "VIDEO", "GUITARS", "BAKERY", "BOOKS", "TAVERN", "PHOTO", "SHOES", "ARCADE", "SURF", "OUTFITTERS", "THRIFT", "PIZZA", "TAPES"];
const inLand = (land, x, d, r) => { land.heightAt(x, d); return land.q.way && land.q.way.kind !== "creek" && Math.abs(land.q.t) < land.q.way.hw + r; };

/* people who came to watch: stood back from the road, a phone up or an arm up */
export class Fans {
  constructor(group, mat, eye) { this.c = new Crowd(group, mat); this.c.eye = eye; this.L = []; }
  clear() { this.L = []; }
  put(x, d, a, y) { const s = this.L.length * 7 + 5; this.L.push({ x, d, y, a, s, o: { look: lookFor(s, hash2(s, 9, 4) < 0.55 ? 0 : 2) }, w: 0 }); }
  update(x, d, v, t, dt) { this.c.begin(dt); let n = 0; for (const p of this.L) { const q = Math.abs(p.x - x) + Math.abs(p.d - d); if (q > 170 || n > 42) continue; n++; const by = Math.hypot(p.x - x, p.d - d); if (by < 34 && v > 5) p.w = 2.4; else p.w = Math.max(0, p.w - dt); this.c.add(p.x, p.y, p.d, by < 40 ? Math.atan2(x - p.x, d - p.d) : p.a, p.s, t, by < 3 ? "flinch" : p.w > 0 ? "cheer" : p.s % 4 ? "stand" : "wave", p.o); } this.c.end(); }
}

export class Roads extends Island {
  constructor(scene, eye) { super(scene); this.quiet = true; this.block = true; this.dress = new THREE.Group(); this.group.add(this.dress); this.fans = new Fans(this.dress, this.world.propMat, eye); this.st = null; this.main = null; this.cor = new Set(); }
  /* the crests go into the road itself, so everything that drives on it feels them */
  made(w) {
    if (this.main && w.o.walk) { for (let i = 0; i < w.N; i++) for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) this.cor.add((Math.floor(w.X[i] / 8) + a) * 65536 + Math.floor(w.D[i] / 8) + b); return; }
    if (!this.st || w.kind !== "main") return; const S = this.st, o = {};
    for (let i = 0; i < w.N; i++) { S.L.find(w.X[i], w.D[i], -1, o); if (Math.abs(o.t) > 2.5) continue; for (const j of S.J) if (o.s > j.s - 19 && o.s < j.s + 14) w.Y[i] += lift(o.s - j.s, j.h); }
  }
  opt(w, o) { if (this.main && w.n === this.main && (w.k === 7 || w.k === 2 || w.k === 1)) { o.walk = true; o.resi = false; o.hw = 5; } return o; }
  blocked(x, d) { return !!this.main && this.cor.has(Math.floor(x / 8) * 65536 + Math.floor(d / 8)); }
  lawn(x, d) { return super.lawn(x, d) || (!!this.main && this.blocked(x, d)); }

  /* --- a stage ------------------------------------------------------------------------------------ */
  async stage(S, data) {
    this.main = null; this.cor.clear(); this.st = null; const P = data.p; await this.load(); this._wipe();
    let x0 = 1e9, x1 = -1e9, d0 = 1e9, d1 = -1e9; for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); d0 = Math.min(d0, P[i + 1]); d1 = Math.max(d1, P[i + 1]); }
    const mx = (x0 + x1) / 2, md = (d0 + d1) / 2; await Promise.all(this._tiles(mx, md, 7000).map(([a, b]) => this.tile(a, b)));
    const ox = Math.round(mx / 1200) * 1200, od = Math.round(md / 1200) * 1200, q = P.map((v, i) => v - (i & 1 ? od : ox));
    // the ground has to be there before the line is read off it, and the line before the crests go in the road
    await this.open(mx, md); const L = line(q, (x, d) => this.base(x, d)), J = crests(L); this.st = { L, J, S, N: notes(L, J) };
    for (const w of this.raw) if (w.w) { const s = this.signs.get(w.w); if (s) { this.group.remove(s); this.signs.delete(w.w); } w.w.dead = true; w.w = null; } this.world.clearWays(); this._ways(L.X[0], L.D[0], 1e9, 900); this._gear();
    return this.st;
  }
  _wipe() { for (const m of this.dress.children.slice()) if (m.own) { this.dress.remove(m); m.traverse && m.traverse((q) => q.geometry && q.geometry.dispose()); } this.fans.clear(); }
  _add(m) { m.own = true; this.dress.add(m); return m; }
  /* start, finish, splits, arrows where the road goes and people where it is worth standing */
  _gear() {
    const { L, N } = this.st, P = [], S = [], o = {}, H = (x, d) => this.world.heightAt(x, d), edge = (s, e, off = 1.6) => { L.at(s, o); const sn = Math.sin(o.th), cs = Math.cos(o.th); return { x: o.x + cs * e * (4 + off), d: o.d - sn * e * (4 + off), sn, cs, th: o.th }; };
    this.world.reset(); const pack = [];
    const arch = (s, t, bg, fg) => { L.at(s, o); const y = H(o.x, o.d), sn = Math.sin(o.th), cs = Math.cos(o.th), G = [], post = C(0x22282a); for (const e of [-1, 1]) { G.push(box(0.5, 5.4, 0.5, e * 5.4, 2.4, 0, flat(post)), box(0.9, 0.5, 0.9, e * 5.4, 0.1, 0, flat(K.kerb))); for (let k = 0; k < 4; k++) G.push(box(0.53, 0.5, 0.53, e * 5.4, 0.9 + k * 1.1, 0, flat(C(bg)))); } G.push(box(11.4, 1.35, 0.4, 0, 5.2, 0, flat(C(bg)))); const g = merge(G); g.rotateY(-o.th); g.translate(o.x, y, -o.d); P.push(g); S.push({ t, bg: "#" + bg.toString(16).padStart(6, "0"), fg, x: o.x - sn * 0.24, d: o.d - cs * 0.24, sn, cs, w: 2.1, up: 4.75, bare: 1, y }); };
    arch(26, "START", 0x1f7f86, "#f0ecdf"); arch(L.len - 70, "FINISH", 0xd8562b, "#f0ecdf"); this.go = 26; this.end = L.len - 70; this.split = [1 / 3, 2 / 3].map((k) => Math.round(this.go + (this.end - this.go) * k));
    this.split.forEach((s, i) => { for (const e of [-1, 1]) { const p = edge(s, e, 1.9); S.push({ t: "SPLIT " + (i + 1), bg: "#e8b93a", fg: "#171b1c", x: p.x, d: p.d, sn: p.sn, cs: p.cs, w: 1.5, up: 1.4 }); } });
    // chevrons on the outside of anything tight, in the order you see them
    for (const n of N) if (n.g && n.g < 4) { const e = -n.dir, len = Math.max(20, n.e - n.s), m = n.g < 2 ? 4 : 3; for (let k = 0; k < m; k++) { const s = n.s + 6 + (len * (k + 0.6)) / m, p = edge(s, e, 2.3), a = p.th - n.dir * -0.9; S.push({ t: n.dir > 0 ? "> > >" : "< < <", bg: "#d8562b", fg: "#f0ecdf", x: p.x, d: p.d, sn: Math.sin(p.th + n.dir * 0.55), cs: Math.cos(p.th + n.dir * 0.55), w: 1.25, up: 0.95 }); } }
    for (const j of this.st.J) for (const e of [-1, 1]) { const p = edge(j.s - 34, e, 1.8); S.push({ t: "JUMP", bg: "#171b1c", fg: "#e8b93a", x: p.x, d: p.d, sn: p.sn, cs: p.cs, w: 1.2, up: 1.1 }); }
    this._add(boards(S.map((s) => ({ g: -1, ...s })), H, this.world.propMat, K.white));
    // tape, straw and a van at both ends
    const bale = (x, d, a) => { const g = merge([box(1.2, 0.6, 0.62, 0, 0.3, 0, flat(C(0xc9a552))), box(0.06, 0.62, 0.64, 0.3, 0.3, 0, flat(C(0x8a6a34))), box(0.06, 0.62, 0.64, -0.3, 0.3, 0, flat(C(0x8a6a34)))]); g.rotateY(-a); g.translate(x, H(x, d) - 0.05, -d); P.push(g); };
    for (const [s0, s1] of [[6, 34], [this.end - 26, this.end + 16]]) for (let s = s0; s <= s1; s += 4) for (const e of [-1, 1]) { const p = edge(s, e, 1.5); if ((s / 4) % 3 < 1) bale(p.x, p.d, p.th + Math.PI / 2); const q = edge(s, e, 2.1); if (!inLand(this.world, q.x, q.d, 1)) { const y = H(q.x, q.d), g = merge([box(0.07, 1.1, 0.07, 0, 0.55, 0, flat(K.white)), box(0.03, 0.12, 4, 0, 0.95, -2, flat((s / 4) % 2 < 1 ? C(0xd8562b) : K.white))]); g.rotateY(-p.th); g.translate(q.x, y, -q.d); P.push(g); } }
    for (const [s, e, k] of [[14, 1, "sprinter"], [20, -1, "suv"], [this.end + 6, 1, "delica"], [this.end + 12, -1, "pickup"]]) { const p = edge(s, e, 5.4); if (inLand(this.world, p.x, p.d, 2.2)) continue; const r = rig(k, 30 + s), g = merge(r.p.map((q) => q.clone())); g.rotateY(Math.PI / 2 - p.th); g.translate(p.x, H(p.x, p.d), -p.d); P.push(g); }
    const crowd = (s, e, n, off) => { for (let k = 0; k < n; k++) { const p = edge(s + (k - n / 2) * 1.5 + hash2(k, s | 0, 3), e, off + 1.6 * hash2(k, s | 0, 5)); if (inLand(this.world, p.x, p.d, 1.6)) continue; this.fans.put(p.x, p.d, p.th - e * 1.57, H(p.x, p.d)); } };
    crowd(20, 1, 7, 3.4); crowd(22, -1, 6, 3.4); crowd(this.end + 2, 1, 10, 3.4); crowd(this.end + 4, -1, 9, 3.4);
    let h = 0; for (const n of N) { if (n.g && n.g < 3 && n.s > 160) crowd((n.s + n.e) / 2, n.dir, 6 + (h++ % 3) * 2, 4.2); if (n.jump) crowd(n.s + 8, h++ % 2 ? 1 : -1, 6, 3.6); }
    const m = this._add(new THREE.Mesh(merge(P), this.world.propMat)); m.frustumCulled = false; this.world.reset();
  }

  /* --- a main street -------------------------------------------------------------------------------- */
  async street(S, data) {
    this._wipe(); this.st = null; this.main = S.road; this.cor.clear(); await this.load(); const P = data.p, m = (P.length >> 2) << 1, gx = P[m], gd = P[m + 1]; await this.open(gx, gd); this.home = { x: gx - this.ox, d: gd - this.od };
    const q = P.map((v, i) => v - (i & 1 ? this.od : this.ox)); this.mid = line(q, (x, d) => this.base(x, d)); this._row(); return this;
  }
  /* shopfronts shoulder to shoulder. What is on this street for real is not in the survey, so these are not it */
  _row() {
    const Wd = this.world, T = []; this.lots = new Map(); let n = 0;
    for (const w of Wd.ways) if (!w.dead && w.o.walk) for (const e of [-1, 1]) for (let s = 7; s < w.len - 6; ) {
      const h = hash2(Math.round(w.X[0] + this.ox) + (s | 0), e + 3, 6), hx = 3.6 + 2.6 * h, hd = 5 + 2 * hash2(s | 0, e, 8), p = w.at(s + hx, {}), sn = Math.sin(p.th), cs = Math.cos(p.th), off = w.hw + 3.4 + hd, x = p.x + cs * e * off, d = p.d - sn * e * off; let ok = s + hx * 2 < w.len - 2;
      for (const u of [-1, 0, 1]) for (const v of [-1, 1]) if (ok) { const X = x + sn * hx * u + cs * hd * v * e, D = d + cs * hx * u - sn * hd * v * e; Wd.heightAt(X, D); const q = Wd.q; if (q.way && q.way !== w && q.way.kind !== "creek" && Math.abs(q.t) < q.way.hw + 2.2) ok = false; }
      if (!ok) { s += 5; continue; }
      const a = Math.atan2(cs, sn), y0 = Wd.heightAt(x, d), y1 = Wd.heightAt(p.x + cs * e * (w.hw + 3), p.d - sn * e * (w.hw + 3)), y = y1 + 0.12, b = { i: 4000 + n++, x, d, hx, hd, a, k: 1, st: h < 0.6 ? 2 : 1, f: e > 0 ? 0 : 2, y, lo: Math.min(y0, y1) - 1.2 }; b.wall = b.st > 1 ? 6.6 : 4.4; b.h = b.wall + 1; b.fr = hd; b.cs = Math.cos(a); b.sn = Math.sin(a);
      const k = Math.floor(x / CS) + "," + Math.floor(d / CS); (this.lots.get(k) || this.lots.set(k, []).get(k)).push(b);
      if (hash2(n, 2, 2) < 0.7) { const fx = -cs * e, fd = sn * e, r = Math.atan2(-fx, -fd), c = (hash2(n, 7, 7) * 5) | 0; T.push({ g: -1, t: SHOPS[(hash2(n, 3, 9) * SHOPS.length) | 0], bg: ["#22352c", "#6e2f24", "#1f3f4a", "#efe8d2", "#3a2c22"][c], fg: c === 3 ? "#1c1f19" : "#f0ecdf", x: x + fx * (hd + 0.2), d: d + fd * (hd + 0.2), sn: Math.sin(r), cs: Math.cos(r), w: Math.min(3.4, hx * 0.8), up: b.wall - 0.55 + (y - Wd.heightAt(x + fx * (hd + 0.2), d + fd * (hd + 0.2))), bare: 1 }); }
      s += hx * 2 + (h > 0.85 ? 3.5 : 0.15);
    }
    if (T.length) this._add(boards(T, (x, d) => Wd.heightAt(x, d), Wd.propMat));
    const o = {}; for (let s = 24; s < this.mid.len - 10; s += 9) for (const e of [-1, 1]) { if (hash2(s, e, 4) > 0.42) continue; this.mid.at(s, o); const sn = Math.sin(o.th), cs = Math.cos(o.th), x = o.x + cs * e * 7.4, d = o.d - sn * e * 7.4; Wd.heightAt(x, d); if (!Wd.q.way || !Wd.q.way.o.walk) continue; this.fans.put(x, d, o.th - e * 1.57, Wd.heightAt(x, d) + 0.13); }
  }
  decor(c, land) {
    super.decor(c, land); if (!this.main) return; const P = []; for (const b of (this.lots && this.lots.get(c.i + "," + c.j)) || []) { const g = Cumberland.prototype._house(b); g.translate(b.x - c.x0, b.lo, -(b.d - c.d0)); P.push(g); for (let u = -b.hx + 2; u < b.hx; u += 4) land._ob(c, { t: WALL, x: b.x + b.cs * u, d: b.d + b.sn * u, x0: b.x, d0: b.d, y: b.y, hx: b.hx, hd: b.hd, cs: b.cs, sn: b.sn, h: b.h, r: 9, s: 1, flag: 0, b }); }
    this.closed = true; for (const w of land.ways) if (!w.dead && w.o.walk) Cumberland.prototype._kerb.call(this, c, land, w, P);
    if (P.length) { const m = new THREE.Mesh(merge(P), land.propMat); m.own = true; m.geometry.computeBoundingSphere(); c.g.add(m); }
  }
  update(x, d, ms, t, dt, v = 0) { super.update(x, d, ms, t, dt); this.fans.update(x, d, v, t, dt || 0.016); }
}

/* the real village, with the road closed for the afternoon */
export class Village extends Cumberland {
  constructor(scene) { super(scene); this.closed = true; this.home = { x: VILLAGE.x, d: VILLAGE.d }; }
  async street() { await this.load(); const w = this.streets.filter((s) => s.o.walk).sort((a, b) => b.len - a.len); this.mid = this._mid || (this._mid = this._join(w)); return this; }
  _join(L) { const D = L.map((w) => { const p = []; for (let i = 0; i < w.N; i += 3) p.push([w.X[i], w.D[i]]); p.push([w.X[w.N - 1], w.D[w.N - 1]]); return p; }).flat().sort((a, b) => a[0] - b[0]), P = []; for (const p of D) if (!P.length || Math.hypot(p[0] - P[P.length - 1][0], p[1] - P[P.length - 1][1]) > 7) P.push(p); return line(P.flat(), (x, d) => this._grid(x, d)); }
}
