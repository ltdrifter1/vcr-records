/* WHITEOUT — the village. The parking lot fills and empties through the day, fires get lit,
   people come and go, the RV park throws its own party beside its own jumps, and there is a
   lodge to walk into. Mixed into CainWorld.
   Where things are: the lot, the lodge and the "Cabin/RV Park Lots" follow the hill's own
   parking map. Who is there, the RV park's layout and its jumps are ours. */
import * as THREE from "../vendor/three.module.min.js";
import { OB, PAL, hash2, merge, box, flat, sstep } from "./world.js";
import { makeRig, camp, boards, RIG_NAMES } from "./rigs.js";
import { Crowd, Fires } from "./people.js";
import { NestWorld } from "./nest.js";

const S = 2.5, PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const C = (h) => new THREE.Color(h);
const wrap = (a) => { while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; return a; };
export const DOOR = [648.6, 1289.5];
/* The RV park line, measured from its top: o is metres to the right of the middle. */
export const RV_KICKERS = [{ o: 0, hw: 3.4, s: 12, ramp: 7, h: 2, gap: 6, land: 10 }, { o: 0, hw: 3.6, s: 56, ramp: 6.5, h: 1.8, gap: 5, land: 8 }];
const RV_TOP = [466, 1355.7], RV_END = [389, 1326.2];
/* How full the hill is, by the clock: roll in, go riding, long lunch, lull, apres. */
const DAY = [[600, 0.4], [645, 0.8], [690, 0.32], [745, 0.9], [800, 0.34], [845, 0.4], [900, 0.78], [950, 1], [1100, 1]];
const curve = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const [a, u] = K[i], [b, v] = K[i + 1]; return u + (v - u) * sstep((t - a) / (b - a)); };

export const LotWorld = {
  ...NestWorld,
  /* --- the lot ------------------------------------------------------------------------- */
  _lotLine() {
    const L = [[628, 1300.4], [573.5, 1317], [521.2, 1327.9], [489.7, 1343], [472.8, 1346.6]], out = [];
    let s = 0;
    for (let i = 1; i < L.length; i++) {
      const [ax, ad] = L[i - 1], dx = L[i][0] - ax, dd = L[i][1] - ad, q = Math.hypot(dx, dd);
      out.push({ s, q, ax, ad, tx: dx / q, td: dd / q }); s += q;
    }
    this.lotLen = s;
    return (this.lotSeg = out);
  },
  /* a spot s metres along the road from the lift end, o metres up the hill from its middle */
  _lotAt(s, o) {
    const g = this.lotSeg.find((q) => s <= q.s + q.q) || this.lotSeg[this.lotSeg.length - 1], u = s - g.s;
    return { x: g.ax + g.tx * u + g.td * o, d: g.ad + g.td * u - g.tx * o, nx: g.td, nd: -g.tx };
  },
  /* Ploughed, so near enough level across, falling gently with the road. */
  _lotGround() {
    const G = this.G, W = this.W, seg = this._lotLine(), h = [];
    for (let s = 0; s <= this.lotLen; s += 5) { const q = this._lotAt(s, 0); h.push(this.heightAt(q.x, q.d)); }
    const road = (s) => { let a = 0, n = 0; const i = Math.round(s / 5); for (let k = Math.max(0, i - 4); k <= Math.min(h.length - 1, i + 4); k++) { a += h[k]; n++; } return a / n; };
    const smooth = h.map((_, i) => road(i * 5)), at = (s) => { const f = clamp(s / 5, 0, smooth.length - 1.001), i = Math.floor(f); return smooth[i] + (smooth[i + 1] - smooth[i]) * (f - i); };
    for (let j = 508; j <= 548; j++) for (let i = 180; i <= 258; i++) {
      const x = i * S, d = j * S;
      let bq = 1e9, bs = 0, bo = 0, end = 0;
      for (const g of seg) {
        const u = (x - g.ax) * g.tx + (d - g.ad) * g.td, c = clamp(u, 0, g.q), q = Math.hypot(x - g.ax - g.tx * c, d - g.ad - g.td * c);
        if (q < bq) { bq = q; bs = g.s + c; bo = (x - g.ax) * g.td - (d - g.ad) * g.tx; end = Math.abs(u - c); }
      }
      const up = bs < 38 ? 5 : 15, m = (1 - sstep((bo > 0 ? bo - up : -bo - 13) / 7)) * (1 - sstep(end / 14));
      if (m <= 0) continue;
      const c = j * W + i;
      G[c] += (at(bs) + bo * 0.045 - G[c]) * m;
      this.powg[c] = Math.round(this.powg[c] * (1 - m) + 70 * m);
    }
  },
  /* A backyard line down the side of Andy's Way: two booters, the first one over a trailer. */
  _rvGround() {
    const [ax, ad] = RV_TOP, L = Math.hypot(RV_END[0] - ax, RV_END[1] - ad), ux = (RV_END[0] - ax) / L, ud = (RV_END[1] - ad) / L, G = this.G, W = this.W;
    const y0 = this.heightAt(ax, ad), y1 = this.heightAt(RV_END[0], RV_END[1]);
    this.rv = { a: RV_TOP, L, ux, ud, at: (o, s) => [ax + ux * s + ud * o, ad + ud * s - ux * o] };
    for (let j = Math.floor(1315 / S); j <= 1370 / S; j++) for (let i = Math.floor(372 / S); i <= 482 / S; i++) {
      const x = i * S - ax, d = j * S - ad, s = x * ux + d * ud, o = x * ud - d * ux, m = (1 - sstep((Math.abs(o) - 5) / 4)) * sstep((s + 9) / 9) * (1 - sstep((s - L + 4) / 10));
      if (m <= 0) continue;
      let y = y0 + ((y1 - y0) * s) / L;
      for (const k of RV_KICKERS) {
        const t = s - k.s, w = 1 - sstep((Math.abs(o - k.o) - k.hw) / 1.6), e = t - k.ramp - k.gap;
        if (t > 0 && t < k.ramp) y += w * k.h * Math.pow(t / k.ramp, 2); else if (e > 0 && e < k.land) y += w * (k.h - 0.7) * (1 - sstep(e / k.land));
      }
      // a step up onto the dead trailer
      y += 0.85 * sstep((s - 22) / 7) * (1 - sstep((s - 30.5) / 2.5)) * (1 - sstep((Math.abs(o + 6) - 1.6) / 1.4));
      const c = j * W + i;
      G[c] += (y - G[c]) * m; this.powg[c] = Math.round(this.powg[c] * (1 - m) + 60 * m);
    }
  },
  rvAt(x, d) { const F = this.rv, X = x - F.a[0], D = d - F.a[1]; return [X * F.ud - D * F.ux, X * F.ux + D * F.ud]; },
  /* from the shop to the last trailer: nobody tows you out of here */
  inVillage(x, d) { return x > 365 && x < 800 && d > 1230 && d < 1385; },

  /* --- what stands there --------------------------------------------------------------------- */
  _lot() {
    let k = 7;
    const R = () => hash2(k++, 41, 5), group = (this.lot = new THREE.Group()), solid = [], glow = [];
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    this.crowd = new Crowd(this.group, this.propMat); this.fires = new Fires(group);
    this.rigs = []; this.movers = [];
    this._V = [0, 1, 2, 3].map(() => new THREE.Vector3()); this._sm = new THREE.Matrix4();
    const mesh = (parts, mat) => new THREE.Mesh(merge(parts), mat);
    const rig = (r, kind, live, q, a, out) => {
      const g = new THREE.Group(), o = { r, kind, n: RIG_NAMES[kind], g, x: q.x, d: q.d, a, live, st: "in", u: 0, rank: 0, camp: null };
      g.matrixAutoUpdate = false;
      if (out) { const c = { p: [], g: [], L: r.L, W: r.W, H: r.H, add(...p) { this.p.push(...p); return this; } }; camp(c, R); o.camp = mesh(c.p, this.propMat); g.add(o.camp, (o.lamps = mesh(c.g, this.glowMat))); }
      g.add(mesh(r.p, this.propMat)); if (r.g.length) g.add(mesh(r.g, this.glowMat));
      this._sit(o, q.x, q.d, a);
      o.ob = this._put({ t: OB.CABIN, n: o.n, rig: true, x: q.x, d: q.d, y: o.y, hx: r.L / 2, hd: r.W / 2, a, r: r.L / 2, h: r.H - 0.25, flag: 0 });
      group.add(g); this.rigs.push(o);
      return o;
    };
    // uphill, from the lift to the way in: the people who live here. The gap is Ridge Road.
    let s = 66;
    const row = "delica*! camper*! bus*! | oldvan*! sprinter* delica pickup camper* . cargo* sprinter*! suv oldvan* delica*! cargo pickup sprinter camper*! . oldvan suv cargo* delica sprinter* pickup camper* oldvan".split(" ");
    const lay = (list, side, gap, stop) => {
      for (const w of list) {
        if (w === ".") { s += 4; continue; }
        if (s > stop) break;
        const kind = w.replace(/[*!]/g, ""), live = w.includes("*"), r = makeRig(kind, R, live), o = side * (side > 0 ? 5.2 + r.L / 2 : 5 + r.L / 2) + (R() - 0.5) * 0.7, q = this._lotAt(s + r.W / 2, o);
        const g = rig(r, kind, live, q, Math.atan2(-side * q.nd, -side * q.nx) + (R() - 0.5) * 0.09, w.includes("!"));
        g.s = s + r.W / 2; g.side = side; g.rank = side > 0 ? (live ? 0.05 + 0.5 * R() : 0.25 + 0.6 * R()) : 0.2 + 0.75 * R();
        s += r.W + gap + R() * 0.7;
      }
    };
    lay(row.slice(0, row.indexOf("|")), 1, 1.1, 90); lay(row.slice(row.indexOf("|") + 1), 1, 0.9, this.lotLen - 3);
    // below the road: drove up this morning
    s = 6;
    lay("pickup suv cargo . delica pickup oldvan suv . . sprinter pickup cargo suv delica . pickup cargo oldvan pickup suv . sprinter pickup".split(" "), -1, 1.5, this.lotLen - 8);
    this.traffic = this.rigs.slice();

    /* the RV park */
    const F = this.rv, th = Math.atan2(F.ud, F.ux), fix = (kind, o, at, a, out, sink = 0) => { const r = makeRig(kind, R, true), [x, d] = F.at(o, at), g = rig(r, kind, true, { x, d }, a, out); g.g.matrix.elements[13] -= sink; g.ob.h -= sink; g.y -= sink; return g; };
    const gap = fix("trailer", 0, 12 + 7 + 3.5, th + PI / 2, false, 0.9); gap.live = false;
    // a grandstand of them along the top side, noses to the jumps, and a few down by the road
    [["motorhome", 23, 0], ["trailer", 23.5, 9], ["bus", 25, 13.5], ["trailer", 22, 31], ["camper", 22.5, 38], ["motorhome", 23, 46], ["oldvan", 21.5, 52]].forEach(([n, o, at]) => fix(n, o, at, th + PI / 2 + (R() - 0.5) * 0.16, n === "camper" || n === "oldvan"));
    [["trailer", -11.5, 24, 0.1], ["delica", -10, 33, 0.3], ["trailer", -11, 43, -0.12]].forEach(([n, o, at, a]) => fix(n, o, at, th + a, false));
    // one lost its walls and became a box to slide
    { const len = 9, at = 32, o = -6, [x0, d0] = F.at(o, at), [x1, d1] = F.at(o, at + len), y1 = this.heightAt(x1, d1) + 0.7, y0 = Math.max(y1 + 0.3, this.heightAt(...F.at(o, at - 2)) - 0.1);
      this.rvRail = { n: "DEAD TRAILER", x0, d0, y0, y1, len, sn: F.ux, cs: F.ud, w: 0.62 };
      if (this.rails) this.rails.push(this.rvRail);
      const g = merge([box(1.9, 0.12, len, 0, -0.07, 0, flat(C(0xb9c2bd))), box(1.8, 1.4, len * 0.97, 0, -0.8, 0, flat(C(0x3f7a72))), box(1.84, 0.12, len * 0.975, 0, -0.42, 0, flat(C(0xd9a13a)))]);
      g.rotateX(Math.atan2(y1 - y0, len)); g.rotateY(PI - Math.atan2(F.ux, F.ud)); g.translate((x0 + x1) / 2, (y0 + y1) / 2, -(d0 + d1) / 2); solid.push(g); }
    const put = (parts, x, d, a = 0, list = solid) => { const g = merge(parts); g.rotateY(-a); g.translate(x, this.heightAt(x, d), -d); list.push(g); };
    // dye on the lips
    for (const q of RV_KICKERS) { const [x, d] = F.at(q.o, q.s + q.ramp - 0.4); put([box(q.hw * 2, 0.12, 0.4, 0, 0.04, 0, flat(C(0xd9683a)))], x, d, Math.atan2(F.ux, F.ud)); }
    const sofa = (c) => [box(1.9, 0.42, 0.8, 0, 0.3, 0, flat(C(c))), box(1.9, 0.6, 0.22, 0, 0.68, 0.36, flat(C(c))), box(0.22, 0.6, 0.8, 0.9, 0.42, 0, flat(C(c))), box(0.22, 0.6, 0.8, -0.9, 0.42, 0, flat(C(c)))];
    const at = (o, q) => F.at(o, q);
    { const [x, d] = at(17.4, 14); put(sofa(0x8a5a34), x, d, Math.atan2(-F.ud, F.ux)); } { const [x, d] = at(17, 28); put(sofa(0x6b7f3a), x, d, Math.atan2(-F.ud, F.ux) + 0.3); }
    // the sound: a flatbed, two stacks and a pair of decks
    const speaker = (x) => [box(1, 2.1, 0.9, x, 1.9, 0, flat(C(0x1b2022))), box(0.7, 0.7, 0.06, x, 1.45, -0.47, flat(C(0x3b4346))), box(0.5, 0.5, 0.06, x, 2.35, -0.47, flat(C(0x3b4346)))];
    this.dj = at(19.5, 22); const face = Math.atan2(-F.ud, F.ux);
    put([box(6, 0.22, 2.4, 0, 0.72, 0, flat(C(0x6b5136))), box(5.6, 0.5, 2, 0, 0.35, 0, flat(C(0x23292b))), ...speaker(-2.4), ...speaker(2.4), box(2.2, 0.95, 0.7, 0, 1.3, -0.5, flat(C(0x1f5a63))), box(0.6, 0.06, 0.55, -0.6, 1.81, -0.5, flat(C(0x14181a))), box(0.6, 0.06, 0.55, 0.6, 1.81, -0.5, flat(C(0x14181a)))], this.dj[0], this.dj[1], face);
    // strings of lights, pole to pole
    const strung = (P, hgt) => P.forEach(([x, d], i) => {
      put([box(0.1, hgt, 0.1, 0, hgt / 2, 0, flat(C(0x5a4632)))], x, d);
      if (!i) return;
      const [px, pd] = P[i - 1], y0 = this.heightAt(px, pd) + hgt, y1 = this.heightAt(x, d) + hgt, n = Math.ceil(Math.hypot(x - px, d - pd) / 0.9);
      for (let j = 1; j < n; j++) { const f = j / n; glow.push(box(0.11, 0.13, 0.11, px + (x - px) * f, y0 + (y1 - y0) * f - 0.9 * Math.sin(PI * f), -(pd + (d - pd) * f), flat(C([0xffc766, 0xff7a4a, 0x7fd0c8, 0xffe9b0][j % 4])))); }
    });
    strung([[9, 4], [9.5, 18], [9, 32], [9.5, 46], [9, 60]].map(([o, q]) => at(o, q)), 3.4); strung([[18.5, 5], [17.5, 17], [17.5, 30], [18.5, 44]].map(([o, q]) => at(o, q)), 3.6);
    // hand painted, spelled right on the second try
    { const cv = document.createElement("canvas"); cv.width = 256; cv.height = 96; const c = cv.getContext("2d");
      c.fillStyle = "#c9b48a"; c.fillRect(0, 0, 256, 96); c.fillStyle = "rgba(90,60,30,.35)"; for (let i = 0; i < 9; i++) c.fillRect(0, 10 * i + 6, 256, 1);
      c.fillStyle = "#8a2f28"; c.font = "bold 52px Arial, sans-serif"; c.textAlign = "center"; c.fillText("RV PARK", 128, 52); c.fillStyle = "#23484f"; c.font = "bold 22px Arial, sans-serif"; c.fillText("JUMPS   MUSIC   NO VACANCY", 128, 82, 236);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.magFilter = THREE.NearestFilter;
      const [x, d] = at(-3.5, -7), m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.72), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide, color: 0xd0d0d0 }));
      m.position.set(x, this.heightAt(x, d) + 2.7, -d); m.rotation.y = -Math.atan2(F.ux, F.ud); group.add(m); m.rotation.y = PI - Math.atan2(F.ux, F.ud) + PI;
      put([box(0.14, 3, 0.14, -1.9, 1.3, 0.1, flat(PAL.wood2)), box(0.14, 3, 0.14, 1.9, 1.3, 0.1, flat(PAL.wood2))], x, d, Math.atan2(F.ux, F.ud)); }

    /* the lodge: lit up, a deck of people outside it */
    { const b = this.m.buildings.find((q) => q.n === "Cain Lodge"); if (b) {
      const y = this.heightAt(b.x, b.y), add = (parts, list) => { const g = merge(parts); g.rotateY(b.a); g.translate(b.x, y, -b.y); list.push(g); }, W2 = b.w / 2, L2 = b.l / 2, win = [], tr = [];
      for (const e of [1, -1]) { for (let q = -L2 + 1.6; q < L2 - 1; q += 2.6) win.push(box(1.5, 1.3, 0.1, q, 2.2, (W2 + 0.08) * e, flat(C(0xffb95a)))); for (const q of [-2.6, 2.6]) win.push(box(0.1, 1.3, 1.6, (L2 + 0.05) * e, 2.2, q, flat(C(0xffb95a)))); tr.push(box(0.12, 0.2, b.w, (L2 + 0.1) * e, 4.3, 0, flat(PAL.wood2))); }
      add(win, glow); add(tr, solid);
      const cv = document.createElement("canvas"); cv.width = 128; cv.height = 32; const c = cv.getContext("2d"); c.fillStyle = "#3a2a1c"; c.fillRect(0, 0, 128, 32); c.fillStyle = "#ffcf7a"; c.font = "bold 24px Arial, sans-serif"; c.textAlign = "center"; c.fillText("LODGE", 64, 25);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.magFilter = THREE.NearestFilter;
      const a = Math.atan2(DOOR[0] - b.x, DOOR[1] - b.y), sx = b.x + Math.sin(a) * 7.8, sd = b.y + Math.cos(a) * 7.8, m = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide }));
      m.position.set(sx, y + 4.6, -sd); m.rotation.y = PI - a + PI; m.rotation.y = -a + PI; group.add(m);
      put([box(0.12, 4.6, 0.12, -2, 2.2, 0, flat(PAL.wood2)), box(0.12, 4.6, 0.12, 2, 2.2, 0, flat(PAL.wood2))], sx, sd, a);
    } }
    const yard = [664, 1285];
    strung([[655, 1291], [664, 1292.5], [673, 1289], [672, 1280]], 3.3);
    for (const [x, d] of [[660, 1282], [668.5, 1283.5]]) put([box(1.8, 0.1, 0.8, 0, 0.85, 0, flat(C(0x8a6a44))), box(1.8, 0.08, 0.3, 0, 0.5, 0.7, flat(C(0x7a5a3a))), box(1.8, 0.08, 0.3, 0, 0.5, -0.7, flat(C(0x7a5a3a))), box(0.1, 0.85, 0.7, 0.7, 0.42, 0, flat(C(0x5a4632))), box(0.1, 0.85, 0.7, -0.7, 0.42, 0, flat(C(0x5a4632)))], x, d, 0.4);

    // boards stood in the bank behind the bus
    for (const u of [70, 92, 108, 121]) { const q = this._lotAt(u, 17), b = merge(boards(R)); b.rotateY(Math.atan2(q.nd, q.nx) + PI / 2); b.translate(q.x, this.heightAt(q.x, q.d), -q.d); solid.push(b); }

    /* fires, and who stands round them. lv: how lively, from how busy the day is */
    const ring = (x, d, n, seed, lv, o = {}) => {
      const f = { x, d, y: this.heightAt(x, d), k: 0, lv, base: o.base ?? 0.4, fire: !o.none, P: [], hyped: 0, dance: !!o.dance, name: o.name };
      if (f.fire) { const logs = []; for (let i = 0; i < 6; i++) { const l = box(0.2, 0.2, 1, 0, 0.12, 0.55, flat(C(i % 2 ? 0x4a3322 : 0x33251a))); l.rotateY((i / 6) * PI * 2); logs.push(l); } logs.push(box(1.1, 0.06, 1.1, 0, 0.03, 0, flat(C(0x4c4a48)))); put(logs, x, d); }
      for (let i = 0; i < n; i++) {
        const a = o.arc ? o.arc[0] + (o.arc[1] - o.arc[0]) * hash2(seed, i, 3) : (i / n) * PI * 2 + 0.5 * hash2(seed, i, 3), q = (o.r0 ?? 2.1) + (o.r1 ?? 1.5) * hash2(seed, i, 4), px = x + Math.sin(a) * q, pd = d + Math.cos(a) * q;
        f.P.push({ x: px, d: pd, y: this.heightAt(px, pd), a: Math.atan2((o.look ? o.look[0] : x) - px, (o.look ? o.look[1] : d) - pd) + 0.5 * (hash2(seed, i, 5) - 0.5), id: seed * 40 + i, r: hash2(seed, i, 6), k: 0 });
      }
      this.groups.push(f); return f;
    };
    this.groups = [];
    for (const [u, sd] of [[79, 3], [101, 4]]) { const q = this._lotAt(u, 18.6); ring(q.x, q.d, 11, sd, "lot", { r1: 1.9 }); }
    { const q = this._lotAt(30, 7.6); ring(q.x, q.d, 7, 5, "lot", { base: 0.2 }); }
    ring(yard[0], yard[1], 15, 6, "lodge", { r1: 4, base: 0.35, name: "LODGE" });
    const [fx, fd] = at(13.4, 20); this.rvFire = ring(fx, fd, 24, 7, "rv", { r0: 2, r1: 5, dance: true, base: 0.55, look: this.dj, name: "RV PARK" });
    // the circle: round the back of the bus, no fire, one going round
    { const q = this._lotAt(88, 25); ring(q.x, q.d, 7, 14, "lot", { none: true, base: 0.1, r0: 1.35, r1: 0.25 }).circle = true; }
    { const [x, d] = at(13.4, 40); ring(x, d, 11, 8, "rv", { base: 0.4, name: "RV PARK" }); }
    { const [x, d] = at(-8.6, 52); ring(x, d, 7, 9, "rv", { base: 0.3, name: "RV PARK" }); }
    { const [x, d] = at(10.4, 63); ring(x, d, 6, 10, "rv", { base: 0.5, name: "RV PARK", r1: 1 }); }
    // walkers, back and forth along the edges of the road
    this.walk = []; for (let i = 0; i < 16; i++) this.walk.push({ id: 700 + i, r: hash2(i, 2, 9), v: 1.1 + 0.6 * hash2(i, 3, 9), p: hash2(i, 4, 9) * 200, side: i % 2 ? 3.9 : -3.7, k: 0 });
    this.dogs = [{ s: 80, o: 15, id: 1 }, { s: 104, o: 14, id: 2 }, { s: 36, o: -3.5, id: 3 }];

    for (let i = 0; i < solid.length; i += 14) group.add(mesh(solid.slice(i, i + 14), this.propMat));
    group.add(mesh(glow, this.glowMat));
    // stoves are on
    this.chim = this.rigs.filter((r) => r.r.smoke && r.live).map((r) => ({ r, p: new THREE.Vector3() }));
    const n = 7 + this.chim.length * 7 + this.groups.length * 8, g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.reek = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xaeb9bd, size: 0.85, sizeAttenuation: true, transparent: true, opacity: 0.42, depthWrite: false, fog: true }));
    this.reek.frustumCulled = false; group.add(this.reek);
    this.group.add(group);
    this._room();
    this._nest();
    this.clock = 600; this.villageStart(600);
  },
  /* sat on all four wheels: along the truck and across it */
  _sit(o, x, d, a) {
    const [X, Y, Z] = this._V, c = Math.cos(a), n = Math.sin(a), h = (l, w) => this.heightAt(x + c * l - n * w, d + n * l + c * w), l = o.r.L * 0.3, w = o.r.W * 0.45, A = h(l, w), B = h(l, -w), D = h(-l, w), E = h(-l, -w);
    const f = (A + B - D - E) / (4 * l), e = (A + D - B - E) / (4 * w);
    o.y = (A + B + D + E) / 4 - 0.1; o.x = x; o.d = d; o.a = a;
    X.set(c, f, -n).normalize(); Z.set(n, -e, c).normalize(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y);
    o.g.matrix.makeBasis(X, Y, Z).setPosition(x, o.y, -d); o.g.matrixWorldNeedsUpdate = true;
  },

  /* --- ebb and flow ------------------------------------------------------------------------------ */
  busy(t) { const j = this.mood || 0; return clamp(curve(DAY, t + 14 * Math.sin(j * 9)) + 0.1 * Math.sin(t / 11 + j * 20) + 0.08 * Math.sin(t / 5.3 + j * 7), 0.12, 1); },
  /* the RV park keeps its own hours: it goes off in waves, and later is bigger */
  rowdy(t) { const j = this.mood || 0; return clamp(0.42 + 0.34 * Math.sin(t / 21 + j * 30) + 0.45 * sstep((t - 840) / 100), 0.12, 1); },
  villageStart(t) {
    this.mood = Math.random(); this.clock = t; this._was = null;
    const b = this.busy(t);
    for (const r of this.traffic) { r.st = r.rank < b ? "in" : "out"; this._sit(r, ...this._slot(r)); this._gear(r); }
    for (const g of this.groups) { g.k = 0; g.hyped = 0; for (const p of g.P) p.k = 0; }
    this.goT = 2;
  },
  _slot(r) { const o = r.ob; return [o.x, o.d, o.a]; },
  _gear(r) { r.g.visible = r.st !== "out"; r.ob.off = r.st !== "in"; if (r.camp) r.camp.visible = r.lamps.visible = r.st === "in"; },
  /* in from the highway end, past the slot and back into it; out nose first */
  _drive(r, dt) {
    const end = this.lotLen + 2, run = Math.max(1, end - r.s), total = run + 9, inn = r.st === "arr";
    r.u += dt * (r.u > run - 6 && inn ? 5 : !inn && r.u < 9 ? 4.5 : 10);
    const u = inn ? r.u : total - r.u, lane = inn ? -1.9 : 1.9, [sx, sd, sa] = this._slot(r);
    if (r.u >= total) { r.st = inn ? "in" : "out"; if (inn) this._sit(r, sx, sd, sa); return this._gear(r); }
    if (u < run) { const q = this._lotAt(end - u, lane), a = Math.atan2(-q.nx, q.nd); this._sit(r, q.x, q.d, a + (inn ? 0 : PI)); }
    else {
      const k = sstep((u - run) / 9), q = this._lotAt(r.s, lane), a = Math.atan2(-q.nx, q.nd) + (inn ? 0 : PI);
      this._sit(r, q.x + (sx - q.x) * k, q.d + (sd - q.d) * k, a + wrap(sa - a) * k);
    }
  },
  /* somebody landed something in front of them */
  party(x, d, r = 38) { let b = null, q = r; for (const g of this.groups) { const e = Math.hypot(g.x - x, g.d - d); if (e < q && g.P.reduce((n, p) => n + (p.k > 0.5), 0) >= 5) { q = e; b = g; } } return b; },
  cheer(g, s = 2) { for (const o of this.groups) if (Math.hypot(o.x - g.x, o.d - g.d) < 30) o.hyped = s; },

  _village(dt, t, x, d) {
    if (this.room.visible) this._roomLive(t);
    if (this.nest.visible) this._nestLive(t);
    const far = Math.hypot(x - 540, d - 1325), on = far < 560;
    this.lot.visible = on && !this.room.visible && !this.nest.visible;
    const b = (this.level = this.busy(this.clock)), w = (this.wild = this.rowdy(this.clock)), near = far < 330;
    // who is coming and going
    this.goT -= dt; this.movers.length = 0;
    let busy = 0;
    for (const r of this.traffic) if (r.st === "arr" || r.st === "dep") { if (near) this._drive(r, dt); else { r.st = r.st === "arr" ? "in" : "out"; this._sit(r, ...this._slot(r)); this._gear(r); } if (r.st === "arr" || r.st === "dep") { busy++; this.movers.push(r); } }
    if (this.goT <= 0 && busy < 4) {
      const want = this.traffic.filter((r) => (r.st === "in" && r.rank > b + 0.03) || (r.st === "out" && r.rank < b - 0.03));
      this.goT = near ? 1.3 : 0.25;
      if (want.length) { const r = want[(Math.random() * want.length) | 0]; r.st = r.st === "in" ? "dep" : "arr"; r.u = 0; this._gear(r); }
    }
    if (!this.lot.visible) return;
    const dim = this.dim || 0, k = 0.62 + 0.38 * dim; // lamps look dull until the light goes
    this.glowMat.color.setRGB(k, k, k);
    const P = this.crowd, fires = [];
    for (const g of this.groups) {
      const lv = g.lv === "rv" ? w : g.lv === "lodge" ? clamp(0.25 + b, 0, 1) : b, open = lv > g.base * 0.7;
      g.k += ((open ? 0.75 + 0.45 * lv : 0) - g.k) * Math.min(1, dt * 0.8 + (dt === 0 ? 1 : 0));
      g.hyped = Math.max(0, g.hyped - dt);
      if (g.fire) fires.push(g);
      const close = Math.hypot(g.x - x, g.d - d) < 170;
      if (g.circle && close) {
        // left hand to right hand, all the way round
        if (Math.random() < dt * 9) P.smoke.add(g.x + 1.6 * (Math.random() - 0.5), g.y + 2, g.d + 1.6 * (Math.random() - 0.5), 0, 0.25, 0);
        const L = g.P.length, u = t / 3.4, at = Math.floor(u) % L, f = u % 1;
        g.P.forEach((p, i) => { p.k = 1; P.add(p.x, p.y, p.d, p.a, p.id, t, g.hyped > 0 ? "cheer" : i === at ? (f > 0.82 ? "pass" : "smoke") : "stand", { side: 1 }); });
        continue;
      }
      for (const p of g.P) {
        const to = p.r < lv * 1.02 ? 1 : 0; p.k += clamp(to - p.k, -dt * 1.6, dt * 1.6);
        if (p.k < 0.05 || !close) continue;
        const act = g.hyped > 0 ? "cheer" : (g.dance ? p.r < 0.78 * lv + 0.12 : lv > 0.75 && p.r < 0.3) ? "dance" : p.r * 13 % 1 < 0.24 && g.lv !== "lodge" ? "smoke" : p.r * 7 % 1 < 0.55 ? "drink" : "stand";
        P.add(p.x, p.y, p.d, p.a, p.id, t, act, { k: p.k });
      }
    }
    this.fires.draw(fires, t, dim);
    if (Math.hypot(this.dj[0] - x, this.dj[1] - d) < 200 && w > 0.2) P.add(this.dj[0] - 0.5 * Math.sin(Math.atan2(-this.rv.ud, this.rv.ux)), this.heightAt(this.dj[0], this.dj[1]) + 0.86, this.dj[1] - 0.5 * Math.cos(Math.atan2(-this.rv.ud, this.rv.ux)), Math.atan2(-this.rv.ud, this.rv.ux), 901, t, "dance");
    if (far < 260) {
      const L = this.lotLen;
      for (const q of this.walk) {
        q.k += clamp((q.r < 0.2 + b ? 1 : 0) - q.k, -dt, dt);
        if (q.k < 0.05) continue;
        const u = (t * q.v + q.p) % (2 * L), up = u < L, s = up ? u : 2 * L - u, e = this._lotAt(s, q.side), a = Math.atan2(-e.nd, e.nx) + (up ? 0 : PI);
        P.add(e.x, this.heightAt(e.x, e.d), e.d, a, q.id, t, "walk", { k: q.k });
      }
      for (const q of this.dogs) { const c = this._lotAt(q.s, q.o), a = t * 0.9 * (q.id % 2 ? 1 : -1) + q.id, x1 = c.x + Math.cos(a) * 3.2, d1 = c.d + Math.sin(a) * 1.8, sg = q.id % 2 ? 1 : -1; P.dog(x1, this.heightAt(x1, d1), d1, Math.atan2(-Math.sin(a) * 3.2 * sg, Math.cos(a) * 1.8 * sg), q.id, t); }
    }
    // smoke
    const p = this.reek.geometry.attributes.position, a = p.array;
    let o = 0;
    const puff = (cx, cy, cz, n, on, c) => { for (let i = 0; i < n; i++, o += 3) { const u = (t * 0.17 + i / n + c * 0.31) % 1; a[o] = cx + u * 3.4 + Math.sin(t * 0.9 + i * 2 + c) * 0.35 * u; a[o + 1] = on ? cy + 0.15 + u * 2.9 : -99; a[o + 2] = cz + Math.cos(t * 0.7 + i * 3) * 0.4 * u; } };
    this.chim.forEach((c, i) => { c.p.fromArray(c.r.r.smoke).applyMatrix4(c.r.g.matrix); puff(c.p.x, c.p.y, c.p.z, 7, c.r.st === "in", i); });
    this.groups.forEach((g, i) => puff(g.x, g.y + 0.9, -g.d, 8, g.fire && g.k > 0.3, i + 20));
    puff(...this.nestTop, 7, true, 40);
    p.needsUpdate = true;
  },

  /* --- inside the lodge ---------------------------------------------------------------------------------
     A room of its own, a long way up, so the storm stays outside. */
  _room() {
    const g = (this.room = new THREE.Group()), p = [], lit = [], wood = (t, x, y, z, cx, cy, cz) => t.copy(PAL.wood).lerp(C(0x8a6238), 0.35 + 0.4 * hash2(Math.round(cy * 3), Math.round(cx * 2 + cz * 2), 3));
    this.RO = [700, 3000, 1300];
    const plank = (w, h, d, x, y, z) => { const n = 9; for (let i = 0; i < n; i++) p.push(box(w > d ? w / n : w, h, w > d ? d : d / n, w > d ? x - w / 2 + (w / n) * (i + 0.5) : x, y, w > d ? z : z - d / 2 + (d / n) * (i + 0.5), wood)); };
    plank(15, 0.2, 13, 0, -0.1, 0); plank(15, 4.2, 0.3, 0, 2, -5.6); plank(0.3, 4.2, 13, -7.4, 2, 0); plank(0.3, 4.2, 13, 7.4, 2, 0); plank(15, 4.2, 0.3, 0, 2, 6.6);
    p.push(box(15, 0.2, 13, 0, 4.1, 0, flat(C(0x2f2218)))); for (let x = -6; x <= 6; x += 3) p.push(box(0.35, 0.35, 12.6, x, 3.85, 0, flat(C(0x4a3322))));
    // the bar, and what is behind it
    p.push(box(7, 1.15, 0.8, -2.6, 0.57, -3.6, flat(C(0x5a3a22))), box(7.3, 0.12, 1, -2.6, 1.2, -3.6, flat(C(0x9a6a3a))), box(6.4, 0.1, 0.4, -2.6, 2.1, -5.3, flat(C(0x4a3322))), box(6.4, 0.1, 0.4, -2.6, 2.8, -5.3, flat(C(0x4a3322))));
    for (let i = 0; i < 26; i++) lit.push(box(0.13, 0.36, 0.13, -5.6 + (i % 13) * 0.5, i < 13 ? 2.33 : 3.03, -5.3, flat(C([0x7fae5a, 0xd98a3a, 0xc94f3a, 0xe3c56a, 0x5aa7b0][(i * 7) % 5]))));
    // decks, stacks, a banner
    p.push(box(2.6, 1.1, 0.9, 4.6, 0.55, -3.7, flat(C(0x1f5a63))), box(0.75, 0.08, 0.7, 3.9, 1.14, -3.7, flat(BLK)), box(0.75, 0.08, 0.7, 5.3, 1.14, -3.7, flat(BLK)), box(0.35, 0.14, 0.6, 4.6, 1.17, -3.7, flat(C(0x8d989b))));
    for (const x of [2.7, 6.6]) p.push(box(0.9, 2.3, 0.8, x, 1.15, -4.4, flat(BLK)), box(0.6, 0.6, 0.06, x, 0.7, -3.98, flat(C(0x3b4346))), box(0.42, 0.42, 0.06, x, 1.6, -3.98, flat(C(0x3b4346))));
    lit.push(box(0.3, 0.05, 0.3, 3.9, 1.2, -3.7, flat(C(0xc9512f))), box(0.3, 0.05, 0.3, 5.3, 1.2, -3.7, flat(C(0xdcb24a))));
    { const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64; const c = cv.getContext("2d"); c.fillStyle = "#1f3a40"; c.fillRect(0, 0, 256, 64); c.fillStyle = "#e7e4d8"; c.font = "bold 42px Arial, sans-serif"; c.textAlign = "center"; c.fillText("CLUB COPY", 128, 47, 240); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.magFilter = THREE.NearestFilter; const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: tx })); m.position.set(4.6, 3, -5.4); g.add(m); }
    // windows full of storm, skis on the wall, a stove, a mirror ball
    for (const z of [-2, 1.6]) lit.push(box(0.06, 1.3, 1.9, -7.2, 2.1, z, flat(C(0xa9c0cc))), box(0.06, 1.3, 1.9, 7.2, 2.1, z, flat(C(0xa9c0cc))));
    for (const x of [-6.6, -6.3]) p.push(box(0.1, 1.9, 0.04, x, 2.4, -5.42, flat(C(0xc9512f))));
    p.push(box(0.9, 1.1, 0.8, -6.5, 0.6, -1, flat(BLK)), box(0.18, 3, 0.18, -6.5, 2.5, -1, flat(BLK))); lit.push(box(0.08, 0.4, 0.5, -6.02, 0.6, -1, flat(C(0xff8a3a))));
    for (const z of [-2.4, 0.6, 3.4]) for (let i = 0; i < 16; i++) lit.push(box(0.1, 0.12, 0.1, -7 + i * 0.93, 3.5 - 0.35 * Math.sin((i / 15) * PI * 3) ** 2, z, flat(C([0xffc766, 0xff7a4a, 0x7fd0c8, 0xe07fb0][i % 4]))));
    const own = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    g.add(new THREE.Mesh(merge(p), this.propMat), new THREE.Mesh(merge(lit), own));
    this.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshLambertMaterial({ color: 0xdfe8ea, flatShading: true, emissive: 0x334448 })); this.ball.position.set(1.2, 3.1, -0.4); g.add(this.ball);
    this.ski = new THREE.Mesh(merge([box(3.9, 0.06, 0.16, 0, 0, 0, flat(C(0xd9a13a))), ...[-1.35, -0.45, 0.45, 1.35].map((x) => box(0.1, 0.13, 0.1, x, 0.09, 0, flat(C(0xc8e0d8))))]), this.propMat); g.add(this.ski);
    g.position.set(this.RO[0], this.RO[1], -this.RO[2]); g.visible = false;
    this.group.add(g);
  },
  /* lg: what is going on in there. tip 0..1 the ski, going 0..1 how hard the floor is going */
  _roomLive(t) {
    const P = this.crowd, [ox, oy, od] = this.RO, L = this.lg || (this.lg = { tip: 0, hype: 0, me: "stand" }), b = clamp(0.35 + (this.level || 0) * 0.75, 0, 1), add = (x, z, a, id, act, o = {}) => P.add(ox + x, oy, od - z, a, id, t, L.hype > 0 && !o.me ? "cheer" : act, { ghost: true, ...o });
    this.ball.rotation.y = t * 0.8;
    // you, and three strangers, on one ski
    const up = 1.02 + 0.62 * L.tip; this.ski.position.set(0, up + 0.35, 0.85 + 0.12 * L.tip); this.ski.rotation.x = -1.1 * L.tip; this.ski.visible = L.on;
    const ME = { me: true, look: this.meLook, cup: !L.on };
    if (L.on) [-1.35, -0.45, 0.45, 1.35].forEach((x, i) => add(x, 0.35, PI, i === 1 ? 5000 : 5000 + i, "drinkski", i === 1 ? { ...ME, tip: L.tip } : { tip: L.tip, me: true }));
    else add(-0.3, 0.6, L.me === "dance" ? 0.4 * Math.sin(t * 1.5) + PI : PI - 0.4, 5000, L.me, ME);
    // and whoever you came with
    (this.crewIn || []).slice(0, 7).forEach((look, i) => add(1.5 + (i % 4) * 0.95, 0.5 + (i > 3 ? 0.9 : 0), PI + 0.3 * (i - 1), 5100 + i, i % 2 ? "dance" : "drink", { look }));
    add(-3.4, -4.6, PI, 5010, "stand"); add(4.6, -4.6, PI, 5011, "dance");
    for (let i = 0; i < 30; i++) {
      const r = hash2(i, 5, 21); if (r > b) continue;
      const bar = i < 7, x = bar ? -5.6 + i * 0.95 : -1.5 + 7.6 * hash2(i, 6, 21) - (i % 5 === 0 ? 3.5 : 0), z = bar ? -2.7 : -2.4 + 3.6 * hash2(i, 7, 21);
      if (!bar && Math.abs(x) < 2.1 && z > -0.7) continue;
      add(x, z, bar ? 0.3 * (r - 0.5) : hash2(i, 8, 21) * 6.3, 5020 + i, bar ? "drink" : "dance");
    }
  },
};
const BLK = C(0x14181a);
