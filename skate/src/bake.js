/* Offline-style vertex light, done the first time a square of the map is needed: sky visibility, one soft sun, three strip lights in the bay. */

import { BufferAttribute, BufferGeometry, Mesh } from "../vendor/three.min.js";
import { U } from "./ps1.js";

const DIRS = [];
for (let i = 0; i < 11; i++) {
  const t = (i + 0.5) / 11, r = Math.sqrt(t), a = i * 2.39996;
  DIRS.push([Math.cos(a) * r, Math.sqrt(1 - t), Math.sin(a) * r]);
}
const LAMPS = [[0, 8, -43], [0, 8, -38.5], [0, 7.6, -34.5]];

export function bakeGroup(col, g) {
  const n = g.pos.length / 3;
  const out = new Float32Array(n * 3);
  const cache = new Map();
  const sun = U.uSun.value;
  for (let i = 0; i < n; i++) {
    const o = i * 3, t = i * 4;
    const nx = g.nrm[o], ny = g.nrm[o + 1], nz = g.nrm[o + 2];
    let l;
    if (!g.tint[t + 3]) l = [1, 1, 1];
    else {
      const px = g.pos[o], py = g.pos[o + 1], pz = g.pos[o + 2];
      const key = `${px.toFixed(2)},${py.toFixed(2)},${pz.toFixed(2)},${nx.toFixed(1)},${ny.toFixed(1)},${nz.toFixed(1)}`;
      l = cache.get(key);
      if (!l) cache.set(key, (l = light(col, sun, px + (g.ctr[o] - px) * 0.06 + nx * 0.07, py + (g.ctr[o + 1] - py) * 0.06 + ny * 0.07, pz + (g.ctr[o + 2] - pz) * 0.06 + nz * 0.07, nx, ny, nz)));
    }
    out[o] = g.tint[t] * l[0];
    out[o + 1] = g.tint[t + 1] * l[1];
    out[o + 2] = g.tint[t + 2] * l[2];
  }
  return out;
}

function light(col, sun, x, y, z, nx, ny, nz) {
  /* Basis around the normal */
  const ax = Math.abs(ny) > 0.9 ? 1 : 0, ay = Math.abs(ny) > 0.9 ? 0 : 1;
  let ux = ay * nz, uy = -ax * nz, uz = ax * ny - ay * nx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux;
  let sky = 0;
  for (const [a, b, c] of DIRS) {
    const dx = ux * a + nx * b + wx * c, dy = uy * a + ny * b + wy * c, dz = uz * a + nz * b + wz * c;
    const h = col.ray(x, y, z, dx, dy, dz, 10);
    sky += h ? Math.min(1, h.t / 10) * 0.45 : 0.72 + 0.28 * Math.max(0, dy);
  }
  sky /= DIRS.length;
  let s = nx * sun.x + ny * sun.y + nz * sun.z;
  if (s > 0 && col.ray(x, y, z, sun.x, sun.y, sun.z, 40, true)) s = 0;
  s = Math.max(0, s);
  let r = sky * 0.86 + s * 0.42 + 0.06, g = sky * 0.9 + s * 0.4 + 0.07, b = sky * 0.89 + s * 0.34 + 0.075;
  if (z < -31 && z > -47 && x > -28 && x < 28) {
    for (const [lx, ly, lz] of LAMPS) {
      const dx = lx - x, dy = ly - y, dz = lz - z, d = Math.hypot(dx, dy, dz);
      const k = Math.max(0.12, (dx * nx + dy * ny + dz * nz) / d) * 1.5 / (1 + d * d * 0.07);
      if (z > -32.2 && nz > 0.5) continue;
      r += k * 0.82; g += k * 0.95; b += k * 0.84;
    }
  }
  return [r, g, b];
}

export function toMesh(g, colours, material) {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(g.pos), 3));
  geo.setAttribute("normal", new BufferAttribute(new Float32Array(g.nrm), 3));
  geo.setAttribute("uv", new BufferAttribute(new Float32Array(g.uv), 2));
  geo.setAttribute("aCol", new BufferAttribute(colours, 3));
  geo.setIndex(g.idx.length > 65000 ? new BufferAttribute(new Uint32Array(g.idx), 1) : new BufferAttribute(new Uint16Array(g.idx), 1));
  const m = new Mesh(geo, material);
  m.matrixAutoUpdate = false;
  m.frustumCulled = false;
  return m;
}
