/* What the rider wears in the water, what he stands on, and how. Same skeleton and same pose words as rig.js. */

import { Group, Quaternion, Vector3 } from "../vendor/three.min.js";
import { material } from "./ps1.js";
import { CELL, Part, cellUv } from "./rig.js";

const PI = Math.PI, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const LIE = { py: 1.571, pr: 0, ty: 0, tr: 0, hy: 0, px: 0, tf: -1.571, tb: -1.571, kf: 0.1, kb: 0.1 };

/* Prone is py 90 degrees (hips square to the nose) and pp 90 (chest to the deck). */
export const SEA_POSES = {
  sPaddle: { ...LIE, py_: 0.3, pz: -0.28, pp: 1.5, tp: -0.26, hp: -0.95, fa: 0, ba: 0, ffx: 0.1, ffy: 0.02, ffz: -1.14, fbx: -0.1, fby: 0.02, fbz: -1.16, hlx: 0.27, hly: 0.1, hlz: 0.2, hrx: -0.27, hry: 0.1, hrz: 0.2, bp: -0.06 },
  sDive: { ...LIE, py_: 0.42, pz: -0.3, pp: 1.42, tp: 0.1, hp: -0.1, fa: 0, ba: 1, ffx: 0.1, ffy: 0.35, ffz: -1.05, fbx: -0.04, fby: 0, fbz: -0.8, gl: 1, gr: 0, gpx: 0.2, gpy: 0.12, gpz: 0.35, hrx: -0.22, hry: 0.02, hrz: 0.3, bp: 0.42, by: -0.1 },
  sSit: { ...LIE, py_: 0.36, pz: -0.22, pp: -0.05, tp: 0.16, hp: -0.05, tf: 1.4, tb: 1.4, fa: 0, ba: 0, ffx: 0.33, ffy: -0.5, ffz: 0.06, fbx: -0.33, fby: -0.5, fbz: 0.0, kf: 0.6, kb: -0.6, hlx: 0.17, hly: -0.3, hlz: 0.3, hrx: -0.17, hry: -0.32, hrz: 0.28, bp: -0.2 },
  sPop: { py_: 0.52, pp: 0.7, tp: 0.5, hp: -0.7, px: 0.05, ffz: 0.3, fbz: -0.4, gl: 1, gr: 1, gpx: 0.02, gpy: 0.15, gpz: 0.3 },
  sRide: { py_: 0.76, py: 0.5, pp: 0.22, tp: 0.3, hp: -0.25, ty: 0.45, px: 0.04, pz: -0.06, ffz: 0.36, fbz: -0.42, hlx: 0.52, hly: -0.2, hlz: 0.26, hrx: -0.55, hry: -0.02, hrz: -0.02, kf: 0.55, kb: -0.05 },
  sTall: { py_: 0.98, py: 0.42, pp: 0.02, tp: 0.12, hp: -0.12, tr: 0.1, ffz: 0.34, fbz: -0.36, hlx: 0.32, hly: -0.36, hlz: 0.16, hrx: -0.34, hry: -0.34, hrz: -0.08, kf: 0.4, kb: 0.12 },
  /* Off the bottom: right down, back hand on the water. Toe side, then heel side. */
  sBottom: { py_: 0.52, py: 0.42, pp: 0.7, tp: 0.45, hp: -0.7, ty: 0.3, px: 0.22, ffz: 0.36, fbz: -0.42, gr: 1, gpx: -0.72, gpy: -0.02, gpz: 0.05, hlx: 0.5, hly: 0.24, hlz: 0.2, kf: 0.6, kb: 0.2 },
  sBack: { py_: 0.5, py: 0.62, pp: -0.1, tp: 0.35, hp: -0.2, ty: 0.7, tr: 0.2, px: 0.26, ffz: 0.36, fbz: -0.42, hlx: 0.5, hly: 0.1, hlz: 0.24, gr: 1, gpx: 0.7, gpy: 0, gpz: -0.24, kf: 0.4, kb: 0.4 },
  /* Off the top: shoulders already round and going the other way, all of it on the back foot. */
  sSnap: { py_: 0.62, py: 0.1, pp: 0.25, pr: 0.16, tp: 0.34, hp: -0.3, ty: -0.6, hy: -0.2, tr: -0.2, pz: -0.18, px: 0.06, ffz: 0.36, fbz: -0.46, hlx: 0.62, hly: 0.1, hlz: 0.1, hrx: -0.62, hry: 0.12, hrz: 0.12, kf: 0.3, kb: 0.45, bp: -0.12 },
  sTube: { py_: 0.47, py: 0.7, pp: 0.62, tp: 0.5, hp: -0.72, ty: 0.36, px: 0.08, ffz: 0.4, fbz: -0.42, hlx: 0.3, hly: -0.05, hlz: 0.52, gr: 1, gpx: -0.62, gpy: 0.6, gpz: -0.35, kf: 0.7, kb: -0.1 },
  sDrag: { py_: 0.66, py: 0.55, pp: 0.4, tp: 0.4, hp: -0.4, ty: 0.3, px: 0.05, ffz: 0.36, fbz: -0.42, gr: 1, gpx: -0.62, gpy: 0.42, gpz: -0.2, hlx: 0.4, hly: -0.16, hlz: 0.36 },
  sFloat: { py_: 0.8, pp: 0.1, tp: 0.25, hp: 0.1, ty: 0.3, ffz: 0.36, fbz: -0.42, hlx: 0.6, hly: 0.12, hlz: 0.14, hrx: -0.6, hry: 0.16, hrz: 0.0, bp: -0.06 },
  sFive: { py_: 0.98, py: 0.36, pp: -0.06, pr: -0.06, tp: 0.02, hp: -0.02, tr: 0.18, pz: 0.52, ffz: 0.98, fbz: 0.42, hlx: 0.44, hly: -0.3, hlz: 0.0, hrx: -0.4, hry: -0.22, hrz: -0.1, kf: 0.5, kb: 0.1, bp: 0.03 },
  sTen: { py_: 1.02, py: 1.35, pp: -0.16, pr: 0, tp: -0.22, hp: -0.2, ty: 0.05, hy: 0.05, tr: 0, pz: 0.8, px: 0, ffx: 0.09, fbx: -0.09, ffz: 0.99, fbz: 0.97, tf: 1.45, tb: 1.45, hlx: 0.3, hly: -0.4, hlz: -0.2, hrx: -0.3, hry: -0.4, hrz: -0.2, kf: 0.1, kb: 0.1, bp: 0.04 },
};

/* Which of them, and how fast to get there. t is a copy the caller owns. */
export function seaPose(rig, sk, P) {
  const s = sk.wet, m = s.mode, side = sk.f.z >= 0 ? 1 : -1;
  rig.sat = m === "paddle" && !s.go && !(s.dive > 0) ? (rig.sat || 0) + rig.dt : 0;
  if (m === "paddle") {
    if (s.dive > 0) return ["sDive", 12];
    if (rig.sat > 0.9) { const t = { ...P.sSit }; t.py_ += Math.sin(rig.time * 1.3) * 0.012; t.hy = Math.sin(rig.time * 0.37) * 0.5; return [t, 6]; }
    const t = { ...P.sPaddle }, w = s.go ? 1 : 0.15;
    for (const [k, o] of [["l", 0], ["r", PI]]) { const a = rig.time * 5.6 + o; t["h" + k + "y"] = 0.12 + 0.5 * Math.cos(a) * w; t["h" + k + "z"] = 0.12 + 0.34 * Math.sin(a) * w; }
    t.pr += Math.sin(rig.time * 5.6) * 0.07 * w; t.hy = -sk.turn * 0.3; t.by = Math.sin(rig.time * 2.1) * 0.012;
    return [t, s.go ? 22 : 9];
  }
  if (m !== "ride") return null;
  if (s.t < 0.22 && !s.landed) return ["sPop", 20];
  if (s.tube) return ["sTube", 13];
  if (sk.manual) return [sk.manual.ten ? "sTen" : "sFive", 8];
  if (s.float) return ["sFloat", 14];
  if (s.snap > 0) return ["sSnap", 20];
  if (s.drag) return ["sDrag", 11];
  const up = sk.turn * side, hard = Math.abs(sk.turn) > 0.55; // up: turning towards the lip
  if (hard && s.q < 0.42 && up > 0) return [side > 0 ? "sBottom" : "sBack", 11];
  if (hard && s.q > 0.5 && up < 0) return ["sSnap", 13];
  return [Math.abs(sk.turn) < 0.1 && !sk.charging ? "sTall" : "sRide", 8];
}

/* ---------------- a wetsuit ---------------- */

const THIGH = 0.44, SHIN = 0.45, UARM = 0.3, FARM = 0.29;

/* The same parts by the same names as the street clothes, cut to fit. */
export function buildSuit(mat) {
  const o = {}, mk = (n, fn) => { const p = new Part(); fn(p); o[n] = p.mesh(mat); };
  mk("pelvis", (p) => p.lathe(8, [{ y: -0.17, x: 0.118, z: 0.108 }, { y: -0.07, x: 0.162, z: 0.13 }, { y: 0.1, x: 0.148, z: 0.108 }], CELL.legs));
  mk("torso", (p) => p.lathe(8, [{ y: -0.1, x: 0.15, z: 0.108 }, { y: 0.1, x: 0.152, z: 0.108 }, { y: 0.3, x: 0.192, z: 0.126 }, { y: 0.43, x: 0.192, z: 0.112 }, { y: 0.5, x: 0.085, z: 0.075 }, { y: 0.55, x: 0.068, z: 0.07 }], CELL.tee));
  mk("head", (p) => {
    p.lathe(8, [{ y: -0.06, x: 0.066, z: 0.066 }, { y: 0.02, x: 0.084, z: 0.092, oz: 0.02 }, { y: 0.09, x: 0.114, z: 0.124, oz: 0.01 }, { y: 0.2, x: 0.118, z: 0.13 }, { y: 0.27, x: 0.1, z: 0.11 }, { y: 0.292, x: 0.05, z: 0.055 }], CELL.face, { cap: CELL.hat });
    p.box(-0.018, 0.095, 0.12, 0.018, 0.14, 0.148, CELL.skin, { taper: 0.03 });
  });
  for (const s of ["L", "R"]) {
    mk("thigh" + s, (p) => p.lathe(6, [{ y: -THIGH - 0.02, x: 0.062, z: 0.07 }, { y: -THIGH * 0.5, x: 0.082, z: 0.092 }, { y: -0.06, x: 0.096, z: 0.104 }, { y: 0.05, x: 0.08, z: 0.085 }], CELL.thigh));
    mk("shin" + s, (p) => p.lathe(6, [{ y: -SHIN - 0.02, x: 0.044, z: 0.05 }, { y: -SHIN * 0.7, x: 0.05, z: 0.058 }, { y: -SHIN * 0.3, x: 0.062, z: 0.074, oz: -0.012 }, { y: 0.05, x: 0.062, z: 0.068 }], CELL.shin));
    mk("foot" + s, (p) => p.box(-0.048, -0.095, -0.09, 0.048, 0.02, 0.165, CELL.shoe, { taper: 0.06 }));
    mk("uarm" + s, (p) => p.lathe(6, [{ y: -UARM, x: 0.046, z: 0.05 }, { y: -0.13, x: 0.056, z: 0.06 }, { y: 0.02, x: 0.066, z: 0.072 }, { y: 0.07, x: 0.044, z: 0.05 }], CELL.sleeve));
    mk("farm" + s, (p) => p.lathe(6, [{ y: -FARM, x: 0.034, z: 0.037 }, { y: -FARM * 0.4, x: 0.045, z: 0.048 }, { y: 0.06, x: 0.047, z: 0.049 }], CELL.cuff));
    mk("hand" + s, (p) => p.box(-0.034, -0.12, -0.047, 0.034, 0.012, 0.047, CELL.phones));
  }
  return o;
}

/* ---------------- a surfboard ----------------
   Two metres twenty, thumb tail, three fins. The deck sits exactly where a skateboard's does, so feet need no telling. */

const OUT = [[-1.06, 0.1, 0.02], [-0.98, 0.165, 0.012], [-0.7, 0.232, 0], [-0.3, 0.264, 0], [0.1, 0.27, 0], [0.45, 0.25, 0.014], [0.75, 0.2, 0.05], [0.96, 0.128, 0.105], [1.08, 0.055, 0.145], [1.12, 0.012, 0.16]];
const TOP = 0.149, THICK = 0.062;

export function buildSurfboard(mat, deck) {
  const g = new Group(), top = new Part(), art = new Part();
  const put = (part, pts, n, uvs) => { const k = part.p.length / 3; pts.forEach((v, i) => { part.p.push(...v); part.n.push(...n); part.uv.push(...uvs[i]); }); part.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const L = OUT[OUT.length - 1][0] - OUT[0][0], grip = (x, z) => cellUv(CELL.grip, 0.5 - x / 0.56, (z - OUT[0][0]) / L), pic = (x, z) => [0.5 - x / 0.62, (z - OUT[0][0]) / L];
  for (let i = 0; i + 1 < OUT.length; i++) {
    const [z0, w0, y0] = OUT[i], [z1, w1, y1] = OUT[i + 1], thin = (z) => THICK * (1 - 0.55 * clamp((Math.abs(z) - 0.4) / 0.7)), b0 = TOP + y0 - thin(z0), b1 = TOP + y1 - thin(z1), t0 = TOP + y0, t1 = TOP + y1;
    /* A sleeve across the nose, plain foam and wax where you stand. */
    const nose = z0 >= 0.45;
    put(nose ? art : top, [[w0, t0, z0], [-w0, t0, z0], [-w1, t1, z1], [w1, t1, z1]], [0, 1, 0], nose ? [pic(w0, z0), pic(-w0, z0), pic(-w1, z1), pic(w1, z1)] : [grip(w0, z0), grip(-w0, z0), grip(-w1, z1), grip(w1, z1)]);
    const r0 = w0 * 0.8, r1 = w1 * 0.8;
    put(art, [[-r0, b0, z0], [r0, b0, z0], [r1, b1, z1], [-r1, b1, z1]], [0, -1, 0], [pic(-r0, z0), pic(r0, z0), pic(r1, z1), pic(-r1, z1)]);
    for (const s of [1, -1]) {
      const a = [s * r0, b0, z0], b = [s * r1, b1, z1], c = [s * w1, t1, z1], d = [s * w0, t0, z0];
      put(top, s > 0 ? [b, a, d, c] : [a, b, c, d], [s, 0, 0], [cellUv(CELL.ply, 0, 0), cellUv(CELL.ply, 1, 0), cellUv(CELL.ply, 1, 1), cellUv(CELL.ply, 0, 1)]);
    }
  }
  for (const [x, z] of [[0, -0.92], [0.14, -0.7], [-0.14, -0.7]]) top.box(x - 0.006, TOP - 0.17, z - 0.06, x + 0.006, TOP - 0.05, z + 0.05, CELL.steel);
  const a = top.mesh(mat), b = art.mesh(deck);
  a.matrixAutoUpdate = b.matrixAutoUpdate = true;
  g.add(a, b);
  g.matrixAutoUpdate = false;
  g.visible = false;
  return g;
}

/* Held on by a leash: when you fall it stays on top, near you, not enjoying it much. */
export function floatBoard(rig, sk, p, q, out) {
  const b = sk.wet.brk, t = rig.time, h = b ? b.level + b.height(p.x + 1.2, p.z + 0.8) : p.y;
  rig.floatY = rig.floatY === undefined || Math.abs(rig.floatY - h) > 3 ? h : rig.floatY + (h - rig.floatY) * Math.min(1, rig.dt * 7);
  const k = clamp(1.4 - (sk.bailT || 0) * 0.7);
  q.setFromAxisAngle(Y, t * 1.3 * k + 1); q.multiply(new Quaternion().setFromAxisAngle(X, Math.sin(t * 5.1) * 0.5 * k + 0.08)); q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.sin(t * 3.7) * 0.6 * k));
  return out.set(p.x + 1.2, rig.floatY - 0.06 + Math.sin(t * 4) * 0.12 * k, p.z + 0.8);
}

export const suitMaterial = (tex) => material(tex, { lit: true, warp: 0.15 });
