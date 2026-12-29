/* What the rider wears in the water, what he stands on, and how. Same skeleton and same pose words as rig.js. */

import { Group, Quaternion, Vector3 } from "../vendor/three.min.js";
import { material } from "./ps1.js";
import { CELL, Part, cellUv, mix, take } from "./rig.js";

const PI = Math.PI, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const LIE = { py: 1.571, pr: 0, ty: 0, tr: 0, hy: 0, hr: 0, px: 0, tf: -1.571, tb: -1.571, kf: 0.1, kb: 0.1, el: 0.6, er: 0.6 };
const WIDE = { ffz: 0.36, fbz: -0.42, tf: 0.6, tb: 0.05 };

/* Prone is py 90 degrees (hips square to the nose) and pp 90 (chest to the deck). Regular foot, so the wave is on the toe side
   going right and at his back going left: anything ending in B is that way round. */
export const SEA_POSES = {
  sPaddle: { ...LIE, py_: 0.3, pz: -0.3, pp: 1.42, tp: -0.42, hp: -0.85, fa: 0, ba: 0, ffx: 0.1, ffy: 0.05, ffz: -1.02, fbx: -0.1, fby: 0.02, fbz: -1.04, qf: 1.2, qb: 1.2, hlx: 0.36, hly: 0.1, hlz: 0.2, hrx: -0.36, hry: 0.1, hrz: 0.2, bp: -0.07 },
  sDive: { ...LIE, py_: 0.5, pz: -0.3, pp: 1.3, tp: 0.2, hp: 0.1, fa: 0, ba: 1, ffx: 0.1, ffy: 0.5, ffz: -1.0, qf: 1.1, fbx: -0.04, fby: 0, fbz: -0.8, qb: 0.7, gl: 1, gr: 0, gpx: 0.22, gpy: 0.16, gpz: 0.4, hrx: -0.24, hry: 0.06, hrz: 0.34, bp: 0.46, by: -0.1 },
  sSit: { ...LIE, py_: 0.36, pz: -0.24, pp: -0.18, tp: 0.34, hp: -0.05, tf: 1.4, tb: 1.4, fa: 0, ba: 0, ffx: 0.36, ffy: -0.5, ffz: 0.08, fbx: -0.36, fby: -0.52, fbz: -0.02, kf: 0.6, kb: -0.6, hlx: 0.2, hly: -0.36, hlz: 0.28, hrx: -0.15, hry: -0.34, hrz: 0.32, el: 0.3, er: 0.1, bp: -0.22 },
  /* Up in one go: chest off the deck, feet through underneath, hands the last thing to leave. */
  sPush: { ...LIE, py: 1.2, py_: 0.48, pz: -0.42, pp: 1.1, tp: -0.2, hp: -0.7, fa: 0.4, ba: 0.6, ffx: 0.02, ffy: 0.1, ffz: -0.5, tf: 0.2, fbx: -0.02, fbz: -0.8, tb: -0.6, qb: 0.9, gl: 1, gr: 1, gpx: 0, gpy: 0.16, gpz: 0.36, bp: 0.03 },
  sPop: { ...WIDE, py_: 0.45, py: 0.7, pp: 0.75, tp: 0.4, ty: 0.3, hp: -0.7, px: 0.0, pz: -0.06, fbz: -0.5, kf: 0.8, kb: 0.0, qb: 0.4, gl: 0, gr: 1, gpx: -0.12, gpy: 0.16, gpz: 0.04, hlx: 0.5, hly: -0.1, hlz: 0.4, el: 0.5 },

  /* Trim: soft knees, back one tucked in behind the front, front hand down the line, back hand forgotten about. */
  sTall: { ...WIDE, py_: 0.75, py: 0.52, pp: 0.08, pr: 0.06, ty: 0.42, tp: 0.18, tr: 0.12, hy: 0.45, hp: -0.12, hr: 0.05, pz: -0.05, hlx: 0.56, hly: -0.14, hlz: 0.36, hrx: -0.46, hry: -0.24, hrz: -0.22, el: 0.2, er: 0.2, kf: 0.5, kb: 0.62, qb: 0.2 },
  sRide: { ...WIDE, py_: 0.66, py: 0.55, pp: 0.32, pr: 0.05, ty: 0.42, tp: 0.34, tr: 0.1, hy: 0.45, hp: -0.36, px: 0.02, pz: -0.05, hlx: 0.5, hly: -0.1, hlz: 0.4, hrx: -0.5, hry: 0.06, hrz: -0.26, el: 0.4, er: 0.5, kf: 0.6, kb: 0.62, qb: 0.35 },
  /* Off the bottom: right down on the rail, inside hand in the water, eyes on the lip. */
  sBottom: { ...WIDE, py_: 0.44, py: 0.35, pp: 0.62, tp: 0.42, ty: 0.3, tr: 0.12, hy: 0.35, hp: -0.85, hr: 0.1, px: 0.04, pz: -0.04, gr: 1, gpx: -0.78, gpy: 0.02, gpz: -0.12, hlx: 0.44, hly: 0.26, hlz: 0.24, el: 0.8, kf: 0.7, kb: 0.45, qb: 0.55 },
  sBottomB: { ...WIDE, py_: 0.44, py: 0.7, pp: -0.05, tp: 0.4, ty: 0.75, tr: -0.35, hy: 0.7, hp: -0.4, hr: -0.15, px: 0.3, pz: -0.02, gl: 1, gpx: 0.78, gpy: 0.02, gpz: 0.2, hrx: -0.42, hry: 0.3, hrz: 0.2, er: 0.9, kf: 0.5, kb: 0.7, qb: 0.2 },
  sClimb: { ...WIDE, py_: 0.76, py: 0.5, pp: 0.16, tp: 0.2, ty: 0.5, tr: 0.1, hy: 0.4, hp: -0.3, hlx: 0.44, hly: 0.24, hlz: 0.3, hrx: -0.5, hry: -0.02, hrz: -0.2, el: 0.7, er: 0.6, kf: 0.5, kb: 0.55, qb: 0.3 },
  /* Off the top: shoulders already round and going the other way, all of it on the back foot. */
  sSnap: { ...WIDE, py_: 0.56, py: 0.6, pp: 0.1, pr: 0.42, ty: 0.85, tp: 0.34, tr: -0.1, hy: 0.55, hp: -0.3, hr: 0.12, px: 0.06, pz: -0.26, fbz: -0.52, hlx: 0.52, hly: -0.02, hlz: 0.02, hrx: -0.42, hry: 0.42, hrz: 0.12, el: 0.7, er: 1, kf: -0.1, kb: 0.8, bp: -0.22, bw: 0.25 },
  sSnapB: { ...WIDE, py_: 0.56, py: 0.2, pp: 0.16, pr: 0.36, ty: -0.75, tp: 0.24, tr: 0.1, hy: -0.55, hp: -0.3, hr: -0.1, px: -0.02, pz: -0.24, fbz: -0.52, hlx: 0.42, hly: 0.4, hlz: 0.2, hrx: -0.52, hry: -0.04, hrz: -0.02, el: 1, er: 0.7, kf: 0.2, kb: 0.5, bp: -0.22, bw: -0.25 },
  /* The big ones: lie back on the wave and shove the tail through the lip. */
  sLay: { ...WIDE, py_: 0.5, py: 0.75, pp: -0.2, pr: 0.62, ty: 0.7, tp: 0.05, tr: 0.2, hy: 0.4, hp: 0.05, hr: -0.2, px: -0.12, pz: -0.36, fbz: -0.52, gr: 1, gpx: -0.55, gpy: 0.2, gpz: -0.95, hlx: 0.44, hly: 0.34, hlz: 0.2, el: 0.8, kf: 0.2, kb: 0.9, bp: -0.34, bw: 0.4 },
  sLayB: { ...WIDE, py_: 0.52, py: 0.15, pp: -0.08, pr: 0.62, ty: -0.55, tp: 0.06, tr: 0.25, hy: -0.3, hp: -0.15, px: 0.1, pz: -0.34, fbz: -0.52, gr: 1, gpx: 0.2, gpy: 0.2, gpz: -0.98, hlx: 0.46, hly: 0.36, hlz: 0.14, el: 0.9, kf: 0.1, kb: 0.6, bp: -0.34, bw: -0.4 },
  /* Round the back of a cutback: laid over the inside rail, looking at where he has come from. */
  sCut: { ...WIDE, py_: 0.48, py: 0.7, pp: -0.18, pr: 0.12, ty: 0.95, tp: 0.4, tr: -0.25, hy: 0.6, hp: -0.3, hr: -0.1, px: 0.34, pz: -0.1, gl: 0.9, gpx: 0.8, gpy: 0.06, gpz: -0.02, hrx: -0.4, hry: 0.32, hrz: 0.24, er: 1, kf: 0.3, kb: 0.75, bw: 0.12 },
  sCutB: { ...WIDE, py_: 0.5, py: 0.15, pp: 0.6, pr: 0.1, ty: -0.55, tp: 0.42, tr: 0.15, hy: -0.6, hp: -0.6, px: -0.02, pz: -0.1, gr: 0.9, gpx: -0.66, gpy: 0.12, gpz: -0.35, hlx: 0.44, hly: 0.34, hlz: 0.24, el: 1, kf: 0.4, kb: 0.4, qb: 0.5, bw: -0.12 },
  sTube: { ...WIDE, py_: 0.36, py: 0.8, pp: 0.75, tp: 0.55, ty: 0.3, tr: 0.05, hy: 0.25, hp: -1.0, hr: 0.1, px: 0.04, pz: -0.02, ffz: 0.4, hlx: 0.36, hly: -0.04, hlz: 0.52, el: 0.2, gr: 1, gpx: -0.66, gpy: 0.55, gpz: -0.5, er: 0.6, kf: 0.75, kb: 0.5, qb: 0.6 },
  /* Going left it is the pig dog: back hand on the rail, back knee down on the deck, front hand in the face. */
  sTubeB: { ...WIDE, py_: 0.38, py: 0.85, pp: 0.6, tp: 0.4, ty: 0.25, tr: 0.18, hy: 0.35, hp: -0.8, hr: -0.12, px: 0.1, pz: -0.04, ffz: 0.42, fbz: -0.5, gr: 1, gpx: -0.26, gpy: 0.17, gpz: 0.02, hlx: 0.62, hly: 0.12, hlz: 0.12, el: 0.8, kf: 0.6, kb: 0.95, qb: 0.8, tb: 0.5 },
  sDrag: { ...WIDE, py_: 0.7, py: 0.55, pp: 0.26, tp: 0.26, ty: 0.2, tr: 0.28, hy: 0.7, hp: -0.25, px: 0.02, pz: -0.05, gr: 1, gpx: -0.68, gpy: 0.44, gpz: -0.42, er: 0.8, hlx: 0.42, hly: -0.28, hlz: 0.3, el: 0.2, kf: 0.55, kb: 0.6, qb: 0.3 },
  sDragB: { ...WIDE, py_: 0.7, py: 0.75, pp: 0.05, tp: 0.26, ty: 0.75, tr: -0.2, hy: 0.35, hp: -0.25, px: 0.12, pz: -0.05, gl: 1, gpx: 0.7, gpy: 0.44, gpz: 0.06, el: 0.8, hrx: -0.42, hry: -0.2, hrz: 0.12, er: 0.4, kf: 0.5, kb: 0.7, qb: 0.2 },
  sFloat: { ...WIDE, py_: 0.74, py: 0.6, pp: 0.12, pr: 0, tp: 0.2, ty: 0.4, tr: 0.02, hy: 0.35, hp: -0.2, hlx: 0.5, hly: 0.02, hlz: 0.24, hrx: -0.5, hry: 0.18, hrz: -0.08, el: 0.7, er: 0.9, kf: 0.6, kb: 0.45, bp: -0.05 },
  sPunt: { py_: 0.9, py: 0.5, pp: 0.36, tp: 0.34, ty: 0.35, tr: 0.1, hp: -0.3, by: 0.3, bp: -0.25, br: 0.12, hlx: 0.46, hly: 0.1, hlz: 0.3, hrx: -0.46, hry: 0.34, hrz: -0.14, el: 0.7, er: 1, kf: 0.75, kb: 0.3 },
  sFive: { py_: 1.0, py: 0.6, pp: -0.08, pr: 0.05, tp: -0.2, ty: 0.3, hy: 0.3, hp: 0.0, tr: 0.18, hr: 0.08, pz: 0.68, ffz: 0.98, fbz: 0.42, tf: 0.9, tb: 0.2, hlx: 0.42, hly: -0.36, hlz: -0.02, hrx: -0.42, hry: -0.16, hrz: -0.18, el: 0.4, er: 0.7, kf: 0.6, kb: 0.4, bp: 0.03 },
  /* Ten over, back like a bow. */
  sTen: { py_: 1.06, py: 1.4, pp: -0.12, pr: 0, tp: -0.5, hp: 0.2, ty: 0.05, hy: 0.05, tr: 0.06, hr: 0.1, pz: 1.06, px: 0, ffx: 0.09, fbx: -0.09, ffz: 1.0, fbz: 0.97, tf: 1.45, tb: 1.4, hlx: 0.4, hly: -0.26, hlz: -0.26, hrx: -0.36, hry: -0.36, hrz: -0.3, el: 0.6, er: 0.5, kf: 0.12, kb: 0.0, bp: 0.04 },
};

/* The face is steep and he is not nailed to it: bring him back towards upright by k, over his own feet. */
function plumb(t, sk, k) {
  const n = sk.n, f = sk.f, x = (n.z * f.x - n.x * f.z) * k, z = f.y * k, c = Math.cos(t.py), s = Math.sin(t.py);
  t.px += x * 0.42; t.pz += z * 0.16; t.pp += z * s - x * c; t.pr -= x * s + z * c;
}

/* Fills t with what he is doing in the water. Returns how fast to get there, or 0 if it is not for us to say. */
export function seaPose(rig, sk, t, P) {
  const s = sk.wet, m = s.mode, T = rig.time + rig.own, dt = rig.dt, turn = sk.turn || 0, hard = Math.abs(turn), up = m === "ride";
  rig.sat = m === "paddle" && !s.go && !(s.dive > 0) ? (rig.sat || 0) + dt : 0;
  /* Riders sent over the wire do not say which way they are going. They were pointing that way when they got up. */
  if (up && !(rig.upT >= 0)) { rig.upT = s.t > 0.5 || s.landed ? 1 : 0; rig.sideF = sk.f.z >= 0 ? 1 : -1; } else if (up) rig.upT += dt; else if (m !== "air") rig.upT = -1;
  if (up) rig.sideF += ((sk.f.z >= 0 ? 1 : -1) - rig.sideF) * (1 - Math.exp(-dt * 0.9));
  rig.stiff = m === "paddle";
  if (m === "paddle") {
    if (s.dive > 0) { take(t, P.sDive); return 12; }
    if (rig.sat > 0.9) { take(t, P.sSit); t.py_ += Math.sin(T * 1.3) * 0.012; t.hy = Math.sin(T * 0.37) * 0.6; t.ty = Math.sin(T * 0.37 - 0.5) * 0.2; t.pr = Math.sin(T * 0.9) * 0.05; t.bp += Math.sin(T * 1.3) * 0.02; t.ffz += Math.sin(T * 1.7) * 0.08; t.fbz -= Math.sin(T * 1.7) * 0.08; return 6; }
    /* One arm reaches out in front while the other pulls through under the rail and comes back over, elbow first. */
    take(t, P.sPaddle);
    const w = s.go ? 1 : 0.12, a = T * 5.4, c = Math.cos(a) * w, d = Math.sin(a) * w;
    t.hly = 0.1 + 0.48 * c; t.hlz = 0.14 + 0.38 * d; t.hlx = 0.4 - 0.08 * c; t.el = 0.7 - 0.7 * d;
    t.hry = 0.1 - 0.48 * c; t.hrz = 0.14 - 0.38 * d; t.hrx = -0.4 - 0.08 * c; t.er = 0.7 + 0.7 * d;
    t.pr += 0.06 * c; t.tr += 0.16 * c; t.hr = -0.16 * c; t.hy = -turn * 0.3; t.by = Math.sin(T * 2.1) * 0.012;
    t.ffy += 0.1 + 0.1 * Math.sin(T * 8) * w; t.fby += 0.1 - 0.1 * Math.sin(T * 8) * w;
    return s.go ? 22 : 9;
  }
  if (!up) return 0;
  const left = (s.side || rig.sideF) < 0, lip = turn * (left ? -1 : 1), fast = ss(4, 12, sk.speed); // lip: + turning towards it
  rig.tilt = s.tube || s.float || sk.manual ? 0.15 : s.snap > 0 ? 0.1 : lip > 0 ? 0.5 : 0.2;
  if (rig.upT < 0.46) { take(t, P.sPush); mix(t, P.sPop, ss(0.05, 0.2, rig.upT)); mix(t, P.sRide, ss(0.24, 0.46, rig.upT)); return 24; }
  if (!sk.manual) rig.noseT = 0;
  if (s.tube) { take(t, left ? P.sTubeB : P.sTube); t.py_ += Math.sin(T * 3.1) * 0.015; t.hly += Math.sin(T * 2.3) * 0.05; return 12; }
  if (sk.manual) { // step over, step up, and hang there
    const n = (rig.noseT += dt);
    if (sk.manual.ten) { rig.tenT = (rig.tenT || 0) + dt; take(t, P.sTen); if (rig.tenT < 0.18) { t.ba = 0; t.fby = 0.12; } t.hly += Math.sin(T * 1.7) * 0.05; t.hry -= Math.sin(T * 1.7) * 0.05; t.tp -= Math.sin(T * 1.7) * 0.03; return 9; }
    rig.tenT = 0;
    take(t, P.sFive);
    if (n < 0.24) { t.ffz = 0.36; t.fbz = 0.66; t.fbx = -0.12; t.ba = 0; t.fby = 0.1; t.pz = 0.3; } else if (n < 0.46) { t.fa = 0.2; t.ffy = 0.14; t.fbz = 0.6; t.fbx = -0.08; }
    return n < 0.5 ? 14 : 8;
  }
  const d = rig.dip();
  if (s.float) { take(t, P.sFloat); t.py_ += Math.sin(T * 8) * 0.02; t.hly += Math.sin(T * 4) * 0.06; t.hry += Math.sin(T * 4 + 2) * 0.06; return 13; }
  if (s.snap > 0) { if (!rig.snapped) rig.big = sk.speed > 8; rig.snapped = true; take(t, rig.big ? (left ? P.sLayB : P.sLay) : left ? P.sSnapB : P.sSnap); plumb(t, sk, rig.big ? 0.45 : 0.6); return 19; }
  rig.snapped = false;
  if (s.drag) { take(t, left ? P.sDragB : P.sDrag); t.py_ += Math.sin(T * 1.6) * 0.015; t.hly += left ? 0 : Math.sin(T * 1.6) * 0.03; return 9; }

  /* Everything else is one stance, squashed and wound up by however hard he is turning. */
  const w = ss(0.25, 0.8, hard), along = sk.f.z * (left ? -1 : 1), back = along < 0.05, q = s.q || 0, high = Math.max(ss(0.28, 0.6, q), ss(-0.05, 0.6, -along));
  take(t, P.sTall); mix(t, P.sRide, Math.max(sk.charging ? 1 : 0, 0.45 * fast, ss(0.05, 0.4, hard)));
  if (lip > 0) { mix(t, left ? P.sBottomB : P.sBottom, w * (1 - high)); mix(t, P.sClimb, w * high); } // low off the bottom, long by the top
  else if (back) mix(t, left ? P.sCutB : P.sCut, w); else mix(t, left ? P.sSnapB : P.sSnap, w * ss(0.35, 0.6, q));
  plumb(t, sk, 0.55 * high);
  if (sk.charging) { t.py_ -= 0.16; t.tp += 0.12; t.hly -= 0.1; t.hry -= 0.12; }
  const pump = s.jumpT < 0.3 ? 1 - s.jumpT / 0.3 : 0; if (pump) { t.py_ += 0.16 * pump; t.hly += 0.24 * pump; t.hry += 0.2 * pump; }
  t.py_ += Math.sin(T * 9) * 0.01 * fast + Math.sin(T * 1.7) * 0.012 - 0.24 * d; t.pp += Math.sin(T * 9 + 1) * 0.015 * fast + 0.2 * d; t.hp -= 0.2 * d;
  t.hly += Math.sin(T * 1.7 + 1) * 0.03; t.hry += Math.sin(T * 2.1) * 0.04; t.hrz += Math.sin(T * 1.3) * 0.04;
  return w > 0.3 ? 12 : 8;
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
