/* On foot with the board under his arm, and strapped to a snowboard. Same skeleton and same pose words as rig.js. */

import { Group } from "../vendor/three.min.js";
import { CELL, Part, cellUv, mix, take } from "./rig.js";
import { SNOW } from "./ground.js";

const PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/* Chest to the front, feet on the floor and not on a board. Hips square is py 90 degrees; -0.147 puts a sole on the ground. */
const SQUARE = { py: PI / 2, pp: 0.05, pr: 0, ty: 0, tp: 0.06, tr: 0, hy: 0, hp: -0.06, hr: 0, px: 0, pz: 0, fa: 0, ba: 0, ffx: 0.11, fbx: -0.11, ffy: -0.147, fby: -0.147, ffz: 0.02, fbz: -0.02, tf: PI / 2 + 0.12, tb: PI / 2 - 0.12, kf: 0, kb: 0, qf: 0, qb: 0, py_: 1.0 };
/* Flat to his ribs, on edge, nose to the front, fingers round the bottom of it. */
const UNDER = { bx: -0.2, by: 0.93, bz: 0.06, bp: -0.1, br: PI / 2 - 0.12, bw: 0.06, gr: 1, gpx: -0.12, gpy: 0.14, gpz: -0.04, er: -0.2 };
const LONG = { bx: -0.24, by: 1.04, bz: 0.12, bp: -0.12, br: PI / 2 - 0.16, bw: 0.05, gr: 0, hrx: -0.45, hry: -0.56, hrz: 0.08, er: -0.3 };
const ARM = { hlx: 0.3, hly: -0.46, hlz: 0.05, el: -0.3 };

export const FOOT_POSES = {
  walk: { ...SQUARE, ...ARM, ...UNDER },
  /* Off the ground: front knee up, back leg left behind, free arm out for balance. */
  leap: { ...SQUARE, ...ARM, ...UNDER, py_: 1.06, pp: 0.12, tp: 0.12, ffx: 0.1, ffy: 0.24, ffz: 0.34, qf: 0.1, fbx: -0.1, fby: 0.06, fbz: -0.42, qb: 0.9, hlx: 0.56, hly: 0.12, hlz: 0.16, el: 0.7 },
  /* Reaching for the ground with both feet. */
  reach: { ...SQUARE, ...ARM, ...UNDER, py_: 1.02, pp: 0.1, tp: 0.1, ffy: -0.06, ffz: 0.2, fby: -0.02, fbz: -0.16, qb: 0.3, hlx: 0.52, hly: 0.02, hlz: 0.2, el: 0.6 },

  /* On snow. Wound right up one way with the board the other. */
  shifty: { py_: 0.98, by: 0.3, bw: 1.0, bp: 0.05, pp: 0.32, tp: 0.3, py: 0.7, ty: -0.75, hy: 0.6, tr: 0.1, hlx: 0.52, hly: 0.16, hlz: 0.1, hrx: -0.54, hry: 0.2, hrz: -0.1, el: 0.7, er: 0.8, kf: 0.9, kb: 0.5 },
  cork: { fold: 1, py_: 0.66, pp: 0.5, tp: 0.6, ty: 0.55, tr: -0.2, hy: 0.7, hp: 0.1, gl: 1, gpx: 0.12, gpz: -0.02, by: 0.16, hrx: -0.5, hry: 0.24, hrz: -0.16, er: 0.9, kf: 0.6, kb: 0.2 },
  butter: { bp: -0.3, by: 0.2, pz: -0.34, py_: 0.98, pr: 0.3, pp: 0.1, tp: 0.14, py: 0.5, ty: 0.6, tr: -0.16, hlx: 0.52, hly: -0.02, hlz: 0.3, hrx: -0.52, hry: -0.24, hrz: -0.16, el: 0.6, er: 0.4, kf: 0.3, kb: 0.6 },
  nosebutter: { bp: 0.3, by: 0.2, pz: 0.3, py_: 0.96, pr: -0.24, pp: 0.12, tp: 0.2, py: 0.5, ty: 0.3, tr: 0.24, hlx: 0.48, hly: -0.26, hlz: 0.28, hrx: -0.54, hry: 0.22, hrz: -0.2, el: 0.3, er: 0.8, kf: 0.7, kb: 0.1 },
};

/* Fills t. Returns how fast to get there. rig.foot counts footfalls, for whoever makes the noise. */
export function walk(rig, sk, t, P, long, air) {
  const v = sk.speed || 0, dt = rig.dt, T = rig.time + rig.own;
  if (air) {
    take(t, P.leap); mix(t, P.reach, clamp((-sk.v.y - 0.6) * 0.45));
    if (long) mix(t, LONG, 1);
    return 13;
  }
  const len = 1.25 + 0.27 * v, was = rig.gait || 0, go = clamp(v / 1.2), ph = (rig.gait = was + (2 * PI * v * dt) / len);
  if (Math.floor(ph / PI) !== Math.floor(was / PI) && v > 0.6) rig.foot = (rig.foot || 0) + 1;
  take(t, P.walk);
  const A = Math.min(0.44, 0.1 + 0.05 * v) * go, up = (0.07 + 0.05 * v) * go, c = Math.cos(ph), s = Math.sin(ph), run = clamp((v - 2.5) / 5);
  /* Half of the circle a foot is on the floor going back under him, the other half it is in the air coming through. */
  t.ffz += A * c; t.ffy += up * Math.max(0, -s); t.qf = (0.9 * Math.max(0, -s) + 0.25 * Math.max(0, -c)) * go;
  t.fbz -= A * c; t.fby += up * Math.max(0, s); t.qb = (0.9 * Math.max(0, s) + 0.25 * Math.max(0, c)) * go;
  t.py_ += -0.07 * run + 0.032 * go * Math.abs(s) + (1 - go) * Math.sin(T * 1.8) * 0.006;
  t.pp += 0.2 * run; t.tp += 0.1 * run; t.hp -= 0.2 * run;
  t.py -= 0.14 * c * go; t.ty += 0.3 * c * go; t.hy -= 0.16 * c * go;
  t.pr -= sk.turn * 0.12 * run; t.px += sk.turn * 0.04 * run;
  t.hlz -= (0.16 + 0.26 * run) * c * go; t.hly += (0.1 * run + 0.1 * run * -c) * go; t.el = -0.3 + 0.2 * run;
  t.by += 0.02 * go * Math.abs(s); t.bz -= 0.05 * c * go;
  if (long) { mix(t, LONG, 1); t.by += 0.02 * go * Math.abs(s); t.bz -= 0.03 * c * go; }
  if (sk.charging) { t.py_ -= 0.16; t.pp += 0.2; t.tp += 0.14; t.hlz -= 0.2; }
  const d = rig.dip(); if (d) { t.py_ -= 0.3 * d; t.pp += 0.3 * d; t.hly += 0.2 * d; t.hlx += 0.1 * d; }
  return 24;
}

/* Feet further apart and turned out, and never a push. */
export function strapped(sk, t) {
  if (sk.ride !== SNOW) return;
  t.fa = t.ba = 1; t.ffx = t.fbx = 0; t.ffy = t.fby = 0; t.ffz = 0.27; t.fbz = -0.29; t.qf = t.qb = 0; t.tf = 0.32; t.tb = -0.22;
}

/* ---------------- a snowboard ----------------
   A metre fifty six, twin tip. The top sheet sits exactly where a skateboard's deck does, so feet need no telling. */

const OUT = [[-0.78, 0.05, 0.085], [-0.75, 0.1, 0.07], [-0.68, 0.138, 0.032], [-0.58, 0.15, 0], [-0.25, 0.134, 0], [0, 0.128, 0], [0.25, 0.134, 0], [0.58, 0.15, 0], [0.68, 0.138, 0.032], [0.75, 0.1, 0.07], [0.78, 0.05, 0.085]];
const TOP = 0.149, THICK = 0.016;
export const SUNK = TOP - THICK; // how far the board's own frame goes down so its base is on the snow

export function buildSnowboard(mat, deck) {
  const g = new Group(), top = new Part(), art = new Part();
  const put = (part, pts, n, uvs) => { const k = part.p.length / 3; pts.forEach((v, i) => { part.p.push(...v); part.n.push(...n); part.uv.push(...uvs[i]); }); part.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const L = OUT[OUT.length - 1][0] * 2, pic = (x, z) => [0.5 - x / 0.32, (z + L / 2) / L];
  for (let i = 0; i + 1 < OUT.length; i++) {
    const [z0, w0, y0] = OUT[i], [z1, w1, y1] = OUT[i + 1], t0 = TOP + y0, t1 = TOP + y1, b0 = t0 - THICK, b1 = t1 - THICK;
    /* The same art as your skateboard, on both sides. */
    put(art, [[w0, t0, z0], [-w0, t0, z0], [-w1, t1, z1], [w1, t1, z1]], [0, 1, 0], [pic(w0, z0), pic(-w0, z0), pic(-w1, z1), pic(w1, z1)]);
    put(art, [[-w0, b0, z0], [w0, b0, z0], [w1, b1, z1], [-w1, b1, z1]], [0, -1, 0], [pic(-w0, z0), pic(w0, z0), pic(w1, z1), pic(-w1, z1)]);
    for (const s of [1, -1]) {
      const a = [s * w0, b0, z0], b = [s * w1, b1, z1], c = [s * w1, t1, z1], d = [s * w0, t0, z0];
      put(top, s > 0 ? [b, a, d, c] : [a, b, c, d], [s, 0, 0], [cellUv(CELL.steel, 0, 0), cellUv(CELL.steel, 1, 0), cellUv(CELL.steel, 1, 1), cellUv(CELL.steel, 0, 1)]);
    }
  }
  /* Bindings: a highback behind each heel and a strap over the toes. */
  for (const z of [0.27, -0.29]) {
    top.box(0.09, TOP, z - 0.055, 0.118, TOP + 0.17, z + 0.055, CELL.phones);
    top.box(-0.09, TOP + 0.085, z - 0.075, -0.02, TOP + 0.105, z + 0.075, CELL.phones);
    top.box(-0.1, TOP, z - 0.085, 0.11, TOP + 0.02, z + 0.085, CELL.phones);
  }
  const a = top.mesh(mat), b = art.mesh(deck);
  a.matrixAutoUpdate = b.matrixAutoUpdate = true;
  g.add(a, b);
  g.matrixAutoUpdate = false;
  g.visible = false;
  return g;
}
