/* Bigger level pieces: ground, roads, bowls, stairs, coastline. All of it goes through the Builder, so every shape
   is drawn, ridden and (where it has an edge) ground in one call. x is east, z is south, metres. */

import { Vector3 } from "../vendor/three.min.js";
import { SURF } from "./builder.js";

export const V = (x, y, z) => new Vector3(x, y, z);

/* Flat rectangle, cut into tiles so distant parts can be left out. */
export function flat(b, mat, x0, z0, x1, z1, y = 0, o = {}) {
  const step = o.step || 32, nx = Math.max(1, Math.round((x1 - x0) / step)), nz = Math.max(1, Math.round((z1 - z0) / step));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = x0 + ((x1 - x0) * i) / nx, c = x0 + ((x1 - x0) * (i + 1)) / nx, e = z0 + ((z1 - z0) * j) / nz, f = z0 + ((z1 - z0) * (j + 1)) / nz;
    b.quad(mat, V(a, y, f), V(c, y, f), V(c, y, e), V(a, y, e), o);
  }
}

/* Same, following a height profile h(z) that bends only at h.at. Rectangles in `holes` are left out. */
export function field(b, mat, x0, z0, x1, z1, h, o = {}) {
  const holes = (o.holes || []).filter((q) => q[0] < x1 && q[2] > x0 && q[1] < z1 && q[3] > z0);
  const cut = (a, c, list) => [...new Set([a, c, ...list.filter((v) => v > a && v < c)])].sort((m, n) => m - n);
  const zs = cut(z0, z1, [...(h.at || []), ...holes.flatMap((q) => [q[1], q[3]])]), xs = cut(x0, x1, holes.flatMap((q) => [q[0], q[2]]));
  const lift = o.lift || 0, step = o.step || 32;
  for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
    const [a, c, e, f] = [xs[i], xs[i + 1], zs[j], zs[j + 1]], mx = (a + c) / 2, mz = (e + f) / 2;
    if (holes.some((q) => mx > q[0] && mx < q[2] && mz > q[1] && mz < q[3])) continue;
    const nx = Math.max(1, Math.round((c - a) / step)), nz = Math.max(1, Math.round((f - e) / step));
    for (let k = 0; k < nx; k++) for (let m = 0; m < nz; m++) {
      const p = a + ((c - a) * k) / nx, q = a + ((c - a) * (k + 1)) / nx, r = e + ((f - e) * m) / nz, s = e + ((f - e) * (m + 1)) / nz;
      const yr = h(r) + lift, ys = h(s) + lift;
      b.quad(mat, V(p, ys, s), V(q, ys, s), V(q, yr, r), V(p, yr, r), o);
    }
  }
}

/* Height that runs in straight lines between [z, y] pairs. */
export function profile(...pts) {
  const h = (z) => {
    if (z <= pts[0][0]) return pts[0][1];
    for (let i = 0; i + 1 < pts.length; i++) if (z <= pts[i + 1][0]) return pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * (z - pts[i][0])) / (pts[i + 1][0] - pts[i][0]);
    return pts[pts.length - 1][1];
  };
  h.at = pts.map((p) => p[0]);
  return h;
}

/* Smooth curve through points, one every `step` metres or so. */
export function curve(pts, step = 7) {
  const out = [], n = pts.length, at = (i) => pts[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i + 1 < n; i++) {
    const [p, q, r, s] = [at(i - 1), at(i), at(i + 1), at(i + 2)], k = Math.max(1, Math.round(Math.hypot(r[0] - q[0], r[1] - q[1]) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t, c = (m) => 0.5 * (2 * (q[m] || 0) + ((r[m] || 0) - (p[m] || 0)) * t + (2 * (p[m] || 0) - 5 * (q[m] || 0) + 4 * (r[m] || 0) - (s[m] || 0)) * t2 + (3 * (q[m] || 0) - (p[m] || 0) - 3 * (r[m] || 0) + (s[m] || 0)) * t3);
      /* Height eases straight between points so a hill never dips on the way up. */
      out.push([c(0), c(1), (q[2] || 0) + ((r[2] || 0) - (q[2] || 0)) * (t * t * (3 - 2 * t))]);
    }
  }
  out.push([...at(n - 1), 0].slice(0, 3));
  return out;
}

/* A strip of road along points [x, z, y].
   o: hw half width, mat, surf, edge "guard" | "parapet" | "bridge" | "kerb" | null (or [left, right]), name, deck (thickness when it is in the air),
   pier (metres between columns), bank (true: earth slopes down to the forest floor), skip(i, side) to leave a hole in the edge */
export function ribbon(b, pts, o = {}) {
  const hw = o.hw || 5.5, n = pts.length, L = [], R = [], P = [], side = [];
  let run = 0;
  const s = [0];
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)];
    let fx = c[0] - a[0], fz = c[1] - a[1];
    const l = Math.hypot(fx, fz) || 1;
    fx /= l; fz /= l;
    if (i) s.push((run += Math.hypot(p[0] - a[0], p[1] - a[1])));
    const rx = -fz, rz = fx;
    P.push(V(p[0], p[2], p[1])); side.push([rx, rz]);
    L.push(V(p[0] - rx * hw, p[2], p[1] - rz * hw)); R.push(V(p[0] + rx * hw, p[2], p[1] + rz * hw));
  }
  const tile = o.tile || 12, mat = o.mat || "road", surf = o.surf || SURF.road, up = (p, h) => V(p.x, p.y + h, p.z);
  const out = (i, sd, d, y) => { const p = sd > 0 ? R[i] : L[i]; return V(p.x + side[i][0] * d * sd, y === undefined ? p.y : y, p.z + side[i][1] * d * sd); };
  const edges = Array.isArray(o.edge) ? o.edge : [o.edge, o.edge];
  for (let i = 0; i + 1 < n; i++) {
    b.quad(mat, L[i], R[i], R[i + 1], L[i + 1], { surf, uv: [0, s[i] / tile, 1, s[i + 1] / tile], cell: o.cell || 5, tint: o.tint });
    for (const sd of [-1, 1]) {
      const kind = edges[sd > 0 ? 1 : 0];
      const j = sd > 0 ? i + 1 : i, k = sd > 0 ? i : i + 1; // looking outwards: left end, right end
      if (o.bank && Math.max(P[i].y, P[i + 1].y) > 0.02) {
        const w = 1, y0 = o.floor === undefined ? -0.08 : o.floor, d = (q) => 1.4 + (P[q].y - y0) * 1.35;
        b.quad(o.verge || "grass", out(k, sd, 0), out(k, sd, w), out(j, sd, w), out(j, sd, 0), { surf: o.wilds || SURF.woods, tile: 6, cell: 8 });
        b.quad(o.slope || "grass", out(k, sd, d(k), y0), out(j, sd, d(j), y0), out(j, sd, w), out(k, sd, w), { surf: Math.max(P[i].y, P[i + 1].y) < 1.3 ? o.wilds || SURF.woods : SURF.out, tile: 7, cell: 9, tint: [0.92, 0.95, 0.92] });
      }
      if (o.deck) b.quad(o.fascia || "concrete", out(k, sd, 0.3, P[k].y - o.deck), out(j, sd, 0.3, P[j].y - o.deck), out(j, sd, 0.3), out(k, sd, 0.3), { surf: SURF.wall, tile: 6, cell: 7 });
      if (!kind || (o.skip && o.skip(i, sd))) continue;
      EDGE[kind](b, out, i, j, k, sd, P, s, o);
    }
    if (o.deck) b.quad(o.under || "concrete", out(i, 1, 0.3, P[i].y - o.deck), out(i, -1, 0.3, P[i].y - o.deck), out(i + 1, -1, 0.3, P[i + 1].y - o.deck), out(i + 1, 1, 0.3, P[i + 1].y - o.deck), { surf: SURF.wall, tile: 6, cell: 8, tint: [0.7, 0.72, 0.72] });
  }
  /* One grind line per unbroken stretch of edge. */
  for (const sd of [-1, 1]) {
    const kind = edges[sd > 0 ? 1 : 0];
    if (!kind || kind === "kerb") continue;
    let line = [];
    const h = TOP[kind], done = () => { if (line.length > 1) b.rail(line, { kind: kind === "parapet" ? "concrete" : "metal", name: o.name || kind }); line = []; };
    for (let i = 0; i < n; i++) {
      const gone = (q) => q < 0 || q + 1 >= n || (o.skip && o.skip(q, sd));
      if (gone(i - 1) && gone(i)) { done(); continue; }
      line.push(up(out(i, sd, kind === "parapet" ? 0.02 : 0.1), h));
      if (gone(i)) done();
    }
    done();
  }
  if (o.pier) {
    let next = o.pier / 2;
    for (let i = 0; i < n; i++) if (s[i] >= next) {
      next = s[i] + o.pier;
      const g = o.ground ? o.ground(P[i].x, P[i].z) : -2.6;
      if (g === null || P[i].y - o.deck - g < 2.4) continue;
      for (const sd of o.wide ? [-1, 1] : [0]) {
        const x = P[i].x + side[i][0] * sd * (hw - 1), z = P[i].z + side[i][1] * sd * (hw - 1), q = 0.55;
        b.box("concrete", x - q, g, z - q, x + q, P[i].y - o.deck, z + q, { faces: "nsew", tile: 5, cell: 4 });
      }
    }
  }
  return { L, R, P };
}

const TOP = { guard: 0.66, parapet: 0.62, bridge: 0.86 };
const EDGE = {
  guard(b, out, i, j, k, sd, P, s) {
    const lo = 0.3, hi = 0.66, at = (q, y) => { const p = out(q, sd, 0.1); p.y += y; return p; };
    b.quad("guard", at(j, lo), at(k, lo), at(k, hi), at(j, hi), { surf: null, uv: [0, 0, (s[i + 1] - s[i]) / 2, 1], cell: 6 });
    b.quad("guard", at(k, lo), at(j, lo), at(j, hi), at(k, hi), { surf: null, uv: [0, 0, (s[i + 1] - s[i]) / 2, 1], cell: 6, tint: [0.8, 0.8, 0.8] });
    b.quad(null, at(j, 0), at(k, 0), at(k, hi), at(j, hi), { surf: SURF.wall });
    b.quad(null, at(k, 0), at(j, 0), at(j, hi), at(k, hi), { surf: SURF.wall });
    const p = at(i, 0);
    b.box("concrete", p.x - 0.08, p.y - 0.1, p.z - 0.08, p.x + 0.08, p.y + 0.62, p.z + 0.08, { surf: null, faces: "nsew", tint: [0.7, 0.62, 0.52] });
  },
  parapet(b, out, i, j, k, sd) {
    const h = 0.62, at = (q, d, y) => { const p = out(q, sd, d); p.y += y; return p; };
    b.quad("ledge", at(j, 0, 0), at(k, 0, 0), at(k, 0, h), at(j, 0, h), { surf: SURF.wall, tile: 3, cell: 6 });
    b.quad("ledge", at(k, 0.34, 0), at(j, 0.34, 0), at(j, 0.34, h), at(k, 0.34, h), { surf: SURF.wall, tile: 3, cell: 6 });
    b.quad("ledge", at(j, 0, h), at(k, 0, h), at(k, 0.34, h), at(j, 0.34, h), { surf: SURF.concrete, tile: 3, cell: 6, tint: [1.12, 1.12, 1.08] });
  },
  bridge(b, out, i, j, k, sd, P, s, o) {
    const h = 0.86, at = (q, y) => { const p = out(q, sd, 0.1); p.y += y; return p; }, uv = [0, 0, (s[i + 1] - s[i]) / 1.6, 1], m = o.rail || "lattice";
    b.quad(m, at(j, 0), at(k, 0), at(k, h), at(j, h), { surf: SURF.wall, uv, cell: 7 });
    b.quad(m, at(k, 0), at(j, 0), at(j, h), at(k, h), { surf: SURF.wall, uv, cell: 7 });
    b.tube(o.steel || "steelGreen", at(i, h), at(i + 1, h), 0.07, 5, { cell: 8 });
  },
  kerb(b, out, i, j, k, sd) {
    const h = 0.16, at = (q, y) => { const p = out(q, sd, 0); p.y += y; return p; };
    b.quad("concrete", at(j, 0), at(k, 0), at(k, h), at(j, h), { surf: null, tile: 3, cell: 6 });
  },
};

/* Rounded rectangle, clockwise from above starting on the north-west corner, so the inside is on the right. */
export function roundRect(x0, z0, x1, z1, r, n = 4) {
  const out = [], arc = (cx, cz, a) => { for (let i = 0; i <= n; i++) { const t = a + (i / n) * (Math.PI / 2); out.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]); } };
  arc(x0 + r, z0 + r, Math.PI); arc(x1 - r, z0 + r, 1.5 * Math.PI); arc(x1 - r, z1 - r, 0); arc(x0 + r, z1 - r, 0.5 * Math.PI);
  return out;
}

/* Dug-out bowl under a clockwise loop of [x, z]. The lip is at y, the floor H below it. Every facet is its own vert wall. */
export function bowl(b, loop, y, H, o = {}) {
  const n = loop.length, segs = o.segs || 6, R = o.R || H, maxA = Math.acos(Math.max(-1, 1 - H / R)), mat = o.mat || "poolBlue";
  const prof = [];
  for (let i = 0; i <= segs; i++) { const a = maxA * (1 - i / segs); prof.push([R * Math.sin(maxA) - Math.sin(a) * R, y - H + R - Math.cos(a) * R]); }
  const dir = loop.map((p, i) => { const q = loop[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
  const inward = loop.map((_, i) => { const a = dir[(i + n - 1) % n], c = dir[i]; const mx = -a[1] - c[1], mz = a[0] + c[0], l = Math.hypot(mx, mz), k = 1 / Math.max(0.5, (mx * -c[1] + mz * c[0]) / l); return [(mx / l) * k, (mz / l) * k]; });
  const at = (i, r) => { const k = i % n; return V(loop[k][0] + inward[k][0] * prof[r][0], prof[r][1], loop[k][1] + inward[k][1] * prof[r][0]); };
  let u = 0;
  for (let i = 0; i < n; i++) {
    const A = at(i, 0), B = at(i + 1, 0), len = A.distanceTo(B), t = b.tf(V(dir[i][0], 0, dir[i][1])).sub(b.tf(V(0, 0, 0)));
    const zone = { n: V(-t.z, 0, t.x), o: b.tf(A), t, len, H: y + b.xf.y };
    const surf = { id: "concrete", ramp: true, vert: zone, pace: 1.1 };
    b.verts.push(zone);
    let run = 0;
    for (let r = 0; r < segs; r++) {
      const seg = Math.hypot(prof[r + 1][0] - prof[r][0], prof[r + 1][1] - prof[r][1]);
      b.quad(mat, at(i, r + 1), at(i + 1, r + 1), at(i + 1, r), at(i, r), { surf, cell: 2.4, uv: [u / 4, 1 - (run + seg) / 4, (u + len) / 4, 1 - run / 4], tint: o.tint });
      run += seg;
    }
    u += len;
    b.tube("metal", V(A.x, y - 0.01, A.z), V(B.x, y - 0.01, B.z), 0.06, 5, { cell: 6 });
  }
  b.rail([...loop, loop[0]].map(([x, z]) => V(x, y + 0.04, z)), { kind: "coping", name: o.name || null, loop: true });
  /* Floor: strips across, so long pools light properly. */
  const f = loop.map((_, i) => at(i, segs));
  if (o.ears) { for (const t of ears(f.map((p) => [p.x, p.z]))) b.tri(o.floor || mat, ...t.map(([x, z]) => V(x, y - H, z)), { surf: { id: "concrete", ramp: false, pace: 1.1 }, tile: 4 }); return; }
  const c = V(f.reduce((q, p) => q + p.x, 0) / n, y - H, f.reduce((q, p) => q + p.z, 0) / n);
  for (let i = 0; i < n; i++) if (f[i].distanceTo(f[(i + 1) % n]) > 0.05) b.tri(o.floor || mat, c, f[(i + 1) % n], f[i], { surf: { id: "concrete", ramp: false, pace: 1.1 }, tile: 4 });
}

/* Level ground between a rectangle and a rounded loop inside it (same corners). */
export function corners(b, mat, x0, z0, x1, z1, r, y, o = {}, n = 4) {
  const loop = roundRect(x0, z0, x1, z1, r, n), C = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  C.forEach(([cx, cz], k) => { for (let i = 0; i < n; i++) { const p = loop[k * (n + 1) + i], q = loop[k * (n + 1) + i + 1]; b.tri(mat, V(cx, y, cz), V(p[0], y, p[1]), V(q[0], y, q[1]), o); } });
}

/* Steps you see and a ramp the wheels feel. Local: top edge at z = 0, y = h, coming down toward +z. */
export function stairs(b, w, run, h, n, o = {}) {
  const W = w / 2, mat = o.mat || "concrete";
  for (let i = 0; i < n; i++) {
    const z0 = (run / n) * i, z1 = z0 + run / n, y = h - (h / n) * (i + 1), yp = h - (h / n) * i;
    b.quad(mat, V(-W, y, z0), V(W, y, z0), V(W, yp, z0), V(-W, yp, z0), { surf: null, tile: 3, tint: [0.72, 0.74, 0.72], cell: 4 });
    if (i < n - 1) b.quad(mat, V(-W, y, z1), V(W, y, z1), V(W, y, z0), V(-W, y, z0), { surf: null, tile: 3, tint: [1.08, 1.08, 1.05], cell: 4 });
  }
  b.quad(null, V(-W, 0, run), V(W, 0, run), V(W, h, 0), V(-W, h, 0), { surf: SURF.stairs });
  for (const s of o.sides === false ? [] : [-1, 1]) {
    const x = W * s;
    if (s > 0) b.tri(mat, V(x, 0, run), V(x, 0, 0), V(x, h, 0), { surf: SURF.wall, tile: 3 }); else b.tri(mat, V(x, 0, 0), V(x, 0, run), V(x, h, 0), { surf: SURF.wall, tile: 3 });
  }
  const g = (x, z) => (z < 0 ? h : z > run ? 0 : h * (1 - z / run));
  for (const x of o.rails || []) b.handrail([V(x, h + 0.78, -0.9), V(x, h + 0.78, 0), V(x, 0.78, run), V(x, 0.78, run + 0.9)], g, { name: o.name || "handrail", mat: o.railMat });
  for (const s of o.hubbas ? [-1, 1] : []) hubba(b, s * (W + 0.35), run, h, o.name || "hubba");
}

/* Solid ledge that follows a set of stairs down. */
export function hubba(b, x, run, h, name) {
  const w = 0.35, e = 0.5, P = [[-1.6, h + e], [0, h + e], [run, e], [run + 1.4, e]], x0 = x - w, x1 = x + w;
  for (let i = 0; i < 3; i++) {
    const [z0, y0] = P[i], [z1, y1] = P[i + 1];
    b.quad("ledge", V(x0, y1, z1), V(x1, y1, z1), V(x1, y0, z0), V(x0, y0, z0), { surf: { id: "concrete", ramp: i === 1 }, tile: 3, tint: [1.12, 1.12, 1.08], cell: 4 });
    b.quad("concrete", V(x1, 0, z1), V(x1, 0, z0), V(x1, y0, z0), V(x1, y1, z1), { surf: SURF.wall, tile: 3, cell: 4 });
    b.quad("concrete", V(x0, 0, z0), V(x0, 0, z1), V(x0, y1, z1), V(x0, y0, z0), { surf: SURF.wall, tile: 3, cell: 4 });
  }
  b.quad("concrete", V(x0, 0, P[3][0]), V(x1, 0, P[3][0]), V(x1, e, P[3][0]), V(x0, e, P[3][0]), { surf: SURF.wall });
  b.quad("concrete", V(x1, h, P[0][0]), V(x0, h, P[0][0]), V(x0, h + e, P[0][0]), V(x1, h + e, P[0][0]), { surf: SURF.wall });
  for (const q of [x0 + 0.04, x1 - 0.04]) b.rail(P.map(([z, y]) => V(q, y, z)), { kind: "concrete", name });
}

/* Sloped plane between two heights: local, high edge at z = 0. */
export function bank(b, w, run, h, o = {}) {
  const W = w / 2, mat = o.mat || "slab";
  b.quad(mat, V(-W, 0, run), V(W, 0, run), V(W, h, 0), V(-W, h, 0), { surf: o.surf || SURF.bank, tile: 4, cell: o.cell, tint: o.tint });
  if (o.sides === false) return;
  b.tri(o.side || "concrete", V(W, 0, run), V(W, 0, 0), V(W, h, 0), { surf: SURF.wall, tile: 4 });
  b.tri(o.side || "concrete", V(-W, 0, 0), V(-W, 0, run), V(-W, h, 0), { surf: SURF.wall, tile: 4 });
}

/* Coastline: a polygon of [x, z] laid down in 24 metre pieces, with a drop to the water round the outside. */
export function land(b, mat, poly, y, o = {}) {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]), S = o.step || 24, holes = o.holes || [];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const area = poly.reduce((q, p, i) => { const r = poly[(i + 1) % poly.length]; return q + p[0] * r[1] - r[0] * p[1]; }, 0);
  const P = area > 0 ? poly : poly.slice().reverse(); // clockwise from above
  const clip = (pts, axis, v, keep) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], a = (p[axis] - v) * keep >= 0, c = (q[axis] - v) * keep >= 0;
      if (a) out.push(p);
      if (a !== c) { const t = (v - p[axis]) / (q[axis] - p[axis]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return out;
  };
  /* Cut the outline into triangles once, then each triangle into squares: clipping only behaves on convex shapes. */
  const parts = ears(P).map((t) => ({ t, x0: Math.min(...t.map((p) => p[0])), x1: Math.max(...t.map((p) => p[0])), z0: Math.min(...t.map((p) => p[1])), z1: Math.max(...t.map((p) => p[1])) }));
  const cell = (a, c, e, f) => {
    for (const q of parts) {
      if (q.x0 >= e || q.x1 <= a || q.z0 >= f || q.z1 <= c) continue;
      let pts = q.t;
      for (const [axis, v, k] of [[0, a, 1], [0, e, -1], [1, c, 1], [1, f, -1]]) { pts = clip(pts, axis, v, k); if (pts.length < 3) break; }
      for (let i = 1; i + 1 < pts.length; i++) {
        const [m, n, r] = [pts[0], pts[i], pts[i + 1]];
        if (Math.abs((n[0] - m[0]) * (r[1] - m[1]) - (r[0] - m[0]) * (n[1] - m[1])) > 1e-3) b.tri(mat, V(m[0], y, m[1]), V(n[0], y, n[1]), V(r[0], y, r[1]), { surf: o.surf, tile: o.tile || 8, tint: o.tint });
      }
    }
  };
  for (let x = x0; x < x1; x += S) for (let z = z0; z < z1; z += S) {
    const hs = holes.filter((h) => h[0] < x + S && h[2] > x && h[1] < z + S && h[3] > z);
    if (!hs.length) { cell(x, z, Math.min(x1, x + S), Math.min(z1, z + S)); continue; }
    const cx = [...new Set([x, x + S, ...hs.flatMap((h) => [h[0], h[2]]).filter((v) => v > x && v < x + S)])].sort((m, n) => m - n);
    const cz = [...new Set([z, z + S, ...hs.flatMap((h) => [h[1], h[3]]).filter((v) => v > z && v < z + S)])].sort((m, n) => m - n);
    for (let i = 0; i + 1 < cx.length; i++) for (let j = 0; j + 1 < cz.length; j++) {
      const mx = (cx[i] + cx[i + 1]) / 2, mz = (cz[j] + cz[j + 1]) / 2;
      if (!hs.some((h) => mx > h[0] && mx < h[2] && mz > h[1] && mz < h[3])) cell(cx[i], cz[j], cx[i + 1], cz[j + 1]);
    }
  }
  if (o.cliff === null) return;
  /* Rock face down to the tide. */
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 24));
    for (let k = 0; k < n; k++) {
      const m = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], [ax, az] = m(k / n), [bx, bz] = m((k + 1) / n);
      b.quad(o.cliff || "rock", V(bx, -3.4, bz), V(ax, -3.4, az), V(ax, y, az), V(bx, y, bz), { surf: SURF.wall, tile: 6, cell: 8 });
    }
  }
}

/* Ear clipping, small polygons only. Input and output clockwise from above. */
function ears(pts) {
  const p = pts.filter((q, i) => { const r = pts[(i + 1) % pts.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-4; }), out = [];
  const cross = (a, c, e) => (c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]);
  let guard = 60;
  while (p.length > 3 && guard--) {
    let done = false;
    for (let i = 0; i < p.length; i++) {
      const a = p[(i + p.length - 1) % p.length], c = p[i], e = p[(i + 1) % p.length], k = cross(a, c, e);
      if (k < -1e-7) continue;
      if (k > 1e-7 && p.some((q) => q !== a && q !== c && q !== e && cross(a, c, q) > 1e-7 && cross(c, e, q) > 1e-7 && cross(e, a, q) > 1e-7)) continue;
      if (k > 1e-7) out.push([a, c, e]);
      p.splice(i, 1); done = true;
      break;
    }
    if (!done) break;
  }
  if (p.length === 3 && cross(p[0], p[1], p[2]) > 1e-7) out.push([p[0], p[1], p[2]]);
  return out.map(([a, c, e]) => [a, e, c]);
}

/* A cross-section [[x, y], ...] carried along rows of z: snake runs and snow gullies. rows: [z, [[x, y], ...]] going south. */
export function loft(b, rows, o = {}) {
  for (let r = 0; r + 1 < rows.length; r++) {
    const [z0, p] = rows[r], [z1, q] = rows[r + 1];
    for (let i = 0; i + 1 < p.length; i++) {
      const f = o.pick ? o.pick(i, p.length - 1) : { mat: o.mat, surf: o.surf };
      b.quad(f.mat, V(q[i][0], q[i][1], z1), V(q[i + 1][0], q[i + 1][1], z1), V(p[i + 1][0], p[i + 1][1], z0), V(p[i][0], p[i][1], z0), { surf: f.surf, tile: f.tile || 4, cell: f.cell || 4, tint: f.tint });
    }
  }
}
