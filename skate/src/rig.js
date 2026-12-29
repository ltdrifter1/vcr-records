/* The rider and the board. About 700 polygons, two-bone IK, no clips: every trick is a target pose the
   body chases, so anything can be interrupted by anything.
   Board space: +Z nose, +Y up, +X heel side. Body space: +Z chest, +X left hand. Regular stance. */

import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, Quaternion, Vector3 } from "../vendor/three.min.js";
import { material } from "./ps1.js";
import { GROUND, AIR, GRIND, BAIL } from "./skater.js";
import { SEA_POSES, buildSuit, buildSurfboard, floatBoard, seaPose, suitMaterial } from "./surfrig.js";

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const PI = Math.PI;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

/* ---------------- mesh building ---------------- */

/* Atlas cells in a 128px sheet: x, y, w, h from the top left. Painted in wardrobe.js. */
export const CELL = {
  face: [0, 0, 64, 32], tee: [64, 0, 64, 40], legs: [0, 32, 32, 32], sleeve: [32, 32, 16, 16], skin: [48, 32, 16, 16],
  shoe: [32, 48, 32, 16], hat: [0, 64, 64, 24], grip: [96, 48, 32, 80], ply: [64, 48, 16, 16], steel: [80, 48, 16, 16], wheel: [64, 64, 16, 16], hem: [64, 88, 32, 16],
  shin: [0, 88, 32, 40], thigh: [32, 88, 32, 40], sole: [64, 104, 16, 8], phones: [80, 104, 16, 8], cuff: [80, 64, 16, 24], trim: [64, 112, 32, 16],
};
export const cellUv = (c, u, v) => [(c[0] + 0.02 * c[2] + u * c[2] * 0.96) / 128, 1 - (c[1] + 0.02 * c[3] + (1 - v) * c[3] * 0.96) / 128];

export class Part {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }

  /* Rings from bottom to top: { y, x, z (radii), ox, oz (offset) }. Front of the texture sits at u = 0.25. */
  lathe(sides, rings, cell, o = {}) {
    const b = this.p.length / 3, R = rings.length;
    rings.forEach((r, j) => {
      const up = rings[Math.min(R - 1, j + 1)], dn = rings[Math.max(0, j - 1)];
      const slope = (dn.x + dn.z - up.x - up.z) / 2 / Math.max(0.01, up.y - dn.y);
      for (let i = 0; i <= sides; i++) {
        const a = PI - (i / sides) * 2 * PI + (o.twist || 0), q = i % 2 ? r.sq || 1 : 1; // sq pushes the corners out: boxy
        this.p.push(Math.cos(a) * r.x * q + (r.ox || 0), r.y, Math.sin(a) * r.z * q + (r.oz || 0));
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

/* Everything is cut two sizes too big: a boxy tee with a loose hem of its own, wide legs that stack on the shoe. */
function buildBody(mat) {
  const o = {};
  const mk = (n, fn) => { const p = new Part(); fn(p); o[n] = p.mesh(mat); };
  mk("pelvis", (p) => p.lathe(8, [{ y: -0.19, x: 0.15, z: 0.135 }, { y: -0.08, x: 0.19, z: 0.158 }, { y: 0.1, x: 0.17, z: 0.13 }], CELL.legs));
  mk("torso", (p) => p.lathe(8, [{ y: -0.08, x: 0.212, z: 0.155 }, { y: 0.12, x: 0.215, z: 0.15 }, { y: 0.32, x: 0.24, z: 0.152 }, { y: 0.44, x: 0.215, z: 0.122 }, { y: 0.52, x: 0.085, z: 0.075 }], CELL.tee));
  mk("skirt", (p) => p.lathe(8, [{ y: -0.265, x: 0.274, z: 0.222, oz: 0.052, sq: 1.2 }, { y: -0.12, x: 0.25, z: 0.196, oz: 0.03, sq: 1.15 }, { y: 0.04, x: 0.216, z: 0.158, sq: 1.03 }], CELL.hem));
  mk("head", (p) => {
    p.lathe(8, [{ y: -0.06, x: 0.055, z: 0.055 }, { y: 0.02, x: 0.075, z: 0.085, oz: 0.02 }, { y: 0.09, x: 0.108, z: 0.12, oz: 0.012 }, { y: 0.2, x: 0.112, z: 0.125 }, { y: 0.27, x: 0.1, z: 0.11 }], CELL.face, { cap: CELL.skin });
    p.box(-0.018, 0.095, 0.118, 0.018, 0.14, 0.146, CELL.skin, { taper: 0.03 });
  });
  /* Headgear. Beanies sit high, over the ears; the cap has a brim for each way round. */
  mk("beanie", (p) => p.lathe(8, [{ y: 0.168, x: 0.126, z: 0.138 }, { y: 0.222, x: 0.13, z: 0.142 }, { y: 0.226, x: 0.119, z: 0.13 }, { y: 0.29, x: 0.1, z: 0.11 }, { y: 0.325, x: 0.045, z: 0.05 }], CELL.hat));
  mk("cap", (p) => p.lathe(8, [{ y: 0.175, x: 0.124, z: 0.136 }, { y: 0.24, x: 0.122, z: 0.134 }, { y: 0.295, x: 0.092, z: 0.102 }, { y: 0.315, x: 0.03, z: 0.03 }], CELL.hat));
  mk("brim", (p) => p.box(-0.09, 0.19, 0.1, 0.09, 0.21, 0.26, CELL.trim));
  mk("brimBack", (p) => p.box(-0.09, 0.165, -0.25, 0.09, 0.185, -0.1, CELL.trim));
  mk("bucket", (p) => p.lathe(8, [{ y: 0.135, x: 0.192, z: 0.204 }, { y: 0.2, x: 0.13, z: 0.142 }, { y: 0.292, x: 0.108, z: 0.118 }, { y: 0.3, x: 0.05, z: 0.05 }], CELL.hat));
  mk("hood", (p) => p.lathe(8, [{ y: 0.4, x: 0.13, z: 0.09, oz: -0.05 }, { y: 0.47, x: 0.17, z: 0.14, oz: -0.05 }, { y: 0.56, x: 0.135, z: 0.115, oz: -0.06 }, { y: 0.52, x: 0.08, z: 0.07, oz: -0.03 }], CELL.trim));
  mk("phones", (p) => {
    for (const s of [-1, 1]) p.box(s * 0.105 - 0.028, 0.45, 0.0, s * 0.105 + 0.028, 0.545, 0.1, CELL.phones);
    p.box(-0.115, 0.505, -0.125, 0.115, 0.53, -0.095, CELL.phones);
    for (const s of [-1, 1]) p.box(s * 0.112 - 0.012, 0.5, -0.11, s * 0.112 + 0.012, 0.53, 0.02, CELL.phones);
  });
  mk("chain", (p) => { const pts = [[0.17, -0.02, 0.1], [0.215, -0.13, 0.05], [0.222, -0.165, -0.03], [0.205, -0.11, -0.1], [0.16, 0.0, -0.13]]; for (const [x, y, z] of pts) p.box(x - 0.012, y - 0.034, z - 0.03, x + 0.012, y + 0.012, z + 0.03, CELL.steel); });
  for (const s of ["L", "R"]) {
    mk("thigh" + s, (p) => p.lathe(6, [{ y: -THIGH - 0.03, x: 0.114, z: 0.124 }, { y: -THIGH * 0.5, x: 0.132, z: 0.14 }, { y: -0.06, x: 0.126, z: 0.13 }, { y: 0.05, x: 0.1, z: 0.1 }], CELL.thigh));
    mk("shin" + s, (p) => p.lathe(6, [{ y: -SHIN - 0.052, x: 0.118, z: 0.142, oz: 0.004 }, { y: -SHIN - 0.005, x: 0.138, z: 0.164, oz: 0.008 }, { y: -SHIN + 0.045, x: 0.118, z: 0.14 }, { y: -SHIN + 0.095, x: 0.134, z: 0.15 }, { y: -SHIN * 0.45, x: 0.12, z: 0.13 }, { y: 0.045, x: 0.112, z: 0.122 }], CELL.shin));
    mk("foot" + s, (p) => {
      p.box(-0.068, -0.097, -0.125, 0.068, -0.055, 0.205, CELL.sole);
      p.box(-0.062, -0.055, -0.115, 0.062, 0.02, 0.192, CELL.shoe, { taper: 0.05 });
      p.box(-0.038, 0.0, 0.03, 0.038, 0.07, 0.09, CELL.shoe, { taper: 0.01 });
    });
    mk("uarm" + s, (p) => p.lathe(6, [{ y: -UARM + 0.02, x: 0.09, z: 0.098 }, { y: -0.12, x: 0.088, z: 0.096 }, { y: 0.02, x: 0.078, z: 0.086 }, { y: 0.06, x: 0.05, z: 0.06 }], CELL.sleeve));
    mk("farm" + s, (p) => p.lathe(6, [{ y: -FARM, x: 0.034, z: 0.036 }, { y: -FARM * 0.4, x: 0.044, z: 0.046 }, { y: 0.06, x: 0.046, z: 0.046 }], CELL.skin));
    mk("long" + s, (p) => p.lathe(6, [{ y: -FARM - 0.005, x: 0.046, z: 0.05 }, { y: -FARM + 0.035, x: 0.07, z: 0.074 }, { y: -FARM * 0.45, x: 0.062, z: 0.066 }, { y: 0.06, x: 0.074, z: 0.076 }], CELL.cuff));
    mk("hand" + s, (p) => p.box(-0.032, -0.12, -0.045, 0.032, 0.01, 0.045, CELL.skin));
  }
  return o;
}

/* ---------------- poses ----------------
   pel: pelvis over the board. py/pp/pr: pelvis yaw (toward the nose), pitch (over the toes), roll (+ leans to the tail).
   ty/tp/tr: torso on pelvis (tr + drops the back shoulder). hy/hp: head. ff/fb: front/back ankle. fa/ba: 1 = foot rides the board.
   kf/kb: how far each knee points to the nose. tf/tb: toes. hl/hr: hand targets in torso space. gl/gr: 1 = hand holds board
   point gp. b*: board offset and rotation (bp - is nose up).
   House style: hips open, back shoulder low, back knee tucked in, hands low and never level with each other. */

const BASE = {
  px: 0.02, py_: 1.01, pz: -0.05, py: 0.34, pp: 0.06, pr: 0.05, ty: 0.42, tp: 0.17, tr: 0.1, hy: 0.76, hp: -0.06,
  ffx: 0, ffy: 0, ffz: 0.25, fbx: 0, fby: 0, fbz: -0.33, fa: 1, ba: 1, kf: 0.45, kb: 0.3, tf: 0.75, tb: -0.08,
  hlx: 0.3, hly: -0.38, hlz: 0.22, hrx: -0.31, hry: -0.44, hrz: -0.06, gl: 0, gr: 0, gpx: 0, gpy: 0.14, gpz: 0,
  bx: 0, by: 0, bz: 0, bp: 0, bw: 0, br: 0,
};
const LOOSE = { hlx: 0.55, hly: -0.24, hlz: 0.2, hrx: -0.63, hry: -0.08, hrz: -0.16 }; // arms long and low, back one higher
const P = {
  ride: {},
  swag: { py_: 1.09, pz: -0.09, pp: -0.02, pr: 0.09, tp: 0.08, tr: 0.15, ty: 0.5, hp: -0.12, hlx: 0.29, hly: -0.44, hlz: 0.08, hrx: -0.31, hry: -0.46, hrz: -0.1, kf: 0.25 },
  crouch: { py_: 0.7, py: 0.14, pp: 0.4, tp: 0.42, hp: -0.42, px: 0.1, pz: -0.08, hlx: 0.34, hly: -0.26, hlz: 0.3, hrx: -0.46, hry: -0.26, hrz: -0.26, kf: 0.5, kb: -0.12 },
  tuckdown: { py_: 0.76, pp: 0.28, tp: 0.35, hp: -0.36, px: 0.06, kb: 0.15, hlx: 0.42, hly: -0.22 },
  slashToe: { py_: 0.6, px: 0.16, pp: 0.62, tp: 0.5, hp: -0.6, ty: 0.1, tr: -0.1, gl: 0, gr: 1, gpx: -0.62, gpy: 0.06, gpz: -0.12, hlx: 0.46, hly: 0.16, hlz: -0.2, kb: 0.6 },
  slashHeel: { py_: 0.56, px: 0.26, pp: -0.18, tp: 0.12, ty: 0.75, tr: 0.32, hp: -0.1, gr: 1, gpx: 0.72, gpy: 0.05, gpz: -0.34, hlx: 0.44, hly: 0.12, hlz: 0.16, kf: 0.2, kb: 0.5 },

  /* On the back of a truck: low, weight back, front hand on the bumper, back hand trailing. */
  skitch: { py_: 0.68, pz: -0.2, py: 0.24, pp: 0.3, pr: 0.2, ty: 0.62, tp: 0.4, tr: -0.12, hy: 0.7, hp: -0.4, px: 0.08, gl: 1, gpx: -0.04, gpy: 0.62, gpz: 0.6, hrx: -0.56, hry: -0.02, hrz: -0.26, kf: 0.35, kb: 0.25 },

  pop: { by: 0.13, bp: -0.68, py_: 1.13, pz: 0.02, pp: 0.12, pr: -0.02, tp: 0.12, hp: -0.02, hlx: 0.52, hly: 0.0, hlz: 0.24, hrx: -0.6, hry: 0.06, hrz: -0.02, kf: 0.2, kb: 0.1 },
  ollie: { by: 0.22, bp: 0.05, py_: 0.95, pp: 0.3, tp: 0.3, hp: -0.2, ...LOOSE, kf: 0.65, kb: 0.15 },
  fall: { by: 0.05, bp: 0.06, py_: 1.0, pp: 0.14, tp: 0.2, hp: 0.0, ...LOOSE, hly: -0.16, hry: -0.02, kf: 0.5, kb: 0.25 },
  air: { by: 0.06, py_: 0.86, pp: 0.24, tp: 0.24, hp: -0.1, ...LOOSE, kb: 0.15 },
  flip: { py_: 1.18, pp: 0.22, tp: 0.26, hp: 0.12, ...LOOSE, hly: -0.16, hry: -0.02, fa: 0, ba: 0, ffy: 0.44, fby: 0.38, ffz: 0.28, fbz: -0.24, ffx: -0.03, fbx: 0.02, kf: 0.65, kb: 0.5 },
  land: { py_: 0.66, py: 0.14, pp: 0.4, tp: 0.4, hp: -0.4, px: 0.08, hlx: 0.42, hly: -0.3, hlz: 0.24, hrx: -0.42, hry: -0.28, hrz: 0.02, kb: -0.2 },
  manual: { bp: -0.3, by: 0.075, pz: -0.24, py_: 0.96, pr: 0.14, pp: 0.02, tp: 0.14, tr: -0.02, hlx: 0.52, hly: -0.26, hlz: 0.22, hrx: -0.62, hry: 0.0, hrz: -0.14, kf: 0.0, kb: 0.5 },
  nosemanual: { bp: 0.3, by: 0.075, pz: 0.17, py_: 0.95, pr: -0.1, tp: 0.2, tr: 0.02, ...LOOSE, hry: 0.04, kf: 0.6, kb: 0.1 },

  indy: { py_: 0.82, pp: 0.46, tp: 0.5, hp: -0.35, gr: 1, gpx: -0.12, gpz: -0.06, by: 0.26, br: -0.15, hlx: 0.6, hly: 0.02, hlz: -0.08 },
  melon: { py_: 0.84, pp: 0.1, tp: 0.36, tr: -0.32, gl: 1, gpx: 0.12, gpz: 0.05, by: 0.3, hrx: -0.6, hry: 0.02, br: 0.25, hp: -0.1 },
  stalefish: { py_: 0.82, pp: 0.05, tp: 0.35, tr: 0.32, gr: 1, gpx: 0.12, gpz: -0.08, by: 0.3, hly: 0.04, hlx: 0.6, br: 0.24, py: 0.4 },
  nosegrab: { py_: 0.86, pp: 0.38, tp: 0.5, tr: -0.3, gl: 1, gpx: 0, gpz: 0.44, gpy: 0.2, by: 0.28, bp: -0.5, hrx: -0.6, hry: 0.04, hp: -0.3 },
  tailgrab: { py_: 0.86, pp: 0.38, tp: 0.5, tr: 0.3, gr: 1, gpx: 0, gpz: -0.44, gpy: 0.2, by: 0.28, bp: 0.5, hly: 0.04, hlx: 0.6, hp: -0.3 },
  method: { py_: 0.95, pp: -0.3, tp: -0.15, tr: -0.45, gl: 1, gpx: 0.12, gpz: 0.08, by: 0.36, bx: 0.3, br: 0.85, bw: 0.2, hrx: -0.52, hry: 0.24, hrz: 0.05, hp: 0.05, hy: 1.0 },
  airwalk: { py_: 1.02, pp: 0.2, tp: 0.32, tr: -0.35, gl: 1, gpx: -0.02, gpz: 0.42, gpy: 0.2, by: 0.36, bp: -0.75, bx: 0.02, fa: 0, ba: 0, ffx: -0.42, ffy: 0.1, ffz: 0.18, fbx: 0.42, fby: 0.14, fbz: -0.3, hrx: -0.48, hry: 0.2 },
  benihana: { py_: 0.94, pp: 0.25, tp: 0.34, tr: 0.35, gr: 1, gpx: 0.02, gpz: -0.42, gpy: 0.2, by: 0.38, bp: 0.35, ba: 0, fbx: -0.1, fby: -0.02, fbz: -0.42, hly: 0.18, hlx: 0.48 },
  roastbeef: { py_: 0.76, pp: 0.5, tp: 0.55, gr: 1, gpx: 0.1, gpz: 0.0, by: 0.26, hly: 0.06, hlx: 0.6, br: 0.15, py: 0.0 },

  fifty: { py_: 0.92, pp: 0.18, tp: 0.22, pr: 0.08, ...LOOSE, hly: -0.28, hry: -0.16, kb: 0.4 },
  nosegrind: { bp: 0.38, by: 0.02, bz: -0.2, pz: 0.1, py_: 0.93, pp: 0.16, pr: -0.1, ...LOOSE, hry: 0.08, kf: 0.5, kb: 0.0 },
  fiveo: { bp: -0.4, by: 0.02, bz: 0.2, pz: -0.12, py_: 0.92, pp: 0.1, pr: 0.18, ...LOOSE, hly: -0.12, hry: -0.1, kf: 0.1, kb: 0.55 },
  smith: { bp: 0.32, by: -0.03, bz: 0.2, bw: 0.24, br: 0.24, py_: 0.9, pz: -0.1, pp: 0.18, pr: 0.16, tr: 0.16, ...LOOSE, hly: -0.3, hry: 0.02, kf: -0.05, kb: 0.6 },
  feeble: { bp: 0.26, by: -0.03, bz: 0.2, bw: -0.3, br: -0.22, py_: 0.88, pz: -0.08, pp: 0.12, pr: 0.14, ...LOOSE, hry: 0.0, kf: 0.0, kb: 0.6 },
  crooked: { bp: 0.36, by: 0.0, bz: -0.18, bw: 0.46, br: 0.12, pz: 0.1, py_: 0.9, pp: 0.22, pr: -0.08, tr: -0.1, ...LOOSE, hly: -0.28, hry: 0.1, kb: 0.05 },
  boardslide: { by: -0.06, py_: 0.86, pp: 0.12, tp: 0.26, ty: -0.42, hy: 0.0, tr: 0.0, hlx: 0.6, hly: -0.12, hlz: 0.06, hrx: -0.5, hry: -0.28, hrz: 0.14, kf: 0.35, kb: -0.1, tf: 0.3 },
  noseslide: { by: -0.05, bz: -0.36, bp: 0.14, pz: -0.18, py_: 0.86, pp: 0.12, tp: 0.26, ty: -0.42, hy: 0.0, hlx: 0.5, hly: -0.26, hlz: 0.14, hrx: -0.62, hry: 0.0, hrz: 0.0, kf: 0.0, kb: 0.3, tf: 0.3 },
  tailslide: { by: -0.05, bz: 0.36, bp: -0.14, pz: 0.16, py_: 0.86, pp: 0.1, tp: 0.24, ty: -0.42, hy: 0.0, hlx: 0.62, hly: 0.0, hlz: 0.04, hrx: -0.5, hry: -0.26, hrz: 0.1, kf: 0.2, kb: 0.4, tf: 0.3 },
  groove: { py_: 0.5, pp: 0.6, tp: 0.5, hp: -0.4, gr: 1, gpx: -0.12, gpz: 0.05, hly: 0.52, hlx: 0.24, hlz: 0 },
  record: { py_: 1.1, pp: 0.1, tp: 0.1, hp: 0.3, hly: 0.3, hry: 0.5, hlx: 0.46, hrx: -0.3, hlz: 0.05, hrz: 0.05, fa: 0, ba: 0, ffy: 0.38, fby: 0.32, ffz: 0.12, fbz: -0.1 },
  tuck: { py_: 0.56, pp: 0.7, tp: 0.8, hp: 0.3, gr: 1, gl: 0, gpx: -0.12, gpz: 0, hly: -0.2, hlx: 0.14, hlz: 0.36, by: 0.1 },
  bail: { py_: 0.9, pp: 0, tp: 0.1, ty: 0, py: 0.6, hy: 0, fa: 0, ba: 0, ffx: -0.18, ffy: 0.14, ffz: 0.2, fbx: 0.1, fby: 0.22, fbz: -0.22, hly: 0.5, hry: 0.42, hlx: 0.42, hrx: -0.44, hlz: 0.2, hrz: 0.16 },
};
/* Where each grab goes if you keep hold of it: boned, poked, arched. */
const TWEAK = {
  indy: { bp: 0.62, bz: 0.08, by: 0.34, br: -0.3, bw: -0.2, py_: 0.98, pz: -0.16, pr: 0.24, hlx: 0.36, hly: 0.42, hlz: -0.3, kf: 0.0, kb: 0.7 },
  melon: { br: 0.75, bx: 0.3, bw: 0.3, by: 0.42, pp: -0.2, tp: 0.12, py_: 1.0, hrx: -0.4, hry: 0.48, hrz: 0.0, kf: 0.7, kb: 0.6, hy: 0.95 },
  stalefish: { br: 0.6, bw: -0.5, bx: 0.16, by: 0.38, bp: 0.2, py_: 0.96, pr: 0.2, hlx: 0.38, hly: 0.46, hlz: -0.05, kf: 0.0, kb: 0.8 },
  nosegrab: { bp: -1.05, by: 0.42, bz: -0.1, py_: 1.06, pr: -0.15, tp: 0.6, hrx: -0.36, hry: 0.5, hrz: -0.15, kf: 0.8, kb: -0.1 },
  tailgrab: { bp: 1.0, by: 0.44, bz: 0.12, py_: 1.06, pr: 0.25, hlx: 0.36, hly: 0.5, hlz: 0.1, kf: 0.0, kb: 0.8 },
  method: { br: 1.45, by: 0.56, bx: 0.52, bw: 0.42, pp: -0.42, tp: -0.3, hrx: -0.3, hry: 0.55, hrz: 0.1, hy: 1.2, py_: 1.0, kf: 0.6, kb: 0.6 },
  airwalk: { bp: -1.05, by: 0.46, ffz: 0.3, ffx: -0.36, fbx: 0.3, fbz: -0.46, hrx: -0.38, hry: 0.5 },
  benihana: { bp: 0.7, by: 0.5, fbx: -0.22, fby: -0.24, fbz: -0.62, py_: 1.0, pr: 0.2, hlx: 0.36, hly: 0.52, hlz: 0.0, kb: -0.3 },
  roastbeef: { br: 0.5, bp: 0.45, bw: 0.3, by: 0.34, py_: 0.92, pr: 0.2, hlx: 0.38, hly: 0.44, hlz: -0.2, kf: 0.1, kb: 0.7 },
};
Object.assign(P, SEA_POSES);
const KEYS = Object.keys(BASE);
for (const k in P) P[k] = { ...BASE, ...P[k] };
/* These swing past their mark and settle; everything else goes straight there. */
const SWING = new Set(["hlx", "hly", "hlz", "hrx", "hry", "hrz", "ty", "tp", "tr", "hy", "hp", "pr"]);
const BOARD = new Set(["bx", "by", "bz", "bp", "bw", "br"]);
const FEET = new Set(["fa", "ba"]);
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cap1 = (x) => Math.max(-1, Math.min(1, x));

const m0 = new Matrix4(), m1 = new Matrix4();
const q0 = new Quaternion(), q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion(), qa = new Quaternion();
const HEAD = ["head", "beanie", "cap", "brim", "brimBack", "bucket"];
const v0 = V(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V();

export class Rig {
  constructor(atlas, deckTex) {
    this.root = new Group(); // world transform of the board frame
    this.root.matrixAutoUpdate = false;
    this.bodyRoot = new Group();
    this.bodyRoot.matrixAutoUpdate = false;
    this.mat = material(atlas, { lit: true, warp: 0.15 });
    this.parts = buildBody(this.mat);
    this.dry = new Group();
    for (const k in this.parts) this.dry.add(this.parts[k]);
    this.bodyRoot.add(this.dry);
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
    this.vel = {};
    for (const k of SWING) this.vel[k] = 0;
    this.flap = 0; // loose cloth: 1 = the tee is right up
    this.flapV = 0;
    this.sway = V();
    this.carve = 0;
    this.fix = 0;
    this.beat = 0;
    this.nod = 0;
  }

  /* Into a wetsuit, onto a surfboard, or back out of either: nobody has to change to skate up the beach. tex: the suit, painted. */
  change(suit, wet, tex) {
    if (suit && !this.suit) {
      this.matW = suitMaterial(tex);
      this.suit = buildSuit(this.matW);
      this.wetRoot = new Group();
      for (const k in this.suit) this.wetRoot.add(this.suit[k]);
      this.bodyRoot.add(this.wetRoot);
      this.surfboard = buildSurfboard(this.matW, this.board.userData.deck);
      this.root.add(this.surfboard);
    }
    if (suit) this.matW.uniforms.map.value = tex;
    if (this.inSuit === suit && this.inSea === wet) return;
    this.inSuit = suit; this.inSea = wet;
    this.dry.visible = !suit; this.board.visible = !wet;
    if (this.suit) { this.wetRoot.visible = suit; this.surfboard.visible = wet; }
  }

  addTo(scene) { scene.add(this.root, this.bodyRoot); return this; }

  /* Which pieces of the wardrobe this kit wears. */
  fit(kit) {
    const p = this.parts, has = (k) => (kit.with || "").includes(k);
    for (const k of ["beanie", "cap", "bucket"]) p[k].visible = kit.hat === k;
    p.brim.visible = kit.hat === "cap" && !has("back");
    p.brimBack.visible = kit.hat === "cap" && has("back");
    if (kit.hat === "cap") p.cap.visible = true;
    for (const k of ["hood", "phones", "chain"]) p[k].visible = has(k);
    for (const s of ["L", "R"]) { p["long" + s].visible = has("sleeves"); p["farm" + s].visible = !has("sleeves"); }
  }

  onLand(impact) {
    this.landT = 0;
    this.landK = Math.min(1, 0.35 + impact / 14);
    this.vel.hly -= 3.4 * this.landK; this.vel.hry -= 4.2 * this.landK; this.vel.hp += 2.2 * this.landK;
    this.flapV -= 5 * this.landK;
  }

  /* A good one went in the bank: ride away tall, and see to the hat. */
  onBank(big) { this.fix = big ? 1.15 : 0; }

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
    this.dt = dt;
    this.time += dt;
    this.landT += dt;
    this.fix = Math.max(0, this.fix - dt);
    const c = this.cur, st = sk.state;
    let pose = P.ride, rate = 15, tweak = null, tk = 0;
    const fk = sk.fakie ? -1 : 1;
    const cruising = st === GROUND && !sk.wet && !sk.manual && !sk.charging && !sk.pushing && !sk.tow && this.landT > 0.2;

    /* Lean on a turn at speed and he gets right down into it. */
    const hard = cruising && sk.n.y > 0.9 && sk.speed > 8 && Math.abs(sk.turn) > 0.85;
    this.carve = hard ? this.carve + dt : 0;

    if (st === GROUND) {
      if (sk.tow) { pose = P.skitch; rate = 11; }
      else if (sk.manual) pose = sk.manual.nose === (fk > 0) ? P.nosemanual : P.manual;
      else if (sk.charging) pose = P.crouch;
      else if (this.landT < 0.2) { pose = P.land; rate = 24; }
      else if (sk.n.y < 0.75) pose = P.tuckdown;
      else if (this.carve > 0.42) { pose = sk.turn * fk > 0 ? P.slashToe : P.slashHeel; rate = 9; }
      else if (this.landT < 1.3 || this.fix > 0) { pose = P.swag; rate = 9; }
    } else if (st === AIR) {
      pose = P.air;
      if (sk.flip && !(sk.popped && sk.airT < 0.05)) { pose = sk.flip.def.pose ? P[sk.flip.def.pose] : P.flip; rate = 26; }
      else if (sk.grab && sk.grab.out <= 0) { pose = P[sk.grab.def.pose]; rate = 17; tweak = TWEAK[sk.grab.def.pose]; tk = ss(0.14, 0.5, sk.grab.t); }
      else if (sk.popped && !sk.vert) {
        if (sk.airT < 0.1) { pose = P.pop; rate = 34; }
        else { pose = sk.v.y > -2.4 ? P.ollie : P.fall; rate = 17; }
      }
    } else if (st === GRIND) pose = P[sk.grind.def.pose];
    else pose = P.bail;
    const sea = sk.wet ? seaPose(this, sk, P) : null;
    if (sea) { pose = typeof sea[0] === "string" ? P[sea[0]] : sea[0]; rate = sea[1]; }

    const t = { ...pose };
    if (tk) for (const k in tweak) t[k] += (tweak[k] - t[k]) * tk;

    if (sk.flip && pose === P.flip) this.kick(t, sk.flip);
    if (pose === P.airwalk) { const w = Math.sin(sk.grab.t * 13) * tk; t.ffx += 0.2 * w; t.ffz += 0.14 * w; t.fbx -= 0.2 * w; t.fbz += 0.14 * w; }

    /* Pushing: rear foot reaches past the front one, sweeps the ground on the toe side and swings through behind. */
    if (st === GROUND && sk.pushing && !sk.manual && sk.speed < 11.5 && this.landT > 0.25) {
      const ph = (sk.pushT % 0.8) / 0.8;
      const front = fk < 0;
      if (ph < 0.72) {
        const k = ph / 0.72, z = fk * (0.3 - k * 1.06), y = -0.13 + Math.max(0, k - 0.62) ** 1.4 * 1.5 + Math.max(0, 0.12 - k) * 1.4, x = -0.24 - Math.sin(k * PI) * 0.04;
        if (front) { t.fa = 0; t.ffx = x; t.ffy = y; t.ffz = z; t.kf = 0.5; } else { t.ba = 0; t.fbx = x; t.fby = y; t.fbz = z; t.kb = 0.6; }
        const w = Math.sin(k * PI);
        t.py += 0.55 * fk; t.py_ -= 0.05 + 0.09 * w; t.pz += (0.12 + 0.05 * k) * fk; t.pr -= 0.12 * fk; t.tp += 0.26; t.hp -= 0.2; t.ty -= 0.2 * fk;
        t.hlz -= 0.3 * (k - 0.4); t.hly += 0.12 * w; t.hrz += 0.5 * (k - 0.35); t.hry += 0.18 * w; t.hrx -= 0.06;
      }
      rate = 13;
    }

    /* Rolling along: breathing, and a nod to whatever is playing. */
    this.nod += (this.beat - this.nod) * (1 - Math.exp(-dt * 14));
    if (cruising) {
      const b = Math.sin(this.time * 1.9);
      t.py_ += b * 0.008; t.tr += Math.sin(this.time * 1.1) * 0.025; t.hly += b * 0.012; t.hry -= b * 0.012; t.hp += this.nod * 0.2;
      const a = sk.turn * fk; // + leans to the toes
      if (this.carve <= 0.42) { t.py_ -= Math.abs(a) * 0.11; t.pp += a * -0.16; t.tr += a * 0.16; t.hly += Math.max(0, a) * 0.2 + Math.max(0, -a) * 0.1; t.hry += Math.abs(a) * 0.24; t.hrx -= Math.abs(a) * 0.1; t.kb += Math.abs(a) * 0.15; }
    }
    if (sk.tow && st === GROUND) { const b = Math.sin(this.time * 17) * 0.012; t.py_ += b - (sk.charging ? 0.14 : 0); t.tr -= sk.turn * 0.18; t.px += sk.turn * -0.06; t.hry += Math.abs(sk.turn) * 0.2 + b * 2; t.hrz -= sk.turn * 0.12; }
    if (sk.wet && sk.wet.mode === "ride") { t.py_ -= sk.charging ? 0.2 : 0; t.pp += Math.sin(this.time * 9) * 0.02; t.hry += Math.sin(this.time * 7) * 0.03; }
    if (st === GROUND && sk.charging && !sk.wet) t.ty += sk.turn * 0.45; // wind up against the spin

    /* Look where you are going, whichever way that is. The lead hand is always the one in front. */
    if (fk < 0) {
      t.hy = -t.hy; t.ty = -t.ty * 0.85; t.py = -t.py * 0.8; t.pr = -t.pr; t.tr = -t.tr; t.pz = -t.pz;
      if (!t.gl && !t.gr) { const { hlx, hly, hlz } = t; t.hlx = -t.hrx; t.hly = t.hry; t.hlz = t.hrz; t.hrx = -hlx; t.hry = hly; t.hrz = hlz; }
      const { kf, tf } = t; t.kf = -t.kb; t.kb = -kf; t.tf = -t.tb; t.tb = -tf;
      if (t.fa && t.ba && !t.bz) { t.ffz = 0.33; t.fbz = -0.25; }
    }
    if (st === AIR && !sk.flip) {
      const s = cap1(sk.spinV / 8), m = Math.abs(s);
      t.ty += s * 0.62; t.hy += s * 0.35; t.pr += s * 0.06;
      if (!t.gl) { t.hlx -= m * 0.16; t.hlz += m * 0.16; } if (!t.gr) { t.hrx += m * 0.14; t.hrz += m * 0.14; }
    }
    /* Falling lifts the arms, going up leaves them behind. */
    if (st === AIR) { const w = Math.max(-0.09, Math.min(0.2, -sk.v.y * 0.022)); t.hly += w; t.hry += w; }
    const meter = sk.manual || (sk.grind && sk.grind.m);
    if (meter) {
      if (sk.manual) { t.pz += meter.bal * 0.13; t.pr += meter.bal * -0.12; t.bp += meter.bal * 0.14; }
      else { t.pp += meter.bal * 0.35 * fk; t.px += meter.bal * -0.09 * fk; t.tr += meter.bal * 0.25; }
      const f = Math.abs(meter.bal), g = f * f;
      t.hly += Math.sin(this.time * 21) * 0.16 * f + 0.2 * g; t.hry += Math.cos(this.time * 19) * 0.16 * f + 0.2 * g;
    }
    if (st === BAIL) { const w = Math.max(0, 1 - sk.bailT * 1.1); t.hly += Math.sin(this.time * 23) * 0.3 * w; t.hry += Math.cos(this.time * 27) * 0.3 * w; t.ffz += Math.sin(this.time * 19) * 0.2 * w; t.fbz += Math.cos(this.time * 21) * 0.2 * w; }
    if (this.landT < 0.2 && st === GROUND && !sk.wet) t.py_ = 0.9 - 0.3 * (this.landK || 0.5);
    if (this.fix > 0.2 && this.fix < 0.95 && cruising && this.carve <= 0.42) { const l = fk < 0; t[l ? "hlx" : "hrx"] = l ? 0.15 : -0.15; t[l ? "hly" : "hry"] = 0.34; t[l ? "hlz" : "hrz"] = 0.17; t.hp += 0.14; }

    /* Board and feet arrive on time; the rest of him gets there in his own. */
    const k = this.first ? 1 : 1 - Math.exp(-rate * dt);
    const feet = 1 - Math.exp(-(st === AIR ? 34 : 20) * dt);
    const deck = this.first ? 1 : st === AIR ? k : 1 - Math.exp(-Math.max(rate, 34) * dt);
    for (const key of KEYS) if (!SWING.has(key)) c[key] += (t[key] - c[key]) * (FEET.has(key) ? feet : BOARD.has(key) ? deck : k);
    if (this.first) for (const key of SWING) c[key] = t[key];
    else {
      const w = rate * 1.05, n = Math.min(12, Math.max(1, Math.ceil(dt * 120))), h = Math.min(dt, 0.1) / n;
      for (const key of SWING) {
        const z = key[0] === "h" && key.length === 3 ? 0.5 : 0.72;
        let x = c[key], u = this.vel[key];
        for (let q = 0; q < n; q++) { u += (w * w * (t[key] - x) - 2 * z * w * u) * h; x += u * h; }
        c[key] = x; this.vel[key] = u;
      }
    }
    this.first = false;

    /* Loose cloth */
    const lift = st === AIR ? Math.max(0, Math.min(1, -sk.v.y * 0.11)) : st === BAIL ? 0.6 : 0;
    const n = Math.min(12, Math.max(1, Math.ceil(dt * 120))), h = Math.min(dt, 0.1) / n;
    for (let q = 0; q < n; q++) { this.flapV += ((lift - this.flap) * 190 - this.flapV * 13) * h; this.flap += this.flapV * h; }
    const drag = 1 - Math.exp(-dt * 9);
    this.sway.x += (Math.min(0.3, (sk.speed || 0) * 0.018) - this.sway.x) * drag;
    this.sway.z += ((st === AIR ? cap1(sk.spinV / 8) * 0.25 : sk.turn * 0.16) - this.sway.z) * drag;

    this.frame(dt, sk, p, park);
    this.pose(sk);
  }

  /* A flip, foot by foot: the front one flicks off its own side, both get well out of the way, back foot catches first. */
  kick(t, fl) {
    const u = Math.min(1, fl.t / fl.def.time), [roll, pitch, yaw] = fl.def.turns;
    const flick = ss(0, 0.16, u) * (1 - ss(0.3, 0.55, u)), up = Math.sin(Math.min(1, u * 1.15) * PI);
    if (roll) { t.ffx += (roll > 0 ? 0.16 : -0.34) * flick; t.ffz += 0.24 * flick; t.ffy -= 0.1 * flick; t.kf -= 0.4 * flick; }
    if (yaw || pitch) { t.fbx += (yaw < 0 ? -0.24 : 0.24) * flick; t.fbz -= 0.12 * flick; t.fby -= 0.12 * flick; }
    if (!roll) { t.ffy += 0.06 * flick; t.ffz += 0.08 * flick; }
    t.py_ += 0.05 * up; t.ffy += 0.05 * up;
    t.ty -= 0.18 * flick; t.hry += 0.12 * flick; t.hly -= 0.06 * flick;
    if (u > 0.78) { t.ba = 1; t.py_ -= 0.05; }
    if (u > 0.89) { t.fa = 1; t.py_ -= 0.06; }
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

    const lean = st === GROUND ? sk.turn * (this.carve > 0.42 || (sk.wet && sk.wet.mode === "ride") ? 0.46 : 0.3) * Math.min(1, sk.speed / 8) * fk : 0;
    this.lean += (lean - this.lean) * (1 - Math.exp(-dt * 12));
    qa.setFromAxisAngle(Z, this.lean);
    q0.multiply(qa);

    /* Ground: soften facets. Air: stay locked to the spin the player is making. */
    this.q.slerp(q0, st === AIR ? 1 - Math.exp(-dt * 40) : 1 - Math.exp(-dt * 20));
    this.pos.copy(p);
    const base = v3.copy(this.pos);
    base.y += sk.smooth - (sk.wet ? 0.08 : 0); // a surfboard sits in the water, not on it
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
    if (st === BAIL && sk.wet) this.root.matrix.compose(floatBoard(this, sk, p, L.q, L.p), L.q, v4.set(1, 1, 1));
    else if (st === BAIL && L.on) {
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
      const lift = Math.sin(t * PI) * 0.12;
      q0.setFromAxisAngle(Y, e * 2 * PI * d.turns[2]);
      q2.setFromAxisAngle(X, -e * 2 * PI * d.turns[1]); q0.multiply(q2);
      q2.setFromAxisAngle(Z, -e * 2 * PI * d.turns[0]); q0.multiply(q2);
      m1.makeTranslation(0, 0.11 + lift, 0); m0.multiply(m1);
      m1.makeRotationFromQuaternion(q0); m0.multiply(m1);
      m1.makeTranslation(0, -0.11, 0); m0.multiply(m1);
    }
    B.matrix.copy(m0);
    B.matrixWorldNeedsUpdate = true;
    if (this.inSuit) { this.surfboard.matrix.copy(m0); this.surfboard.matrixWorldNeedsUpdate = true; }
    const boardM = m0;

    /* Pelvis, torso, head */
    const pel = v0.set(c.px, c.py_, c.pz);
    const Qp = q0.setFromAxisAngle(Y, -PI / 2 + c.py); q2.setFromAxisAngle(X, c.pp); Qp.multiply(q2); q2.setFromAxisAngle(Z, c.pr); Qp.multiply(q2);
    put(parts.pelvis, pel, Qp);
    const Qt = q1.copy(Qp); q2.setFromAxisAngle(Y, c.ty); Qt.multiply(q2); q2.setFromAxisAngle(X, c.tp); Qt.multiply(q2); q2.setFromAxisAngle(Z, c.tr); Qt.multiply(q2);
    const chest = V(0, 0.1, 0).applyQuaternion(Qp).add(pel);
    put(parts.torso, chest, Qt);
    /* The tee hangs between hips and shoulders, trails behind and lifts on the way down. */
    const Qs = q3.copy(Qp).slerp(Qt, 0.45); qa.setFromAxisAngle(Z, this.sway.x - this.sway.z * 0.3); Qs.multiply(qa); qa.setFromAxisAngle(X, this.sway.z); Qs.multiply(qa);
    const fl = Math.max(-0.35, Math.min(1.2, this.flap));
    const lap = ss(0, 0.42, 1.03 - c.py_ + c.by); // knees up: it rides up over them
    parts.skirt.matrix.compose(chest, Qs, v2.set(1 + fl * 0.16 + lap * 0.1, 1 - Math.max(fl, 0) * 0.3 * (1 - lap) - lap * 0.34, 1 + fl * 0.16 + lap * 0.22)); parts.skirt.matrixWorldNeedsUpdate = true;
    put(parts.hood, chest, Qt); put(parts.phones, chest, Qt); put(parts.chain, pel, Qp);
    const Qh = q2.setFromAxisAngle(Y, c.hy); Qh.premultiply(Qt); qa.setFromAxisAngle(X, c.hp - c.tp * 0.5); Qh.multiply(qa);
    const neck = V(0, 0.52, 0.01).applyQuaternion(Qt).add(chest);
    for (const k of HEAD) put(parts[k], neck, Qh);

    /* Legs */
    const chestDir = V(0, 0, 1).applyQuaternion(Qp), side = V(1, 0, 0).applyQuaternion(Qp);
    const foot = (s, x, y, z, a, toe, knee) => {
      const on = V(x, DY + TH + 0.095 + (this.inSea ? Math.max(0, z - 0.45) * 0.2 : Math.max(0, Math.abs(z) - 0.31) * 0.5), z).applyMatrix4(boardM);
      const free = V(x, DY + TH + 0.095 + y, z);
      const ank = free.lerp(on, a);
      const hip = V(s * 0.092, -0.05, 0).applyQuaternion(Qp).add(pel);
      const pole = chestDir.clone().addScaledVector(side, knee);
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
    foot(1, c.ffx, c.ffy, c.ffz, c.fa, c.tf, c.kf);
    foot(-1, c.fbx, c.fby, c.fbz, c.ba, c.tb, c.kb);

    /* Arms */
    const grab = V(c.gpx, c.gpy, c.gpz).applyMatrix4(boardM);
    for (const s of [1, -1]) {
      const n = s > 0 ? "L" : "R";
      const sh = V(s * 0.215, 0.41, 0).applyQuaternion(Qt).add(chest);
      const t = (s > 0 ? V(c.hlx, c.hly + 0.35, c.hlz) : V(c.hrx, c.hry + 0.35, c.hrz)).applyQuaternion(Qt).add(chest);
      t.lerp(grab, s > 0 ? c.gl : c.gr);
      const pole = V(s * 0.5, -0.6, -0.7).applyQuaternion(Qt);
      limb(parts["uarm" + n], parts["farm" + n], sh, t, UARM, FARM, pole);
      parts["long" + n].matrix.copy(parts["farm" + n].matrix);
      parts["long" + n].matrixWorldNeedsUpdate = true;
      parts["hand" + n].matrix.copy(parts["farm" + n].matrix);
      m1.makeTranslation(0, -FARM, 0);
      parts["hand" + n].matrix.multiply(m1);
    }
    if (this.inSuit) for (const k in this.suit) { this.suit[k].matrix.copy(parts[k].matrix); this.suit[k].matrixWorldNeedsUpdate = true; }
  }

  setLight(v) { for (const m of [this.mat, this.board.userData.mat, this.board.userData.deck, this.matW]) if (m) m.uniforms.uLight.value = v; }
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
