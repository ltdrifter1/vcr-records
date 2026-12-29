/* WHITEOUT — what stands on Mount Cain: trees stacked with storm snow, old growth,
   and the terrain park. Shapes only; where they go is decided in cain.js. */
import * as THREE from "../vendor/three.module.min.js";
import { PAL, hash2, paint, merge, box, flat, sstep } from "./world.js";

const LOAD = new THREE.Color(0xffffff), UNDER = new THREE.Color(0x8ea5b4), DARK = new THREE.Color(0x1c3026), BARK = new THREE.Color(0x4b3427);

/* A star of drooping boughs: tips out and down, notches in and up. */
function star(r, y, h, n, rot, droop, notch, col, seed) {
  const pos = [], c = [], t = new THREE.Color(), ring = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, tip = i % 2 === 0, k = r * (tip ? 0.88 + 0.24 * hash2(i, seed, 7) : notch);
    ring.push([Math.cos(a) * k, y - (tip ? droop * (0.7 + 0.6 * hash2(i, seed, 8)) : 0), Math.sin(a) * k, tip]);
  }
  for (let i = 0; i < n * 2; i++) {
    const a = ring[i], b = ring[(i + 1) % (n * 2)];
    for (const v of [[0, y + h, 0, 2], b, a]) { pos.push(v[0], v[1], v[2]); col(t, v[3] === 2 ? 1 : v[3] ? 0 : 0.35); c.push(t.r, t.g, t.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  return g;
}
/* One tier: needles showing at the edge of a slab of storm snow. */
function tier(parts, y, r, h, n, rot, seed) {
  parts.push(star(r * 0.99, y + h * 0.24, h * 0.5, n, rot, h * 0.3, 0.7, (t, k) => (k ? t.copy(DARK) : t.copy(PAL.pine2).lerp(UNDER, 0.3)), seed));
  parts.push(star(r * 0.98, y + h * 0.36, h * 0.66, n, rot, h * 0.27, 0.66, (t, k) => t.copy(UNDER).lerp(LOAD, 0.12 + 0.88 * Math.min(1, k * 1.4)), seed));
}
/* Hemlock and yellow cedar after a metre of snow. Unit height. */
export function loadedTree() {
  const p = [], trunk = new THREE.CylinderGeometry(0.014, 0.024, 0.16, 5, 1, true);
  trunk.translate(0, 0.07, 0);
  p.push(paint(trunk, flat(PAL.trunk)));
  [[0.17, 0.05], [0.165, 0.17], [0.148, 0.29], [0.128, 0.41], [0.106, 0.53], [0.082, 0.65], [0.056, 0.77], [0.03, 0.87]].forEach(([r, y], i) => tier(p, y, r, 0.19 - i * 0.008, 5, i * 0.83, i));
  return merge(p);
}
/* The same tree from a couple of hundred metres off. */
export function loadedTreeFar() {
  const p = [];
  [[0.165, 0.06, 0.4], [0.135, 0.28, 0.36], [0.095, 0.5, 0.32], [0.05, 0.74, 0.26]].forEach(([r, y, h], i) => {
    p.push(star(r, y + 0.02, h * 0.5, 3, i * 0.9, 0.05, 0.75, (t, k) => t.copy(DARK), i));
    p.push(star(r * 0.97, y + 0.06, h * 0.8, 3, i * 0.9, 0.05, 0.75, (t, k) => t.copy(UNDER).lerp(LOAD, 0.2 + 0.8 * k), i));
  });
  return merge(p);
}
/* Up top the wind plasters them until there is no tree left to see. */
export function snowGhost() {
  const p = [];
  [[0, 0.17, 0.2, 0.24, 0], [0.03, 0.4, 0.165, 0.2, 1], [-0.02, 0.61, 0.13, 0.18, 2], [0.03, 0.8, 0.085, 0.16, 3]].forEach(([x, y, r, h, k]) => {
    const g = new THREE.IcosahedronGeometry(1, 0);
    g.rotateY(k * 1.1); g.scale(r, h, r); g.translate(x, y, x * 0.5);
    p.push(paint(g, (t, a, b, c, cx, cy) => { const f = (cy - y) / h; t.copy(LOAD).lerp(f < -0.4 ? DARK : UNDER, f < -0.4 ? 0.75 : f < 0.1 ? 0.35 : 0); }));
  });
  return merge(p);
}
/* The 3 O'Clock Trees: trunks you could park a truck behind, first limbs way over your head. */
export function oldGrowth() {
  const p = [], R = 0.034;
  const trunk = new THREE.CylinderGeometry(R * 0.35, R, 0.86, 8, 5, true);
  trunk.translate(0, 0.43, 0);
  // snow blown onto the weather side, and bark in strips
  p.push(paint(trunk, (t, x, y, z) => { const a = Math.atan2(z, x); t.copy(BARK).multiplyScalar(0.72 + 0.5 * hash2(Math.round(a * 3), 2, 5)); if (Math.cos(a - 0.7) > 0.55) t.lerp(LOAD, 0.8); }));
  const root = new THREE.ConeGeometry(R * 2.5, 0.07, 8, 1, true);
  root.translate(0, 0.02, 0);
  p.push(paint(root, (t, x, y) => t.copy(LOAD).lerp(BARK, y > 0.04 ? 0.6 : 0)));
  for (let i = 0; i < 11; i++) { const f = i / 10; tier(p, 0.3 + f * 0.6, 0.125 * (1 - f * 0.74) * (0.84 + 0.32 * hash2(i, 1, 4)), 0.135 - 0.04 * f, 6, i * 0.9, i + 20); }
  // a couple of dead lower limbs, each with its own drift
  for (const [a, y] of [[0.4, 0.2], [2.9, 0.25], [4.6, 0.16]]) {
    const l = box(0.06, 0.006, 0.006, 0.045, y, 0, flat(BARK)), q = box(0.05, 0.007, 0.012, 0.048, y + 0.006, 0, flat(LOAD));
    for (const g of [l, q]) { g.rotateY(-a); p.push(g); }
  }
  return merge(p);
}

/* --- the terrain park -------------------------------------------------------------------
   Ours, not the hill's: it stands where the Bunny Hill is. Two lanes, measured down the
   fall line: jumps on the right as you drop in, steel on the left. */
export const KICKERS = [
  { o: 9, hw: 4.2, s: 16, ramp: 9, h: 1.8, table: 7, land: 11 },
  { o: 9, hw: 4.6, s: 60, ramp: 10, h: 2.5, table: 9, land: 13 },
  { o: 9, hw: 5.2, s: 108, ramp: 11, h: 3.2, table: 11, land: 15 },
];
export const RAILS = [
  { n: "BOX", o: -4, s: 20, e: 32, h: 0.5, w: 0.62 },
  { n: "DOWN RAIL", o: -4, s: 52, e: 68, h: 0.95, w: 0.2 },
  { n: "FLAT BOX", o: -8, s: 92, e: 104, h: 0.7, w: 0.62 },
  { n: "LONG RAIL", o: -3, s: 110, e: 138, h: 1.05, w: 0.2 },
];
export function parkProfile(o, s) {
  let y = 0;
  for (const k of KICKERS) {
    const side = 1 - sstep((Math.abs(o - k.o) - k.hw) / 2.4), t = s - k.s;
    if (side <= 0 || t < 0) continue;
    if (t < k.ramp) y += side * k.h * Math.pow(t / k.ramp, 2.1);
    else if (t < k.ramp + k.table) y += side * (k.h - 0.7);
    else if (t < k.ramp + k.table + k.land) y += side * (k.h - 0.7) * (1 - sstep((t - k.ramp - k.table) / k.land));
  }
  // rollers across the steel lane, to pump
  if (o < 1 && o > -13) for (const c of [42, 77]) { const q = Math.abs(s - c) / 5; if (q < 1) y += 0.8 * (1 - q * q) * (1 - q * q); }
  return y;
}
export function railGeo(r, L) {
  const wide = r.w > 0.4, top = new THREE.Color(wide ? 0xd9683a : 0xdcc57c), leg = new THREE.Color(0x2c3436), p = [];
  p.push(box(r.w, 0.12, L, 0, -0.06, 0, flat(top)));
  if (wide) p.push(box(r.w * 0.92, r.h + 0.3, L * 0.98, 0, -r.h / 2 - 0.27, 0, flat(new THREE.Color(0x1f5a63))));
  else for (let z = -L / 2 + 0.8; z <= L / 2 - 0.7; z += 3.2) p.push(box(0.1, r.h + 0.5, 0.1, 0, -r.h / 2 - 0.35, z, flat(leg)));
  return merge(p);
}
