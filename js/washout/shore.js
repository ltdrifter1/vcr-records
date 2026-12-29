/* WASHOUT — the North Shore: Mount Fromme, Mount Seymour and Cypress, above Vancouver. The
   ground, trails, streets and bridges are surveyed, the way Cumberland's are. What stands on
   the trails between the mapped bridges (ladders, skinnies, slabs, the teeter-totter) is ours,
   built where the ground wants it and in the manner each trail is known for. */
import * as THREE from "../vendor/three.module.min.js";
import { Cumberland } from "./cumberland.js";
import { CS } from "./land.js";
import { K, C, PAL, hash2, vnoise, sstep, mulberry32, box, flat, paint, merge, rig, shuttle, boards, lambert, capFog } from "./kit.js";
import { lookFor } from "../whiteout/figure.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/* every trail on every mountain: name, grade, whether the grade is our estimate, metres */
export const BOOK = {
  fromme: [["7th Secret", 2, 0, 1024],["Leppard", 1, 0, 853],["Crinkum Crankum", 2, 0, 614],["Kirkford", 2, 0, 547],["Upper Oilcan", 3, 0, 640],["Lower Oilcan", 2, 0, 1043],["Expresso", 2, 0, 1494],["Lower Expresso", 1, 0, 788],["Ladies Only", 3, 0, 1162],["Lower Ladies", 3, 0, 492],["Pipeline", 2, 0, 1274],["The Skull", 2, 1, 424],["Grannies", 3, 0, 1004],["Executioner", 2, 1, 1317],["Floppy Bunny", 2, 0, 448],["Bobsled", 1, 0, 928],["Roadside Attraction", 1, 1, 515],["King of the Shore", 1, 1, 425],["Upper Griffen", 1, 0, 912],["Natural High", 2, 0, 289],["Pile of Rocks", 2, 0, 812],["Upper Dreamweaver", 1, 0, 2352],["Dempsey", 1, 0, 655],["Lower Digger", 2, 0, 569],["Upper Crippler", 2, 1, 1134]],
  seymour: [["Boogieman", 3, 0, 1543],["Pangor", 2, 0, 1771],["Corkscrew", 2, 0, 510],["Forever After", 2, 0, 2020],["CBC", 2, 0, 1017],["John Deer", 1, 0, 1089],["Ned's Atomic Dustbin", 2, 0, 1918],["Bottletop", 1, 0, 602],["C-Buster", 3, 0, 1113],["Incline", 2, 0, 564],["Dale's Trail", 2, 1, 1101],["Severed D", 2, 1, 1268],["Mushroom Trail", 1, 1, 976],["TNT", 2, 1, 971],["Salvation", 1, 1, 406],["Boogie Nights", 2, 1, 977]],
  cypress: [["5th Horseman", 3, 0, 1816],["Morgies", 2, 0, 546],["Coiler", 2, 0, 475],["Jersey Shore", 2, 0, 671],["Meat Sweats", 2, 1, 1425],["Roach Hit", 3, 0, 1258],["Wutang", 2, 0, 527],["Reaper", 3, 1, 401],["Stupid Grouse", 2, 1, 984],["Mystery DH", 2, 1, 683],["Single Lane Traffic", 1, 1, 453]],
};
export const HILLS = { fromme: "MOUNT FROMME", seymour: "MOUNT SEYMOUR", cypress: "CYPRESS" }, ORDER = ["fromme", "seymour", "cypress"];
/* Where each map's corner is, metres east and north: what puts the real skyline in the right place. */
const AT = { fromme: [494320, 5465500], seymour: [500060, 5463200], cypress: [482960, 5465600] };
const ROCKC = C(0x7d8078), ROCKD = C(0x5c6059), WET = C(0x3f3a2c), CEDAR = C(0x8f7552), CEDAR2 = C(0x6d5a40), CITY = C(0x77807a), GLASS = C(0x8fa3ad), OLD = C(0x6a7446);
/* what each letter in a trail's list is, and the room it needs: metres, sharpest bend, least downhill */
const NEED = { l: [18, 0.12, -0.05], b: [46, 0.1, 0.02], c: [27, 0.09, -0.02], t: [11, 0.06, -0.03], g: [13, 0.08, 0], k: [16, 0.05, -0.1], s: [18, 0.1, 0.05], r: [15, 0.3, -0.2], j: [27, 0.11, 0.015], d: [18, 0.1, 0.05] };
const ONCE = { b: 1, c: 1, t: 1, g: 2 };

export class Shore extends Cumberland {
  constructor(scene, id) {
    super(scene, { hs: 40 });
    this.id = this.name = id; this.title = HILLS[id]; this.url = "/data/washout/shore/" + id; this.stumps = 0.05; this.ry = 1e9; this.on = null; this.teeters = []; this.bits = new Map();
    this.sea = C(0x5b7780);
  }
  async load() { const first = !this.ready; await super.load(); if (first && !this._sky) { this._sky = 1; fetch("/data/washout/shore/skyline.json?v=1").then((r) => r.json()).then((s) => this._skyline(s)).catch(() => {}); } }
  _make(m, buf) {
    this.home = m.home; this.cells = new Set();
    for (let i = 0; i < m.build.length; i += 9) { const a = Math.floor(m.build[i] / 80), b = Math.floor(m.build[i + 1] / 80); for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) this.cells.add((a + p) * 4096 + b + q); }
    super._make(m, buf); this.rails = this._sticks(); this._scatter(); this._lot();
  }

  /* --- the trail crew -------------------------------------------------------------------------------- */
  crew(w, land) {
    const N = w.N, g = w.o.g, F = w.o.f || "r", R = mulberry32(((w.X[0] * 13 + w.D[0] * 7 + w.len) | 0) >>> 0); w.Sf = new Uint8Array(N); w.dk = []; w.sk = [];
    const Y = w.Y, big = g >= 2 ? 1.2 : 0.8, dn = (i, l) => { const a = Math.min(N - 1, i + l); return (Y[i] - Y[a]) / Math.max(1, w.S[a] - w.S[i]); }, bend = (i, l) => { let q = 0; for (let j = Math.max(0, i); j < Math.min(N, i + l); j++) q = Math.max(q, Math.abs(w.Kv[j])); return q; }, clear = (i, l) => { for (let j = i; j < Math.min(N, i + l); j += 4) if (land.waysNear(w.X[j], w.D[j], w)) return false; return true; };
    const taken = []; for (let k = 0; k < (w.o.b || []).length; k += 2) { let a = w.o.b[k], b = w.o.b[k + 1]; if (b - a < 6) { const c = (a + b) / 2; a = c - 3; b = c + 3; } a = Math.round(clamp(a, 2, w.len - 10)); b = Math.round(clamp(b, a + 5, w.len - 3)); if (taken.length && a < taken[taken.length - 1][1] + 3) continue; taken.push([a, b]); this._deck(w, a, b, { n: "BRIDGE", hw: 0.62, dig: Math.min(2.2, 0.5 + (b - a) * 0.06), real: 1 }); }
    const order = [...F].sort(() => R() - 0.5), used = {}; let s = 20 + R() * 10, n = 0, miss = 0, lad = -99;
    while (s < w.len - 30) {
      const k = order[n % order.length], [L, kv, dw] = NEED[k], i = Math.round(s), hit = taken.find((t) => s < t[1] + 6 && s + L + 4 > t[0]);
      if (hit && miss >= order.length - 1) { s = hit[1] + 7; miss = 0; n++; continue; }
      if (hit || (k === "l" && s - lad < (g > 1 ? 45 : 95)) || (ONCE[k] && (used[k] || 0) >= ONCE[k]) || s + L > w.len - 14 || bend(i - 4, L + 6) > kv || dn(i, L) < dw || (k !== "r" && k !== "s" && !clear(i - 3, L + 4))) { n++; if (++miss >= order.length) { s += 5; miss = 0; } continue; }
      if (k === "l") lad = s;
      used[k] = (used[k] || 0) + 1; miss = 0; n++; let end = s + L;
      if (k === "l") { const l = 10 + Math.round(R() * 7), up = g >= 2 && R() < 0.62 ? (0.5 + 0.55 * R()) * big : 0; this._deck(w, i, i + l, { n: up ? "LADDER DROP" : "LADDER", hw: g > 2 ? 0.46 : 0.55, dig: 0.5 + 0.5 * R(), up }); end = s + l + (up ? 9 : 3); }
      else if (k === "b") { this._deck(w, i, i + 40, { n: "SKY BRIDGE", hw: 0.5, dig: 3, rope: 1 }); end = s + 44; }
      else if (k === "c") { this._deck(w, i, i + 24, { n: "ROLLER COASTER", hw: 0.55, dig: 0.7, wave: 0.42 }); end = s + 30; }
      else if (k === "g") { this._deck(w, i, i + 9, { n: "LOG RIDE", hw: 0.4, dig: 0.5, up: 0.7, log: 1 }); end = s + 17; }
      else if (k === "t") { this._teeter(w, i); end = s + 9; }
      else if (k === "k") w.sk.push([s + 1, R() < 0.35 ? "LOG RIDE" : "SKINNY", R()]);
      else if (k === "s") { // a roll: over the edge, down the face, out the bottom
        const h = (0.9 + 0.7 * R()) * big, up = 4, face = 3.2 + 1.2 * R(); w._add(s, 17, (u) => (u < up ? h * 0.5 * sstep(u / up) : u < up + face ? h * (0.5 - sstep((u - up) / face)) : -h * 0.5 * (1 - sstep((u - up - face) / 8))));
        for (let j = i + 1; j < i + up + face + 2; j++) w.Sf[j] = 1; w.fx.push({ s: s + up, k: "slab", h, l: face });
      } else if (k === "r") { const l = 9 + Math.round(R() * 7), t = R() < 0.6 ? 2 : 3; for (let j = i; j < i + l; j++) { w.Sf[j] = t; Y[j] += (R() - 0.35) * 0.11; } end = s + l; }
      else if (k === "j") {
        if (R() < 0.6) { const h = (0.95 + 0.4 * R()) * big, up = 4.6, fl = 3 + 3.5 * R() * big, dw2 = 6.5; w._add(s, up + fl + dw2, (u) => (u < up ? h * Math.pow(u / up, 1.55) : u < up + fl ? h * (1 - 0.12 * ((u - up) / fl)) : h * 0.88 * (1 - sstep((u - up - fl) / dw2)))); w.fx.push({ s: s + up, k: "table", h }); end = s + up + fl + dw2; }
        else { const c = 3 + ((R() * 3) | 0), wl = 5.2; w._add(s, c * wl, (u) => 0.26 * big * (1 - Math.cos((u / wl) * 6.28318))); w.fx.push({ s, k: "rollers", h: 0.4 }); end = s + c * wl; }
      } else { const h = (0.55 + 0.5 * R()) * big; w._add(s, 17, (u) => (u < 5 ? h * sstep(u / 5) * 0.8 : u < 6 ? h : u < 7 ? -h * 0.35 : -h * 0.35 * (1 - sstep((u - 7) / 10)))); w.Sf[i + 5] = w.Sf[i + 6] = 1; w.fx.push({ s: s + 6, k: "drop", h }); }
      s = end + 7 + R() * (g > 1 ? 17 : 24);
    }
  }
  /* boards on stringers from sample a to b: straight between its ends, the ground dug out from under */
  _deck(w, a, b, o) {
    b = Math.min(b, w.N - 2); const n = b - a + 1, Y = new Float32Array(n), y0 = w.Y[a] + 0.05, y1 = w.Y[b] + 0.05 + (o.up || 0);
    for (let j = 0; j < n; j++) { const u = j / (n - 1), e = Math.sin(Math.PI * u); Y[j] = y0 + (y1 - y0) * u + (o.wave ? o.wave * (1 - Math.cos(u * 6.28318 * 3)) * 0.8 : o.rope ? -0.5 * e : 0.12 * e); const q = j === 0 ? Y[0] - 0.03 : Y[j] - 0.16 - o.dig * Math.sqrt(e) * (j === n - 1 ? 0 : 1); if (j < n - 1) w.Y[a + j] = Math.min(o.rope || o.real ? q : Math.max(q, w.Y[a + j] - o.dig), w.Y[a + j], Y[j] - (j ? 0.1 : 0.03)); w.B[a + j] = 0; }
    const d = { w, i0: a, i1: b, Y, hw: o.hw, n: o.n, up: o.up || 0, o, s0: w.S[a], s1: w.S[b] }; w.dk.push(d); if (o.up) w.fx.push({ s: w.S[b], k: "wood", h: o.up }); return d;
  }
  /* it tips when you get past the middle */
  _teeter(w, a) {
    const L = 6, b = a + L; for (let i = a - 1; i <= b + 1; i++) w.Y[i] = w.Y[a - 1] + ((w.Y[b + 1] - w.Y[a - 1]) * (i - a + 1)) / (L + 2); for (let i = a; i <= b; i++) w.B[i] = 0;
    const ya = w.Y[a] + 0.04, yb = w.Y[b] + 0.04, py = (ya + yb) / 2 + 0.72, d = { w, i0: a, i1: b, hw: 0.45, n: "TEETER TOTTER", up: 0, o: {}, s0: w.S[a], s1: w.S[b], tt: 1, sm: (w.S[a] + w.S[b]) / 2, py, k0: (py - ya) / (L / 2), k1: (yb - py) / (L / 2), tip: 0 }; w.dk.push(d); this.teeters.push(d);
  }
  /* what a rider would be standing on here. ry is how high they are: under a bridge is under it */
  top(x, d, y) {
    this.on = null; const q = this.world.q, w = q.way; if (!w || !w.dk || !w.dk.length || this.world.low) return y;
    for (const k of w.dk) {
      if (q.i < k.i0 || q.i >= k.i1 || Math.abs(q.t) > k.hw + 0.12) continue; let Y;
      if (k.tt) { const s = w.S[q.i] + (w.S[q.i + 1] - w.S[q.i]) * q.u - k.sm; Y = k.py + s * (k.k0 + (k.k1 - k.k0) * k.tip); } else { const j = q.i - k.i0; Y = k.Y[j] + (k.Y[j + 1] - k.Y[j]) * q.u; }
      if (Y < y || this.ry < Y - 0.5) return y; this.on = k; return Y;
    }
    return y;
  }

  /* --- narrow things beside the trail: hop on ---------------------------------------------------------- */
  _sticks() {
    const out = []; this.world.low = true;
    for (const t of this.trails) for (const [s, n, r] of t.sk || []) {
      const p = t.at(s, {}), len = n === "SKINNY" ? 11 + 5 * r : 9 + 3 * r, e = r * 7.3 % 1 < 0.5 ? -1 : 1, q = t.at(Math.min(t.len, s + len), {}), th = Math.atan2(q.x - p.x, q.d - p.d), sn = Math.sin(th), cs = Math.cos(th), off = 1.75, x0 = p.x + cs * e * off, d0 = p.d - sn * e * off, x1 = x0 + sn * len, d1 = d0 + cs * len;
      let hi = -1e9; for (let k = 0; k <= 4; k++) hi = Math.max(hi, this.world.heightAt(x0 + (sn * len * k) / 4, d0 + (cs * len * k) / 4) - (this.world.heightAt(x0, d0) * (4 - k) + this.world.heightAt(x1, d1) * k) / 4); if (hi > 0.9) continue;
      const up = 0.55 + Math.max(0, hi); out.push({ x0, d0, x1, d1, y0: this.world.heightAt(x0, d0) + up, y1: this.world.heightAt(x1, d1) + up + 0.25, sn, cs, len, n, up });
    }
    this.world.low = false; return out;
  }

  /* --- roots, stones and slabs, sorted by the square they are in --------------------------------------- */
  _scatter() {
    const put = (x, d, o) => { const k = Math.floor(x / CS) + "," + Math.floor(d / CS); (this.bits.get(k) || this.bits.set(k, []).get(k)).push(Object.assign(o, { x, d })); };
    for (const w of this.trails) {
      for (let i = 1; i < w.N - 1; i++) { const f = w.Sf[i]; if (!f) continue; const th = Math.atan2(w.X[i + 1] - w.X[i - 1], w.D[i + 1] - w.D[i - 1]), sn = Math.sin(th), cs = Math.cos(th), h = (k) => hash2(i, w.id, k);
        if (f === 2) for (let k = 0; k < 2; k++) { const t = (h(k) - 0.5) * 1.2; put(w.X[i] + cs * t + sn * k * 0.5, w.D[i] - sn * t + cs * k * 0.5, { k: "root", a: th + (h(k + 4) - 0.5) * 1.5, l: 1.1 + 1.3 * h(k + 7), r: 0.05 + 0.05 * h(k + 9) }); }
        else if (f === 3) for (let k = 0; k < 3; k++) { const t = (h(k) - 0.5) * 2.4; put(w.X[i] + cs * t, w.D[i] - sn * t, { k: "stone", a: h(k + 3) * 6, r: 0.14 + 0.2 * h(k + 6), f: 1 }); }
        else for (const e of [-1, 1]) if (h(e + 5) < 0.75) { const r = 0.5 + 0.7 * h(e + 8), t = e * (w.hw + 0.35 + r * 0.8); put(w.X[i] + cs * t, w.D[i] - sn * t, { k: "stone", a: h(e + 2) * 6, r }); } }
      for (const k of w.dk) { const m = (k.i0 + k.i1) >> 1; if (!k.tt) put(w.X[m], w.D[m], { k: "deck", q: k }); }
    }
    for (const r of this.rails) put((r.x0 + r.x1) / 2, (r.d0 + r.d1) / 2, { k: "stick", q: r });
    const plank = this._plank(); for (const k of this.teeters) { const m = (k.i0 + k.i1) >> 1, o = k.w.at(k.sm, {}); k.th = o.th; k.m = new THREE.Mesh(plank, this.world.propMat); k.m.position.set(o.x, k.py - 0.03, -o.d); k.m.rotation.order = "YXZ"; this.live.add(k.m); const st = new THREE.Mesh(this._post(k.py - k.w.Y[m] + 0.3), this.world.propMat); st.position.copy(k.m.position); st.rotation.y = -o.th; this.live.add(st); }
  }
  _plank() { const P = []; for (let z = -3; z <= 3; z += 0.26) P.push(box(1, 0.05, 0.2, 0, 0, z, (t) => t.copy(CEDAR).lerp(CEDAR2, hash2(Math.round(z * 9), 3, 1)))); for (const x of [-0.32, 0.32]) P.push(box(0.12, 0.14, 6.1, x, -0.1, 0, flat(CEDAR2))); return merge(P); }
  _post(h) { return merge([-0.62, 0.62].map((x) => box(0.16, h, 0.16, x, -h / 2 + 0.1, 0, flat(K.bark))).concat(box(1.5, 0.13, 0.13, 0, -0.14, 0, flat(K.bark2)))); }
  _features(c, land, P) {
    for (const o of this.bits.get(c.i + "," + c.j) || []) {
      const at = (g, y) => { g.translate(o.x - c.x0, y, -(o.d - c.d0)); P.push(g); };
      if (o.k === "deck") this._wood(c, o.q, P); else if (o.k === "stick") this._stick(c, o.q, P);
      else if (o.k === "root") { const g = new THREE.CylinderGeometry(o.r * 0.7, o.r, o.l, 5); g.rotateZ(Math.PI / 2); g.rotateY(-o.a); at(paint(g, (t, x, y, z, cx, cy) => t.copy(cy > 0 ? K.plank2 : WET)), land.heightAt(o.x, o.d) + 0.02); }
      else { const g = new THREE.IcosahedronGeometry(o.r, 0); g.scale(1.15, o.f ? 0.45 : 0.75, 1); g.rotateY(o.a); at(paint(g, (t, x, y, z, cx, cy) => t.copy(cy > o.r * 0.3 && !o.f ? K.moss : ROCKC).lerp(ROCKD, 0.7 * hash2(Math.round(cx * 9), Math.round(cy * 9), 3))), land.heightAt(o.x, o.d) + (o.f ? 0 : 0.02)); }
    }
  }
  /* a ladder bridge: rungs across, two long poles under, legs down to whatever is there */
  _wood(c, k, P) {
    const w = k.w, n = k.i1 - k.i0, o = {}, y = (s) => { const f = clamp(s - k.s0, 0, k.s1 - k.s0 - 0.001) * (n / (k.s1 - k.s0)), j = Math.floor(f); return k.Y[j] + (k.Y[j + 1] - k.Y[j]) * (f - j); }, wd = k.hw * 2 + 0.16;
    const put = (g, s, t, Y, pitch) => { w.at(s, o); g.rotateX(pitch); g.rotateY(-o.th); g.translate(o.x + Math.cos(o.th) * t - c.x0, Y, -(o.d - Math.sin(o.th) * t - c.d0)); P.push(g); };
    const step = k.o.rope ? 0.36 : 0.3;
    if (k.o.log) for (let s = k.s0; s < k.s1; s += 1.5) { const g = new THREE.CylinderGeometry(0.5, 0.5, 1.56, 8, 1); g.rotateX(Math.PI / 2); g.scale(1, 0.75, 1); put(paint(g, (t, x, Y, z, cx, cy) => t.copy(cy > 0.2 ? CEDAR : K.bark2)), s + 0.75, 0, y(s + 0.75) - 0.36, Math.atan2(y(s + 1.4) - y(s + 0.1), 1.3)); }
    else for (let s = k.s0 + 0.1; s < k.s1; s += step) { const h = hash2(Math.round(s * 7), w.id, 2), g = box(wd + 0.14 * h, 0.05, step * 0.8, 0, 0, 0, (t) => t.copy(CEDAR).lerp(h < 0.2 ? OLD : CEDAR2, h < 0.2 ? 0.7 : h)); put(g, s, (h - 0.5) * 0.06, y(s) - 0.025, Math.atan2(y(s + 0.3) - y(s - 0.3), 0.6)); }
    for (let s = k.s0; s < k.s1 - 0.4; s += 2) {
      const l = Math.min(2, k.s1 - s), m = s + l / 2, pt = Math.atan2(y(s + l) - y(s), l); if (!k.o.log) for (const e of [-1, 1]) put(box(0.1, 0.12, l * 1.03, 0, 0, 0, flat(CEDAR2)), m, e * (k.hw - 0.08), y(m) - 0.12, pt);
      w.at(m, o); const gy = this.world.heightAt(o.x, o.d), h = y(m) - gy; if (h > 0.45 && !(k.o.rope && Math.abs(m - (k.s0 + k.s1) / 2) < 13)) for (const e of [-1, 1]) put(box(0.13, h + 0.3, 0.13, 0, 0, 0, flat(K.bark)), m, e * (k.hw + 0.02), y(m) - 0.14 - h / 2, 0);
      if (k.o.rope) for (const e of [-1, 1]) { put(box(0.04, 0.04, l * 1.03, 0, 0, 0, flat(K.kerb)), m, e * (k.hw + 0.12), y(m) + 0.92, pt); put(box(0.03, 0.92, 0.03, 0, 0, 0, flat(K.kerb)), m, e * (k.hw + 0.12), y(m) + 0.46, 0); }
    }
    if (k.o.rope) for (const s of [k.s0 + 5, k.s1 - 5]) for (const e of [-1, 1]) put(box(0.26, 5.4, 0.26, 0, 0, 0, flat(K.bark2)), s, e * (k.hw + 0.24), y(s) - 0.9, 0);
  }
  _stick(c, r, P) {
    const pitch = Math.atan2(r.y1 - r.y0, r.len), th = Math.atan2(r.sn, r.cs), at = (g, s, t, y) => { g.rotateY(-th); g.translate(r.x0 + r.sn * s + r.cs * t - c.x0, y, -(r.d0 + r.cs * s - r.sn * t - c.d0)); P.push(g); }, y = (s) => r.y0 + ((r.y1 - r.y0) * s) / r.len;
    if (r.n === "SKINNY") { for (let s = 0.1; s < r.len; s += 0.32) { const g = box(0.42, 0.05, 0.25, 0, 0, 0, (t) => t.copy(CEDAR).lerp(CEDAR2, hash2(Math.round(s * 9), r.len | 0, 4))); g.rotateX(pitch); at(g, s, 0, y(s) - 0.02); } const g = box(0.14, 0.16, r.len, 0, 0, 0, flat(CEDAR2)); g.rotateX(pitch); at(g, r.len / 2, 0, y(r.len / 2) - 0.13); }
    else { const g = new THREE.CylinderGeometry(0.3, 0.36, r.len, 7); g.rotateX(-Math.PI / 2); g.rotateX(pitch); at(paint(g, (t, x, Y, z, cx, cy) => t.copy(cy - (cz(z, pitch)) > 0.12 ? K.moss2 : K.bark)), r.len / 2, 0, y(r.len / 2) - 0.32); }
    for (let s = 0.6; s < r.len; s += 2.6) { const x = r.x0 + r.sn * s, d = r.d0 + r.cs * s, h = y(s) - this.world.heightAt(x, d); if (h > 0.3) for (const e of [-1, 1]) { const g = box(0.1, h + 0.35, 0.1, 0, 0, 0, flat(K.bark)); g.rotateZ(e * 0.16); at(g, s, e * 0.2, y(s) - 0.1 - h / 2); } }
  }

  /* --- how it looks up here ------------------------------------------------------------------------------ */
  lot(x, d, r) { return Math.hypot(x - this.home.x, d - this.home.d) < r; }
  town_(x, d) { return this.lot(x, d, 90); }
  lawn(x, d) { return this.cells.has(Math.floor(x / 40) * 4096 + Math.floor(d / 40)) || this.lot(x, d, 24); }
  _out(x, d) { return x < 0 || d < 0 || x >= this.W || d >= this.L; }
  can(x, d) { if (this.lot(x, d, 25)) return 0; if (!this._out(x, d)) return super.can(x, d); const y = this._far(x, d); return y > 1150 ? 4 : y < 170 ? (vnoise(x / 260, d / 260, 7) > 0.62 ? 9 : 1) : 14 + 14 * vnoise(x / 180, d / 180, 7); }
  wet(x, d) { if (this._out(x, d) && this._far(x, d) < 1.6) return 0.4; return super.wet(x, d); }
  tint(x, d, c, can, y) { if (this._out(x, d) && y < 170 && can < 3) { c.copy(CITY).lerp(K.white, 0.55 * hash2(Math.round(x / 40), Math.round(d / 40), 5)).lerp(K.moss, 0.35 * vnoise(x / 300, d / 300, 3)); return; } super.tint(x, d, c, can, y); if (can > 3) c.multiplyScalar(0.88); }
  floor(x, d, c, can, y) {
    if (this.lot(x, d, 25)) { c.copy(K.gravel).lerp(K.gravel2, vnoise(x / 1.6, d / 1.6, 5)).lerp(K.loam, 0.4 * sstep((vnoise(x / 6, d / 6, 9) - 0.45) * 4)); return; }
    if (can > 4) c.copy(K.needle).lerp(K.moss, sstep((vnoise(x / 8, d / 8, 4) - 0.3) * 2.6) * 0.9).lerp(K.moss2, 0.5 * sstep((vnoise(x / 4, d / 4, 8) - 0.62) * 5)).multiplyScalar(0.86);
    else super.floor(x, d, c, can, y);
  }
  surface(w, t, s, c, q, m) {
    const f = w.Sf ? w.Sf[Math.min(w.N - 1, Math.round(s / w.k.st))] : 0;
    if (f === 1) { const u = vnoise(s / 1.7, t * 0.9 + w.id, 6); c.copy(ROCKC).lerp(ROCKD, u * 0.9); if (Math.abs(t) > w.hw + 0.8) c.lerp(K.moss, 0.6); return; }
    super.surface(w, t, s, c, q, m); if (w.kind === "trail") c.lerp(WET, f === 2 ? 0.5 : 0.24); if (f === 3) c.lerp(ROCKC, 0.45);
  }
  /* downtown, from up here: every tower over 55 metres, where it stands and as tall as it is */
  _skyline(s) {
    const [E, N] = AT[this.id], P = []; for (let i = 0; i < s.length; i += 4) { const x = s[i] - E, d = s[i + 1] - N, h = s[i + 2], w = Math.max(18, s[i + 3]); if (!this._out(x, d)) continue; P.push(box(w, h + 30, w, x, h / 2 - 10 + Math.max(0, this._far(x, d)), -d, (t) => t.copy(GLASS).lerp(K.white, 0.6 * hash2(i, 3, 1)).multiplyScalar(0.8 + 0.3 * hash2(i, 5, 2)))); }
    if (P.length) { const m = new THREE.Mesh(merge(P), capFog(lambert(), "0.55")); m.frustumCulled = false; this.group.add(m); }
  }

  /* --- people and trucks ----------------------------------------------------------------------------------- */
  _drives() { return this.streets.filter((w) => w.len > 220 && w.kind !== "highway"); }
  _busy(x, d) { return true; }
  /* the lot at the bottom: tailgates, bikes, a board with the name on it */
  _lot() {
    const h = this.home; this.rigs = []; let n = 0;
    for (let r = 9; r < 23 && n < 8; r += 6) for (let k = 0; k < 9 && n < 8; k++) { const a = k * 0.7 + r, x = h.x + Math.cos(a) * r, d = h.d + Math.sin(a) * r; this.world.heightAt(x, d); const q = this.world.q; if ((q.way && Math.abs(q.t) < q.way.hw + 3) || this.blocked(x, d, 4) || this.can(x, d) > 6 || this.rigs.some((o) => Math.hypot(o.x - x, o.d - d) < 6)) continue; this.rigs.push({ x, d, a: a + 1.57, i: n++ }); }
    this.world.heightAt(h.x, h.d); this.world.reset(); this.group.add(boards([{ t: h.n, g: -1, bg: "#2b4a3a", x: h.x + 3, d: h.d + 3, sn: 0.4, cs: 0.917, w: 2.4, up: 1.7 }, { t: this.title, g: -1, bg: "#22352c", x: h.x + 3, d: h.d + 3, sn: 0.4, cs: 0.917, w: 2.4, up: 2.7, bare: 1 }], (x, d) => this.world.heightAt(x, d), this.world.propMat));
  }
  decor(c, land) { super.decor(c, land); const P = []; for (const r of this.rigs) if (r.x >= c.x0 && r.x < c.x0 + CS && r.d >= c.d0 && r.d < c.d0 + CS) this._park(c, land, P, r.i % 3 === 1 ? { p: [shuttle(20 + r.i).geo], L: 5.4, W: 2, H: 1.9 } : rig(["delica", "sprinter", "suv", "pickup", "oldvan"][r.i % 5], 20 + r.i), r.x, r.d, r.a); if (P.length) { const m = new THREE.Mesh(merge(P), land.propMat); m.own = true; m.geometry.computeBoundingSphere(); c.g.add(m); } }
  _cast() {
    this.folk = []; const Wd = this.world, put = (x, d, a, act, o) => { if (this.blocked(x, d, 0.4)) return; const sd = this.folk.length * 7 + 3; this.folk.push({ x, d, y: Wd.heightAt(x, d), a, seed: sd, act, o: { ...o, look: lookFor(sd, hash2(sd, 9, 4) < 0.55 ? 0 : 2) } }); };
    for (let i = 0; i < 11; i++) { const a = i * 0.75, r = 5 + (i % 3) * 3; put(this.home.x + Math.cos(a) * r, this.home.d + Math.sin(a) * r, -a - 1.57, i % 3 ? "stand" : "drink"); }
    for (const t of this.trails) {
      const side = (s, act, k) => { const p = t.at(s, {}); if (hash2(t.id, k, 1) < 0.6) put(p.x + Math.cos(p.th) * 2.6, p.d - Math.sin(p.th) * 2.6, p.th - 1.57, act); }; side(0, "stand", 1);
      for (const k of t.dk) if (k.o.rope || k.tt || k.up > 0.8) side(k.s1 + 3, hash2(t.id, k.i0, 4) < 0.5 ? "wave" : "stand", k.i0);
    }
    for (const p of this.paths) if (p.n && p.len > 400) for (let s = 60; s < p.len; s += 260) if (hash2(p.id, s, 2) < 0.5) { const q = p.at(s, {}); put(q.x + Math.cos(q.th) * 1.3, q.d - Math.sin(q.th) * 1.3, q.th, "stand"); }
  }
  update(x, d, ms, t, dt = 0.016) {
    super.update(x, d, ms, t, dt);
    for (const k of this.teeters) { k.m.visible = Math.abs(k.m.position.x - x) < 260 && Math.abs(-k.m.position.z - d) < 260; if (!k.m.visible) continue; if (!k.ride) k.tip = Math.max(0, k.tip - dt * 1.2); k.m.rotation.set(Math.atan(k.k0 + (k.k1 - k.k0) * k.tip), -k.th, 0); }
  }
}
const cz = (z, p) => z * Math.tan(-p); // how high the middle of a leaning log is, this far along it
