/* The rider and the board. About 700 polygons, two-bone IK, no clips: every trick is a target pose the
   body chases, so anything can be interrupted by anything.
   Board space: +Z nose, +Y up, +X heel side. Body space: +Z chest, +X left hand. Regular stance. */

import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, Quaternion, Vector3 } from "../vendor/three.min.js";
import { material } from "./ps1.js";
import { GROUND, AIR, GRIND, BAIL } from "./skater.js";
import { SEA_POSES, buildSuit, buildSurfboard, floatBoard, seaPose, suitMaterial } from "./surfrig.js";
import { FOOT_POSES, SUNK, buildSnowboard, strapped, walk } from "./footrig.js";
import { FOOT, SNOW } from "./ground.js";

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
   ty/tp/tr: torso on pelvis (tr + drops the back shoulder). hy/hp/hr: head. ff/fb: front/back ankle. fa/ba: 1 = foot rides the board.
   kf/kb: how far each knee points to the nose. tf/tb: toes. qf/qb: heel off the deck. hl, hr + xyz: hand targets in torso space.
   el/er: elbows, 0 tucked behind to 1 winged out. gl/gr: 1 = hand holds board point gp. b*: board offset and rotation (bp - is nose up).
   House style: low, hips open, shoulders ahead of the board, back shoulder low, back knee tucked in, hands loose and never level. */

const BASE = {
  px: 0.02, py_: 0.92, pz: -0.09, py: 0.42, pp: 0.1, pr: 0.12, ty: 0.46, tp: 0.26, tr: 0.08, hy: 0.6, hp: -0.12, hr: 0.05,
  ffx: 0, ffy: 0, ffz: 0.25, fbx: 0, fby: 0, fbz: -0.34, fa: 1, ba: 1, kf: 0.5, kb: 0.25, tf: 0.8, tb: -0.08, qf: 0, qb: 0,
  hlx: 0.36, hly: -0.42, hlz: 0.24, hrx: -0.36, hry: -0.46, hrz: -0.16, el: -0.2, er: -0.3, gl: 0, gr: 0, gpx: 0, gpy: 0.14, gpz: 0,
  bx: 0, by: 0, bz: 0, bp: 0, bw: 0, br: 0,
};
const LOOSE = { hlx: 0.48, hly: -0.22, hlz: 0.36, hrx: -0.56, hry: 0.28, hrz: -0.26, el: 0.2, er: 0.6 }; // front hand low and forward, back one floating behind
const P = {
  ride: {},
  /* Just put one down: stood up tall on the back foot, hands by the hips, nothing to prove. */
  swag: { py_: 1.08, pz: -0.12, pp: -0.05, pr: 0.15, tp: 0.02, tr: 0.13, ty: 0.55, hp: -0.16, hr: 0.12, hlx: 0.29, hly: -0.44, hlz: 0.12, hrx: -0.32, hry: -0.46, hrz: -0.1, el: -0.3, er: -0.3, kf: 0.35, kb: 0.05 },
  /* Stopped: back foot on the ground, all the weight on one hip. */
  stand: { px: -0.1, py_: 1.02, pz: 0.02, py: 0.5, pp: 0, pr: -0.12, ty: 0.25, tp: 0.05, tr: 0.2, hy: 0.35, hp: -0.02, hr: 0.1, ba: 0, fbx: -0.27, fby: -0.145, fbz: -0.12, tb: 0.35, kb: 0.1, hlx: 0.27, hly: -0.47, hlz: 0.08, hrx: -0.3, hry: -0.46, hrz: 0.04, el: -0.4, er: -0.4 },
  crouch: { px: 0.1, py_: 0.62, pz: -0.12, py: 0.24, pp: 0.52, pr: 0.05, ty: 0.12, tp: 0.45, tr: 0.2, hy: 0.7, hp: -0.42, hr: -0.05, kf: 0.6, kb: -0.05, qb: 0.25, hlx: 0.42, hly: -0.16, hlz: 0.34, hrx: -0.42, hry: -0.36, hrz: -0.18, el: 0.3, er: 0.5 },
  tuckdown: { py_: 0.72, pp: 0.32, tp: 0.36, hp: -0.36, px: 0.06, kb: 0.1, qb: 0.15, hlx: 0.46, hly: -0.2, hrx: -0.5, hry: -0.16, hrz: -0.22, er: 0.6 },
  /* Laid over: hand on the road, the other one thrown up behind for balance. */
  slashToe: { py_: 0.68, px: 0.02, pp: 0.5, tp: 0.5, hp: -0.55, ty: 0.3, py: 0.5, tr: 0.12, hy: 0.5, gr: 1, gpx: -0.66, gpy: 0.36, gpz: -0.2, hlx: 0.44, hly: 0.36, hlz: -0.1, el: 0.8, kf: 0.5, kb: 0.35, qb: 0.35 },
  slashHeel: { py_: 0.64, px: 0.24, pp: -0.2, tp: 0.3, ty: 0.7, py: 0.45, tr: 0.62, hp: -0.12, hy: 0.4, gr: 1, gpx: 0.52, gpy: 0.38, gpz: -0.36, hlx: 0.5, hly: 0.06, hlz: 0.4, el: 0.5, kf: 0.35, kb: 0.35 },
  /* Powerslide, chest first and back first. The board goes sideways under him and he sits against it. */
  skidF: { py_: 0.6, px: 0.24, pz: -0.05, py: 0.1, pp: -0.05, pr: 0.05, ty: -0.2, tp: 0.42, tr: 0.22, hy: 0.1, hp: -0.3, hr: 0.1, hlx: 0.55, hly: 0.04, hlz: 0.18, el: 0.6, hrx: -0.56, hry: -0.36, hrz: -0.26, er: 0.5, kf: 0.6, kb: -0.25, tf: 0.35, tb: -0.3 },
  skidB: { py_: 0.6, px: -0.12, pz: -0.05, py: 0.55, pp: 0.5, pr: 0.05, ty: 0.75, tp: 0.35, tr: 0.26, hy: 0.85, hp: -0.3, hr: -0.05, hlx: 0.52, hly: 0.12, hlz: -0.06, el: 0.8, hrx: -0.42, hry: -0.34, hrz: 0.3, er: 0.4, kf: 0.6, kb: 0.1, qb: 0.3, tf: 0.5 },

  /* On the back of a truck: low, weight back, front hand on the bumper, back hand trailing. */
  skitch: { py_: 0.64, pz: -0.16, py: 0.4, pp: 0.32, pr: 0.22, ty: 0.55, tp: 0.4, tr: -0.12, hy: 0.45, hp: -0.4, px: 0.06, gl: 1, gpx: -0.04, gpy: 0.62, gpz: 0.6, hrx: -0.5, hry: -0.06, hrz: -0.3, er: 0.8, kf: 0.5, kb: 0.2, qb: 0.2 },

  /* Tail on the floor, back leg straight, front knee up at the chest. */
  pop: { by: 0.13, bp: -0.72, py_: 1.12, pz: 0.0, py: 0.3, pp: 0.12, pr: 0.06, ty: 0.3, tp: 0.12, tr: -0.06, hp: -0.02, hlx: 0.46, hly: -0.06, hlz: 0.32, hrx: -0.42, hry: -0.14, hrz: -0.2, el: 0.5, er: 0.7, kf: 0.35, kb: 0.1, qb: 0.5, tf: 0.5 },
  /* The top of it: board sucked up under him, sat still. */
  ollie: { by: 0.36, bp: 0.08, py_: 0.98, pz: -0.08, py: 0.34, pp: 0.42, pr: 0.04, ty: 0.36, tp: 0.36, tr: -0.1, hy: 0.6, hp: -0.3, ...LOOSE, kf: 0.75, kb: 0.05, tf: 0.55 },
  /* Coming down: legs out for the ground, arms left up where they were. */
  fall: { by: 0.03, bp: -0.05, py_: 1.04, pp: 0.16, tp: 0.2, tr: -0.05, hp: -0.02, ...LOOSE, hly: -0.12, hry: 0.4, kf: 0.45, kb: 0.2 },
  air: { by: 0.16, bp: 0.04, py_: 0.86, pp: 0.32, tp: 0.3, tr: -0.06, hp: -0.18, ...LOOSE, kf: 0.65, kb: 0.05 },
  flip: { py_: 1.2, py: 0.32, pp: 0.32, tp: 0.34, tr: -0.08, hp: 0.05, ...LOOSE, hly: -0.16, hry: 0.3, fa: 0, ba: 0, ffy: 0.52, fby: 0.46, ffz: 0.26, fbz: -0.24, ffx: -0.03, fbx: 0.03, kf: 0.8, kb: 0.1, by: 0.05 },
  manual: { bp: -0.32, by: 0.08, pz: -0.3, py_: 0.95, pr: 0.2, pp: 0.05, py: 0.5, ty: 0.42, tp: 0.16, tr: -0.12, hr: -0.04, hlx: 0.5, hly: -0.24, hlz: 0.26, el: 0.4, hrx: -0.55, hry: -0.08, hrz: -0.2, er: 0.75, kf: 0.35, kb: 0.4, tf: 0.9 },
  nosemanual: { bp: 0.32, by: 0.08, pz: 0.22, py_: 0.92, pr: -0.14, py: 0.5, ty: 0.3, tp: 0.22, tr: 0.18, hr: 0.06, ...LOOSE, hly: -0.26, hry: 0.16, kf: 0.6, kb: 0.0, qb: 0.25 },

  indy: { py_: 0.86, pp: 0.5, tp: 0.5, tr: 0.2, hy: 0.7, hp: -0.4, gr: 1, gpx: -0.12, gpz: -0.04, by: 0.34, br: -0.2, hlx: 0.5, hly: 0.12, hlz: -0.06, el: 0.8, kb: -0.1 },
  melon: { py_: 0.86, pp: 0.12, tp: 0.45, ty: 0.05, tr: -0.38, hy: 0.7, hp: -0.15, gl: 1, gpx: 0.12, gpz: 0.05, by: 0.36, br: 0.3, hrx: -0.5, hry: 0.16, hrz: -0.12, er: 0.9 },
  stalefish: { py_: 0.86, pp: 0.02, tp: 0.4, tr: 0.42, ty: 0.7, py: 0.5, hy: 0.3, gr: 1, gpx: 0.12, gpz: -0.1, by: 0.36, br: 0.3, hlx: 0.5, hly: 0.1, hlz: 0.16, el: 0.7 },
  nosegrab: { py_: 0.88, pp: 0.4, tp: 0.5, tr: -0.35, gl: 1, gpx: 0, gpz: 0.44, gpy: 0.2, by: 0.32, bp: -0.5, hrx: -0.52, hry: 0.14, hrz: -0.2, er: 0.9, hp: -0.35 },
  tailgrab: { py_: 0.88, pp: 0.4, tp: 0.5, tr: 0.35, gr: 1, gpx: 0, gpz: -0.44, gpy: 0.2, by: 0.32, bp: 0.5, hlx: 0.5, hly: 0.14, hlz: 0.1, el: 0.8, hp: -0.35 },
  method: { py_: 1.0, px: -0.1, pp: -0.25, tp: -0.12, tr: -0.45, ty: 0.3, gl: 1, gpx: 0.12, gpz: 0.1, by: 0.5, bx: 0.34, br: 0.95, bw: 0.2, hrx: -0.46, hry: 0.34, hrz: -0.05, er: 1, hp: 0.05, hy: 0.7 },
  airwalk: { py_: 1.02, pp: 0.2, tp: 0.4, tr: -0.35, gl: 1, gpx: -0.02, gpz: 0.42, gpy: 0.2, by: 0.4, bp: -0.75, bx: 0.02, fa: 0, ba: 0, ffx: -0.42, ffy: 0.14, ffz: 0.18, fbx: 0.42, fby: 0.18, fbz: -0.3, hrx: -0.46, hry: 0.26, hrz: -0.15, er: 0.9 },
  benihana: { py_: 0.94, pp: 0.25, tp: 0.36, tr: 0.4, gr: 1, gpx: 0.02, gpz: -0.42, gpy: 0.2, by: 0.42, bp: 0.35, ba: 0, fbx: -0.1, fby: -0.02, fbz: -0.42, hly: 0.22, hlx: 0.46, hlz: 0.05, el: 0.9 },
  roastbeef: { py_: 0.8, pp: 0.55, tp: 0.6, gr: 1, gpx: 0.1, gpz: 0.0, by: 0.32, hlx: 0.52, hly: 0.12, hlz: 0.05, el: 0.8, br: 0.15, py: 0.0, ty: 0.2, kf: 0.9, kb: -0.7 },

  fifty: { py_: 0.86, pp: 0.24, tp: 0.26, pr: 0.08, tr: 0.14, ...LOOSE, hly: -0.32, hry: -0.12, kb: 0.15 },
  nosegrind: { bp: 0.4, by: 0.02, bz: -0.2, pz: 0.14, py_: 0.86, pp: 0.24, pr: -0.16, tr: 0.2, ty: 0.3, tp: 0.3, ...LOOSE, hly: -0.3, hry: 0.26, kf: 0.65, kb: -0.1, qb: 0.3 },
  fiveo: { bp: -0.42, by: 0.02, bz: 0.2, pz: -0.18, py_: 0.86, pp: 0.12, pr: 0.26, tr: -0.12, tp: 0.2, py: 0.5, ty: 0.5, hr: -0.06, ...LOOSE, hly: 0.0, hry: -0.14, kf: 0.4, kb: 0.45 },
  smith: { bp: 0.36, by: -0.03, bz: 0.2, bw: 0.24, br: 0.26, py_: 0.86, pz: -0.14, pp: 0.12, pr: 0.2, tr: 0.32, ty: 0.55, tp: 0.26, hr: -0.14, ...LOOSE, hlx: 0.46, hly: 0.14, hlz: 0.2, hrx: -0.42, hry: -0.34, hrz: -0.22, kf: 0.1, kb: 0.55, qf: 0.1 },
  feeble: { bp: 0.28, by: -0.03, bz: 0.2, bw: -0.32, br: -0.24, py_: 0.84, pz: -0.12, pp: 0.32, pr: 0.16, tr: -0.12, ty: 0.7, tp: 0.26, ...LOOSE, hly: -0.3, hry: 0.24, kf: 0.1, kb: 0.55 },
  crooked: { bp: 0.4, by: 0.0, bz: -0.18, bw: 0.5, br: 0.16, pz: 0.12, py_: 0.84, pp: 0.32, pr: -0.14, tr: -0.18, ty: 0.05, tp: 0.34, hy: 0.85, ...LOOSE, hly: -0.36, hlz: 0.3, hry: 0.3, kf: 0.7, kb: -0.15, qb: 0.35 },
  /* Across the rail, and which way he is facing decides the rest: chest first (a) or blind, looking back over his shoulder (b). */
  boardslide: { by: -0.06, py_: 0.78, py: 0.1, pp: 0.12, pr: 0, tp: 0.34, ty: -0.5, hy: 0.4, hp: -0.25, hr: 0.06, tr: 0.1, hlx: 0.52, hly: 0.02, hlz: 0.26, hrx: -0.52, hry: -0.24, hrz: -0.1, el: 0.6, er: 0.6, kf: 0.55, kb: -0.45, tf: 0.3 },
  noseslide: { by: -0.05, bz: -0.36, bp: 0.16, pz: -0.16, py_: 0.8, py: 0.1, pp: 0.14, pr: -0.1, tp: 0.32, ty: -0.45, hy: 0.35, hp: -0.25, tr: 0.2, hlx: 0.48, hly: -0.24, hlz: 0.24, hrx: -0.5, hry: 0.2, hrz: -0.05, el: 0.4, er: 0.8, kf: 0.35, kb: -0.1, tf: 0.3 },
  tailslide: { by: -0.05, bz: 0.36, bp: -0.16, pz: 0.12, py_: 0.78, py: 0.1, pp: 0.12, pr: 0.16, tp: 0.3, ty: -0.45, hy: 0.4, hp: -0.25, tr: -0.16, hlx: 0.52, hly: 0.18, hlz: 0.1, hrx: -0.46, hry: -0.3, hrz: 0.02, el: 0.8, er: 0.5, kf: 0.15, kb: 0.0, tf: 0.3 },
  groove: { py_: 0.5, pp: 0.6, tp: 0.5, hp: -0.4, gr: 1, gpx: -0.12, gpz: 0.05, hly: 0.4, hlx: 0.36, hlz: 0, el: 1 },
  record: { py_: 1.2, pp: 0.2, tp: 0.2, hp: 0.3, hlx: 0.44, hly: 0.24, hlz: 0.05, hrx: -0.34, hry: 0.44, hrz: 0, el: 0.8, er: 1, fa: 0, ba: 0, ffy: 0.52, fby: 0.46, ffz: 0.14, fbz: -0.12, kf: 0.8, kb: -0.6 },
  tuck: { fold: 1, py_: 0.56, pp: 0.7, tp: 0.8, hp: 0.3, gr: 1, gl: 0, gpx: -0.12, gpz: 0, hly: -0.2, hlx: 0.14, hlz: 0.36, by: 0.1 },
  bail: { py_: 0.9, pp: 0, tp: 0.1, ty: 0, py: 0.6, hy: 0, fa: 0, ba: 0, ffx: -0.18, ffy: 0.14, ffz: 0.2, fbx: 0.1, fby: 0.22, fbz: -0.22, hly: 0.42, hry: 0.34, hlx: 0.42, hrx: -0.44, hlz: 0.2, hrz: 0.16, el: 0.8, er: 0.8 },
};
/* What changes when the rail is behind his back. */
const BLIND = { py: 0.5, ty: 0.75, hy: 1.0, pp: 0.3, hp: -0.2, tr: 0.18, hlx: 0.5, hly: 0.12, hlz: -0.1, hrx: -0.44, hry: -0.3, hrz: 0.26, el: 0.8, er: 0.4 };
/* Where each grab goes if you keep hold of it: boned, poked, arched. */
const TWEAK = {
  indy: { bp: 0.66, bz: 0.1, by: 0.42, br: -0.35, bw: -0.25, py_: 1.0, pz: -0.18, pr: 0.3, tp: 0.4, hlx: 0.34, hly: 0.36, hlz: -0.26, kf: 0.1, kb: 0.5 },
  melon: { br: 0.7, bx: 0.26, bw: 0.35, bp: -0.35, by: 0.5, pp: -0.1, tp: 0.3, py_: 1.0, hrx: -0.38, hry: 0.44, hrz: -0.1, kf: 0.7, kb: 0.4, hy: 0.8 },
  stalefish: { br: 0.6, bw: -0.5, bx: 0.16, by: 0.46, bp: 0.4, py_: 0.98, pr: 0.26, hlx: 0.36, hly: 0.42, hlz: 0.02, kf: 0.1, kb: 0.7 },
  nosegrab: { bp: -1.1, by: 0.48, bz: -0.1, py_: 1.06, pr: -0.2, tp: 0.6, hrx: -0.36, hry: 0.44, hrz: -0.2, kf: 0.9, kb: -0.1 },
  tailgrab: { bp: 1.05, by: 0.5, bz: 0.12, py_: 1.06, pr: 0.3, hlx: 0.34, hly: 0.44, hlz: 0.05, kf: 0.0, kb: 0.8 },
  method: { br: 1.5, by: 0.74, bx: 0.56, bw: 0.45, px: -0.16, pp: -0.4, tp: -0.4, hrx: -0.5, hry: 0.44, hrz: 0.08, hy: 0.9, hp: 0.2, py_: 1.08, kf: 0.4, kb: 0.4 },
  airwalk: { bp: -1.1, by: 0.5, ffz: 0.32, ffx: -0.4, fbx: 0.34, fbz: -0.46, hrx: -0.36, hry: 0.46 },
  benihana: { bp: 0.7, by: 0.54, fbx: -0.2, fby: -0.2, fbz: -0.55, py_: 1.0, pr: 0.2, hlx: 0.34, hly: 0.46, hlz: 0.0, kb: -0.3 },
  roastbeef: { br: 0.5, bp: 0.45, bw: 0.3, by: 0.42, py_: 0.94, pr: 0.2, hlx: 0.36, hly: 0.4, hlz: -0.16, kf: 0.6, kb: -0.5 },
};
Object.assign(P, SEA_POSES, FOOT_POSES);
const KEYS = Object.keys(BASE), N = KEYS.length;
/* t becomes pose p, or goes k of the way there. No new objects: this runs for everyone on screen, every frame. */
export const take = (t, p) => { for (let i = 0; i < N; i++) t[KEYS[i]] = p[KEYS[i]]; };
export const mix = (t, p, k) => { if (k > 0) for (const q in p) t[q] += (p[q] - t[q]) * k; };
/* A free arm is a long arm: nearly straight, never folded up against him. */
const long = (o) => {
  for (const [s, a, g] of [[1, "hl", "gl"], [-1, "hr", "gr"]]) {
    const x = o[a + "x"] - s * 0.215, y = o[a + "y"] - 0.06, z = o[a + "z"], l = Math.hypot(x, y, z), k = 0.54 / l;
    if (!o[g] && !o.fold && k > 1) { o[a + "x"] = s * 0.215 + x * k; o[a + "y"] = 0.06 + y * k; o[a + "z"] = z * k; }
  }
  return o;
};
for (const k in TWEAK) TWEAK[k] = long({ ...BASE, ...P[k], ...TWEAK[k] });
for (const k in P) P[k] = long({ ...BASE, ...P[k] });
const LB = long({ ...BASE, ...BLIND }); for (const k in BLIND) BLIND[k] = LB[k];
/* These swing past their mark and settle, hands last; everything else goes straight there. */
const ARM = new Set(["hlx", "hly", "hlz", "hrx", "hry", "hrz"]), SWING = [...ARM, "ty", "tp", "tr", "hy", "hp", "hr", "pr"];
const BOARD = new Set(["bx", "by", "bz", "bp", "bw", "br"]), FEET = new Set(["fa", "ba"]);
const STEADY = KEYS.filter((k) => !SWING.includes(k)), KIND = STEADY.map((k) => (FEET.has(k) ? 1 : BOARD.has(k) ? 2 : 0));
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cap1 = (x) => Math.max(-1, Math.min(1, x));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
/* Riding the other way round is the same thing in a mirror. */
const SWAP = [["ffx", "fbx"], ["ffy", "fby"], ["fa", "ba"], ["qf", "qb"], ["hly", "hry"], ["hlz", "hrz"], ["el", "er"], ["gl", "gr"]], CROSS = [["ffz", "fbz"], ["kf", "kb"], ["tf", "tb"], ["hlx", "hrx"]], TURN = ["pz", "py", "pr", "ty", "tr", "hy", "hr", "gpz", "bz", "bp", "bw"];
function mirror(t) {
  for (let i = 0; i < SWAP.length; i++) { const a = SWAP[i][0], b = SWAP[i][1], v = t[a]; t[a] = t[b]; t[b] = v; }
  for (let i = 0; i < CROSS.length; i++) { const a = CROSS[i][0], b = CROSS[i][1], v = t[a]; t[a] = -t[b]; t[b] = -v; }
  for (let i = 0; i < TURN.length; i++) t[TURN[i]] = -t[TURN[i]];
}

const m0 = new Matrix4(), m1 = new Matrix4(), UNDER = new Matrix4();
const q0 = new Quaternion(), q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion(), qa = new Quaternion();
const HEAD = ["head", "beanie", "cap", "brim", "brimBack", "bucket"];
const v0 = V(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V();
const DOWN = V(), PEL = V(), CHEST = V(), OUTW = V(), SIDE = V(), GRAB = V(), HAND = V(), POLE = V(), BALL = V(0, -0.097, 0.12);
const LEGS = [1, -1].map((s) => ({ s, n: s > 0 ? "L" : "R", ank: V(), q: new Quaternion(), hip: V(), a: 1 })), ARMS = [1, -1].map((s) => ({ s, n: s > 0 ? "L" : "R", sh: V() }));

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
    this.to = { ...P.ride }; // where he is heading, worked out afresh each frame
    this.q = new Quaternion();
    this.pos = V();
    this.landT = 1;
    this.flipQ = new Quaternion();
    this.time = 0;
    this.loose = { on: false, p: V(), v: V(), q: new Quaternion(), w: V(), rest: false };
    this.lean = 0;
    this.elbow = [V(), V()]; this.knee = [V(), V()];
    this.tilt = 0.3; // how far a turn lays him over in the water
    this.slide = 0;
    this.tumble = 0;
    this.spinRoot = 0;
    this.first = true;
    this.vel = {};
    for (const k of SWING) this.vel[k] = 0;
    this.own = Math.random() * 40; // nobody shifts their weight at the same moment as anybody else
    this.was = GROUND;
    this.load = 0; // how long a jump has been wound up
    this.wob = 0; // how badly the last landing went
    this.v0 = 0; this.dec = 0; this.skid = 0; this.skidS = 1; this.idle = 0; // a powerslide is what braking looks like
    this.flap = 0; // loose cloth: 1 = the tee is right up
    this.flapV = 0;
    this.sway = V();
    this.carve = 0;
    this.fix = 0;
    this.beat = 0;
    this.nod = 0;
  }

  /* Into a wetsuit, or back out: nobody has to change to skate away from the beach. tex: the suit, painted.
     board: "deck", "surf" or "snow", whichever is under him or under his arm. wet: he is on the surfboard, in the water. */
  change(suit, wet, tex, board = wet ? "surf" : "deck") {
    if (board === "snow" && !this.snowboard) this.root.add((this.snowboard = buildSnowboard(this.board.userData.mat, this.board.userData.deck)));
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
    if (this.inSuit === suit && this.inSea === wet && this.with === board) return;
    this.inSuit = suit; this.inSea = wet; this.with = board;
    this.dry.visible = !suit; this.board.visible = board === "deck";
    if (this.suit) { this.wetRoot.visible = suit; this.surfboard.visible = board === "surf"; }
    if (this.snowboard) this.snowboard.visible = board === "snow";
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
    const c = this.cur, t = this.to, st = sk.state, fk = sk.fakie ? -1 : 1, T = this.time + this.own, sp = sk.speed || 0;
    const a = (sk.turn || 0) * fk, hard = Math.abs(a); // a: + leans to the toes
    const foot = sk.ride === FOOT && !sk.wet, snow = sk.ride === SNOW && !sk.wet;
    const land = st === GROUND && !sk.wet && !foot, free = land && !sk.manual && !sk.charging && !sk.tow, cruising = free && !sk.pushing && this.landT > 0.2;
    let rate = 15;

    this.nod += (this.beat - this.nod) * ease(14, dt);
    if (land && this.was === AIR && !this.first) this.touch(sk, fk);
    this.was = st;
    this.load = sk.charging && st !== BAIL ? this.load + dt : 0;

    /* Lean on a turn at speed and he gets right down into it. Hit the brakes and the board goes sideways. */
    this.carve = cruising && sk.n.y > 0.85 && sp > (snow ? 6 : 8) && hard > (snow ? 0.6 : 0.85) && this.skid < 0.3 ? this.carve + dt : 0;
    if (dt > 0) this.dec += (Math.max(-20, Math.min(20, (this.v0 - sp) / dt)) - this.dec) * ease(16, dt);
    this.v0 = sp;
    const brake = free && sk.n.y > 0.9 && this.dec > 8.5 && sp > 1.6;
    if (brake && this.skid < 0.05) this.skidS = a > 0.25 ? -1 : 1;
    this.skid += ((brake ? 1 : 0) - this.skid) * ease(brake ? 13 : 8, dt);
    this.idle += ((free && sp < 0.5 ? 1 : 0) - this.idle) * ease(5, dt);

    if (foot && st !== BAIL && st !== GRIND) rate = walk(this, sk, t, P, this.with === "surf", st === AIR);
    else if (st === AIR) rate = this.fly(t, sk, p, park, fk);
    else if (st === GRIND) {
      const g = sk.grind;
      take(t, P[g.def.pose]);
      if (g.cross && !(sk.slideSide > 0)) mix(t, BLIND, 1);
      if (g.cross) t.px += (sk.slideSide > 0 ? 0.1 : -0.1); // sat back against the slide
      t.py_ -= 0.13 * (1 - ss(0, 0.4, g.t === undefined ? 1 : g.t)) - Math.sin(T * 2.3) * 0.012;
    } else if (st === BAIL) take(t, P.bail);
    else if (sk.wet) take(t, P.ride);
    else rate = this.roll(t, sk, a, sp, cruising);
    if (snow && st !== BAIL) strapped(sk, t);
    this.stiff = false;
    const sea = sk.wet && st !== BAIL ? seaPose(this, sk, t, P) : 0;
    if (sea) rate = sea;

    /* Keep it up: small corrections all the time, big ones when it is going. */
    const m = sk.manual || (st === GRIND && sk.grind.m);
    if (m) {
      const b = m.bal || 0, f = Math.abs(b), g = f * f;
      if (sk.manual) { t.pz += b * 0.13 + Math.sin(T * 5.3) * 0.014; t.pr += b * -0.12; t.bp += b * 0.14 + Math.sin(T * 4.1) * 0.018; } else { t.pp += b * 0.35 * fk; t.px += b * -0.09 * fk; t.tr += b * 0.25; }
      t.hly += Math.sin(T * 5.1) * 0.035 + Math.sin(T * 17) * 0.2 * f + 0.2 * g; t.hry += Math.sin(T * 4.3 + 1) * 0.045 + Math.cos(T * 15) * 0.2 * f + 0.2 * g; t.hrz += Math.sin(T * 3.7) * 0.04;
    }
    if (st === BAIL) { const w = Math.max(0, 1 - sk.bailT * 1.1); t.hly += Math.sin(T * 23) * 0.3 * w; t.hry += Math.cos(T * 27) * 0.3 * w; t.ffz += Math.sin(T * 19) * 0.2 * w; t.fbz += Math.cos(T * 21) * 0.2 * w; }

    /* Look where you are going, whichever way that is. The lead hand is always the one in front. */
    if (fk < 0 && !sk.wet && !(st === GRIND && sk.grind.cross)) mirror(t);

    /* Board and feet arrive on time; the rest of him gets there in his own. */
    const k = this.first ? 1 : ease(rate, dt), feet = ease(st === AIR ? 34 : 20, dt), deck = this.first ? 1 : st === AIR ? k : ease(Math.max(rate, 34), dt);
    for (let i = 0; i < STEADY.length; i++) { const q = STEADY[i]; c[q] += (t[q] - c[q]) * (KIND[i] === 1 ? feet : KIND[i] === 2 ? deck : k); }
    const n = Math.min(12, Math.max(1, Math.ceil(dt * 120))), h = Math.min(dt, 0.1) / n;
    for (let i = 0; i < SWING.length; i++) {
      const q = SWING[i];
      if (this.first) { c[q] = t[q]; continue; }
      const arm = i < 6, w = rate * (arm ? 0.86 : 1.05), z = arm ? 0.52 : 0.74, to = t[q];
      let x = c[q], u = this.vel[q];
      for (let e = 0; e < n; e++) { u += (w * w * (to - x) - 2 * z * w * u) * h; x += u * h; }
      c[q] = x; this.vel[q] = u;
    }
    this.first = false;

    /* Loose cloth */
    const lift = st === AIR ? Math.max(0, Math.min(1, -sk.v.y * 0.11)) : st === BAIL ? 0.6 : 0;
    for (let q = 0; q < n; q++) { this.flapV += ((lift - this.flap) * 190 - this.flapV * 13) * h; this.flap += this.flapV * h; }
    const drag = ease(9, dt);
    this.sway.x += (Math.min(0.3, sp * 0.018) - this.sway.x) * drag;
    this.sway.z += ((st === AIR ? cap1(sk.spinV / 8) * 0.25 : (sk.turn || 0) * 0.16) - this.sway.z) * drag;

    this.frame(dt, sk, p, park);
    this.pose(sk);
  }

  /* Wheels down. Come in crooked and the arms have some work to do. */
  touch(sk, fk) {
    const q = this.q, x = 2 * (q.x * q.z + q.w * q.y), z = 1 - 2 * (q.x * q.x + q.y * q.y), l = Math.hypot(x, z) * Math.hypot(sk.f.x, sk.f.z);
    this.wob = l > 0.1 ? ss(0.4, 1.15, Math.acos(cap1(((x * sk.f.x + z * sk.f.z) * fk) / l))) : 0;
  }

  /* On four wheels. Returns how fast to get there. */
  roll(t, sk, a, sp, cruising) {
    const T = this.time + this.own, hard = Math.abs(a), fast = ss(5, 14, sp), slow = Math.sin(T * 0.53) + 0.6 * Math.sin(T * 0.31 + 2), b = Math.sin(T * 1.9);
    let rate = 12;
    if (sk.tow) {
      take(t, P.skitch);
      const q = Math.sin(T * 17) * 0.012;
      t.py_ += q - (sk.charging ? 0.14 : 0); t.tr -= sk.turn * 0.18; t.px += sk.turn * -0.06; t.hry += hard * 0.2 + q * 2; t.hrz -= sk.turn * 0.12;
      return 11;
    }
    if (sk.manual) { take(t, sk.ride === SNOW ? (sk.manual.nose ? P.nosebutter : P.butter) : sk.manual.nose ? P.nosemanual : P.manual); t.py_ -= 0.1 * this.dip(); return 13; }
    if (sk.charging) { // sink into it, and keep sinking
      take(t, P.crouch);
      const w = ss(0.05, 0.45, this.load);
      t.py_ += 0.1 * (1 - w); t.tp += 0.1 * w; t.hrz -= 0.14 * w; t.hry -= 0.06 * w; t.ty += a * 0.45; // wound up against the spin
      return 14;
    }
    if (sk.n.y < 0.75) { take(t, P.tuckdown); t.py_ += 0.24 * Math.max(0, sk.f.y) - 0.06 * Math.max(0, -sk.f.y); t.pp -= 0.12 * sk.f.y; return 13; } // squash in the curve, stand up it
    take(t, P.ride);
    if (this.carve > (sk.ride === SNOW ? 0.1 : 0.42)) { take(t, a > 0 ? P.slashToe : P.slashHeel); t.hly += Math.sin(T * 3) * 0.05; rate = 9; }
    else {
      /* The faster, the lower. */
      t.py_ -= 0.1 * fast; t.pp += 0.12 * fast; t.tp += 0.1 * fast; t.hp -= 0.16 * fast; t.hlx += 0.05 * fast; t.hly += 0.08 * fast; t.hry += 0.12 * fast; t.hrz -= 0.06 * fast;
      if (cruising && (this.landT < 1.7 || this.fix > 0)) { mix(t, P.swag, 1 - 0.35 * fast); rate = 8; }
      if (this.idle > 0.02) { mix(t, P.stand, this.idle); if (this.idle > 0.4) rate = 8; }
      /* Hips drop into a turn and go one way, shoulders go the other and get there first. */
      const w = hard * (1 - this.skid), i = a > 0 ? w : 0, o = a < 0 ? w : 0;
      t.py_ -= w * 0.15; t.pp += o * 0.1 - i * 0.12; t.px += o * 0.1 - i * 0.02; t.py += i * 0.3 - o * 0.2; t.ty += o * 0.5 - i * 0.45; t.hy += i * 0.1 + o * 0.15; t.tr += i * 0.2 + o * 0.1; t.kb += w * 0.1; t.kf += i * 0.15; t.qb += i * 0.25;
      t.hlx += o * 0.16 + i * 0.05; t.hly += i * 0.1 + o * 0.26; t.hlz += i * 0.16 - o * 0.2; t.el += o * 0.5; t.hrx -= i * 0.12; t.hry += i * 0.4 + o * 0.12; t.hrz += o * 0.42 - i * 0.12; t.er += i * 0.4;
      if (sk.pushing && this.landT > 0.25 && sp < 11.5) rate = this.push(t, sk.pushT);
      /* Breathing, weight from one foot to the other, and a nod to whatever is playing. */
      if (cruising) { t.py_ += b * 0.01; t.pz += slow * 0.022; t.pr += slow * 0.03; t.tr -= slow * 0.035; t.hy += Math.sin(T * 0.37) * 0.1; t.hly += b * 0.014 + slow * 0.02; t.hry -= b * 0.012 - slow * 0.03; t.hrz += slow * 0.03; t.hp += this.nod * 0.2; }
      if (this.fix > 0.2 && this.fix < 0.95 && cruising) { t.hrx = -0.15; t.hry = 0.34; t.hrz = 0.17; t.er = 0.6; t.hp += 0.14; }
    }
    if (this.skid > 0.01) { mix(t, this.skidS > 0 ? P.skidF : P.skidB, this.skid); rate = 14; }
    /* Down soft and deep, and back up in no hurry. */
    const d = this.dip();
    if (d) { t.py_ -= 0.42 * d; t.pp += 0.3 * d; t.tp += 0.24 * d; t.hp -= 0.3 * d; t.px += 0.06 * d; t.kb -= 0.25 * d; t.qb += 0.2 * d; t.hlx += 0.1 * d; t.hrx -= 0.08 * d; t.hly += 0.06 * d; if (this.landT < 0.16) rate = 26; }
    const w = this.wob * Math.max(0, 1 - this.landT / 1.1);
    if (w > 0.01) { const r = this.landT * 13; t.hlx += 0.12 * w; t.hly += (0.42 + 0.34 * Math.sin(r)) * w; t.hlz += 0.4 * Math.cos(r) * w; t.hrx -= 0.12 * w; t.hry += (0.46 + 0.36 * Math.sin(r + 2.4)) * w; t.hrz += 0.4 * Math.cos(r + 2.4) * w; t.tr += 0.34 * Math.sin(r * 0.6) * w; t.px += 0.08 * Math.sin(r * 0.6 + 1) * w; t.el += 0.6 * w; t.er += 0.6 * w; rate = Math.max(rate, 16); }
    return rate;
  }

  /* 0 to 1 and back again: how far a landing has pushed him down. */
  dip() { const u = this.landT; return u > 0.75 || this.landK === undefined ? 0 : this.landK * ss(0, 0.07, u) * (1 - ss(0.13, 0.75, u)); }

  /* One long lazy push: reach past the front foot, drive, let the leg trail out behind, then ride it. */
  push(t, time) {
    const ph = (time % 1.1) / 1.1, k = ph / 0.7;
    if (k >= 1) { const g = Math.sin(((ph - 0.7) / 0.3) * PI); t.py_ += 0.05 * g; t.py += 0.15; t.hrz -= 0.06; return 11; }
    const s = Math.cos(k * PI), w = Math.sin(k * PI), off = ss(0.56, 0.95, k);
    t.ba = 0; t.fbx = -0.25 + 0.1 * off; t.fbz = 0.32 - 1.3 * ss(-0.15, 0.95, k) + 0.1 * off; t.fby = -0.147 + 0.3 * off + 0.5 * Math.max(0, 0.14 - k); t.qb = 0.15 + 1.1 * ss(0.4, 0.75, k); t.tb = 1.25; t.kb = 0.9;
    t.tf = 1.2; t.kf = 0.95; t.px = -0.07 + 0.06 * off; t.pz = 0.08 + 0.08 * k; t.py = 1.0; t.ty = 0.3 - 0.45 * s; t.py_ = 0.9 - 0.07 * w + 0.07 * off; t.pr = -0.02; t.tr = 0.04 * s; t.pp = 0.18 + 0.1 * w; t.tp = 0.34 + 0.08 * off; t.hp = -0.3; t.hy = 0.25 + 0.2 * s;
    t.hlx = 0.32; t.hlz = 0.04 + 0.44 * s; t.hly = -0.46 + 0.2 * s * s; t.hrx = -0.34; t.hrz = 0.02 - 0.44 * s; t.hry = -0.46 + 0.22 * s * s; t.el = t.er = -0.4;
    return 17;
  }

  /* Off the ground. */
  fly(t, sk, p, park, fk) {
    const v = sk.v.y, u = sk.airT || 0, T = this.time + this.own, g = sk.grab && sk.grab.out <= 0 ? sk.grab : null;
    /* How long until there is something under him again. */
    let left = sk.wet || sk.vert ? (v > -2 ? 1 : 0.2 - (v + 5) * 0.12) : 1, rate = 16;
    if (v < 1.5 && !sk.wet && !sk.vert) { const h = park.col.ray(p.x, p.y + 0.3, p.z, 0, -1, 0, 3.6); if (h) left = (v + Math.sqrt(Math.max(0, v * v + 34 * Math.max(0, p.y - h.y)))) / 17; }
    const reach = 1 - ss(0.07, 0.27, left);
    if (sk.flip && !(sk.popped && u < 0.05)) {
      take(t, sk.flip.def.pose ? P[sk.flip.def.pose] : P.flip); rate = sk.flip.def.pose ? 17 : 26;
      if (!sk.flip.def.pose) this.kick(t, sk.flip);
    } else if (g) {
      const n = g.def.pose, k = ss(0.12, 0.42, g.t);
      take(t, P[n]); mix(t, TWEAK[n], k); rate = 17;
      if (n === "airwalk") { const w = Math.sin(g.t * 12) * k; t.ffx += 0.2 * w; t.ffz += 0.14 * w; t.fbx -= 0.2 * w; t.fbz += 0.14 * w; }
      const f = Math.sin(T * 4) * 0.04 * k; if (!t.gl) { t.hly += f; t.hlz -= f; } if (!t.gr) { t.hry += f; t.hrz -= f; }
    } else {
      if (sk.popped && !sk.vert) { take(t, P.pop); mix(t, P.ollie, ss(0.07, 0.22, u)); rate = u < 0.1 ? 34 : 16; } else take(t, P.air);
      if (sk.wet) take(t, P.sPunt);
      mix(t, P.fall, reach);
    }
    if (sk.wet) { t.ffz += 0.1; t.fbz -= 0.08; } // more board, wider feet
    if (!sk.flip) { // shoulders first, board after
      const s = cap1(sk.spinV / 8) * fk, m = Math.abs(s);
      t.ty += s * 0.7; t.hy += s * 0.4; t.pr += s * 0.06;
      if (!t.gl) { t.hlx -= m * 0.18; t.hlz += m * 0.12 - s * 0.14; } if (!t.gr) { t.hrx += m * 0.16; t.hrz += m * 0.12 + s * 0.14; }
    }
    /* Falling lifts the arms, going up leaves them behind. */
    const w = Math.max(-0.08, Math.min(0.12, -v * 0.016)); t.hly += w; t.hry += w;
    return rate;
  }

  /* A flip, foot by foot: the front one flicks off its own side, both get well out of the way and wait, then the board comes up to them. */
  kick(t, fl) {
    const d = fl.def.turns, u = Math.min(1, fl.t / fl.def.time), roll = d[0], pitch = d[1], yaw = d[2];
    const flick = ss(0, 0.14, u) * (1 - ss(0.32, 0.55, u)), up = Math.sin(Math.min(1, u * 1.1) * PI), meet = ss(0.5, 0.9, u);
    if (roll) { t.ffx += (roll > 0 ? 0.2 : -0.36) * flick; t.ffz += 0.26 * flick; t.ffy -= 0.12 * flick; t.kf -= 0.5 * flick; t.qf += 0.5 * flick; }
    if (yaw || pitch) { t.fbx += (yaw < 0 ? -0.26 : 0.26) * flick; t.fbz -= 0.14 * flick; t.fby -= 0.14 * flick; t.qb += 0.5 * flick; }
    if (!roll) { t.ffy += 0.08 * flick; t.ffz += 0.1 * flick; }
    t.py_ += 0.05 * up; t.ffy += 0.05 * up; t.fby += 0.03 * up;
    t.ty -= 0.22 * flick; t.hry += 0.14 * flick; t.hly -= 0.1 * flick; t.hp -= 0.1 + 0.2 * up; // eyes on it
    t.by += 0.33 * meet; t.ffy -= 0.16 * meet; t.fby -= 0.12 * meet; t.py_ -= 0.1 * meet;
    if (u > 0.76) t.ba = 1; if (u > 0.86) t.fa = 1;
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
    const slide = st === GRIND && sk.grind.cross ? (PI / 2) * (sk.slideSide || 1) * fk : this.skid * 1.25 * this.skidS * fk;
    this.slide += (slide - this.slide) * ease(slide ? 26 : 13, dt);
    if (st === GRIND && sk.grind.def.pose === "groove") this.spinRoot += dt * 11;
    else this.spinRoot += (Math.round(this.spinRoot / (2 * PI)) * 2 * PI - this.spinRoot) * (1 - Math.exp(-dt * 14));
    const rev = sk.revertT > 0 ? PI * (sk.revertT / 0.3) : 0;
    qa.setFromAxisAngle(Y, this.slide + this.spinRoot + rev);
    q0.multiply(qa);

    const lean = st === GROUND ? sk.turn * (sk.wet ? this.tilt : sk.ride === SNOW ? (this.carve > 0.1 ? 0.7 : 0.42) : sk.ride === FOOT ? 0 : this.carve > 0.42 ? 0.46 : 0.3) * Math.min(1, sk.speed / 8) * fk * (1 - this.skid) - 0.24 * this.skid * this.skidS : 0;
    this.lean += (lean - this.lean) * (1 - Math.exp(-dt * 12));
    qa.setFromAxisAngle(Z, this.lean);
    q0.multiply(qa);

    /* Ground: soften facets. Air: stay locked to the spin the player is making. */
    this.q.slerp(q0, st === AIR ? 1 - Math.exp(-dt * 40) : 1 - Math.exp(-dt * 20));
    this.pos.copy(p);
    const base = v3.copy(this.pos);
    base.y += sk.smooth - (sk.wet ? 0.08 : sk.ride === SNOW ? SUNK : 0); // a surfboard sits in the water, not on it, and a snowboard has no wheels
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
      const ax = sk.flip.def.axis;
      qa.setFromAxisAngle(ax ? v4.set(ax[0], ax[1], ax[2]).normalize() : X, e * 2 * PI * sk.flip.def.body);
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
      q2.setFromAxisAngle(X, d.turns[1] % 1 ? -Math.sin(e * PI) * PI * d.turns[1] : -e * 2 * PI * d.turns[1]); q0.multiply(q2); // half a turn end over end stands it up between his legs and puts it down again
      q2.setFromAxisAngle(Z, -e * 2 * PI * d.turns[0]); q0.multiply(q2);
      m1.makeTranslation(0, 0.11 + lift, 0); m0.multiply(m1);
      m1.makeRotationFromQuaternion(q0); m0.multiply(m1);
      m1.makeTranslation(0, -0.11, 0); m0.multiply(m1);
    }
    B.matrix.copy(m0);
    B.matrixWorldNeedsUpdate = true;
    if (this.inSuit) { this.surfboard.matrix.copy(m0); this.surfboard.matrixWorldNeedsUpdate = true; }
    if (this.snowboard) { this.snowboard.matrix.copy(m0); this.snowboard.matrixWorldNeedsUpdate = true; }
    const boardM = UNDER.copy(m0);
    if (sk.flip && !sk.flip.def.body && sk.flip.def.turns[2] % 1 && sk.flip.t > sk.flip.def.time * 0.5) { m1.makeRotationY(PI); boardM.multiply(m1); } // half way round, he lands on the other end of it

    /* Which way is down, from where he is: limp hands know. */
    const E = this.bodyRoot.matrix.elements;
    DOWN.set(-E[1], -E[5], -E[9]);

    /* Which way everything faces */
    const Qp = q0.setFromAxisAngle(Y, -PI / 2 + c.py); q2.setFromAxisAngle(X, c.pp); Qp.multiply(q2); q2.setFromAxisAngle(Z, c.pr); Qp.multiply(q2);
    const Qt = q1.copy(Qp); q2.setFromAxisAngle(Y, c.ty); Qt.multiply(q2); q2.setFromAxisAngle(X, c.tp); Qt.multiply(q2); q2.setFromAxisAngle(Z, c.tr); Qt.multiply(q2);

    /* Feet, before anything that has to stand on them */
    for (let i = 0; i < 2; i++) {
      const L = LEGS[i], f = i === 0, x = f ? c.ffx : c.fbx, y = f ? c.ffy : c.fby, z = f ? c.ffz : c.fbz, a = (L.a = f ? c.fa : c.ba), up = f ? c.qf : c.qb;
      v1.set(x, DY + TH + 0.095 + (this.inSea ? Math.max(0, z - 0.45) * 0.2 : this.with === "snow" ? 0 : Math.max(0, Math.abs(z) - 0.31) * 0.5), z).applyMatrix4(boardM);
      L.ank.set(x, DY + TH + 0.095 + y, z).lerp(v1, a);
      /* Shoe: flat to the deck when on it, hanging naturally when not. The heel comes up off the ball of the foot. */
      m1.extractRotation(boardM);
      L.q.setFromRotationMatrix(m1).slerp(IDENT, 1 - a);
      qa.setFromAxisAngle(Y, -PI / 2 + (f ? c.tf : c.tb)); L.q.multiply(qa);
      qa.setFromAxisAngle(X, up + 0.3 * (1 - a) * (up > 0.3 ? 0 : 1));
      if (up) { v1.copy(BALL).sub(v2.copy(BALL).applyQuaternion(qa)).applyQuaternion(L.q); L.ank.add(v1); }
      L.q.multiply(qa);
    }

    /* Hips go wherever they must for planted feet to stay planted and a grabbing hand to get there. */
    const pel = PEL.set(c.px, c.py_, c.pz);
    GRAB.set(c.gpx, c.gpy, c.gpz);
    if (this.inSea && sk.state === AIR) { GRAB.x *= 2; GRAB.y += 0.04; GRAB.z *= 1.25; } // a wider board
    GRAB.applyMatrix4(m0);
    const gl = ss(0, 1, c.gl), gr = ss(0, 1, c.gr);
    v5.set(0, 0.1, 0).applyQuaternion(Qp);
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 2; i++) { const g = i ? gr : gl; if (g > 0) hold(pel, v1.set(i ? -0.215 : 0.215, 0.41, 0).applyQuaternion(Qt).add(v5), GRAB, UARM + FARM + 0.1, g); }
      for (let i = 0; i < 2; i++) { const L = LEGS[i]; hold(pel, L.hip.set(L.s * 0.092, -0.05, 0).applyQuaternion(Qp), L.ank, THIGH + SHIN - 0.006, L.a); }
    }

    /* Pelvis, torso, head */
    put(parts.pelvis, pel, Qp);
    const chest = CHEST.copy(v5).add(pel);
    put(parts.torso, chest, Qt);
    /* The tee hangs between hips and shoulders, trails behind and lifts on the way down. */
    const Qs = q3.copy(Qp).slerp(Qt, 0.45); qa.setFromAxisAngle(Z, this.sway.x - this.sway.z * 0.3); Qs.multiply(qa); qa.setFromAxisAngle(X, this.sway.z); Qs.multiply(qa);
    const fl = Math.max(-0.35, Math.min(1.2, this.flap));
    const lap = ss(0, 0.42, 1.03 - c.py_ + c.by); // knees up: it rides up over them
    parts.skirt.matrix.compose(chest, Qs, v2.set(1 + fl * 0.16 + lap * 0.1, 1 - Math.max(fl, 0) * 0.3 * (1 - lap) - lap * 0.34, 1 + fl * 0.16 + lap * 0.22)); parts.skirt.matrixWorldNeedsUpdate = true;
    put(parts.hood, chest, Qt); put(parts.phones, chest, Qt); put(parts.chain, pel, Qp);
    const Qh = q2.setFromAxisAngle(Y, c.hy); Qh.premultiply(Qt); qa.setFromAxisAngle(X, c.hp - c.tp * 0.5); Qh.multiply(qa); qa.setFromAxisAngle(Z, c.hr); Qh.multiply(qa);
    const neck = v1.set(0, 0.52, 0.01).applyQuaternion(Qt).add(chest);
    for (let i = 0; i < HEAD.length; i++) put(parts[HEAD[i]], neck, Qh);

    /* Legs */
    OUTW.set(0, 0, 1).applyQuaternion(Qp); SIDE.set(1, 0, 0).applyQuaternion(Qp);
    for (let i = 0; i < 2; i++) {
      const L = LEGS[i];
      limb(parts["thigh" + L.n], parts["shin" + L.n], L.hip.add(pel), L.ank, THIGH, SHIN, POLE.copy(OUTW).addScaledVector(SIDE, i ? c.kb : c.kf), this.knee[i], ease(30, this.dt));
      put(parts["foot" + L.n], L.ank, L.q);
    }

    /* Arms */
    for (let i = 0; i < 2; i++) {
      const A = ARMS[i], n = A.n, s = A.s, g = i ? gr : gl, e = i ? c.er : c.el;
      A.sh.set(s * 0.215, 0.41, 0).applyQuaternion(Qt).add(chest);
      if (i) HAND.set(c.hrx, c.hry + 0.35, c.hrz); else HAND.set(c.hlx, c.hly + 0.35, c.hlz);
      const back = Math.max(0, -0.12 - HAND.z) * 2.4; // swung behind him, an arm bends upwards
      HAND.applyQuaternion(Qt).add(chest);
      if (g > 0) { // fingers on it, not the wrist, and the shoulder goes too
        v1.subVectors(GRAB, A.sh); const l = v1.length() || 1;
        HAND.lerp(v2.copy(GRAB).addScaledVector(v1, -0.07 / l), g); A.sh.addScaledVector(v1, (0.05 * g * ss(0.45, 0.65, l)) / l);
      }
      limb(parts["uarm" + n], parts["farm" + n], A.sh, HAND, UARM, FARM, POLE.set(s * (0.5 + 0.5 * e), -0.6 + 0.75 * e + back, -0.7 + 0.4 * e).applyQuaternion(Qt), this.elbow[i], ease(22, this.dt));
      const fore = parts["farm" + n].matrix, H = parts["hand" + n];
      parts["long" + n].matrix.copy(fore);
      parts["long" + n].matrixWorldNeedsUpdate = true;
      /* Nobody holds their hands out like a robot: they hang off the wrist. */
      v1.setFromMatrixColumn(fore, 1); v2.setFromMatrixColumn(fore, 2);
      v1.addScaledVector(DOWN, -0.7 * (1 - g) * (this.stiff ? 0 : 1)).normalize();
      v2.addScaledVector(v1, -v1.dot(v2)).normalize(); v3.crossVectors(v1, v2);
      v4.set(0, -FARM, 0).applyMatrix4(fore);
      H.matrix.makeBasis(v3, v1, v2).setPosition(v4);
      H.matrixWorldNeedsUpdate = true;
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

/* Move a until a + off is within reach of the target. w: how much it matters. */
function hold(a, off, target, reach, w) {
  const d = v3.copy(target).sub(a).sub(off), l = d.length();
  if (l > reach) a.addScaledVector(d, (1 - reach / l) * Math.max(0, Math.min(1, w)));
}

/* Two-bone IK. Bones hang down -Y from their origin with +Z toward the pole. */
const dir = V(), bend = V(), knee = V(), end = V(), by = V(), bz = V(), bx = V();
function limb(m1_, m2_, a, t, l1, l2, pole, was, k) {
  dir.subVectors(t, a);
  const far = dir.length(), len = Math.max(Math.min(far, (l1 + l2) * 0.998), Math.abs(l1 - l2) + 0.02);
  dir.divideScalar(far || 1);
  bend.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  if (was) { bend.lerp(was, was.lengthSq() ? 1 - k : 0); bend.addScaledVector(dir, -bend.dot(dir)).normalize(); was.copy(bend); } // elbows and knees never flick from one side to the other
  const cos = cap1((l1 * l1 + len * len - l2 * l2) / (2 * l1 * len)), along = cos * l1, out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  knee.copy(a).addScaledVector(dir, along).addScaledVector(bend, out);
  end.copy(a).addScaledVector(dir, len);
  bone(m1_, a, knee);
  bone(m2_, knee, end);
}

function bone(mesh, from, to) {
  by.subVectors(from, to).normalize();
  bz.copy(bend).addScaledVector(by, -bend.dot(by)).normalize();
  bx.crossVectors(by, bz);
  mesh.matrix.makeBasis(bx, by, bz).setPosition(from);
  mesh.matrixWorldNeedsUpdate = true;
}
