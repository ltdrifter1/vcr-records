/* The rider and the board. About 700 polygons, two-bone IK, no clips: every trick is a target pose the
   body chases, so anything can be interrupted by anything.
   Board space: +Z nose, +Y up, +X heel side. Body space: +Z chest, +X left hand. Regular stance. */

import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, Quaternion, Vector3 } from "../vendor/three.min.js";
import { material } from "./ps1.js";
import { GROUND, AIR, GRIND, BAIL } from "./skater.js";

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const PI = Math.PI;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

/* ---------------- mesh building ---------------- */

/* Atlas cells in a 128px sheet: x, y, w, h from the top left. Painted in wardrobe.js. */
export const CELL = {
  face: [0, 0, 64, 32], tee: [64, 0, 64, 40], legs: [0, 32, 32, 32], sleeve: [32, 32, 16, 16], skin: [48, 32, 16, 16],
  shoe: [32, 48, 32, 16], hat: [0, 64, 64, 24], grip: [96, 48, 32, 80], ply: [64, 48, 16, 16], steel: [80, 48, 16, 16], wheel: [64, 64, 16, 16], hem: [64, 88, 32, 16],
};
const cellUv = (c, u, v) => [(c[0] + 0.02 * c[2] + u * c[2] * 0.96) / 128, 1 - (c[1] + 0.02 * c[3] + (1 - v) * c[3] * 0.96) / 128];

class Part {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }

  /* Rings from bottom to top: { y, x, z (radii), ox, oz (offset) }. Front of the texture sits at u = 0.25. */
  lathe(sides, rings, cell, o = {}) {
    const b = this.p.length / 3, R = rings.length;
    rings.forEach((r, j) => {
      const up = rings[Math.min(R - 1, j + 1)], dn = rings[Math.max(0, j - 1)];
      const slope = (dn.x + dn.z - up.x - up.z) / 2 / Math.max(0.01, up.y - dn.y);
      for (let i = 0; i <= sides; i++) {
        const a = PI - (i / sides) * 2 * PI + (o.twist || 0);
        this.p.push(Math.cos(a) * r.x + (r.ox || 0), r.y, Math.sin(a) * r.z + (r.oz || 0));
        const n = V(Math.cos(a) * r.z, slope * 0.1, Math.sin(a) * r.x).normalize();
        this.n.push(n.x, n.y, n.z);
        this.uv.push(...cellUv(cell, i / sides, j / (R - 1)));
      }
    });
    for (let j = 0; j + 1 < R; j++) for (let i = 0; i < sides; i++) {
      const k = b + j * (sides + 1) + i;
      this.i.push(k, k + 1, k + sides + 2, k, k + sides + 2, k + sides + 1);
    }
    for (const [j, s] of [[0, -1], [R - 1, 1]]) {
      const c = this.p.length / 3, r = rings[j];
      this.p.push(r.ox || 0, r.y, r.oz || 0); this.n.push(0, s, 0); this.uv.push(...cellUv(o.cap || cell, 0.5, j ? 0.98 : 0.02));
      for (let i = 0; i < sides; i++) { const k = b + j * (sides + 1) + i; s > 0 ? this.i.push(c, k, k + 1) : this.i.push(c, k + 1, k); }
    }
    return this;
  }

  box(x0, y0, z0, x1, y1, z1, cell, o = {}) {
    const t = o.taper || 0; // narrow the front top edge: shoes
    const f = (a, b, c, d) => {
      const k = this.p.length / 3, n = V().crossVectors(V().subVectors(b, a), V().subVectors(d, a)).normalize();
      for (const v of [a, b, c, d]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); }
      this.uv.push(...cellUv(cell, 0, 0), ...cellUv(cell, 1, 0), ...cellUv(cell, 1, 1), ...cellUv(cell, 0, 1));
      this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    const A = V(x0, y0, z1), B = V(x1, y0, z1), C = V(x1, y1 - t, z1), D = V(x0, y1 - t, z1), E = V(x1, y0, z0), F = V(x0, y0, z0), G = V(x0, y1, z0), H = V(x1, y1, z0);
    f(A, B, C, D); f(E, F, G, H); f(B, E, H, C); f(F, A, D, G); f(D, C, H, G); f(F, E, B, A);
    return this;
  }

  mesh(mat) {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute("uv", new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute("aCol", new BufferAttribute(new Float32Array(this.p.length).fill(1), 3));
    g.setIndex(this.i);
    const m = new Mesh(g, mat);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    return m;
  }
}

/* Deck profile: z, half width, lift */
const DECK = [[-0.46, 0.05, 0.075], [-0.42, 0.1, 0.06], [-0.31, 0.122, 0], [-0.1, 0.125, 0], [0.1, 0.125, 0], [0.31, 0.122, 0], [0.42, 0.1, 0.06], [0.46, 0.05, 0.075]];
const DY = 0.125, TH = 0.024;

export function buildBoard(atlas, deckTex) {
  const g = new Group();
  const mat = material(atlas, { lit: true, warp: 0.2 });
  const deck = material(deckTex, { lit: true, warp: 0 });
  const top = new Part(), bot = new Part();
  const N = DECK.length;
  const put = (part, pts, n, uvs) => {
    const k = part.p.length / 3;
    pts.forEach((v, i) => { part.p.push(...v); part.n.push(...n); part.uv.push(...uvs[i]); });
    part.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  for (let i = 0; i + 1 < N; i++) {
    const [z0, w0, y0] = DECK[i], [z1, w1, y1] = DECK[i + 1];
    const t0 = (z0 + 0.46) / 0.92, t1 = (z1 + 0.46) / 0.92;
    const u = (x) => 0.5 + x / 0.25;
    put(top, [[w0, DY + TH + y0, z0], [-w0, DY + TH + y0, z0], [-w1, DY + TH + y1, z1], [w1, DY + TH + y1, z1]], [0, 1, 0], [cellUv(CELL.grip, u(-w0), t0), cellUv(CELL.grip, u(w0), t0), cellUv(CELL.grip, u(w1), t1), cellUv(CELL.grip, u(-w1), t1)]);
    put(bot, [[-w0, DY + y0, z0], [w0, DY + y0, z0], [w1, DY + y1, z1], [-w1, DY + y1, z1]], [0, -1, 0], [[u(-w0), t0], [u(w0), t0], [u(w1), t1], [u(-w1), t1]]);
    for (const s of [1, -1]) {
      const a = [s * w0, DY + y0, z0], b = [s * w1, DY + y1, z1], c = [s * w1, DY + TH + y1, z1], d = [s * w0, DY + TH + y0, z0];
      put(top, s > 0 ? [b, a, d, c] : [a, b, c, d], [s, 0, 0], [cellUv(CELL.ply, 0, 0), cellUv(CELL.ply, 1, 0), cellUv(CELL.ply, 1, 1), cellUv(CELL.ply, 0, 1)]);
    }
  }
  for (const z of [-0.24, 0.24]) {
    top.box(-0.035, 0.05, z - 0.035, 0.035, DY, z + 0.035, CELL.steel);
    top.box(-0.09, 0.04, z - 0.018, 0.09, 0.07, z + 0.018, CELL.steel);
    for (const s of [-1, 1]) {
      const p = new Part().lathe(6, [{ y: -0.026, x: 0.05, z: 0.05 }, { y: 0.026, x: 0.05, z: 0.05 }], CELL.wheel);
      const k = top.p.length / 3;
      for (let i = 0; i < p.p.length; i += 3) { top.p.push(p.p[i + 1] + s * 0.115, p.p[i] + 0.05, p.p[i + 2] + z); top.n.push(p.n[i + 1], p.n[i], p.n[i + 2]); }
      top.uv.push(...p.uv);
      for (let i = 0; i < p.i.length; i += 3) top.i.push(k + p.i[i], k + p.i[i + 2], k + p.i[i + 1]);
    }
  }
  const a = top.mesh(mat), b = bot.mesh(deck);
  a.matrixAutoUpdate = b.matrixAutoUpdate = true;
  g.add(a, b);
  g.userData = { mat, deck };
  return g;
}

const THIGH = 0.44, SHIN = 0.45, UARM = 0.3, FARM = 0.29;

function buildBody(mat) {
  const o = {};
  const mk = (n, fn) => { const p = new Part(); fn(p); o[n] = p.mesh(mat); };
  mk("pelvis", (p) => p.lathe(8, [{ y: -0.17, x: 0.165, z: 0.13 }, { y: -0.02, x: 0.175, z: 0.135 }, { y: 0.1, x: 0.155, z: 0.115 }], CELL.legs));
  mk("torso", (p) => p.lathe(8, [{ y: -0.12, x: 0.185, z: 0.14 }, { y: 0.1, x: 0.18, z: 0.13 }, { y: 0.32, x: 0.215, z: 0.135 }, { y: 0.45, x: 0.2, z: 0.11 }, { y: 0.52, x: 0.08, z: 0.07 }], CELL.tee));
  mk("head", (p) => {
    p.lathe(8, [{ y: -0.06, x: 0.055, z: 0.055 }, { y: 0.02, x: 0.075, z: 0.085, oz: 0.02 }, { y: 0.09, x: 0.108, z: 0.12, oz: 0.012 }, { y: 0.2, x: 0.112, z: 0.125 }, { y: 0.27, x: 0.1, z: 0.11 }], CELL.face, { cap: CELL.skin });
    p.box(-0.02, 0.095, 0.125, 0.02, 0.15, 0.16, CELL.skin, { taper: 0.03 });
  });
  mk("hat", (p) => p.lathe(8, [{ y: 0.175, x: 0.126, z: 0.138 }, { y: 0.235, x: 0.13, z: 0.142 }, { y: 0.31, x: 0.105, z: 0.115 }, { y: 0.35, x: 0.045, z: 0.05 }], CELL.hat));
  mk("brim", (p) => p.box(-0.095, 0.2, 0.1, 0.095, 0.222, 0.27, CELL.hat, { taper: 0.0 }));
  for (const s of ["L", "R"]) {
    mk("thigh" + s, (p) => p.lathe(6, [{ y: -THIGH - 0.03, x: 0.098, z: 0.102 }, { y: -THIGH * 0.5, x: 0.112, z: 0.116 }, { y: 0.05, x: 0.108, z: 0.118 }], CELL.legs));
    mk("shin" + s, (p) => p.lathe(6, [{ y: -SHIN + 0.0, x: 0.112, z: 0.128 }, { y: -SHIN + 0.06, x: 0.116, z: 0.126 }, { y: -SHIN * 0.4, x: 0.1, z: 0.104 }, { y: 0.03, x: 0.094, z: 0.1 }], CELL.legs));
    mk("foot" + s, (p) => { p.box(-0.055, -0.095, -0.1, 0.055, 0.02, 0.17, CELL.shoe, { taper: 0.055 }); });
    mk("uarm" + s, (p) => p.lathe(6, [{ y: -UARM * 0.86, x: 0.082, z: 0.082 }, { y: -0.1, x: 0.082, z: 0.084 }, { y: 0.05, x: 0.062, z: 0.066 }], CELL.sleeve));
    mk("farm" + s, (p) => p.lathe(6, [{ y: -FARM, x: 0.034, z: 0.036 }, { y: -FARM * 0.4, x: 0.044, z: 0.046 }, { y: 0.06, x: 0.046, z: 0.046 }], CELL.skin));
    mk("hand" + s, (p) => p.box(-0.032, -0.13, -0.045, 0.032, 0.01, 0.045, CELL.skin));
  }
  return o;
}

/* ---------------- poses ----------------
   pel: pelvis over the board. py/pp/pr: pelvis yaw (toward the nose), pitch (over the toes), roll.
   ty/tp/tr: torso on pelvis. hy/hp: head. ff/fb: front/back ankle. fa/ba: 1 = foot rides the board.
   hl/hr: hand targets in torso space. gl/gr: 1 = hand holds board point gp. b*: board offset and rotation. */

const BASE = {
  px: 0.03, py_: 0.9, pz: -0.02, py: 0.12, pp: 0.12, pr: 0, ty: 0.18, tp: 0.14, tr: 0, hy: 0.85, hp: -0.08,
  ffx: 0, ffy: 0, ffz: 0.24, fbx: 0, fby: 0, fbz: -0.25, fa: 1, ba: 1,
  hlx: 0.36, hly: -0.02, hlz: 0.12, hrx: -0.38, hry: -0.06, hrz: 0.08, gl: 0, gr: 0, gpx: 0, gpy: 0.14, gpz: 0,
  bx: 0, by: 0, bz: 0, bp: 0, bw: 0, br: 0, root: 0,
};
const P = {
  ride: {},
  crouch: { py_: 0.62, pp: 0.42, tp: 0.42, hp: -0.5, hly: -0.1, hry: -0.14, hlz: 0.22, hrz: 0.2, px: 0.09 },
  tuckdown: { py_: 0.72, pp: 0.3, tp: 0.35, hp: -0.4, px: 0.06 },
  air: { py_: 0.82, pp: 0.2, tp: 0.12, hly: 0.24, hry: 0.2, hlx: 0.44, hrx: -0.46, hlz: 0.02, hrz: 0.02 },
  flip: { py_: 0.98, pp: 0.22, tp: 0.2, hp: 0.25, hly: 0.3, hry: 0.24, hlx: 0.46, hrx: -0.48, hlz: 0.04, hrz: 0.02, fa: 0, ba: 0, ffy: 0.34, fby: 0.32, ffz: 0.27, fbz: -0.27, ffx: -0.03, fbx: 0.02 },
  land: { py_: 0.6, pp: 0.45, tp: 0.4, hp: -0.5, hly: 0.05, hry: 0.05, px: 0.09 },
  manual: { bp: -0.3, by: 0.075, pz: -0.2, py_: 0.84, pr: 0.05, hly: 0.18, hry: 0.16, hlx: 0.45, hrx: -0.46, hlz: 0, hrz: 0 },
  nosemanual: { bp: 0.3, by: 0.075, pz: 0.2, py_: 0.84, hly: 0.18, hry: 0.16, hlx: 0.45, hrx: -0.46, hlz: 0, hrz: 0 },

  indy: { py_: 0.66, pp: 0.5, tp: 0.5, hp: -0.35, gr: 1, gpx: -0.12, gpz: -0.03, by: 0.12, hly: 0.42, hlx: 0.4, hlz: -0.1, br: 0.12 },
  melon: { py_: 0.66, pp: 0.1, tp: 0.35, tr: -0.35, gl: 1, gpx: 0.12, gpz: 0.05, by: 0.14, hry: 0.44, hrx: -0.42, br: -0.2, hp: -0.1 },
  stalefish: { py_: 0.64, pp: 0.05, tp: 0.35, tr: 0.35, gr: 1, gpx: 0.12, gpz: -0.06, by: 0.14, hly: 0.46, hlx: 0.42, br: -0.22, py: 0.3 },
  nosegrab: { py_: 0.68, pp: 0.4, tp: 0.5, tr: -0.3, gl: 1, gpx: 0, gpz: 0.44, gpy: 0.2, by: 0.12, bp: -0.45, hry: 0.44, hrx: -0.42, hp: -0.3 },
  tailgrab: { py_: 0.68, pp: 0.4, tp: 0.5, tr: 0.3, gr: 1, gpx: 0, gpz: -0.44, gpy: 0.2, by: 0.12, bp: 0.45, hly: 0.44, hlx: 0.42, hp: -0.3 },
  method: { py_: 0.92, pp: -0.35, tp: -0.2, tr: -0.45, gl: 1, gpx: 0.12, gpz: 0.08, by: 0.34, bx: 0.26, br: -1.0, bw: 0.25, hry: 0.5, hrx: -0.34, hrz: 0.12, hp: 0.1, hy: 1.1 },
  airwalk: { py_: 0.98, pp: 0.2, tp: 0.32, tr: -0.35, gl: 1, gpx: -0.02, gpz: 0.42, gpy: 0.2, by: 0.3, bp: -0.75, bx: 0.02, fa: 0, ba: 0, ffx: -0.42, ffy: 0.08, ffz: 0.18, fbx: 0.42, fby: 0.12, fbz: -0.3, hry: 0.44, hrx: -0.42 },
  benihana: { py_: 0.84, pp: 0.25, tp: 0.34, tr: 0.35, gr: 1, gpx: 0.02, gpz: -0.42, gpy: 0.2, by: 0.3, bp: 0.35, ba: 0, fbx: -0.1, fby: -0.12, fbz: -0.42, hly: 0.46, hlx: 0.42 },
  roastbeef: { py_: 0.6, pp: 0.5, tp: 0.55, gr: 1, gpx: 0.1, gpz: 0.0, by: 0.12, hly: 0.44, hlx: 0.42, br: -0.12, py: -0.15 },

  fifty: { py_: 0.78, pp: 0.24, tp: 0.2, hly: 0.16, hry: 0.12, hlx: 0.45, hrx: -0.46, hlz: 0.02, hrz: 0.02 },
  nosegrind: { bp: 0.36, by: 0.02, bz: -0.2, pz: 0.05, py_: 0.84, pp: 0.2, hly: 0.24, hry: 0.24, hlx: 0.44, hrx: -0.46 },
  fiveo: { bp: -0.36, by: 0.02, bz: 0.2, pz: -0.06, py_: 0.82, pp: 0.2, hly: 0.24, hry: 0.2, hlx: 0.45, hrx: -0.46 },
  smith: { bp: 0.26, by: -0.03, bz: 0.2, bw: 0.2, br: 0.22, py_: 0.78, pz: 0.0, pp: 0.25, hly: 0.24, hry: 0.2, hlx: 0.45, hrx: -0.46 },
  feeble: { bp: 0.22, by: -0.03, bz: 0.2, bw: -0.24, br: -0.2, py_: 0.78, pz: 0.0, pp: 0.2, hly: 0.22, hry: 0.24, hlx: 0.45, hrx: -0.46 },
  crooked: { bp: 0.34, by: 0.0, bz: -0.18, bw: 0.42, br: 0.1, pz: 0.06, py_: 0.82, pp: 0.25, hly: 0.24, hry: 0.24, hlx: 0.45, hrx: -0.46 },
  boardslide: { by: -0.06, py_: 0.74, pp: 0.28, tp: 0.24, ty: -0.35, hy: 0.1, hly: 0.18, hry: 0.18, hlx: 0.46, hrx: -0.46, hlz: 0, hrz: 0 },
  noseslide: { by: -0.05, bz: -0.36, bp: 0.14, pz: -0.2, py_: 0.74, pp: 0.28, tp: 0.24, ty: -0.35, hy: 0.1, hly: 0.18, hry: 0.24, hlx: 0.46, hrx: -0.46 },
  tailslide: { by: -0.05, bz: 0.36, bp: -0.14, pz: 0.2, py_: 0.74, pp: 0.28, tp: 0.24, ty: -0.35, hy: 0.1, hly: 0.24, hry: 0.18, hlx: 0.46, hrx: -0.46 },
  groove: { py_: 0.5, pp: 0.6, tp: 0.5, hp: -0.4, gr: 1, gpx: -0.12, gpz: 0.05, hly: 0.52, hlx: 0.24, hlz: 0 },
  record: { py_: 1.02, pp: 0.1, tp: 0.05, hp: 0.35, hly: 0.42, hry: 0.42, hlx: 0.4, hrx: -0.4, hlz: 0.05, hrz: 0.05, fa: 0, ba: 0, ffy: 0.3, fby: 0.3, ffz: 0.1, fbz: -0.1 },
  tuck: { py_: 0.56, pp: 0.7, tp: 0.8, hp: 0.3, gr: 1, gl: 0, gpx: -0.12, gpz: 0, hly: -0.2, hlx: 0.14, hlz: 0.36, by: 0.1 },
  bail: { py_: 0.9, pp: 0, tp: 0.1, ty: 0, py: 0.6, hy: 0, fa: 0, ba: 0, ffx: -0.18, ffy: 0.14, ffz: 0.2, fbx: 0.1, fby: 0.22, fbz: -0.22, hly: 0.5, hry: 0.42, hlx: 0.42, hrx: -0.44, hlz: 0.2, hrz: 0.16 },
};
const KEYS = Object.keys(BASE);
for (const k in P) P[k] = { ...BASE, ...P[k] };

const m0 = new Matrix4(), m1 = new Matrix4();
const q0 = new Quaternion(), q1 = new Quaternion(), q2 = new Quaternion(), qa = new Quaternion();
const v0 = V(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V();

export class Rig {
  constructor(atlas, deckTex) {
    this.root = new Group(); // world transform of the board frame
    this.root.matrixAutoUpdate = false;
    this.bodyRoot = new Group();
    this.bodyRoot.matrixAutoUpdate = false;
    this.mat = material(atlas, { lit: true, warp: 0.15 });
    this.parts = buildBody(this.mat);
    for (const k in this.parts) this.bodyRoot.add(this.parts[k]);
    this.board = buildBoard(atlas, deckTex);
    this.board.matrixAutoUpdate = false;
    this.root.add(this.board);
    this.cur = { ...P.ride };
    this.q = new Quaternion();
    this.pos = V();
    this.landT = 1;
    this.flipQ = new Quaternion();
    this.time = 0;
    this.loose = { on: false, p: V(), v: V(), q: new Quaternion(), w: V(), rest: false };
    this.lean = 0;
    this.slide = 0;
    this.tumble = 0;
    this.spinRoot = 0;
    this.first = true;
  }

  addTo(scene) { scene.add(this.root, this.bodyRoot); return this; }
  setHat(kind) { this.parts.hat.visible = kind !== "none"; this.parts.brim.visible = kind === "cap"; }

  onLand(impact) { this.landT = 0; this.landK = Math.min(1, 0.35 + impact / 14); }

  onBail(sk) {
    const L = this.loose;
    L.on = true; L.rest = false;
    L.p.copy(sk.p).addScaledVector(Y, 0.1);
    L.v.copy(sk.v).multiplyScalar(1.15);
    L.v.y = 2.6 + Math.random() * 1.6;
    L.v.x += (Math.random() - 0.5) * 3; L.v.z += (Math.random() - 0.5) * 3;
    L.w.set(6 + Math.random() * 6, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 12);
    L.q.copy(this.q);
    this.tumble = 0;
  }

  /* p: interpolated position. sk: physics state. */
  update(dt, sk, p, park) {
    this.time += dt;
    this.landT += dt;
    const c = this.cur, st = sk.state;
    let pose = P.ride, rate = 15;
    const fk = sk.fakie ? -1 : 1;

    if (st === GROUND) {
      if (sk.manual) pose = sk.manual.nose === (fk > 0) ? P.nosemanual : P.manual;
      else if (sk.charging) pose = P.crouch;
      else if (this.landT < 0.2) { pose = P.land; rate = 24; }
      else if (sk.n.y < 0.75) pose = P.tuckdown;
    } else if (st === AIR) {
      pose = P.air;
      if (sk.flip) { pose = sk.flip.def.pose ? P[sk.flip.def.pose] : P.flip; rate = 26; if (sk.flip.def.time - sk.flip.t < 0.1) pose = P.air; }
      else if (sk.grab && sk.grab.out <= 0) { pose = P[sk.grab.def.pose]; rate = 17; }
      else if (sk.airT < 0.12 && sk.popped) rate = 22;
    } else if (st === GRIND) pose = P[sk.grind.def.pose];
    else pose = P.bail;

    const t = { ...pose };

    /* Pushing: rear foot sweeps the ground on the toe side. */
    if (st === GROUND && sk.pushing && !sk.manual && sk.speed < 11.5 && this.landT > 0.25) {
      const ph = (sk.pushT % 0.72) / 0.72;
      const front = fk < 0;
      if (ph < 0.62) {
        const k = ph / 0.62, z = fk * (0.22 - k * 0.72), y = Math.sin(k * PI) * -0.03 - 0.1 + (k > 0.8 ? (k - 0.8) * 0.9 : 0);
        if (front) { t.fa = 0; t.ffx = -0.24; t.ffy = y; t.ffz = z; } else { t.ba = 0; t.fbx = -0.24; t.fby = y; t.fbz = z; }
        t.py += 0.5 * fk; t.py_ -= 0.07; t.pz += 0.1 * fk; t.tp += 0.16;
        t.hlx -= 0.04; t.hly -= 0.18 * Math.sin(ph * 6.28); t.hry += 0.18 * Math.sin(ph * 6.28);
      }
      rate = 13;
    }

    /* Look where you are going, whichever way that is. */
    if (fk < 0) { t.hy = -t.hy; t.ty = -t.ty * 0.7; t.py = -t.py * 0.6; }
    if (st === AIR && !sk.flip) { const s = Math.max(-1, Math.min(1, sk.spinV / 8)); t.ty += s * 0.5; t.hy += s * 0.35; t.hlx -= Math.abs(s) * 0.06; }
    const meter = sk.manual || (sk.grind && sk.grind.m);
    if (meter) {
      if (sk.manual) { t.pz += meter.bal * 0.13; t.pr += meter.bal * -0.12; t.bp += meter.bal * 0.14; }
      else { t.pp += meter.bal * 0.35 * fk; t.px += meter.bal * -0.09 * fk; t.tr += meter.bal * 0.25; }
      const f = Math.abs(meter.bal);
      t.hly += Math.sin(this.time * 21) * 0.16 * f; t.hry += Math.cos(this.time * 19) * 0.16 * f;
    }
    if (st === BAIL) { const w = Math.max(0, 1 - sk.bailT * 1.1); t.hly += Math.sin(this.time * 23) * 0.3 * w; t.hry += Math.cos(this.time * 27) * 0.3 * w; t.ffz += Math.sin(this.time * 19) * 0.2 * w; t.fbz += Math.cos(this.time * 21) * 0.2 * w; }
    if (this.landT < 0.2 && st === GROUND) t.py_ = 0.88 - 0.3 * (this.landK || 0.5);

    const k = this.first ? 1 : 1 - Math.exp(-rate * dt);
    const feet = 1 - Math.exp(-(st === AIR ? 34 : 20) * dt);
    for (const key of KEYS) c[key] += (t[key] - c[key]) * (key === "fa" || key === "ba" ? feet : k);
    this.first = false;

    this.frame(dt, sk, p, park);
    this.pose(sk);
  }

  /* World frame of the board */
  frame(dt, sk, p, park) {
    const st = sk.state, fk = sk.fakie ? -1 : 1;
    const n = v0.copy(sk.n), f = v1.copy(sk.f).multiplyScalar(fk);
    f.addScaledVector(n, -f.dot(n)).normalize();
    v2.crossVectors(n, f);
    m0.makeBasis(v2, n, f);
    q0.setFromRotationMatrix(m0);

    /* Slides turn rider and board across the rail together */
    const slide = st === GRIND && sk.grind.cross ? (PI / 2) * (sk.slideSide || 1) * fk : 0;
    this.slide += (slide - this.slide) * (1 - Math.exp(-dt * (slide ? 26 : 13)));
    if (st === GRIND && sk.grind.def.pose === "groove") this.spinRoot += dt * 11;
    else this.spinRoot += (Math.round(this.spinRoot / (2 * PI)) * 2 * PI - this.spinRoot) * (1 - Math.exp(-dt * 14));
    const rev = sk.revertT > 0 ? PI * (sk.revertT / 0.3) : 0;
    qa.setFromAxisAngle(Y, this.slide + this.spinRoot + rev);
    q0.multiply(qa);

    const lean = st === GROUND ? sk.turn * 0.24 * Math.min(1, sk.speed / 8) * fk : 0;
    this.lean += (lean - this.lean) * (1 - Math.exp(-dt * 12));
    qa.setFromAxisAngle(Z, this.lean);
    q0.multiply(qa);

    /* Ground: soften facets. Air: stay locked to the spin the player is making. */
    this.q.slerp(q0, st === AIR ? 1 - Math.exp(-dt * 40) : 1 - Math.exp(-dt * 20));
    this.pos.copy(p);
    const base = v3.copy(this.pos);
    base.y += sk.smooth;
    this.root.matrix.compose(base, this.q, v4.set(1, 1, 1));
    this.root.matrixWorldNeedsUpdate = true;

    /* Body frame: same as the board unless tumbling or doing a whole-body special */
    if (st === BAIL) {
      const T = sk.bailT;
      this.tumble = Math.min(1, T / 0.62);
      const e = 1 - (1 - this.tumble) ** 2;
      const ang = e * (2 * PI + PI / 2 - 0.12);
      const h = 0.95 + (0.2 - 0.95) * Math.min(1, T / 0.4) + Math.sin(Math.min(1, T / 0.45) * PI) * 0.25;
      qa.setFromAxisAngle(X, ang);
      q1.copy(this.q).multiply(qa);
      m1.makeRotationFromQuaternion(q1);
      v4.set(this.cur.px, this.cur.py_, this.cur.pz).applyMatrix4(m1);
      v5.copy(base); v5.y += h; v5.sub(v4);
      this.bodyRoot.matrix.compose(v5, q1, v4.set(1, 1, 1));
    } else if (sk.flip && sk.flip.def.body) {
      const t = Math.min(1, sk.flip.t / sk.flip.def.time), e = t * t * (3 - 2 * t);
      qa.setFromAxisAngle(X, e * 2 * PI * sk.flip.def.body);
      q1.copy(this.q).multiply(qa);
      m1.makeRotationFromQuaternion(q1);
      v4.set(0, 0.55, 0).applyMatrix4(m1);
      v5.set(0, 0.55, 0).applyQuaternion(this.q).add(base).sub(v4);
      this.bodyRoot.matrix.compose(v5, q1, v4.set(1, 1, 1));
      this.root.matrix.copy(this.bodyRoot.matrix);
    } else this.bodyRoot.matrix.copy(this.root.matrix);
    this.bodyRoot.matrixWorldNeedsUpdate = true;

    /* Runaway board */
    const L = this.loose;
    if (st === BAIL && L.on) {
      if (!L.rest) {
        L.v.y -= 17 * dt;
        L.p.addScaledVector(L.v, dt);
        const h = park.col.ray(L.p.x, L.p.y + 0.6, L.p.z, 0, -1, 0, 0.66);
        if (h && L.v.y < 0) {
          L.p.y = h.y + 0.05;
          L.v.y *= -0.32; L.v.x *= 0.6; L.v.z *= 0.6;
          L.w.multiplyScalar(0.45);
          if (Math.abs(L.v.y) < 0.8) { L.v.y = 0; if (Math.hypot(L.v.x, L.v.z) < 0.4) L.rest = true; }
        }
        const a = L.w.length() * dt;
        if (a > 1e-4) { qa.setFromAxisAngle(v4.copy(L.w).normalize(), a); L.q.multiply(qa); }
      }
      this.root.matrix.compose(L.p, L.q, v4.set(1, 1, 1));
    } else L.on = false;
  }

  pose(sk) {
    const c = this.cur, B = this.board, parts = this.parts;

    /* Board in its frame: pose offset, then the flip about its own centre */
    q1.setFromAxisAngle(Y, c.bw); q2.setFromAxisAngle(X, c.bp); q1.multiply(q2); q2.setFromAxisAngle(Z, c.br); q1.multiply(q2);
    m0.compose(v0.set(c.bx, c.by, c.bz), q1, v1.set(1, 1, 1));
    if (sk.flip && !sk.flip.def.body) {
      const d = sk.flip.def, t = Math.min(1, sk.flip.t / (d.time * 0.88));
      const e = t < 1 ? 1 - (1 - t) ** 1.5 : 1;
      const lift = Math.sin(t * PI) * 0.16;
      q0.setFromAxisAngle(Y, e * 2 * PI * d.turns[2]);
      q2.setFromAxisAngle(X, -e * 2 * PI * d.turns[1]); q0.multiply(q2);
      q2.setFromAxisAngle(Z, -e * 2 * PI * d.turns[0]); q0.multiply(q2);
      m1.makeTranslation(0, 0.11 + lift, 0); m0.multiply(m1);
      m1.makeRotationFromQuaternion(q0); m0.multiply(m1);
      m1.makeTranslation(0, -0.11, 0); m0.multiply(m1);
    }
    B.matrix.copy(m0);
    B.matrixWorldNeedsUpdate = true;
    const boardM = m0;

    /* Pelvis, torso, head */
    const pel = v0.set(c.px, c.py_, c.pz);
    const Qp = q0.setFromAxisAngle(Y, -PI / 2 + c.py); q2.setFromAxisAngle(X, c.pp); Qp.multiply(q2); q2.setFromAxisAngle(Z, c.pr); Qp.multiply(q2);
    put(parts.pelvis, pel, Qp);
    const Qt = q1.copy(Qp); q2.setFromAxisAngle(Y, c.ty); Qt.multiply(q2); q2.setFromAxisAngle(X, c.tp); Qt.multiply(q2); q2.setFromAxisAngle(Z, c.tr); Qt.multiply(q2);
    const chest = V(0, 0.1, 0).applyQuaternion(Qp).add(pel);
    put(parts.torso, chest, Qt);
    const Qh = q2.setFromAxisAngle(Y, c.hy); Qh.premultiply(Qt); qa.setFromAxisAngle(X, c.hp - c.tp * 0.5); Qh.multiply(qa);
    const neck = V(0, 0.52, 0.01).applyQuaternion(Qt).add(chest);
    for (const k of ["head", "hat", "brim"]) put(parts[k], neck, Qh);

    /* Legs */
    const chestDir = V(0, 0, 1).applyQuaternion(Qp), side = V(1, 0, 0).applyQuaternion(Qp);
    const foot = (s, x, y, z, a, toe) => {
      const on = V(x, DY + TH + 0.095 + Math.max(0, Math.abs(z) - 0.31) * 0.5, z).applyMatrix4(boardM);
      const free = V(x, DY + TH + 0.095 + y, z);
      const ank = free.lerp(on, a);
      const hip = V(s * 0.1, -0.05, 0).applyQuaternion(Qp).add(pel);
      const pole = chestDir.clone().addScaledVector(side, s * 0.45);
      limb(parts["thigh" + (s > 0 ? "L" : "R")], parts["shin" + (s > 0 ? "L" : "R")], hip, ank, THIGH, SHIN, pole);
      /* Shoe: flat to the deck when on it, hanging naturally when not */
      const qf = new Quaternion();
      m1.extractRotation(boardM);
      qf.setFromRotationMatrix(m1);
      qf.slerp(IDENT, 1 - a);
      qa.setFromAxisAngle(Y, -PI / 2 + toe); qf.multiply(qa);
      if (a < 0.5) { qa.setFromAxisAngle(X, 0.3); qf.multiply(qa); }
      put(parts["foot" + (s > 0 ? "L" : "R")], ank, qf);
    };
    foot(1, c.ffx, c.ffy, c.ffz, c.fa, 0.42);
    foot(-1, c.fbx, c.fby, c.fbz, c.ba, -0.12);

    /* Arms */
    const grab = V(c.gpx, c.gpy, c.gpz).applyMatrix4(boardM);
    for (const s of [1, -1]) {
      const n = s > 0 ? "L" : "R";
      const sh = V(s * 0.215, 0.41, 0).applyQuaternion(Qt).add(chest);
      const t = (s > 0 ? V(c.hlx, c.hly + 0.35, c.hlz) : V(c.hrx, c.hry + 0.35, c.hrz)).applyQuaternion(Qt).add(chest);
      t.lerp(grab, s > 0 ? c.gl : c.gr);
      const pole = V(s * 0.5, -0.6, -0.7).applyQuaternion(Qt);
      limb(parts["uarm" + n], parts["farm" + n], sh, t, UARM, FARM, pole);
      parts["hand" + n].matrix.copy(parts["farm" + n].matrix);
      m1.makeTranslation(0, -FARM, 0);
      parts["hand" + n].matrix.multiply(m1);
    }
  }

  setLight(v) { for (const m of [this.mat, this.board.userData.mat, this.board.userData.deck]) m.uniforms.uLight.value = v; }
  setVisible(v) { this.bodyRoot.visible = v; this.root.visible = v; }
}

const IDENT = new Quaternion();

function put(mesh, pos, q) {
  mesh.matrix.compose(pos, q, ONE);
  mesh.matrixWorldNeedsUpdate = true;
}
const ONE = V(1, 1, 1);

/* Two-bone IK. Bones hang down -Y from their origin with +Z toward the pole. */
function limb(m1_, m2_, a, t, l1, l2, pole) {
  const d = V().subVectors(t, a);
  let len = d.length();
  const max = (l1 + l2) * 0.998;
  if (len > max) { d.multiplyScalar(max / len); len = max; }
  len = Math.max(len, Math.abs(l1 - l2) + 0.02);
  const dir = d.normalize();
  const bend = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const cos = Math.max(-1, Math.min(1, (l1 * l1 + len * len - l2 * l2) / (2 * l1 * len)));
  const along = cos * l1, out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const knee = V().copy(a).addScaledVector(dir, along).addScaledVector(bend, out);
  const end = V().copy(a).addScaledVector(dir, len);
  bone(m1_, a, knee, bend);
  bone(m2_, knee, end, bend);
}

function bone(mesh, from, to, front) {
  const y = V().subVectors(from, to).normalize();
  const z = front.clone().addScaledVector(y, -front.dot(y)).normalize();
  const x = V().crossVectors(y, z);
  mesh.matrix.makeBasis(x, y, z).setPosition(from);
  mesh.matrixWorldNeedsUpdate = true;
}
