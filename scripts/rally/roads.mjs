/* Reads the island tiles (data/washout/island) in Node: roads with names, and the height of the ground. */
import { readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const DIR = new URL("../../data/washout/island/", import.meta.url), T = 200, S = 40, TM = 8000;
export const meta = JSON.parse(readFileSync(new URL("island.json", DIR)));
const cache = new Map();
export function tile(tx, ty) {
  const k = tx * 64 + ty; if (cache.has(k)) return cache.get(k); const f = new URL(`${tx}_${ty}.bin`, DIR); if (!existsSync(f)) { cache.set(k, null); return null; }
  const buf = readFileSync(f), gz = buf.readUInt32LE(0), a = gunzipSync(buf.subarray(4, 4 + gz)), hd = new Uint32Array(a.buffer.slice(a.byteOffset, a.byteOffset + 40)), B = a.subarray(40), n = T * T; let o = hd[0];
  const names = ["", ...JSON.parse(B.subarray(o, o + hd[1]).toString("utf8"))]; o += hd[1];
  const h = new Float32Array(n), q = new Int32Array(n); for (let j = 0, i = 0; j < T; j++) for (let c = 0; c < T; c++, i++) { const z = B[i] | (B[i + n] << 8), v = (z >>> 1) ^ -(z & 1); q[i] = v + (c ? q[i - 1] : 0) + (j ? q[i - T] : 0) - (c && j ? q[i - T - 1] : 0); h[i] = q[i] / 2 - 12; }
  const num = () => { let v = 0, s = 1, b; do { b = B[o++]; v += (b & 127) * s; s *= 128; } while (b & 128); return v % 2 ? -(v + 1) / 2 : v / 2; }, poly = () => { const m = num(), P = []; let x = 0, y = 0; for (let i = 0; i < m; i++) { x += num(); y += num(); P.push([tx * TM + x / 2, ty * TM + y / 2]); } return P; };
  const ways = []; for (let i = 0; i < hd[2]; i++) { const kd = B[o++]; ways.push({ k: kd, n: names[num()], P: poly() }); }
  const t = { h, ways }; cache.set(k, t); return t;
}
export function high(x, d) { // plain bilinear: good enough to pick a road by
  const u = x / S - 0.5, v = d / S - 0.5, i = Math.floor(u), j = Math.floor(v), at = (a, b) => { const t = tile(Math.floor(a / T), Math.floor(b / T)); return t ? t.h[(b % T) * T + (a % T)] : 0; }, f = u - i, g = v - j;
  return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
}
export const len = (P) => { let s = 0; for (let i = 1; i < P.length; i++) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return s; };
/* the pieces of one road, end to end, across tile edges */
export function chains(ways) {
  const left = ways.map((w) => w.P.slice()), out = [], near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 6;
  while (left.length) { let c = left.pop(), go = true; while (go) { go = false; for (let i = 0; i < left.length; i++) { const p = left[i]; let q = null; if (near(c[c.length - 1], p[0])) q = c.concat(p.slice(1)); else if (near(c[c.length - 1], p[p.length - 1])) q = c.concat(p.slice(0, -1).reverse()); else if (near(c[0], p[p.length - 1])) q = p.concat(c.slice(1)); else if (near(c[0], p[0])) q = p.slice().reverse().concat(c.slice(1)); if (q) { c = q; left.splice(i, 1); go = true; break; } } } out.push(c); }
  return out;
}
/* every `step` metres along */
export function walk(P, step) { const out = [P[0].slice()]; let need = step; for (let i = 1; i < P.length; i++) { let [x, d] = P[i - 1]; const [X, D] = P[i]; let l = Math.hypot(X - x, D - d); while (l >= need) { x += ((X - x) * need) / l; d += ((D - d) * need) / l; out.push([x, d]); l = Math.hypot(X - x, D - d); need = step; } need -= l; } return out; }
