/* WHITEOUT — the body kit. Smooth lofted shapes for people, and the clothes that go on them:
   half the hill grew their hair out in a van, the other half have not taken their hood down
   since November. The crowd, the rider and everyone in your crew are dressed from here.
   A figure faces -z. Colour comes in zones, so one shape can be any jacket on anybody. */
import * as THREE from "../vendor/three.module.min.js";
import { hash2 } from "./world.js";

const PI = Math.PI, C = (h) => new THREE.Color(h);
/* zones: main cloth, second cloth, skin, hair, and paint that never changes */
export const Z = { A: 0, B: 1, SKIN: 2, HAIR: 3, FIX: 4 };
/* patterns, in the order the shader knows them */
export const PAT = { PLAIN: 0, TIEDYE: 1, FLANNEL: 2, BAJA: 3, BLOCK: 4, QUILT: 5, CAMO: 6, NORDIC: 7, PATCH: 8 };

/* --- shapes ---------------------------------------------------------------------------- */
/* rings: [y, rx, rz, cx, cz, zone, shade]. A squared-off tube through all of them, smooth all round,
   closed at both ends. arc leaves a gap at the front, for hoods and hair. */
export function loft(rings, n = 8, o = {}) {
  const pos = [], idx = [], zn = [], col = [], p = 2 / (o.sq || 2.3), arc = o.arc || 0, back = !!o.front, m = arc ? n + 1 : n;
  const put = (x, y, z, r) => { pos.push(x, y, z); zn.push(r[5] || 0); const c = r[6] ?? 1; if (c.isColor) col.push(c.r, c.g, c.b); else col.push(c, c, c); };
  rings.forEach((r) => {
    for (let i = 0; i < m; i++) {
      // 0 is the front; an arc runs round the back from one side of the gap to the other
      const a = arc ? (back ? -arc + (2 * arc * i) / n : arc + ((2 * PI - 2 * arc) * i) / n) : ((i + 0.5) / n) * 2 * PI, s = Math.sin(a), c = Math.cos(a);
      put((r[3] || 0) + r[1] * Math.sign(s) * Math.abs(s) ** p, r[0], (r[4] || 0) - r[2] * Math.sign(c) * Math.abs(c) ** p, r);
    }
  });
  const up = rings.length > 1 && rings[1][0] > rings[0][0] ? 1 : -1, tri = (a, b, c) => (up > 0 ? idx.push(a, b, c) : idx.push(a, c, b));
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < (arc ? n : m); i++) {
    const a = j * m + i, b = j * m + ((i + 1) % m), c = a + m, d = b + m;
    if ((rings[j][5] || 0) !== (rings[j + 1][5] || 0) || (rings[j][6] && rings[j][6].isColor && rings[j][6] !== rings[j + 1][6])) continue;
    tri(a, c, b); tri(b, c, d);
  }
  if (!arc) for (const [j, w] of [[0, 1], [rings.length - 1, -1]]) {
    if ((j ? o.open2 : o.open1)) continue;
    const r = rings[j], k = pos.length / 3; put(r[3] || 0, r[0], r[4] || 0, r);
    for (let i = 0; i < n; i++) w > 0 ? tri(k, j * m + i, j * m + ((i + 1) % m)) : tri(k, j * m + ((i + 1) % m), j * m + i);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("zn", new THREE.Float32BufferAttribute(zn, 1));
  g.computeVertexNormals();
  return g;
}
/* a hard-edged piece: buckles, soles, visors */
export function block(w, h, d, x, y, z, zone = 4, c = 0.1) {
  const g = new THREE.BoxGeometry(w, h, d), n = g.attributes.position.count, q = c.isColor ? c : { r: c, g: c, b: c };
  g.translate(x, y, z); g.deleteAttribute("uv");
  g.setAttribute("zn", new THREE.Float32BufferAttribute(new Array(n).fill(zone), 1));
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [q.r, q.g, q.b][i % 3]), 3));
  return g;
}
export function join(list) {
  let v = 0, f = 0;
  for (const g of list) { v += g.attributes.position.count; f += g.index.count; }
  const o = { position: new Float32Array(v * 3), normal: new Float32Array(v * 3), color: new Float32Array(v * 3), zn: new Float32Array(v) }, ix = new Uint16Array(f);
  let a = 0, b = 0;
  for (const g of list) {
    for (const k in o) o[k].set(g.attributes[k].array, a * (k === "zn" ? 1 : 3));
    const s = g.index.array; for (let i = 0; i < s.length; i++) ix[b + i] = s[i] + a;
    a += g.attributes.position.count; b += s.length;
  }
  const out = new THREE.BufferGeometry();
  out.setIndex(new THREE.BufferAttribute(ix, 1));
  for (const k in o) out.setAttribute(k, new THREE.BufferAttribute(o[k], k === "zn" ? 1 : 3));
  return out;
}
const rope = (x, z, y0, y1, r, out, zone, n = 4, beads = 0) => {
  const R = [], k = beads || 4, a = Math.atan2(x, z);
  for (let i = 0; i <= k; i++) { const u = i / k, w = r * (i === k ? 0.45 : beads ? (i % 2 ? 1.2 : 0.8) : 1); R.push([y0 + (y1 - y0) * u, w, w, x + Math.sin(a) * out * u * u, z + Math.cos(a) * out * u * u, zone, 1 - 0.25 * u]); }
  return loft(R, n, { sq: 2 });
};

/* --- the parts ----------------------------------------------------------------------------
   q is how fine: 1 up close, 0 across the lot. Limbs hang from their joint. */
export const U = { THIGH: 0.43, SHIN: 0.45, UARM: 0.28, FARM: 0.27, HIP: 0.9, SHO: 0.55, NECK: 0.74 };
const { A, B, SKIN, HAIR, FIX } = Z, INK = C(0x14181a), SOLE = C(0x3b4144), LIP = C(0x7c4038), BRASS = C(0xb8923e);

export function kit(q) {
  const n = q ? 9 : 6, m = q ? 7 : 5, K = {};
  const cap = (g) => (q ? g : []);
  /* legs: wide shells stacked on the boot, or bare in the sauna */
  K.thigh = loft([[0.06, 0.07, 0.08, 0, 0, A], [0, 0.102, 0.112, 0, 0, A], [-0.2, 0.096, 0.104, 0, 0, A], [-0.36, 0.088, 0.096, 0, -0.004, A, 0.94], [-0.43, 0.084, 0.092, 0, 0, A, 0.86], [-0.49, 0.05, 0.06, 0, 0, A, 0.8]], m);
  const boot = [loft([[-0.27, 0.07, 0.078, 0, 0, B, 0.9], [-0.36, 0.068, 0.1, 0, -0.022, B], [-0.41, 0.066, 0.145, 0, -0.055, B], [-0.445, 0.064, 0.15, 0, -0.058, B, 0.85], [-0.445, 0.07, 0.156, 0, -0.058, FIX, SOLE], [-0.47, 0.07, 0.154, 0, -0.058, FIX, SOLE]], m, { sq: 2.8 }), ...cap([block(0.142, 0.03, 0.06, 0, -0.365, -0.075, FIX, INK)])];
  K.shin = join([loft([[0.05, 0.05, 0.06, 0, 0, A, 0.85], [0, 0.082, 0.09, 0, 0, A, 0.9], [-0.1, 0.08, 0.09, 0, 0.008, A], [-0.24, 0.086, 0.096, 0, 0.004, A], [-0.33, 0.1, 0.116, 0, -0.004, A, 1.04], [-0.375, 0.106, 0.128, 0, -0.012, A, 0.8], [-0.36, 0.07, 0.08, 0, 0, A, 0.4]], m), ...boot]);
  K.thighBare = loft([[0.06, 0.07, 0.08, 0, 0, A], [0, 0.1, 0.108, 0, 0, A], [-0.24, 0.1, 0.108, 0, 0, A], [-0.27, 0.104, 0.112, 0, 0, A, 0.85], [-0.27, 0.07, 0.076, 0, 0, SKIN, 0.85], [-0.4, 0.056, 0.06, 0, 0, SKIN], [-0.47, 0.03, 0.035, 0, 0, SKIN]], m);
  K.shinBare = join([loft([[0.04, 0.03, 0.035, 0, 0, SKIN], [0, 0.055, 0.058, 0, 0, SKIN], [-0.12, 0.056, 0.064, 0, 0.014, SKIN], [-0.3, 0.038, 0.042, 0, 0.004, SKIN], [-0.39, 0.036, 0.046, 0, 0, SKIN]], m), loft([[-0.38, 0.034, 0.05, 0, -0.01, SKIN], [-0.42, 0.042, 0.1, 0, -0.05, SKIN], [-0.45, 0.042, 0.104, 0, -0.052, SKIN, 0.8]], m)]);
  /* arms */
  K.uarm = loft([[0.045, 0.045, 0.05, 0, 0, A], [0, 0.076, 0.082, 0, 0, A], [-0.14, 0.07, 0.076, 0, 0, A], [-0.27, 0.064, 0.07, 0, 0, A, 0.88], [-0.32, 0.035, 0.04, 0, 0, A, 0.8]], m);
  const hand = (z, s) => join([loft([[-0.2, 0.036, 0.034, 0, 0, z, s], [-0.27, 0.036, 0.05, 0, -0.004, z, s], [-0.33, 0.032, 0.05, 0, -0.012, z, s], [-0.37, 0.022, 0.034, 0, -0.018, z, s * 0.85]], m, { sq: 2.6 }), ...cap([loft([[-0.25, 0.017, 0.018, 0, -0.045, z, s], [-0.31, 0.015, 0.016, 0, -0.066, z, s]], 4)])]);
  const sleeve = loft([[0.04, 0.035, 0.04, 0, 0, A, 0.85], [0, 0.063, 0.069, 0, 0, A, 0.88], [-0.12, 0.064, 0.07, 0, 0, A], [-0.21, 0.056, 0.062, 0, 0, A], [-0.235, 0.054, 0.06, 0, 0, A, 0.7]], m);
  K.farm = join([sleeve, hand(B, 1)]); K.farmSkin = join([sleeve, hand(SKIN, 1)]);
  K.uarmBare = loft([[0.045, 0.035, 0.04, 0, 0, SKIN], [0, 0.056, 0.06, 0, 0, SKIN], [-0.12, 0.05, 0.054, 0, 0, SKIN], [-0.27, 0.04, 0.044, 0, 0, SKIN, 0.92], [-0.31, 0.02, 0.02, 0, 0, SKIN]], m);
  K.farmBare = join([loft([[0.03, 0.025, 0.028, 0, 0, SKIN], [0, 0.042, 0.045, 0, 0, SKIN, 0.92], [-0.1, 0.04, 0.043, 0, 0, SKIN], [-0.24, 0.028, 0.03, 0, 0, SKIN]], m), hand(SKIN, 1)]);
  /* tops. Hem at the hips, shoulders at .55 */
  const slack = (hem, w = 1) => loft([[hem, 0.198 * w, 0.146 * w, 0, 0, A, 0.72], [hem + 0.05, 0.206 * w, 0.154 * w, 0, 0, A, 0.92], [0.12, 0.192 * w, 0.146 * w, 0, 0, A], [0.3, 0.2 * w, 0.15 * w, 0, 0.004, A], [0.44, 0.214 * w, 0.142 * w, 0, 0.01, A, 1.04], [0.52, 0.19, 0.118, 0, 0.012, A, 1.04], [0.575, 0.12, 0.092, 0, 0.012, A, 0.98], [0.6, 0.075, 0.075, 0, 0.008, A, 0.7]], n, { sq: 2.7 });
  const collar = (z) => loft([[0.555, 0.09, 0.088, 0, 0.004, z, 0.85], [0.64, 0.082, 0.084, 0, -0.002, z], [0.65, 0.07, 0.072, 0, -0.002, z, 0.5]], m), zip = cap([block(0.012, 0.56, 0.012, 0, 0.27, -0.152, FIX, INK)]);
  const pockets = cap([block(0.1, 0.012, 0.012, -0.1, 0.1, -0.142, FIX, INK), block(0.1, 0.012, 0.012, 0.1, 0.1, -0.142, FIX, INK), block(0.07, 0.012, 0.012, 0.1, 0.4, -0.137, FIX, INK)]);
  const hoodBack = loft([[0.45, 0.07, 0.03, 0, 0.15, A, 0.8], [0.52, 0.115, 0.055, 0, 0.145, A], [0.6, 0.12, 0.062, 0, 0.115, A, 1.05], [0.65, 0.085, 0.04, 0, 0.09, A, 0.7]], m);
  const tee = (y) => loft([[y, 0.185, 0.136, 0, 0, B, 0.8], [y + 0.04, 0.19, 0.14, 0, 0, B], [0, 0.18, 0.134, 0, 0, B, 0.6]], n, { sq: 2.7 });
  K.shell = join([slack(-0.13), collar(A), hoodBack, ...zip, ...pockets]);
  K.hoodie = join([slack(-0.07), hoodBack, tee(-0.2), ...cap([loft([[0.02, 0.12, 0.02, 0, -0.146, A, 0.86], [0.14, 0.1, 0.018, 0, -0.146, A, 0.86]], 6), block(0.009, 0.14, 0.009, -0.035, 0.49, -0.13, FIX, C(0xe8e4d6)), block(0.009, 0.12, 0.009, 0.035, 0.5, -0.13, FIX, C(0xe8e4d6))])]);
  K.puffy = join([loft([[-0.09, 0.17, 0.13, 0, 0, A, 0.7], ...Array.from({ length: 11 }, (_, i) => { const y = -0.07 + i * 0.056, f = i % 2 ? 0.93 : 1.08; return [y, (0.2 + 0.012 * Math.sin((i / 10) * PI)) * f, 0.158 * f, 0, 0.004, A, i % 2 ? 0.68 : 1.05]; }), [0.55, 0.15, 0.11, 0, 0.012, A], [0.6, 0.08, 0.08, 0, 0.008, A, 0.7]], n, { sq: 2.5 }), collar(A), ...zip]);
  /* a flannel or a denim vest, open over a tee */
  K.open = join([slack(-0.1), tee(-0.13), loft([[-0.12, 0.09, 0.149, 0, -0.008, B, 0.9], [0.3, 0.075, 0.151, 0, -0.008, B], [0.5, 0.05, 0.128, 0, -0.006, B, 0.95], [0.57, 0.04, 0.098, 0, -0.004, B, 0.9]], 6, { sq: 3 }), ...cap([block(0.03, 0.05, 0.02, -0.1, 0.38, -0.142, FIX, INK)])]);
  K.poncho = join([loft([[0.6, 0.08, 0.08, 0, 0.006, A, 0.8], [0.565, 0.15, 0.115, 0, 0.01, A], [0.46, 0.255, 0.165, 0, 0.005, A], [0.2, 0.315, 0.215, 0, 0, A], [-0.06, 0.36, 0.255, 0, 0, A, 0.95], [-0.06, 0.362, 0.257, 0, 0, B], [-0.12, 0.37, 0.265, 0, 0, B, 0.9], [-0.1, 0.3, 0.2, 0, 0, B, 0.35]], n), hoodBack]);
  K.tank = join([loft([[-0.1, 0.165, 0.125, 0, 0, A, 0.8], [0.12, 0.155, 0.118, 0, 0, A], [0.3, 0.172, 0.124, 0, 0, A], [0.42, 0.178, 0.12, 0, 0.004, A], [0.42, 0.18, 0.12, 0, 0.004, SKIN, 0.96], [0.5, 0.17, 0.1, 0, 0.01, SKIN], [0.56, 0.1, 0.075, 0, 0.012, SKIN], [0.62, 0.05, 0.054, 0, 0.01, SKIN, 0.9]], n, { sq: 2.5 }), block(0.035, 0.18, 0.2, -0.105, 0.475, 0.005, A, 0.95), block(0.035, 0.18, 0.2, 0.105, 0.475, 0.005, A, 0.95)]);
  /* heads, about the middle of the skull */
  const skull = loft([[-0.2, 0.05, 0.052, 0, 0.022, SKIN, 0.75], [-0.13, 0.05, 0.056, 0, 0.014, SKIN, 0.72], [-0.128, 0.044, 0.05, 0, -0.045, SKIN, 0.86], [-0.1, 0.064, 0.078, 0, -0.026, SKIN, 0.94], [-0.05, 0.079, 0.096, 0, -0.01, SKIN], [0, 0.086, 0.106, 0, 0, SKIN], [0.05, 0.087, 0.108, 0, 0.004, SKIN, 1.03], [0.095, 0.078, 0.096, 0, 0.008, SKIN], [0.13, 0.044, 0.056, 0, 0.012, SKIN]], q ? 10 : 6, { sq: 2.2 });
  K.head = join([skull, loft([[0.022, 0.01, 0.01, 0, -0.106, SKIN], [-0.028, 0.02, 0.026, 0, -0.112, SKIN, 1.05], [-0.042, 0.016, 0.014, 0, -0.106, SKIN, 0.7]], 4), ...cap([
    block(0.034, 0.013, 0.012, -0.034, 0.014, -0.101, FIX, C(0xe9e4da)), block(0.034, 0.013, 0.012, 0.034, 0.014, -0.101, FIX, C(0xe9e4da)), block(0.014, 0.015, 0.014, -0.033, 0.014, -0.102, FIX, INK), block(0.014, 0.015, 0.014, 0.033, 0.014, -0.102, FIX, INK),
    block(0.044, 0.012, 0.014, -0.036, 0.038, -0.103, HAIR, 0.9), block(0.044, 0.012, 0.014, 0.036, 0.038, -0.103, HAIR, 0.9), block(0.05, 0.011, 0.012, 0, -0.072, -0.1, FIX, LIP),
    loft([[-0.03, 0.01, 0.02, -0.088, 0.008, SKIN, 0.85], [0.028, 0.013, 0.026, -0.092, 0.01, SKIN, 0.95]], 4), loft([[-0.03, 0.01, 0.02, 0.088, 0.008, SKIN, 0.85], [0.028, 0.013, 0.026, 0.092, 0.01, SKIN, 0.95]], 4)])]);
  /* hair */
  const mop = (r = 1, y0 = 0.03) => loft([[y0 - 0.05, 0.094 * r, 0.09 * r, 0, 0.034, HAIR, 0.7], [y0, 0.1 * r, 0.108 * r, 0, 0.024, HAIR, 0.85], [0.09, 0.096 * r, 0.112 * r, 0, 0.012, HAIR], [0.135, 0.07 * r, 0.084 * r, 0, 0.012, HAIR, 1.1], [0.155 * r, 0.03, 0.04, 0, 0.012, HAIR, 1.1]], q ? 9 : 6, { sq: 2.1 });
  K.long = join([mop(1.04), loft([[0.06, 0.104, 0.07, 0, 0.05, HAIR], [-0.06, 0.112, 0.068, 0, 0.055, HAIR, 0.95], [-0.2, 0.12, 0.062, 0, 0.085, HAIR, 0.9], [-0.34, 0.112, 0.045, 0, 0.12, HAIR, 0.82], [-0.42, 0.06, 0.025, 0, 0.13, HAIR, 0.7]], m), rope(-0.092, -0.03, 0.04, -0.3, 0.03, 0.03, HAIR, 5), rope(0.092, -0.03, 0.04, -0.27, 0.03, 0.03, HAIR, 5)]);
  K.dreads = join([mop(1.08), ...Array.from({ length: q ? 15 : 8 }, (_, i, N = q ? 15 : 8) => { const a = -2.15 + (4.3 * i) / (N - 1), r = 0.088; return rope(Math.sin(a) * r, Math.cos(a) * r + 0.012, 0.05, -0.2 - 0.16 * hash2(i, 1, 5) - 0.08 * Math.cos(a), q ? 0.017 : 0.026, 0.06 + 0.04 * hash2(i, 2, 5), HAIR); }), ...(q ? [rope(0.03, 0.06, 0.15, 0.02, 0.017, 0.09, HAIR), rope(-0.05, 0.05, 0.15, 0.03, 0.017, 0.08, HAIR)] : [])]);
  K.braids = join([mop(1.03), rope(-0.095, -0.02, 0.0, -0.38, 0.026, 0.045, HAIR, 5, 8), rope(0.095, -0.02, 0.0, -0.38, 0.026, 0.045, HAIR, 5, 8)]);
  K.bun = join([mop(1.03), loft([[0.12, 0.026, 0.026, 0, 0.06, HAIR, 0.7], [0.16, 0.05, 0.05, 0, 0.07, HAIR], [0.2, 0.046, 0.046, 0, 0.075, HAIR, 1.1], [0.225, 0.02, 0.02, 0, 0.075, HAIR]], m), rope(-0.092, -0.03, 0.02, -0.12, 0.014, 0.01, HAIR)]);
  K.curls = loft([[-0.1, 0.09, 0.07, 0, 0.06, HAIR, 0.65], [-0.05, 0.135, 0.11, 0, 0.055, HAIR, 0.8], [0.02, 0.15, 0.13, 0, 0.045, HAIR, 0.95], [0.09, 0.145, 0.15, 0, 0.02, HAIR], [0.16, 0.115, 0.12, 0, 0.012, HAIR, 1.12], [0.2, 0.05, 0.05, 0, 0.012, HAIR, 1.15]], n);
  K.shag = join([mop(1.05), loft([[0.03, 0.1, 0.06, 0, 0.055, HAIR], [-0.08, 0.104, 0.05, 0, 0.075, HAIR, 0.9], [-0.17, 0.075, 0.03, 0, 0.09, HAIR, 0.75]], m), rope(-0.09, -0.03, 0.03, -0.1, 0.022, 0.01, HAIR), rope(0.09, -0.03, 0.03, -0.09, 0.022, 0.01, HAIR)]);
  K.crop = mop(1.02, 0.05);
  K.beardLong = loft([[-0.035, 0.074, 0.05, 0, -0.056, HAIR, 0.9], [-0.09, 0.07, 0.056, 0, -0.062, HAIR], [-0.16, 0.058, 0.044, 0, -0.074, HAIR, 0.95], [-0.24, 0.036, 0.028, 0, -0.082, HAIR, 0.85], [-0.29, 0.012, 0.012, 0, -0.082, HAIR, 0.7]], m);
  K.beard = loft([[-0.035, 0.08, 0.07, 0, -0.034, HAIR, 0.9], [-0.09, 0.072, 0.072, 0, -0.04, HAIR], [-0.14, 0.046, 0.05, 0, -0.054, HAIR, 0.8]], m);
  K.stache = join([rope(-0.012, -0.112, -0.046, -0.075, 0.014, -0.02, HAIR), rope(0.012, -0.112, -0.046, -0.075, 0.014, -0.02, HAIR), loft([[-0.06, 0.03, 0.01, 0, -0.106, HAIR], [-0.045, 0.024, 0.01, 0, -0.108, HAIR]], 5)]);
  /* lids */
  const dome = (y, h, r = 1, cz = 0.012, z = A) => [[y, 0.104 * r, 0.122 * r, 0, cz * 0.5, z, 0.9], [y + h * 0.45, 0.1 * r, 0.118 * r, 0, cz, z], [y + h * 0.8, 0.074 * r, 0.09 * r, 0, cz * 1.4, z, 1.05], [y + h, 0.03 * r, 0.036 * r, 0, cz * 1.6, z, 1.05]];
  const cuff = loft([[0.035, 0.108, 0.127, 0, 0.006, B, 0.8], [0.05, 0.113, 0.132, 0, 0.006, B], [0.085, 0.112, 0.131, 0, 0.006, B], [0.095, 0.1, 0.12, 0, 0.006, B, 0.7]], n, { sq: 2.1 });
  K.beanie = join([loft(dome(0.06, 0.13), n, { sq: 2.1 }), cuff]);
  K.pom = join([loft(dome(0.06, 0.13), n, { sq: 2.1 }), cuff, loft([[0.18, 0.03, 0.03, 0, 0.02, B], [0.21, 0.05, 0.05, 0, 0.02, B], [0.245, 0.046, 0.046, 0, 0.02, B], [0.265, 0.02, 0.02, 0, 0.02, B]], m)]);
  K.slouch = join([loft([[0.04, 0.106, 0.124, 0, 0.004, A, 0.8], [0.09, 0.112, 0.13, 0, 0.014, A], [0.14, 0.108, 0.128, 0, 0.045, A], [0.17, 0.08, 0.1, 0, 0.082, A, 0.95], [0.165, 0.04, 0.05, 0, 0.12, A, 0.8]], n, { sq: 2.1 })]);
  K.bucket = loft([[0.045, 0.165, 0.185, 0, 0.004, A, 0.75], [0.04, 0.168, 0.188, 0, 0.004, A, 1.05], [0.085, 0.112, 0.13, 0, 0.004, A], [0.165, 0.092, 0.108, 0, 0.006, A, 1.02], [0.175, 0.06, 0.07, 0, 0.006, A, 0.95]], n);
  K.trucker = join([loft([[0.045, 0.104, 0.122, 0, 0.004, A, 0.9], [0.12, 0.1, 0.12, 0, 0.004, A], [0.165, 0.07, 0.086, 0, 0.006, A, 1.05], [0.175, 0.03, 0.036, 0, 0.006, A]], n, { sq: 2.2 }), loft([[0.044, 0.085, 0.09, 0, -0.105, B, 0.9], [0.056, 0.085, 0.092, 0, -0.105, B]], m, { sq: 2.8 }), ...cap([block(0.075, 0.05, 0.02, 0, 0.108, -0.112, B, 1)])]);
  K.band = join([loft([[0.045, 0.1, 0.12, 0, 0.012, A, 0.9], [0.055, 0.106, 0.127, 0, 0.012, A], [0.082, 0.106, 0.127, 0, 0.012, A], [0.09, 0.098, 0.118, 0, 0.012, A, 0.9]], n, { sq: 2.1 }), rope(0.02, 0.135, 0.06, -0.1, 0.012, 0.05, A), rope(-0.015, 0.135, 0.06, -0.06, 0.012, 0.05, A)]);
  K.helmet = join([loft([[-0.055, 0.106, 0.09, 0, 0.045, A, 0.7], [0.02, 0.116, 0.122, 0, 0.024, A, 0.92], [0.075, 0.12, 0.138, 0, 0.004, A], [0.14, 0.104, 0.122, 0, 0.006, A, 1.06], [0.18, 0.06, 0.07, 0, 0.008, A, 1.1], [0.19, 0.02, 0.024, 0, 0.008, A, 1.1]], n + 1, { sq: 2.15 }), ...cap([block(0.02, 0.012, 0.1, -0.045, 0.178, 0, FIX, INK), block(0.02, 0.012, 0.1, 0.045, 0.178, 0, FIX, INK), block(0.012, 0.09, 0.014, -0.088, -0.09, -0.02, FIX, INK), block(0.012, 0.09, 0.014, 0.088, -0.09, -0.02, FIX, INK)])]);
  K.hood = loft([[-0.19, 0.12, 0.115, 0, 0.03, A, 0.8], [-0.1, 0.122, 0.132, 0, 0.022, A], [0, 0.125, 0.145, 0, 0.018, A], [0.09, 0.12, 0.145, 0, 0.012, A, 1.03], [0.15, 0.092, 0.115, 0, 0.012, A, 1.06], [0.185, 0.04, 0.05, 0, 0.02, A, 1.05], [0.19, 0.004, 0.006, 0, 0.02, A]], n, { sq: 2.2, arc: 0.62 });
  K.flaps = join([loft(dome(0.05, 0.13, 1.05), n), loft([[0.045, 0.116, 0.034, 0, -0.1, B, 0.9], [0.12, 0.09, 0.03, 0, -0.112, B]], m, { sq: 2.8 }), loft([[0.05, 0.022, 0.06, -0.103, 0.01, B], [-0.07, 0.022, 0.056, -0.104, 0.01, B, 0.95], [-0.12, 0.012, 0.03, -0.098, 0.0, B, 0.8]], m), loft([[0.05, 0.022, 0.06, 0.103, 0.01, B], [-0.07, 0.022, 0.056, 0.104, 0.01, B, 0.95], [-0.12, 0.012, 0.03, 0.098, 0.0, B, 0.8]], m)]);
  /* eyes and mouths */
  const gog = (y) => [loft([[y - 0.035, 0.1, 0.128, 0, 0, FIX, INK], [y + 0.034, 0.1, 0.13, 0, 0, FIX, INK]], 6, { arc: 0.98, front: true, sq: 2.6 }), loft([[y - 0.026, 0.094, 0.136, 0, 0, A, 0.75], [y + 0.004, 0.096, 0.139, 0, 0, A, 1.1], [y + 0.026, 0.094, 0.137, 0, 0, A, 1.35]], 6, { arc: 0.84, front: true, sq: 2.6 })];
  K.goggles = join([...gog(0.014), loft([[-0.004, 0.098, 0.12, 0, 0.004, B], [0.032, 0.1, 0.122, 0, 0.004, B]], n, { open1: true, open2: true })]);
  K.gogUp = join([...gog(0).map((g) => { g.rotateX(-0.3); g.translate(0, 0.098, -0.012); return g; }), loft([[0.075, 0.113, 0.132, 0, 0.01, B], [0.108, 0.111, 0.13, 0, 0.012, B]], n, { open1: true, open2: true })]);
  const lens = (x) => loft([[0, 0.027, 0.027, 0, 0, A, 0.9], [0.008, 0.027, 0.027, 0, 0, A, 1.25]], q ? 8 : 5, { sq: 2 }).rotateX(-PI / 2).translate(x, 0.01, -0.106);
  K.sunnies = join([lens(-0.034), lens(0.034), block(0.02, 0.007, 0.008, 0, 0.018, -0.114, FIX, BRASS), ...cap([block(0.006, 0.008, 0.11, -0.086, 0.02, -0.05, FIX, BRASS), block(0.006, 0.008, 0.11, 0.086, 0.02, -0.05, FIX, BRASS)])]);
  K.shades = join([loft([[-0.018, 0.088, 0.118, 0, 0, A, 0.7], [0.034, 0.09, 0.12, 0, 0, A, 1.25]], 6, { arc: 1.05, front: true, sq: 2.7 })]);
  K.mask = loft([[-0.2, 0.082, 0.088, 0, 0, A, 0.8], [-0.12, 0.078, 0.1, 0, -0.014, A], [-0.045, 0.089, 0.118, 0, -0.006, A], [-0.018, 0.09, 0.121, 0, -0.002, A, 0.92], [-0.02, 0.07, 0.09, 0, 0, A, 0.5]], n, { sq: 2.3 });
  /* odds and ends */
  K.beads = loft([[0.53, 0.09, 0.128, 0, -0.008, B], [0.44, 0.075, 0.156, 0, -0.012, B], [0.425, 0.07, 0.158, 0, -0.012, B, 0.7]], 6, { arc: 1.1, front: true });
  K.pack = join([loft([[0.02, 0.12, 0.06, 0, 0.2, A, 0.8], [0.1, 0.135, 0.075, 0, 0.205, A], [0.36, 0.13, 0.07, 0, 0.2, A], [0.47, 0.09, 0.05, 0, 0.185, A, 1.05]], m, { sq: 3 }), block(0.035, 0.42, 0.02, -0.105, 0.32, -0.145, B, 0.8), block(0.035, 0.42, 0.02, 0.105, 0.32, -0.145, B, 0.8), ...cap([block(0.2, 0.012, 0.02, 0, 0.24, 0.272, B, 0.9)])]);
  return K;
}

/* --- cloth ---------------------------------------------------------------------------------- */
const VPARS = "attribute float zn; varying vec3 vP, vA, vB; varying vec2 vT; varying float vZ;\n#ifdef USE_INSTANCING\nattribute vec3 cA, cB, cC, cD; attribute vec2 pt;\n#else\nuniform vec3 cA, cB, cC, cD; uniform vec2 pt;\n#endif\n";
const VMAIN = "vZ = zn; vT = pt; vB = cB; vA = zn < 0.5 ? cA : zn < 1.5 ? cB : zn < 2.5 ? cC : zn < 3.5 ? cD : vec3( 1.0 );\nvP = position;\n#ifndef USE_INSTANCING\nvP *= vec3( length( modelMatrix[0].xyz ), length( modelMatrix[1].xyz ), length( modelMatrix[2].xyz ) );\n#endif\n";
const FPARS = `varying vec3 vP, vA, vB; varying vec2 vT; varying float vZ;
float hN( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float nN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hN( i ), hN( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hN( i + vec2( 0.0, 1.0 ) ), hN( i + 1.0 ), f.x ), f.y ); }
vec3 cloth() {
  if ( vZ > 1.5 ) return vA;
  vec3 a = vA, b = vB; float s = vT.y, y = vP.y, w = atan( vP.x, -vP.z ) * 0.16; int p = vZ > 0.5 ? 0 : int( vT.x + 0.5 );
  if ( p == 1 ) {
    vec2 c = vec2( w * 1.5, y - 0.26 - 0.08 * s ); float r = length( c ), u = r * 21.0 + atan( c.y, c.x ) * 1.0 + s * 20.0;
    vec3 k = 0.5 + 0.5 * cos( u * 0.8 + s * 9.0 + vec3( 0.0, 2.1, 4.2 ) );
    a = mix( k * k * 0.85 + 0.03, a, 0.25 ); a = mix( a, vec3( 0.75, 0.72, 0.62 ), 0.55 * smoothstep( 0.72, 0.98, sin( u * 1.6 + 2.0 * nN( c * 30.0 ) ) ) );
  } else if ( p == 2 ) {
    vec2 g = fract( vec2( w, y ) * 10.5 + s ); a *= ( g.x < 0.45 ? 0.5 : 1.0 ) * ( g.y < 0.45 ? 0.5 : 1.0 ); a = mix( a, b, 0.7 * max( step( abs( g.x - 0.72 ), 0.06 ), step( abs( g.y - 0.72 ), 0.06 ) ) );
  } else if ( p == 3 ) {
    float g = fract( y * 5.2 + s ), z = fract( y * 26.0 + 0.5 * sin( w * 70.0 ) );
    a = g < 0.3 ? a : g < 0.42 ? b : g < 0.5 ? vec3( 0.62, 0.55, 0.4 ) : g < 0.78 ? a * 0.55 : z < 0.5 ? b : vec3( 0.62, 0.55, 0.4 );
  } else if ( p == 4 ) a = y > 0.33 + 0.25 * abs( w ) ? b : y > 0.3 + 0.25 * abs( w ) ? vec3( 0.02 ) : a;
  else if ( p == 5 ) a *= 0.72 + 0.28 * smoothstep( 0.0, 0.3, abs( fract( y * 9.0 ) - 0.5 ) );
  else if ( p == 6 ) { float k = nN( vec2( w * 1.4, y ) * 17.0 + s * 40.0 ) * 0.65 + nN( vec2( w, y ) * 38.0 - s * 20.0 ) * 0.35; a = k < 0.38 ? a * 0.4 : k < 0.54 ? a : k < 0.68 ? b : a * 0.7; }
  else if ( p == 7 ) { float k = y - 0.3 - 0.03 * abs( fract( w * 16.0 ) * 2.0 - 1.0 ); a = abs( k ) < 0.035 ? b : abs( k - 0.075 ) < 0.013 || abs( k + 0.075 ) < 0.013 ? b : a; }
  else if ( p == 8 ) { vec2 g = vec2( w, y ) * 11.0 + s * 9.0, i = floor( g ), f = fract( g ); float k = hN( i ); a = k < 0.3 ? a : k < 0.55 ? b : k < 0.75 ? a * 0.5 : k < 0.9 ? vec3( 0.55, 0.33, 0.1 ) : vec3( 0.45, 0.1, 0.13 ); a *= min( f.x, f.y ) < 0.08 ? 0.45 : 1.0; }
  // creases: nobody out here owns an iron
  float c = sin( y * 34.0 + 2.2 * sin( w * 60.0 + s * 20.0 ) + vP.z * 14.0 );
  return a * ( 0.9 + 0.13 * c );
}
`;
/* one for the crowd, and one of these each for anybody who can be looked at closely */
export function clothMat(own) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  if (own) m.userData.u = { cA: { value: own.a }, cB: { value: own.b }, cC: { value: own.c }, cD: { value: own.d }, pt: { value: own.p } };
  m.onBeforeCompile = (sh) => {
    if (own) Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = VPARS + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + VMAIN);
    sh.fragmentShader = sh.fragmentShader.replace("void main() {", FPARS + "void main() {").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= cloth();");
  };
  m.customProgramCacheKey = () => (own ? "cloth1" : "clothN");
  return m;
}

/* --- who they are ------------------------------------------------------------------------------- */
const cs = (...a) => a.map(C);
const SKINS = cs(0xe3b596, 0xcf9a74, 0xa66f4b, 0x6f4630, 0xf0cdb2, 0x8a5a3c), MANES = cs(0x2a1d16, 0x4a2f1d, 0x7a4c26, 0xb98645, 0xd9b877, 0x17120f, 0x8f3f1e, 0x9a938a);
const EARTH = cs(0x7a4a2a, 0x8c6a34, 0x4f5f32, 0x6b3a3a, 0x3f5f5a, 0xa8743a, 0x5a4668, 0x9a8a68), LOUD = cs(0xd8452a, 0x17a0a8, 0xf0a820, 0x8a3fb0, 0x35a24a, 0xe05a8a, 0x2f5fc0, 0xe8e4d8), DARKS = cs(0x15191b, 0x2a2f33, 0x33402e, 0x1f2c40, 0x3a2a34, 0x4a4238);
const SHELLS = cs(0x15191b, 0xb0882f, 0x5b6b3a, 0x2f5a63, 0xb8482c, 0xd6d2c4, 0x4a3a6a, 0x23384a, 0x8a8f8a), LENS = cs(0xe08a2a, 0x3fa8c8, 0xc84a8a, 0x7ac84a, 0xd8c04a, 0xb04a2a), ROUND = cs(0xb0602a, 0x2f7a86, 0x7a3f8a, 0x2a2f33), BONE = C(0xd8cfb8), BLACK = C(0x14181a), BROWN = C(0x4a3222);
const P = PAT;

/* Everybody gets one look and keeps it. tribe: 0 hippie, 1 shredder, 2 the ones who have always lived here. */
export function lookFor(id, tribe) {
  const r = (k) => hash2(id, k, 21), of = (a, k) => a[(r(k) * a.length) | 0], t = tribe ?? (r(1) < 0.44 ? 0 : r(1) < 0.88 ? 1 : 2);
  const L = { t, skin: of(SKINS, 2), hc: of(MANES, 3), top: "shell", pat: 0, a: of(SHELLS, 4), b: of(DARKS, 5), lp: 0, la: of(DARKS, 6), lb: BLACK, hat: "", ha: of(LOUD, 7), hb: of(DARKS, 8), hp: 0, eye: "", ea: BLACK, eb: BLACK, mask: null, hair: "shag", beard: "", glove: true, g: BLACK, x: "", s: r(9), w: 0.94 + 0.13 * r(10) };
  const face = r(11);
  if (t === 0) {
    const k = r(12);
    if (k < 0.3) Object.assign(L, { top: r(13) < 0.6 ? "hoodie" : "open", pat: P.TIEDYE, a: of(LOUD, 4), b: r(14) < 0.5 ? of(EARTH, 5) : BONE });
    else if (k < 0.58) Object.assign(L, { top: "hoodie", pat: P.BAJA, a: of(EARTH, 4), b: of(LOUD, 5) });
    else if (k < 0.74) Object.assign(L, { top: "poncho", pat: r(13) < 0.5 ? P.BAJA : P.NORDIC, a: of(EARTH, 4), b: of(LOUD, 5) });
    else if (k < 0.88) Object.assign(L, { top: "open", pat: r(13) < 0.5 ? P.PATCH : P.PLAIN, a: of(EARTH, 4), b: of(LOUD, 5) });
    else Object.assign(L, { top: "puffy", a: of(EARTH, 4), b: BONE });
    L.lp = r(15) < 0.36 ? P.PATCH : r(15) < 0.5 ? P.TIEDYE : 0; L.la = of(EARTH, 6);
    L.lb = r(16) < 0.6 ? BROWN : BLACK;
    L.hair = ["long", "dreads", "long", "braids", "curls", "bun", "dreads"][(r(17) * 7) | 0];
    const b = r(18); L.beard = L.hair === "braids" ? "" : b < 0.34 ? "beardLong" : b < 0.5 ? "beard" : b < 0.56 ? "stache" : "";
    const hh = r(19); L.hat = L.hair === "bun" || L.hair === "curls" ? (hh < 0.6 ? "band" : "") : hh < 0.32 ? "slouch" : hh < 0.52 ? "band" : hh < 0.66 ? "bucket" : hh < 0.76 ? "flaps" : hh < 0.84 ? "pom" : "";
    L.hp = L.hat === "slouch" ? P.BAJA : L.hat === "bucket" && r(20) < 0.6 ? P.TIEDYE : 0;
    if (face < 0.42) { L.eye = "sunnies"; L.ea = of(ROUND, 22); }
    L.glove = r(23) < 0.35; L.g = of(EARTH, 24); L.x = r(25) < 0.4 ? "beads" : r(25) < 0.55 ? "pack" : "";
  } else if (t === 1) {
    const k = r(12);
    if (k < 0.3) Object.assign(L, { top: "shell", pat: P.BLOCK, b: of(r(13) < 0.5 ? LOUD : DARKS, 5) });
    else if (k < 0.5) Object.assign(L, { top: "shell", pat: P.CAMO, a: r(13) < 0.6 ? C(0x5f6a40) : C(0x7d8488), b: r(13) < 0.6 ? C(0x9a8a5c) : BONE });
    else if (k < 0.74) Object.assign(L, { top: "hoodie", b: r(13) < 0.6 ? BONE : of(LOUD, 5) });
    else if (k < 0.86) L.top = "puffy";
    else Object.assign(L, { top: "open", pat: P.FLANNEL, a: of(LOUD, 4), b: BONE });
    L.lp = r(15) < 0.2 ? P.CAMO : 0; if (L.lp) L.la = C(0x5f6a40);
    L.hair = ["shag", "shag", "crop", "long", "curls", "braids", "dreads"][(r(17) * 7) | 0];
    const b = r(18); L.beard = L.hair === "braids" ? "" : b < 0.2 ? "beard" : b < 0.32 ? "stache" : "";
    const hh = r(19);
    if (hh < 0.26) { L.hat = "hood"; L.ha = L.a; L.hb = L.b; L.hair = ""; if (L.top === "poncho") L.top = "hoodie"; }
    else if (hh < 0.48) { L.hat = "helmet"; L.ha = r(20) < 0.6 ? of(DARKS, 7) : of(LOUD, 7); if (L.hair === "curls") L.hair = "shag"; }
    else if (hh < 0.82) L.hat = r(20) < 0.8 ? "beanie" : "pom";
    else L.hat = "trucker";
    if (L.hair === "curls") L.hair = "shag";
    if (face < 0.42) L.eye = "goggles"; else if (face < 0.72 && L.hat !== "hood" && L.hat !== "trucker") L.eye = "gogUp"; else if (face < 0.86) { L.eye = "shades"; L.ea = BLACK; }
    if (L.eye.startsWith("gog")) { L.ea = of(LENS, 22); L.eb = of(r(26) < 0.5 ? LOUD : DARKS, 27); }
    if (r(23) < 0.42) { L.mask = r(28) < 0.6 ? of(DARKS, 24) : of(LOUD, 24); L.beard = ""; }
    L.x = r(25) < 0.22 ? "pack" : "";
  } else {
    // a plaid shirt, a trucker cap, thirty seasons
    Object.assign(L, r(12) < 0.6 ? { top: "open", pat: P.FLANNEL, a: of(LOUD, 4), b: r(13) < 0.5 ? BONE : of(DARKS, 5) } : { top: r(13) < 0.5 ? "puffy" : "shell", pat: r(14) < 0.5 ? P.NORDIC : 0, a: of(EARTH, 4), b: BONE });
    L.la = r(6) < 0.5 ? C(0x3f5670) : of(DARKS, 6); L.lb = BROWN;
    L.hair = r(17) < 0.6 ? "crop" : "shag"; L.beard = r(18) < 0.4 ? "beard" : r(18) < 0.7 ? "stache" : ""; if (r(3) < 0.5) L.hc = MANES[7];
    L.hat = r(19) < 0.5 ? "trucker" : r(19) < 0.8 ? "flaps" : "pom"; L.g = BROWN;
    if (face < 0.25) { L.eye = "shades"; }
  }
  return L;
}

/* The ones you can be. Order is saved and sent to your crew, so only ever add to the end. */
const own = (n, o) => ({ n, look: Object.assign({ t: 1, skin: SKINS[1], hc: MANES[1], top: "shell", pat: 0, a: SHELLS[1], b: BONE, lp: 0, la: DARKS[1], lb: BLACK, hat: "beanie", ha: C(0x8c3a28), hb: C(0x6f2d20), hp: 0, eye: "gogUp", ea: LENS[0], eb: BLACK, mask: null, hair: "shag", beard: "", glove: true, g: BLACK, x: "", s: 0.3, w: 1, board: [0x1f5a63, 0xe0a040, 0xb8482c] }, o) });
export const RIDERS = [
  own("THE LOCAL", { pat: P.BLOCK, a: C(0xb08a35), b: C(0xd9d5c6), mask: C(0x232c2e), eye: "goggles" }),
  own("DRUG RUG", { t: 0, top: "hoodie", pat: P.BAJA, a: C(0x6f3f2a), b: C(0x2f9a8c), hair: "dreads", hc: MANES[2], hat: "band", ha: C(0xd8452a), eye: "sunnies", ea: ROUND[0], beard: "beard", la: C(0x5a5030), glove: false, x: "beads", s: 0.62, board: [0x6b3a7a, 0xf0a820, 0x2f9a8c] }),
  own("TIE DYE", { t: 0, top: "hoodie", pat: P.TIEDYE, a: C(0xe05a8a), b: BONE, hair: "long", hc: MANES[4], hat: "slouch", ha: C(0x8c6a34), hb: C(0x3f5f5a), hp: P.BAJA, eye: "sunnies", ea: ROUND[2], beard: "beardLong", lp: P.PATCH, la: C(0x4f5f32), glove: false, s: 0.15, board: [0xe8b23a, 0xd8452a, 0x2f5fc0] }),
  own("BLACKOUT", { a: C(0x1b2023), b: C(0x3a4246), pat: P.BLOCK, la: C(0x121517), hat: "hood", ha: C(0x1b2023), hair: "", eye: "goggles", ea: C(0xc84a2a), mask: C(0x0f1214), s: 0.4, board: [0x14181a, 0xc84a2a, 0xe8e4d8] }),
  own("BRAIDS", { t: 0, skin: SKINS[4], hair: "braids", hc: MANES[6], hat: "pom", ha: C(0x7a3f8a), hb: C(0xe8c24a), top: "shell", pat: P.NORDIC, a: C(0x7a3f8a), b: C(0xe8c24a), la: C(0x3a2a34), s: 0.7, board: [0xe05a8a, 0xe8e4d8, 0x7a3f8a] }),
  own("LUMBERJACK", { t: 2, top: "open", pat: P.FLANNEL, a: C(0xc0392b), b: BONE, hair: "shag", hc: MANES[0], hat: "trucker", ha: C(0x2f5a3a), hb: BONE, beard: "stache", eye: "shades", ea: BLACK, la: C(0x3f5670), g: BROWN, s: 0.2, board: [0x8a5a2c, 0xe8e4d8, 0x2f5a3a] }),
  own("SIDE COUNTRY", { skin: SKINS[3], hc: MANES[5], pat: P.CAMO, a: C(0x5f6a40), b: C(0x9a8a5c), hat: "helmet", ha: C(0x2a2f33), eye: "goggles", ea: LENS[1], eb: C(0xf0a820), hair: "dreads", mask: C(0xb8482c), la: C(0x4a4238), s: 0.55, board: [0x33402e, 0xf0a820, 0x15191b] }),
  own("NINETY EIGHT", { skin: SKINS[2], hc: MANES[5], hair: "curls", top: "puffy", pat: P.PLAIN, a: C(0x17a0a8), b: C(0xe05a8a), hat: "band", ha: C(0xe05a8a), eye: "goggles", ea: LENS[4], eb: C(0xe05a8a), la: C(0x4a3a8a), lp: 0, s: 0.8, board: [0xe05a8a, 0x17a0a8, 0xf0a820] }),
];
/* what goes on a head, in order: [part, main, second, pattern] */
export function headgear(L) {
  const o = [["head", L.skin, L.skin, 0]];
  if (L.hair) o.push([L.hair, L.skin, L.skin, 0]);
  if (L.beard) o.push([L.beard, L.skin, L.skin, 0]);
  if (L.mask) o.push(["mask", L.mask, L.mask, 0]);
  if (L.hat) o.push([L.hat, L.ha, L.hb, L.hp]);
  if (L.eye) o.push([L.eye, L.ea, L.eb, 0]);
  return o;
}
/* A deck: rounded, turned up at whichever ends are ends. z0..z1 with the nose at -z. */
export function deck(w, z0, z1, o = {}) {
  const N = o.n || 10, th = o.th || 0.03, pos = [], zn = [], col = [], idx = [], rn = o.nose ?? 0.3, rt = o.tail ?? 0.3, up = o.up ?? 0.09;
  for (let i = 0; i <= N; i++) {
    let u = i / N; u = rn && rt ? 0.5 - 0.5 * Math.cos(PI * u) : rn ? u * u * (1.6 - 0.6 * u) : rt ? 1 - (1 - u) ** 2 * (1.6 - 0.6 * (1 - u)) : u; // finer where it curves
    const z = z0 + (z1 - z0) * u, a = rn ? Math.max(0, 1 - (z - z0) / rn) : 0, b = rt ? Math.max(0, 1 - (z1 - z) / rt) : 0, k = Math.max(a, b), hw = (w / 2) * Math.sqrt(Math.max(0.0, 1 - k * k)) + 0.004, y = up * (o.flatTail && b > a ? 0 : k * k);
    const c = o.waist ? 1 - o.waist * (1 - ((2 * (z - z0)) / (z1 - z0) - 1) ** 2) : 1;
    for (const [sx, sy, zz, sh] of [[-1, 1, 0, 1], [1, 1, 0, 1], [1, 0, 1, 1], [-1, 0, 1, 1]]) { pos.push(sx * hw * c, y + sy * th, z); zn.push(zz); col.push(sh, sh, sh); }
  }
  for (let i = 0; i < N; i++) { const p = i * 4, q = p + 4; for (const [a, b] of [[0, 1], [2, 3]]) idx.push(p + a, p + b, q + a, p + b, q + b, q + a); idx.push(p + 1, p + 2, q + 1, p + 2, q + 2, q + 1, p + 3, p, q + 3, p, q, q + 3); }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("zn", new THREE.Float32BufferAttribute(zn, 1));
  g.computeVertexNormals();
  return g;
}
