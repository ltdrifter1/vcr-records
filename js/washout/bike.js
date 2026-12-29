/* WASHOUT — the rider and the three things you can put them on. Jointed the way
   WHITEOUT's rider is: hands find the grips, feet find the pedals, and when a trick takes
   one of them off it has somewhere to be. Bike space: forward is -z, right is +x. */
import * as THREE from "../vendor/three.module.min.js";
import { C, K, box, flat, paint, merge } from "./kit.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z), YUP = V(0, 1, 0), UPV = V(0, 1, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const SCALE = 1.22, THIGH = 0.4, SHIN = 0.42, UARM = 0.29, FARM = 0.29;

/* cruise: what it rolls at untouched. sprint: legs or throttle on the flat. push: how hard.
   turn: how quick it comes round. pop: how high it hops. drag: what the air takes back. */
export const BIKES = {
  mtb: { name: "MOUNTAIN BIKE", short: "ALL LEGS, BEST TRICKS", cruise: 7.6, sprint: 13.6, push: 6.4, turn: 2.75, grip: 10, pop: 1, drag: 1, trick: 1, line: "ALL LEGS. BEST FOR TRICKS" },
  ebike: { name: "E-BIKE", short: "FLATTENS THE HILLS", cruise: 8.6, sprint: 13.4, push: 9.5, assist: 32 / 3.6, turn: 2.5, grip: 10, pop: 0.92, drag: 0.95, trick: 0.9, climb: 0.55, line: "FLATTENS THE CLIMBS. WATCH THE BATTERY" },
  moto: { name: "DIRT BIKE", short: "FAST AND LOUD", cruise: 3.5, sprint: 29, push: 13, turn: 2.35, grip: 11.5, pop: 1.05, drag: 0.42, trick: 1, climb: 0.35, line: "FAST AND LOUD" },
};
/* the nine things to do with a bike in the air; the dirt bike has its own words for them */
export const GRABS = {
  table: { name: "TABLETOP", moto: "BIG WHIP", pts: 170 }, turn: { name: "TURNDOWN", moto: "TURNDOWN", pts: 210 }, can: { name: "CAN CAN", moto: "CAN CAN", pts: 200 }, sup: { name: "SUPERMAN", moto: "SUPERMAN", pts: 280 }, noh: { name: "NO HANDER", moto: "NO HANDER", pts: 230 },
  nac: { name: "NAC NAC", moto: "NAC NAC", pts: 220 }, nof: { name: "NO FOOTER", moto: "HEELCLICKER", pts: 190 }, tob: { name: "TOBOGGAN", moto: "HART ATTACK", pts: 210 }, look: { name: "LOOKBACK", moto: "LOOKBACK", pts: 240 },
};
/* kx ky kz: the bike under you. bar: the front end. hx hy hz: hips. L R: which hands and feet stay on, and where the rest go. */
const P0 = { kx: 0, ky: 0, kz: 0, bar: 0, bx: 0, by: 0.05, bz: 0, hx: 0, hy: 1.0, hz: 0.24, fold: 0.86, side: 0, tw: 0, hl: 1, hr: 1, fl: 1, fr: 1, Hl: [-0.6, 1.35, -0.1], Hr: [0.6, 1.35, -0.1], Fl: [-0.4, 0.3, 0.3], Fr: [0.4, 0.3, 0.3] };
const T_ = (o) => ({ ...P0, ...o });
const POSES = {
  table: [T_({ kz: 0.8, ky: 0.35, bar: -0.4, hx: 0.1, hy: 0.98 }), T_({ kz: 1.45, ky: 0.55, bar: -0.75, bx: -0.16, by: 0.2, hx: 0.16, hy: 1.02, side: 0.25 })],
  turn: [T_({ kz: -0.55, ky: -0.3, bar: 0.9 }), T_({ kz: -1.05, ky: -0.75, bar: 1.75, bx: 0.14, by: 0.14, hx: -0.1, side: -0.2, tw: 0.2 })],
  can: [T_({ fr: 0, Fr: [-0.2, 0.72, -0.05], kz: 0.18 }), T_({ fr: 0, Fr: [-0.72, 0.86, -0.26], kz: 0.42, ky: 0.2, hx: -0.1, hy: 1.06, side: 0.16 })],
  sup: [T_({ hy: 1.12, hz: 0.6, fold: 1.3, fl: 0, fr: 0, Fl: [-0.18, 0.95, 1.2], Fr: [0.18, 0.95, 1.2] }), T_({ hy: 1.32, hz: 0.86, fold: 1.62, kx: -0.25, by: -0.05, fl: 0, fr: 0, Fl: [-0.26, 1.42, 1.62], Fr: [0.26, 1.42, 1.62] })],
  noh: [T_({ hl: 0, hr: 0, hy: 0.96, hz: 0.18, fold: 0.5, Hl: [-0.62, 1.3, 0], Hr: [0.62, 1.3, 0] }), T_({ hl: 0, hr: 0, hy: 0.98, hz: 0.14, fold: 0.05, kx: 0.18, Hl: [-0.86, 1.78, 0.1], Hr: [0.86, 1.78, 0.1] })],
  nac: [T_({ fr: 0, Fr: [0, 0.98, 0.72], ky: 0.2, hz: 0.12 }), T_({ fr: 0, Fr: [-0.62, 1.02, 0.95], ky: 0.65, kz: 0.25, hx: -0.12, hz: 0.1, tw: 0.35, hy: 1.06 })],
  nof: [T_({ fl: 0, fr: 0, Fl: [-0.52, 0.5, 0.1], Fr: [0.52, 0.5, 0.1], hy: 1.04 }), T_({ fl: 0, fr: 0, Fl: [-0.86, 0.72, -0.1], Fr: [0.86, 0.72, -0.1], hy: 1.12, fold: 0.7 })],
  tob: [T_({ hr: 0, Hr: [0.12, 0.96, 0.42], kx: 0.35, ky: 0.15, fold: 0.6 }), T_({ hr: 0, Hr: [0.16, 0.98, 0.5], kx: 0.75, ky: 0.45, kz: 0.3, bar: -0.5, fold: 0.42, side: 0.2, hy: 1.04 })],
  look: [T_({ ky: -0.45, bar: 1.0, kz: 0.25 }), T_({ ky: -1.0, bar: 1.9, kz: 0.55, kx: 0.2, by: 0.12, tw: -0.4, side: -0.16 })],
};
const SPR = { hx: [13, 0.8], hy: [14, 0.72], hz: [12, 0.8], fold: [11, 0.78], side: [11, 0.78], tw: [12, 0.78], roll: [12, 0.9], pitch: [15, 1], kx: [13, 0.8], ky: [13, 0.74], kz: [14, 0.78], bar: [18, 0.85], bx: [12, 0.85], by: [12, 0.85], bz: [12, 0.85], look: [12, 0.9], nod: [9, 0.9], sag: [22, 0.42] };

const tube = (a, b, w, c, d = w) => { const v = V(...b).sub(V(...a)), g = box(w, v.length(), d, 0, 0, 0, flat(c)); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(YUP, v.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; };
function wheel(r, w, rim, spokes) {
  const p = [], t = new THREE.TorusGeometry(r - w / 2, w / 2, 5, 16); t.rotateY(Math.PI / 2); p.push(paint(t, (c, x, y, z, cx, cy, cz) => c.copy(K.black).multiplyScalar(Math.round(Math.atan2(cy, cz) * 5.1) & 1 ? 1.5 : 0.9)));
  const q = new THREE.TorusGeometry(r - w * 1.15, w * 0.2, 3, 14); q.rotateY(Math.PI / 2); p.push(paint(q, flat(rim)));
  for (let i = 0; i < spokes; i++) { const b = box(0.014, (r - w) * 2, 0.014, 0, 0, 0, flat(C(0x8f948f))); b.rotateX((i * Math.PI) / spokes); p.push(b); }
  const h = new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6); h.rotateZ(Math.PI / 2); p.push(paint(h, flat(K.kerb))); return merge(p);
}
/* where everything is bolted on */
const FIT = {
  mtb: { fw: [0, 0.36, -0.68], rw: [0, 0.36, 0.52], r: 0.36, tw: 0.075, head: [0, 0.84, -0.44], rake: 0.42, grip: [0.38, 1.03, -0.4], bb: [0, 0.33, 0.06], crank: 0.17, ped: 0.15, seat: 0.86 },
  ebike: { fw: [0, 0.36, -0.69], rw: [0, 0.36, 0.54], r: 0.36, tw: 0.09, head: [0, 0.84, -0.44], rake: 0.42, grip: [0.38, 1.04, -0.4], bb: [0, 0.34, 0.06], crank: 0.16, ped: 0.16, seat: 0.86 },
  moto: { fw: [0, 0.37, -0.84], rw: [0, 0.35, 0.66], r: 0.37, tw: 0.13, head: [0, 0.98, -0.46], rake: 0.46, grip: [0.4, 1.13, -0.38], bb: [0, 0.4, 0.1], crank: 0, ped: 0.24, seat: 0.95 },
};
function build(kind, mat) {
  const F = FIT[kind], g = new THREE.Group(), frame = new THREE.Group(), front = new THREE.Group(), body = [], fr = [], M = (p) => new THREE.Mesh(merge(p), mat), add = (...a) => body.push(...a), moto = kind === "moto";
  const col = C({ mtb: 0xc9512f, ebike: 0x2f7f8a, moto: 0xdcb24a }[kind]), col2 = C({ mtb: 0xe7e2d0, ebike: 0xd9d5c6, moto: 0xe7e4d8 }[kind]), dk = K.black, metal = C(0x7e8580), H = F.head, bb = F.bb, rw = F.rw;
  // the steering axis runs down the head tube to the front axle
  const ax = V(F.fw[0], F.fw[1], F.fw[2] + 0.05).sub(V(...H)).normalize().negate(); g.ax = ax;
  if (!moto) {
    const e = kind === "ebike", w = e ? 0.115 : 0.07;
    add(tube([0, 0.38, 0.0], [0, 0.76, -0.42], w, col, e ? 0.1 : 0.07), tube([0, 0.72, 0.16], [0, 0.85, -0.42], 0.05, col), tube([0, 0.36, 0.08], [0, 0.78, 0.2], 0.05, col), tube([0, 0.78, 0.2], [0, 0.9, 0.24], 0.032, dk), tube([0, 0.74, -0.43], [0, 0.93, -0.47], 0.075, col), box(0.13, 0.05, 0.28, 0, 0.92, 0.26, flat(dk)));
    for (const s of [-1, 1]) add(tube([s * 0.05, bb[1], bb[2] + 0.05], [s * 0.065, rw[1], rw[2]], 0.032, col2), tube([s * 0.045, 0.66, 0.17], [s * 0.065, rw[1], rw[2]], 0.026, col2));
    add(tube([0, 0.62, 0.1], [0, 0.6, -0.13], 0.045, metal), box(0.03, 0.13, 0.13, 0.055, rw[1], rw[2], flat(metal)), box(0.05, 0.025, 0.42, 0, rw[1] + 0.4, rw[2] - 0.02, flat(dk)));
    if (e) add(box(0.16, 0.2, 0.22, 0, 0.36, 0.05, flat(dk)), tube([0, 0.45, -0.05], [0, 0.7, -0.33], 0.06, dk, 0.125));
    for (const s of [-1, 1]) fr.push(tube([s * 0.075, F.fw[1], F.fw[2]], [s * 0.07, 0.76, -0.5], 0.05, dk), tube([s * 0.075, 0.6, -0.575], [s * 0.07, 0.8, -0.485], 0.038, C(0xb9964e)));
    fr.push(box(0.2, 0.05, 0.07, 0, 0.77, -0.5, flat(dk)), tube([0, 0.9, -0.46], [0, 1.0, -0.46], 0.06, dk), box(0.78, 0.034, 0.034, 0, 1.02, -0.43, flat(dk)), box(0.06, 0.05, 0.09, 0, 1.01, -0.45, flat(metal)));
    for (const s of [-1, 1]) fr.push(box(0.13, 0.045, 0.045, s * 0.36, 1.03, -0.415, flat(col)));
    fr.push(box(0.08, 0.02, 0.24, 0, F.fw[1] + 0.41, F.fw[2] + 0.02, flat(dk)));
  } else {
    // two-stroke, near enough: tank, seat, pipe, plates
    add(box(0.26, 0.34, 0.36, 0, 0.5, 0.0, flat(metal)), box(0.2, 0.2, 0.26, 0, 0.74, -0.06, flat(C(0x5c625e))), box(0.3, 0.06, 0.34, 0, 0.32, 0.02, flat(dk)), tube([0, 0.36, -0.2], [0, 0.92, -0.42], 0.08, dk), tube([0, 0.9, -0.4], [0, 0.84, 0.2], 0.09, dk), tube([0, 0.36, 0.18], [0, 0.82, 0.24], 0.07, dk));
    add(box(0.25, 0.2, 0.36, 0, 0.93, -0.18, flat(col)), box(0.36, 0.26, 0.24, 0, 0.8, -0.3, flat(col)), box(0.2, 0.09, 0.74, 0, 0.97, 0.3, flat(dk)), box(0.26, 0.2, 0.36, 0, 0.8, 0.44, flat(col2)), box(0.2, 0.04, 0.5, 0, 0.94, 0.82, flat(col)));
    for (const s of [-1, 1]) add(tube([s * 0.09, 0.4, 0.2], [s * 0.09, rw[1], rw[2]], 0.055, metal), tube([s * 0.1, 0.62, 0.3], [s * 0.09, 0.42, 0.5], 0.03, dk), box(0.1, 0.03, 0.09, s * 0.2, 0.4, 0.12, flat(metal)));
    add(tube([0.1, 0.62, -0.24], [0.17, 0.5, -0.02], 0.09, C(0xa4784a)), tube([0.17, 0.5, -0.02], [0.17, 0.72, 0.36], 0.08, C(0xa4784a)), tube([0.17, 0.74, 0.36], [0.17, 0.84, 0.78], 0.1, metal), box(0.02, 0.2, 0.2, 0.07, rw[1], rw[2], flat(metal)));
    for (const s of [-1, 1]) fr.push(tube([s * 0.11, F.fw[1], F.fw[2]], [s * 0.1, 1.02, -0.5], 0.06, dk), tube([s * 0.11, 0.62, -0.72], [s * 0.1, 1.04, -0.49], 0.05, C(0xb9964e)));
    fr.push(box(0.17, 0.035, 0.66, 0, 0.83, -0.86, flat(col)), box(0.28, 0.06, 0.12, 0, 1.03, -0.5, flat(metal)), box(0.82, 0.036, 0.036, 0, 1.13, -0.41, flat(dk)), box(0.26, 0.07, 0.06, 0, 1.15, -0.41, flat(col2)), box(0.26, 0.28, 0.04, 0, 0.98, -0.62, flat(col2)), box(0.12, 0.16, 0.03, 0, 0.98, -0.645, flat(dk)));
    for (const s of [-1, 1]) fr.push(box(0.14, 0.05, 0.05, s * 0.37, 1.13, -0.4, flat(dk)), box(0.05, 0.11, 0.17, s * 0.34, 1.13, -0.48, flat(col2)));
  }
  // both halves turn about the head, so hang them from there
  frame.position.set(...H); front.position.set(...H);
  const b = M(body), f = M(fr); b.position.set(-H[0], -H[1], -H[2]); f.position.copy(b.position); frame.add(b); front.add(f);
  g.wf = new THREE.Mesh(wheel(F.r, F.tw, moto ? C(0x2c4a8c) : metal, moto ? 6 : 5), mat); g.wr = new THREE.Mesh(wheel(F.r - (moto ? 0.02 : 0), F.tw * (moto ? 1.25 : 1), moto ? C(0x2c4a8c) : metal, moto ? 6 : 5), mat);
  g.wf.position.set(F.fw[0] - H[0], F.fw[1] - H[1], F.fw[2] - H[2]); front.add(g.wf); g.wr.position.set(rw[0] - H[0], rw[1] - H[1], rw[2] - H[2]); frame.add(g.wr);
  g.cr = new THREE.Group(); g.cr.position.set(bb[0] - H[0], bb[1] - H[1], bb[2] - H[2]); g.pd = [];
  if (!moto) { const cg = [], ring = new THREE.CylinderGeometry(0.09, 0.09, 0.02, 9); ring.rotateZ(Math.PI / 2); ring.translate(0.05, 0, 0); cg.push(paint(ring, flat(dk)), box(0.03, 0.04, F.crank, 0.09, 0, -F.crank / 2, flat(dk)), box(0.03, 0.04, F.crank, -0.09, 0, F.crank / 2, flat(dk))); g.cr.add(M(cg)); for (const s of [-1, 1]) { const p = M([box(0.11, 0.025, 0.1, 0, 0, 0, flat(C(0xd9b56a)))]); p.position.set(s * F.ped, 0, s < 0 ? F.crank : -F.crank); g.cr.add(p); g.pd.push(p); } }
  frame.add(g.cr); g.add(frame, front); g.frame = frame; g.front = front; g.F = F; g.kind = kind; return g;
}

export class BikeRider {
  constructor(scene) {
    const mat = (this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })), cM = (h) => flat(C(h));
    const tb = (wt, dt, wb, db, h, c, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(1, h, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) > 0; p.setX(i, p.getX(i) * (t ? wt : wb)); p.setZ(i, p.getZ(i) * (t ? dt : db)); } g.translate(x, y, z); return paint(g, cM(c)); };
    const G = () => new THREE.Group(), mesh = (...p) => new THREE.Mesh(merge(p), mat);
    this.root = G(); this.yaw = G(); this.tilt = G(); this.pivot = G(); this.inner = G();
    this.root.add(this.yaw); this.yaw.add(this.tilt); this.tilt.add(this.pivot); this.pivot.add(this.inner); this.pivot.position.y = 0.78; this.inner.position.y = -0.78; this.root.scale.setScalar(SCALE);
    this.hang = G(); this.inner.add(this.hang); // whatever is being ridden
    this.bikes = {}; for (const k in FIT) { const b = build(k, mat); b.visible = false; this.hang.add(b); this.bikes[k] = b; }
    const SH = 0x8c3a28, SH2 = 0xc7772f, PT = 0x353c3c, SK = 0xc7a58a, SO = 0xe4dfcd, SHOE = 0x1a1d1c, HL = 0xe7e2d0;
    const limb = (...p) => { const m = mesh(...p); this.inner.add(m); return m; };
    const leg = () => ({ up: limb(tb(0.2, 0.22, 0.19, 0.2, 1, PT)), lo: limb(tb(0.19, 0.2, 0.2, 0.2, 0.62, PT, 0, 0.19, 0), tb(0.1, 0.11, 0.09, 0.1, 0.42, SK, 0, -0.29, 0), tb(0.115, 0.125, 0.115, 0.125, 0.13, SO, 0, -0.43, 0)), knee: limb(tb(0.2, 0.17, 0.2, 0.17, 0.19, PT)), foot: limb(tb(0.12, 0.27, 0.125, 0.31, 0.11, SHOE, 0, 0.04, -0.05)) });
    this.legL = leg(); this.legR = leg();
    const arm = () => ({ up: limb(tb(0.15, 0.15, 0.16, 0.16, 1, SH)), lo: limb(tb(0.16, 0.16, 0.14, 0.14, 0.45, SH, 0, 0.27, 0), tb(0.095, 0.095, 0.08, 0.08, 0.56, SK, 0, -0.22, 0)), hand: limb(tb(0.11, 0.11, 0.1, 0.12, 0.12, SHOE)), elbow: limb(tb(0.15, 0.14, 0.15, 0.14, 0.13, SH)) });
    this.armL = arm(); this.armR = arm();
    this.hips = limb(tb(0.33, 0.25, 0.36, 0.25, 0.22, PT));
    // open flannel over a tee, and it flaps
    this.torso = G(); this.torso.add(mesh(tb(0.44, 0.24, 0.36, 0.23, 0.44, SH, 0, 0.25, 0), tb(0.2, 0.05, 0.16, 0.05, 0.42, SO, 0, 0.24, -0.115), tb(0.46, 0.25, 0.44, 0.25, 0.06, SH2, 0, 0.36, 0), tb(0.41, 0.245, 0.39, 0.24, 0.05, SH2, 0, 0.18, 0), tb(0.16, 0.16, 0.18, 0.18, 0.1, SK, 0, 0.51, 0)));
    this.tail = mesh(tb(0.38, 0.1, 0.46, 0.05, 0.3, SH, 0, -0.14, 0), tb(0.4, 0.105, 0.42, 0.09, 0.05, SH2, 0, -0.07, 0)); this.tail.position.set(0, 0.08, 0.09); this.torso.add(this.tail);
    this.pack = mesh(tb(0.32, 0.17, 0.34, 0.2, 0.36, 0x2f5f66, 0, 0.26, 0.2), box(0.2, 0.12, 0.03, 0, 0.24, 0.31, cM(0xdcb24a))); this.torso.add(this.pack);
    this.head = G(); this.head.position.set(0, 0.64, 0); this.torso.add(this.head);
    const face = [tb(0.19, 0.2, 0.17, 0.18, 0.2, SK, 0, 0, 0), box(0.2, 0.07, 0.04, 0, 0.015, -0.105, cM(0x14191b)), box(0.17, 0.045, 0.02, 0, 0.018, -0.125, cM(0xd08a3a))];
    this.half = mesh(...face, tb(0.19, 0.22, 0.27, 0.32, 0.13, HL, 0, 0.13, 0.01), tb(0.26, 0.31, 0.27, 0.32, 0.05, SHOE, 0, 0.055, 0.02), box(0.22, 0.025, 0.15, 0, 0.12, -0.21, cM(SHOE)), box(0.05, 0.03, 0.26, 0, 0.2, 0.02, cM(0xc9512f)));
    this.full = mesh(tb(0.22, 0.25, 0.29, 0.32, 0.12, HL, 0, 0.14, 0.01), tb(0.29, 0.32, 0.27, 0.3, 0.2, HL, 0, -0.02, 0.02), tb(0.2, 0.1, 0.18, 0.09, 0.11, HL, 0, -0.08, -0.17), box(0.23, 0.09, 0.03, 0, 0.025, -0.15, cM(0x14191b)), box(0.19, 0.055, 0.02, 0, 0.03, -0.17, cM(0xd08a3a)), box(0.26, 0.025, 0.22, 0, 0.17, -0.25, cM(0x2c4a8c)), box(0.3, 0.05, 0.2, 0, 0.06, 0.05, cM(0x2c4a8c)));
    this.head.add(this.half, this.full); this.inner.add(this.torso);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.85, 8), new THREE.MeshBasicMaterial({ color: 0x0c120d, transparent: true, opacity: 0.4, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })); this.shadow.renderOrder = 2;
    scene.add(this.shadow, this.root);
    this.t = 0; this.s = {}; this.v = {}; for (const k in SPR) { this.s[k] = 0; this.v[k] = 0; } Object.assign(this.s, { hy: 1, hz: 0.24, fold: 0.86 });
    this.w = { hl: 1, hr: 1, fl: 1, fr: 1 }; this.fp = { Hl: V(...P0.Hl), Hr: V(...P0.Hr), Fl: V(...P0.Fl), Fr: V(...P0.Fr) };
    this.g = { roll: 0, crank: 0, tx: 0, tz: 0, tumble: 0, flap: 0, flapV: 0, bone: 0, on: 0, seat: 0, thrX: 0 };
    this._ = Array.from({ length: 14 }, () => V(0, 0, 0)); this._q = Array.from({ length: 5 }, () => new THREE.Quaternion()); this._m = new THREE.Matrix4(); this._e = new THREE.Euler();
    this.ride("mtb");
  }
  ride(kind) { this.kind = kind; for (const k in this.bikes) this.bikes[k].visible = k === kind; this.bike = this.bikes[kind]; this.half.visible = kind !== "moto"; this.full.visible = kind === "moto"; }
  gear(pack) { this.pack.visible = pack; }
  show(v) { this.hidden = !v; this.root.visible = v; this.shadow.visible = v; }

  _bone(o, a, b, to) {
    const [, , , , , , y, x, z, c] = this._; y.subVectors(a, b); const l = y.length() || 1e-4; y.multiplyScalar(1 / l); z.crossVectors(to, y); if (z.lengthSq() < 1e-6) z.set(1, 0, 0); else z.normalize(); x.copy(z); z.crossVectors(x, y); this._m.makeBasis(x, y, z); o.quaternion.setFromRotationMatrix(this._m); o.position.copy(c.addVectors(a, b).multiplyScalar(0.5)); o.scale.y = l;
  }
  _joint(a, c, l1, l2, pole, mid) {
    const d = this._[10].subVectors(c, a); let l = d.length() || 1e-4; const max = (l1 + l2) * 0.995; d.multiplyScalar(1 / l); if (l > max) { l = max; c.copy(a).addScaledVector(d, l); }
    const k = (l * l + l1 * l1 - l2 * l2) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), p = this._[11].copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, -1);
    mid.copy(a).addScaledVector(d, k).addScaledVector(p.normalize(), h);
  }
  _limb(L, a, c, l1, l2, pole, j, e) { const m = this._[0]; this._joint(a, c, l1, l2, pole, m); this._bone(L.up, a, m, pole); this._bone(L.lo, m, c, pole); L[j].position.copy(m); L[j].quaternion.copy(L.up.quaternion).slerp(L.lo.quaternion, 0.5); L[e].position.copy(c); }

  /* st is the game's rider state; the ground comes from the world */
  pose(st, dt, groundY, pitch) {
    const s = this.s, g = this.g, k = (r) => Math.min(1, dt * r), air = !st.grounded, crash = st.crash > 0, B = this.bike, F = B.F, moto = this.kind === "moto";
    this.t += dt; const sp = clamp(st.v / 18, 0, 1.4), steer = st.steer, lay = st.lay || 0, sq = st.squash || 0, bang = st.bang || 0, pedal = st.pedal && !moto, bob = Math.sin(this.t * 8.1) * 0.012 * sp;
    const T = { hx: 0, hy: 1.0 - 0.05 * sp + bob, hz: 0.24 + 0.02 * sp, fold: 0.84 + 0.1 * sp, side: 0, tw: 0, roll: 0, pitch, kx: 0, ky: 0, kz: 0, bar: 0, bx: 0, by: 0, bz: 0, look: 0, nod: 0.05, sag: 0 };
    const at = { hl: 1, hr: 1, fl: 1, fr: 1 }; let fp = P0;
    if (!air) {
      // lean the bike more than the body, look through the corner
      T.roll = -(st.lean || 0); T.kz = -(st.lean || 0) * 0.28; T.hx = -(st.lean || 0) * 0.12; T.side = (st.lean || 0) * 0.3; T.bar = -steer * (0.34 - 0.22 * Math.min(1, sp)); T.look = -steer * 0.6; T.tw = -steer * 0.2;
      if (lay > 0.01) { T.hy -= 0.1 * lay; T.fold += 0.12 * lay; if (moto || lay > 0.5) { const q = steer > 0 ? "fr" : "fl"; at[q] = 1 - lay; fp = { ...P0, Fr: [0.55, 0.16, -0.32], Fl: [-0.55, 0.16, -0.32] }; } } // inside foot out
      if (pedal) { const c = Math.sin(g.crank); T.kz += 0.13 * c * (1 - 0.4 * sp); T.hx += -0.03 * c; T.hy = 1.04 + 0.02 * Math.cos(g.crank * 2); T.hz = 0.14; T.fold = 0.98; }
      else if (st.v < 9 && !moto && !st.man && !(st.pre > 0) && st.v > 0.5) { g.seat = Math.min(1, g.seat + dt * 0.8); }
      if (pedal || st.v > 11 || st.man || st.pre > 0) g.seat = Math.max(0, g.seat - dt * 4);
      if (moto) g.seat = lerp(g.seat, st.v > 14 || lay > 0.2 || Math.abs(st.slope || 0) > 0.2 ? 0.1 : 0.85, k(3));
      if (g.seat > 0.01) { T.hy = lerp(T.hy, F.seat + 0.06, g.seat); T.hz = lerp(T.hz, moto ? 0.24 : 0.26, g.seat); T.fold = lerp(T.fold, moto ? 0.42 : 0.6, g.seat); }
      if (st.brake) { T.hz += 0.16 * st.brake; T.hy -= 0.07 * st.brake; T.fold += 0.1 * st.brake; T.kx -= 0.05 * st.brake; if (st.skid) T.ky = st.skid * 0.55; }
      if (st.tuck) { T.hy = 0.92; T.hz = 0.36; T.fold = 1.24; T.nod = -0.2; }
      const pr = st.pre || 0, pu = st.pump || 0, ld = st.load || 0;
      if (pr > 0) { T.hy -= 0.2 * pr; T.fold += 0.24 * pr; T.sag -= 0.05 * pr; T.hz += 0.05 * pr; }
      if (pu > 0) { T.hy += 0.08 * pu; T.fold -= 0.1 * pu; }
      T.hy -= ld * (ld > 0 ? 0.16 : 0.07); T.fold += ld * 0.12; T.sag -= 0.05 * Math.max(0, ld);
      if (st.man) { const m = st.man, a = st.manA || 0; if (m > 0) { T.hy = 0.93; T.hz = 0.5 + 0.1 * a; T.fold = 0.72; } else { T.hy = 1.04; T.hz = -0.02; T.fold = 1.05; } }
      if (st.rail) { T.roll = 0.05 * Math.sin(this.t * 7); T.hy = 0.98; }
      if (sq > 0.01) { T.hy -= 0.24 * sq; T.fold += 0.24 * sq; T.sag -= 0.1 * sq; }
      if (st.sketch > 0.01) { const q = this.t * 15, f = Math.min(1, st.sketch * 1.4); T.kz += 0.22 * f * Math.sin(q * 0.7); T.bar += 0.4 * f * Math.sin(q); T.side += 0.2 * f * Math.sin(q * 0.6); if (f > 0.3) { at.fl = 0; fp = { ...P0, Fl: [-0.6, 0.25, 0.1] }; } }
      if (bang > 0.01) { const b = Math.min(1, bang * 1.3); T.hy = lerp(T.hy, 1.06, b); T.fold = lerp(T.fold, 0.5, b); at.hr = 1 - b; fp = { ...P0, Hr: [0.42, 0.98, 0.3] }; T.look = lerp(T.look, 0.5, b); } // one hand off, like it was nothing
      if (st.v < 0.6 && !crash) { at.fl = 0; fp = { ...P0, Fl: [-0.34, 0.02, 0.05] }; T.kz = 0.14; T.hy = 0.94; T.hz = 0.2; T.fold = 0.5; T.look = 0.4 * Math.sin(this.t * 0.5); } // foot down
      if (st.throwT > 0) { const q = st.throwT / 0.45; at.hr = 0; fp = { ...P0, Hr: [0.75, 1.25 + 0.5 * Math.sin(q * 3.1), -0.7 + 1.2 * q] }; T.tw = -0.6 + 1.1 * q; }
    } else {
      const reach = st.vy < -3 && st.alt < 2.2 ? clamp(1 - st.alt / 2.2, 0, 1) : 0, pop = st.didJump ? clamp(1 - st.air / 0.3, 0, 1) : 0, wp = st.whip || 0;
      T.hy = 0.98 + 0.08 * reach; T.hz = 0.28; T.fold = 0.9 - 0.08 * reach; T.pitch = Math.atan2(st.vy, Math.max(8, st.v)) * 0.55; T.by = 0.08 * (1 - reach);
      if (pop > 0) { T.kx += 0.5 * pop; T.hz += 0.16 * pop; T.fold -= 0.2 * pop; } else if (st.didJump && st.air < 0.55) { T.kx -= 0.16; }
      if (Math.abs(wp) > 0.02) { T.ky -= wp * 0.75; T.kz -= wp * 0.55; T.bar += wp * 0.8; T.look = -wp * 0.3; }
      if (st.rot === "spin") { const w = st.spinDir; T.tw = -0.5 * w; T.look = -0.9 * w; T.fold = 0.98; T.by = 0.14; T.hy = 0.94; T.ky -= 0.15 * w; }
      else if (st.rot === "flip") { const b = st.flipDir < 0; T.fold = b ? 0.62 : 1.12; T.by = 0.16; T.nod = b ? -0.55 : 0.4; T.hy = 0.94; }
      if (st.whipN > (st.cork || 0) || (st.cork % 1 > 0.02 && st.cork % 1 < 0.98)) { at.fl = at.fr = 0; fp = { ...P0, Fl: [-0.2, 0.62, 0.42], Fr: [0.24, 0.62, 0.42] }; T.hy = 1.16; T.fold = 1.05; }
      if (st.barA > 0.3 && st.barA < 5.6) { at.hl = at.hr = 0; fp = { ...P0, Hl: [-0.46, 1.24, -0.3], Hr: [0.46, 1.24, -0.3] }; T.hz = 0.2; T.fold = 0.7; T.hy = 0.98; }
      if (st.throwT > 0) { const q = st.throwT / 0.45; at.hr = 0; fp = { ...P0, Hr: [0.75, 1.35 + 0.5 * Math.sin(q * 3.1), -0.7 + 1.2 * q] }; }
    }
    g.on = lerp(g.on, st.grab && air ? 1 : 0, k(16)); g.bone = lerp(g.bone, st.grab ? st.bone || 0 : 0, k(st.grab ? 9 : 14));
    if (st.grab && air) { const [a, b] = POSES[st.grabType] || POSES.table, q = g.bone; for (const n of ["kx", "ky", "kz", "bar", "bx", "by", "bz", "hx", "hy", "hz", "fold", "side", "tw"]) T[n] = lerp(a[n], b[n], q); for (const n of ["hl", "hr", "fl", "fr"]) at[n] = b[n]; fp = {}; for (const n of ["Hl", "Hr", "Fl", "Fr"]) fp[n] = a[n].map((v, i) => lerp(v, b[n][i], q)); T.nod = -0.1; if (st.grabType === "look" || st.grabType === "turn") T.look = 0.5; }
    if (crash) { const q = this.t * 11; at.hl = at.hr = at.fl = at.fr = 0; fp = { Hl: [-0.6 + 0.2 * Math.sin(q), 1.4, -0.2], Hr: [0.6 + 0.2 * Math.cos(q), 1.3 + 0.2 * Math.sin(q), -0.1], Fl: [-0.35, 0.4 + 0.15 * Math.sin(q), 0.35], Fr: [0.35, 0.4 + 0.15 * Math.cos(q), 0.2] }; Object.assign(T, { hy: 0.9, fold: 0.4 + 0.3 * Math.sin(q * 0.6), kz: 0, kx: 0, ky: 0, roll: 0 }); }
    const n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n;
    for (const q in SPR) { const [w, z] = SPR[q]; for (let i = 0; i < n; i++) { this.v[q] += (w * w * (T[q] - s[q]) - 2 * z * w * this.v[q]) * h; s[q] += this.v[q] * h; } }
    for (const q in at) this.w[q] = lerp(this.w[q], at[q], k(at[q] ? 13 : 16));
    for (const q in this.fp) { const v = fp[q] || P0[q]; this.fp[q].lerp(this._[1].set(v[0], v[1], v[2]), k(12)); }
    const lift = clamp(sp * 0.7 + Math.sin(this.t * 14) * 0.12 * sp + (air ? -(st.vy || 0) * 0.05 : 0), 0, 1.3); for (let i = 0; i < n; i++) { g.flapV += (130 * (lift - g.flap) - 9 * g.flapV) * h; g.flap += g.flapV * h; }
    // wheels and cranks
    const vr = ((st.sw ? -1 : 1) * st.v * dt) / (F.r * SCALE); B.wf.rotation.x -= air ? vr * 0.8 : vr; B.wr.rotation.x -= st.skid ? 0 : air ? vr * 0.8 : vr;
    if (pedal && !air) g.crank += dt * clamp(st.v * 0.75, 4, 10.5); else { const lvl = Math.round((g.crank - 1.571) / 3.1416) * 3.1416 + 1.571; g.crank = lerp(g.crank, lvl, k(9)); } // level pedals
    B.cr.rotation.x = -g.crank + 1.571; for (const p of B.pd) p.rotation.x = g.crank - 1.571;

    if (crash) { g.tx += dt * (8 + st.v * 0.3); g.tz += dt * 4.5; g.tumble = 1; g.thrX = Math.min(1, g.thrX + dt * 3); }
    else if (g.tumble > 0) { g.tumble = Math.max(0, g.tumble - dt * 6); g.tx = lerp(g.tx, Math.round(g.tx / 6.2832) * 6.2832, k(14)); g.tz = lerp(g.tz, Math.round(g.tz / 6.2832) * 6.2832, k(14)); g.thrX = lerp(g.thrX, 0, k(14)); if (!g.tumble) g.tx = g.tz = g.thrX = 0; }

    this.root.position.set(st.x, st.y + 0.02, -st.d);
    this.yaw.rotation.y = -st.ph + (st.sw ? Math.PI : 0) - (st.revert || 0);
    // a manual stands on its back wheel, a nose manual on the front
    const mA = (st.manA || 0) * (st.man < 0 ? -0.62 : 0.62), pz = st.man < 0 ? F.fw[2] : F.rw[2], P_ = s.pitch * (st.sw ? -1 : 1) + mA;
    this.tilt.rotation.set(P_, 0, s.roll); this.tilt.position.set(0, pz * Math.sin(mA), pz * (1 - Math.cos(mA)));
    const [q1, q2] = this._q; this.pivot.quaternion.copy(q1.setFromEuler(this._e.set(-st.flip + g.tx, 0, 0))).multiply(q2.setFromEuler(this._e.set(0, -st.spin, g.tz, "YXZ")));
    this._solve(st);

    const alt = Math.max(0, st.y - groundY), sc = Math.max(0.35, 1.25 - alt * 0.05); this.shadow.position.set(st.x, groundY + 0.06, -st.d); this.shadow.scale.set(sc * 0.62, sc * 1.3, 1);
    if (st.nE !== undefined) { const u = this._[1].set(-st.nE, 1, st.nN).normalize(), f = this._[2].set(Math.sin(st.ph), 0, -Math.cos(st.ph)); f.addScaledVector(u, -f.dot(u)).normalize(); this._m.makeBasis(this._[3].crossVectors(f, u), f, u); this.shadow.quaternion.setFromRotationMatrix(this._m); }
    this.shadow.material.opacity = Math.max(0.12, 0.42 - alt * 0.02);
    const blink = st.invuln > 0 && st.invuln < 5 && !crash && Math.floor(st.invuln * 14) % 2 === 1; this.root.visible = !this.hidden && !blink;
  }
  _solve(st) {
    const s = this.s, g = this.g, w = this.w, v = this._, B = this.bike, F = B.F, H = F.head, [q1, q2, q3, q4] = this._q, D = this.fp;
    // the bike swings about the middle of itself
    q1.setFromEuler(this._e.set(s.kx, s.ky, s.kz, "YXZ")); const mid = v[1].set(0, 0.62, 0), c = v[2].copy(mid).applyQuaternion(q1); this.hang.quaternion.copy(q1); this.hang.position.set(s.bx + mid.x - c.x, s.by + mid.y - c.y, s.bz + mid.z - c.z);
    if (g.thrX > 0.001) { this.hang.position.x += 1.1 * g.thrX; this.hang.position.z += 0.9 * g.thrX; this.hang.rotateZ(1.3 * g.thrX); this.hang.rotateX(-g.tx * 0.6); }
    const wh = (st.cork || 0) * 6.28318 * (st.whipDir || 1); // round it goes
    B.frame.quaternion.setFromAxisAngle(B.ax, wh); B.front.quaternion.setFromAxisAngle(B.ax, s.bar + (st.barA || 0)); B.front.position.y = H[1] + s.sag * 0.5; this.hang.updateMatrix(); B.frame.updateMatrix(); B.front.updateMatrix();
    // body
    const t = this.torso; q2.setFromEuler(this._e.set(-s.fold, 0, 0)); q3.setFromEuler(this._e.set(0, s.tw, -s.side)); t.quaternion.copy(q2).multiply(q3); t.position.set(s.hx, s.hy + 0.06, s.hz); t.updateMatrix();
    this.hips.position.set(s.hx, s.hy + 0.02, s.hz); this.hips.rotation.set(-s.fold * 0.5, s.tw * 0.3, -s.side * 0.3); this.tail.rotation.x = 0.25 + g.flap * 0.9 + s.fold * 0.15;
    this.head.quaternion.copy(t.quaternion).invert().multiply(q4.setFromEuler(this._e.set(-0.12 - s.nod, s.look, 0, "YXZ")));
    const grip = (sd, out) => out.set(sd * F.grip[0] - H[0], F.grip[1] - H[1] + 0.03, F.grip[2] - H[2]).applyMatrix4(B.front.matrix).applyMatrix4(this.hang.matrix), ang = -g.crank + 1.571;
    const ped = (sd, out) => { const z = (sd < 0 ? F.crank : -F.crank); return out.set(sd * F.ped + F.bb[0] - H[0], F.bb[1] - H[1] - z * Math.sin(ang) + 0.05, F.bb[2] - H[2] + z * Math.cos(ang) + (F.crank ? 0 : 0.02)).applyMatrix4(B.frame.matrix).applyMatrix4(this.hang.matrix); };
    for (const sd of [-1, 1]) {
      const Lq = sd < 0 ? this.legL : this.legR, A = sd < 0 ? this.armL : this.armR, wf = sd < 0 ? w.fl : w.fr, whd = sd < 0 ? w.hl : w.hr;
      const foot = ped(sd, v[3]); foot.lerp(sd < 0 ? D.Fl : D.Fr, 1 - wf); const ank = v[4].copy(foot); ank.y += 0.08; ank.z += 0.05;
      this._limb(Lq, v[5].set(s.hx + sd * 0.1, s.hy, s.hz), ank, THIGH, SHIN, v[12].set(sd * 0.32, 0.25, -1), "knee", "foot"); Lq.foot.position.y -= 0.07; Lq.foot.quaternion.copy(this.hang.quaternion).slerp(Lq.lo.quaternion, 1 - wf);
      const hand = grip(sd, v[3]); hand.lerp(sd < 0 ? D.Hl : D.Hr, 1 - whd);
      this._limb(A, v[5].set(sd * 0.23, 0.43, 0).applyMatrix4(t.matrix), hand, UARM, FARM, v[12].set(sd * 1, 0.35, 0.25), "elbow", "hand"); A.hand.quaternion.copy(A.lo.quaternion);
    }
  }
}
