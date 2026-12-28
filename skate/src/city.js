/* Vancouver, south of the inlet. Every block is a few calls to the pieces in shapes.js and props.js, plus whatever
   makes that corner of town worth a detour. */

import { SURF } from "./builder.js";
import { V, bank, bowl, corners, curve, field, flat, land, profile, ribbon, roundRect, stairs } from "./shapes.js";
import { bench, building, bus, car, card, drum, dumpster, funbox, globes, house, hydrant, kick, lamp, ledge, log, planter, rack, rail, sign, special, train, tree } from "./props.js";
import { CITY, HOLES, ROADS, SPOTS, STANLEY, region } from "./places.js";
import { seeded } from "./tape.js";

export const S = profile([134, 0], [168, 5], [180, 5], [218, 12]); // the climb south
const FLAT = () => 0;
const PI = Math.PI;
const PAINT = [[1, 1, 1], [0.92, 0.72, 0.62], [0.72, 0.86, 0.84], [0.9, 0.86, 0.66], [0.66, 0.72, 0.78], [0.78, 0.86, 0.7], [0.62, 0.64, 0.62]];
const CARS = [[1, 1, 1], [0.86, 0.5, 0.42], [0.5, 0.68, 0.7], [0.86, 0.76, 0.5], [0.42, 0.46, 0.46], [0.62, 0.72, 0.56], [0.8, 0.8, 0.78]];
export const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];
export const signFor = (id) => SPOTS.findIndex((s) => s.id === id);

const STYLE = {
  glass: { wall: "glass", tile: 8, storey: 8, shop: "shops" },
  green: { wall: "glass", tile: 8, storey: 8, shop: "shops", tint: [0.86, 1.02, 0.96] },
  slabs: { wall: "tower", tile: 8, storey: 8, shop: "shops" },
  office: { wall: "office", tile: 8, storey: 8, shop: "shops" },
  brick: { wall: "heritage", tile: 6, storey: 4, shop: "shops", cap: "concrete" },
  tan: { wall: "heritage", tile: 6, storey: 4, shop: "shops", cap: "concrete", tint: [1.16, 1.12, 1] },
  red: { wall: "heritage", tile: 6, storey: 4, shop: "shops", cap: "paintRed", tint: [1.05, 0.86, 0.8] },
  shed: { wall: "corrAqua", tile: 4, storey: 4 },
  rust: { wall: "corrRust", tile: 4, storey: 4 },
};

export function city(b) {
  ground(b);
  roads(b);
  plaza(b);
  viaducts(b);
  gastown(b);
  chinatown(b);
  waterfront(b);
  downtown(b);
  robson(b);
  falseCreek(b);
  science(b);
  granville(b);
  kits(b);
  expoLine(b);
  east(b);
  port(b);
  hastings(b);
  leeside(b);
  lotEdges(b);
  south(b);
  hilltop(b);
  stanley(b);
}

/* ---- laying it out ---- */

const ROAD = { surf: SURF.road, tile: 6, cell: 6 };

function ground(b) {
  land(b, "rock", CITY, -0.1, { surf: SURF.out, holes: [HOLES.kits, HOLES.hastings, HOLES.lot, [-310, 100, 226, 266], [-430, -50, 226, 60]] });
  land(b, "forest", STANLEY, -0.1, { surf: SURF.grass });
  field(b, "tarmac", -430, -50, -202, 52, FLAT, ROAD);
  field(b, "tarmac", -202, -50, 226, 100, FLAT, { ...ROAD, holes: [HOLES.lot, HOLES.hastings] });
  field(b, "pavers", -430, -84, -125, -50, FLAT, { surf: SURF.walk, tile: 3.4, cell: 6 });
  field(b, "tarmac", -125, -84, 226, -50, FLAT, { ...ROAD, holes: [HOLES.lot] });
  field(b, "tarmac", -310, 100, 226, 266, S, ROAD);
  field(b, "tarmac", -344, 100, -310, 192, FLAT, ROAD);
  /* where the hill has been cut away */
  for (let z = 134; z < 192; z += 8) { const e = Math.min(192, z + 8), h = (q) => (q < 134 ? 0 : S(q)); b.quad("blockwork", V(-310, 0, z), V(-310, 0, e), V(-310, h(e), e), V(-310, h(z), z), { surf: SURF.wall, tile: 4 }); }
}

/* Raised block with a kerb the wheels ignore. */
function block(b, x0, z0, x1, z1, h = FLAT, o = {}) {
  const K = 0.15;
  field(b, o.mat || "sidewalk", x0, z0, x1, z1, h, { surf: SURF.walk, tile: 4, lift: K, cell: 5, holes: o.holes });
  const cut = [z0, ...(h.at || []).filter((v) => v > z0 && v < z1), z1], k = { surf: null, tile: 4, cell: 8, tint: [1.1, 1.1, 1.06] };
  for (const [z, s] of [[z0, -1], [z1, 1]]) { const y = h(z); if (s > 0) b.quad("concrete", V(x0, y, z), V(x1, y, z), V(x1, y + K, z), V(x0, y + K, z), k); else b.quad("concrete", V(x1, y, z), V(x0, y, z), V(x0, y + K, z), V(x1, y + K, z), k); }
  for (let i = 0; i + 1 < cut.length; i++) {
    const [p, q] = [cut[i], cut[i + 1]], a = h(p), c = h(q);
    b.quad("concrete", V(x1, c, q), V(x1, a, p), V(x1, a + K, p), V(x1, c + K, q), k);
    b.quad("concrete", V(x0, a, p), V(x0, c, q), V(x0, c + K, q), V(x0, a + K, p), k);
  }
}

/* Fill a strip along x with buildings of the given styles, shoulder to shoulder. */
function terrace(b, r, x0, z0, x1, z1, y, styles, lo, hi, wide = 13) {
  let x = x0;
  while (x < x1 - 3) {
    let w = Math.min(x1 - x, wide * (0.7 + r() * 0.6));
    if (x1 - x - w < wide * 0.5) w = x1 - x;
    const st = STYLE[pick(r, styles)];
    building(b, x, z0, x + w, z1, y, lo + r() * (hi - lo), { ...st, tint: st.tint || pick(r, [[1, 1, 1], [1.05, 1.02, 0.96], [0.92, 0.95, 0.95], [1.02, 0.94, 0.9]]), shopTint: pick(r, [[1, 1, 1], [0.95, 1, 0.98], [1.04, 0.98, 0.94]]) });
    x += w;
  }
}

const SIDE = { n: [0, -1, PI], s: [0, 1, 0], e: [1, 0, PI / 2], w: [-1, 0, -PI / 2] };

/* Things along a pavement. Keeps to the outer three metres, so there is always a clean line down the middle of the road. */
function kerbside(b, r, x0, z0, x1, z1, side, h = FLAT, o = {}) {
  const [, , yaw] = SIDE[side], along = side === "n" || side === "s", len = along ? x1 - x0 : z1 - z0, K = 0.15;
  const put = (t, d, L, fn) => {
    const x = along ? x0 + t : side === "e" ? x1 - d : x0 + d, z = along ? (side === "s" ? z1 - d : z0 + d) : z0 + t;
    const y0 = h(z - (along ? 0 : L / 2)), y1 = h(z + (along ? 0 : L / 2));
    if (Math.abs(y0 - y1) > 0.12) { if (L > 6) sloped(b, x, z - L / 2, z + L / 2, h); return; }
    b.at(x, h(z) + K, z, yaw, fn);
  };
  let t = 5 + r() * 4;
  while (t < len - 7) {
    const k = r();
    if (k < 0.2) { put(t + 3, 1.5, 6, () => ledge(b, 6 + r() * 3, 0.8, 0.42)); t += 13; }
    else if (k < 0.36) { put(t + 2, 1.4, 2.4, () => bench(b, 2.6)); t += 7; }
    else if (k < 0.5) { put(t + 3.4, 1.5, 7, () => planter(b, 7, 1.5, 0.5)); t += 13; }
    else if (k < 0.6) { put(t + 2, 1.3, 3, () => rack(b, 4)); t += 8; }
    else if (k < 0.68) { put(t + 1, 1, 0.4, () => hydrant(b)); t += 6; }
    else if (k < 0.8) { put(t + 3, 1.6, 5, () => rail(b, 6, 0.5, { mat: pick(r, ["railYellow", "railRed", "metal"]) })); t += 12; }
    else { put(t, 0.9, 0.5, () => lamp(b)); if (o.trees !== false) put(t + 5, 1.1, 0.5, () => tree(b, pick(r, o.trees || ["maple", "maple", "cherry"]), 0, 0, 0, 5 + r() * 3, 0.95 + r() * 0.1)); t += 11; }
  }
}

/* Ledge that runs down a hill beside the pavement: the reason to take Main Street. */
function sloped(b, x, z0, z1, h) {
  const w = 0.4, e = 0.45, a = h(z0), c = h(z1);
  b.quad("ledge", V(x - w, c + e, z1), V(x + w, c + e, z1), V(x + w, a + e, z0), V(x - w, a + e, z0), { surf: { id: "concrete", ramp: false }, tile: 3, tint: [1.12, 1.12, 1.08], cell: 4 });
  b.quad("concrete", V(x + w, c, z1), V(x + w, a, z0), V(x + w, a + e, z0), V(x + w, c + e, z1), { surf: SURF.wall, tile: 3 });
  b.quad("concrete", V(x - w, a, z0), V(x - w, c, z1), V(x - w, c + e, z1), V(x - w, a + e, z0), { surf: SURF.wall, tile: 3 });
  b.quad("concrete", V(x - w, c, z1), V(x + w, c, z1), V(x + w, c + e, z1), V(x - w, c + e, z1), { surf: SURF.wall });
  b.quad("concrete", V(x + w, a, z0), V(x - w, a, z0), V(x - w, a + e, z0), V(x + w, a + e, z0), { surf: SURF.wall });
  for (const s of [-w + 0.03, w - 0.03]) b.rail([V(x + s, a + e, z0), V(x + s, c + e, z1)], { kind: "concrete", name: "hill ledge" });
}
export { sloped, kerbside, block, terrace, STYLE };

/* Centre lines and the odd parked car. `clear` keeps cars out of junctions and landing strips. */
export function roads(b, where = "city", y = (z) => S(z)) {
  const r = seeded(77 + where.length);
  ROADS.forEach((q, i) => {
    if (q.up || region(...q.p[0]) !== where) return;
    for (let k = 0; k + 1 < q.p.length; k++) {
      const [x0, z0] = q.p[k], [x1, z1] = q.p[k + 1], L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
      const near = (x, z) => ROADS.some((o, j) => j !== i && o.p.some((_, m) => m + 1 < o.p.length && segDist(x, z, o.p[m], o.p[m + 1]) < (o.up ? 9 : 14)));
      for (let t = 4; t < L - 4; t += 7) {
        const x = x0 + dx * t, z = z0 + dz * t;
        if (near(x, z)) continue;
        const e = 1.3, u = 0.09, ax = x - dx * e, az = z - dz * e, cx = x + dx * e, cz = z + dz * e, ox = dz * u, oz = -dx * u;
        const P = [V(ax - ox, y(az) + 0.02, az - oz), V(cx - ox, y(cz) + 0.02, cz - oz), V(cx + ox, y(cz) + 0.02, cz + oz), V(ax + ox, y(az) + 0.02, az + oz)];
        b.quad("laneY", ...P, { surf: null, tile: 2, cell: 9 });
      }
      for (let t = 18; t < L - 18; t += 9 + r() * 26) {
        const x = x0 + dx * t, z = z0 + dz * t, s = r() < 0.5 ? 1 : -1, d = q.w - 1.15;
        if (near(x, z) || Math.abs(y(z - 2) - y(z + 2)) > 0.1) continue;
        b.at(x - dz * d * s, y(z), z + dx * d * s, Math.atan2(-dz, dx), () => car(b, pick(r, CARS)));
      }
    }
  });
}
function segDist(x, z, a, c) { const dx = c[0] - a[0], dz = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }

/* A low wall along the water. It keeps you dry and it grinds for as long as the shore does. */
export function seawall(b, pts, name = "seawall", h = 0.46) {
  const w = 0.55, line = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 28));
    b.at(ax, 0, az, Math.atan2(-(bz - az), bx - ax), () => {
      for (let k = 0; k < n; k++) b.box({ top: "ledge", side: "blockwork" }, (L * k) / n, -0.1, -w / 2, (L * (k + 1)) / n, h, w / 2, { faces: k === 0 ? "tnsw" : k === n - 1 ? "tnse" : "tns", tile: 4, topTile: 3, topTint: [1.1, 1.1, 1.06], cell: 5 });
    });
    if (!i) line.push(V(ax, h, az));
    line.push(V(bx, h, bz));
  }
  b.rail(line, { kind: "concrete", name });
}

/* ---- 1. the plaza: where everyone starts ---- */

function plaza(b) {
  const D = 1.35;
  flat(b, "slab", -190, -24, -125, 36, 0.02, { surf: { id: "concrete", ramp: false, pace: 1.06 }, tile: 5, cell: 3.4 });

  /* Upper deck on the Main Street side, with ramps north and south and steps down into the middle. */
  flat(b, "pavers", -146, -9, -127, 15, D, { surf: SURF.concrete, tile: 3.4, cell: 3 });
  for (const [z, yaw] of [[-9, PI], [15, 0]]) b.at(-136.5, 0, z, yaw, () => bank(b, 19, 6.5, D));
  b.quad("concrete", V(-127, 0, 15), V(-127, 0, -9), V(-127, D, -9), V(-127, D, 15), { surf: SURF.wall, tile: 4 });
  b.quad("concrete", V(-146, 0, -9), V(-146, 0, -1.4), V(-146, D, -1.4), V(-146, D, -9), { surf: SURF.wall, tile: 4 });
  b.quad("concrete", V(-146, 0, 7.4), V(-146, 0, 15), V(-146, D, 15), V(-146, D, 7.4), { surf: SURF.wall, tile: 4 });
  b.at(-146, 0, 3, -PI / 2, () => stairs(b, 8.8, 3.4, D, 7, { rails: [0], hubbas: true, railMat: "railYellow", name: "plaza rail" }));
  b.rail([V(-146, D, -9), V(-146, D, -2.6)], { kind: "concrete", name: "plaza edge" });
  b.rail([V(-146, D, 8.6), V(-146, D, 15)], { kind: "concrete", name: "plaza edge" });
  /* Euro gap beside the steps: hit the bank, clear the flat. */
  b.at(-146, 0, 11.6, -PI / 2, () => bank(b, 6, 5, D));
  for (const z of [-7.6, 13.6]) b.at(-136, D, z, 0, () => ledge(b, 9, 0.8, 0.42, { name: "plaza ledge" }));

  /* The middle: marble in a row, a box with a ledge over it, flat bars either side. */
  b.at(-160.5, 0.02, 3, 0, () => funbox(b, 5.2, 2.4, 1.05, { ledge: true, name: "box ledge" }));
  b.at(-159, 0.02, -9, 0, () => ledge(b, 13, 1, 0.45, { name: "marble" }));
  b.at(-159, 0.02, 14, 0, () => ledge(b, 13, 1, 0.45, { name: "marble" }));
  b.at(-172.5, 0.02, 9.6, 0, () => rail(b, 7, 0.5, { mat: "railRed", name: "plaza flatbar" }));
  b.at(-172.5, 0.02, -4, 0, () => b.box({ top: "slab", side: "concrete" }, -4.5, 0, -1.6, 4.5, 0.24, 1.6, { rails: "nsew", railName: "manual pad", tile: 4, topTint: [1.1, 1.1, 1.07] }));
  for (const [x, z] of [[-174, 3], [-150.5, -14.5]]) b.at(x, 0.02, z, PI / 2, () => bench(b, 3));

  /* Far end: quarters out of the rain, and a bank to wall under the south viaduct. */
  b.at(-160, 0.02, -23, 0, () => b.quarter(-14, 14, 2.4, { name: "north quarter", mat: "ramp" }));
  b.at(-189, 0.02, 0, PI / 2, () => b.quarter(-12, 12, 1.9, { name: "west quarter", mat: "rampGreen" }));
  b.at(-160, 0.02, 35.6, PI, () => b.quarter(-12, 12, 2.4, { name: "south quarter", mat: "ramp" }));
  b.at(-138, 0.02, 30, PI, () => kick(b, 2.4, 2.8, 0.95));
  b.at(-126.4, 0.02, 27, -PI / 2, () => bank(b, 12, 4.4, 1.7, { mat: "slab" }));
  b.at(-126.2, 0, 21.2, PI / 2, () => sign(b, signFor("plaza"), SPOTS.length, 5, 2.7));
  b.at(-150, 0.02, 26, 0.4, () => dumpster(b));
}

function viaducts(b) {
  const over = (x) => (x < -190 && x > -202) || (x < -111 && x > -125) ? null : 0;
  for (const q of ROADS.filter((r) => /Viaduct/.test(r.n))) {
    const P = curveLine(q.p, 7);
    ribbon(b, P, { hw: q.w, edge: "parapet", name: "viaduct", deck: 0.7, pier: 20, wide: true, ground: over, tint: [1.02, 1.02, 1] });
  }
}

/* Straight pieces with the corners in height eased, for things engineers built. */
export function curveLine(p, step = 8) {
  const out = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i], c = p[i + 1], n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n, a[2] + ((c[2] - a[2]) * k) / n]);
  }
  out.push(p[p.length - 1]);
  return out.map((q, i) => (i && i + 1 < out.length ? [q[0], q[1], (out[i - 1][2] + 2 * q[2] + out[i + 1][2]) / 4] : q));
}

/* ---- 2. old town ---- */

function gastown(b) {
  const r = seeded(1977);
  field(b, "cobble", -286, -50, -125, -38, FLAT, { surf: SURF.road, tile: 3, lift: 0.015, cell: 4 });
  for (const [x0, x1] of [[-286, -250], [-238, -202], [-190, -125]]) {
    block(b, x0, -38, x1, -24);
    terrace(b, r, x0 + 1, -34.6, x1 - 1, -24.4, 0.15, ["brick", "tan", "red"], 9, 17, 11);
  }
  /* North side: rail lands wall, then low brick. */
  for (const [x0, x1] of [[-278, -250], [-238, -204], [-188, -128]]) {
    block(b, x0, -62, x1, -50);
    terrace(b, r, x0 + 1, -61.6, x1 - 1, -53.4, 0.15, ["brick", "red", "tan"], 8, 14, 12);
  }
  for (let x = -280; x < -128; x += 13) for (const z of [-51.1, -36.9]) if (!((x > -252 && x < -236) || (x > -204 && x < -188))) b.at(x, 0.15, z, 0, () => globes(b));

  /* The steam clock, on its corner. */
  b.at(-234, 0.15, -39.6, 0, () => {
    b.box({ top: "ledge", side: "concrete" }, -1.5, 0, -1.2, 1.5, 0.45, 1.2, { rails: "nsew", railName: "steam clock", tile: 3 });
    b.box("ironGreen", -0.55, 0.45, -0.55, 0.55, 3.3, 0.55, { tile: 2 });
    b.box({ top: "ironGreen", side: "clock", faces: { n: "clock", s: "clock", e: "clock", w: "clock" } }, -0.72, 3.3, -0.72, 0.72, 4.75, 0.72, { surf: SURF.wall });
    b.box("ironGreen", -0.85, 4.75, -0.85, 0.85, 4.95, 0.85, { surf: null, faces: "tnsewb" });
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0]]) b.tube("gold", V(x, 4.95, z), V(x, x ? 5.4 : 5.8, z), 0.07, 5);
  });
  b.at(-150, 0.15, -37, 0, () => bench(b, 3)); b.at(-160, 0.15, -37, 0, () => bench(b, 3));
  for (const x of [-270, -222, -176, -140]) b.at(x, 0.15, -51.4, 0, () => ledge(b, 7, 0.7, 0.42, { name: "gastown ledge" }));
  /* Loading bay: ramp to a dock with a ledge along it, and a kicker back at the street. */
  b.at(-206, 0.15, -51.8, 0, () => rail(b, 5, 0.45, { mat: "metal" }));
  b.at(-172, 0.02, -41, PI / 2, () => kick(b, 2, 2.2, 0.7));
  b.at(-128.6, 0.15, -39.4, PI / 2, () => sign(b, signFor("gastown"), SPOTS.length));
}

function chinatown(b) {
  const r = seeded(1886);
  for (const [z0, z1, a, c] of [[-64, -50, -63.6, -53.6], [-38, -20, -34.4, -20.4]]) {
    block(b, -111, z0, -44, z1);
    terrace(b, r, -110, a, -45, c, 0.15, ["red", "brick", "tan"], 9, 15, 9);
  }
  /* The gate across Pender: three bays, three roofs. The rail over the middle is on purpose. */
  b.at(-98, 0, -44, 0, () => {
    for (const z of [-8, -4, 4, 8]) b.box("paintRed", -0.55, 0, z - 0.45, 0.55, z * z > 40 ? 5 : 7, z + 0.45, { tile: 3 });
    for (const [z0, z1, y] of [[-9.2, -3.2, 5], [3.2, 9.2, 5], [-5, 5, 7]]) {
      b.box("gatePanel", -0.4, y - 1.2, z0 + 0.6, 0.4, y, z1 - 0.6, { surf: SURF.wall, tile: 2.4 });
      for (const s of [-1, 1]) {
        const e = 1.7, P = [V(s * e, y + 0.1, z1), V(s * e, y + 0.1, z0), V(0, y + 1.1, z0), V(0, y + 1.1, z1)];
        b.quad("tileGreen", ...(s > 0 ? P : [P[1], P[0], P[3], P[2]]), { surf: SURF.wood, tile: 2.5 });
        b.quad("tileGreen", ...(s > 0 ? [P[1], P[0], P[3], P[2]] : P), { surf: null, tile: 2.5, tint: [0.45, 0.45, 0.45] });
      }
    }
  });
  for (let x = -92; x < -48; x += 11) {
    for (const z of [-49, -39]) b.at(x, 0.15, z, z < -44 ? 0 : PI, () => lamp(b, 5));
    b.tube("metal", V(x + 5, 6, -52), V(x + 5, 6, -36), 0.02, 3, { cell: 20 });
    for (const z of [-48, -44, -40]) b.box("lantern", x + 4.65, 5.1, z - 0.35, x + 5.35, 5.8, z + 0.35, { surf: null, bake: false, tile: 0.7 });
  }
  for (const x of [-86, -66]) b.at(x, 0.15, -51.3, 0, () => planter(b, 7, 1.4, 0.5, { name: "pender ledge" }));
  for (const x of [-78, -56]) b.at(x, 0.15, -36.9, 0, () => rail(b, 6, 0.5, { mat: "railRed", name: "pender rail" }));
  b.at(-108.4, 0.15, -39, -PI / 2, () => sign(b, signFor("chinatown"), SPOTS.length));
  /* Under the viaduct ramps: scrap of ground everyone uses. */
  block(b, -104, -8, -46, 13);
  b.at(-84, 0.15, 2.6, 0, () => funbox(b, 4.6, 2, 0.95, { rail: true, name: "scrap rail" }));
  b.at(-102.6, 0.15, 2.5, PI / 2, () => b.quarter(-8, 8, 2, { name: "scrap quarter", mat: "rampGreen" }));
  b.at(-66, 0.15, 7, 0, () => ledge(b, 10, 0.9, 0.42)); b.at(-66, 0.15, -2, 0, () => rail(b, 8, 0.5));
  for (const x of [-60, -53]) b.at(x, 0.15, 2.5, PI / 2, () => bench(b, 3));
}

/* ---- 3. the inlet side ---- */

function waterfront(b) {
  const r = seeded(86);
  seawall(b, [[-430, -83.6], [-331.6, -83.6], [-331.6, -131.6], [-288.4, -131.6], [-288.4, -83.6], [-125, -83.6]]);
  seawall(b, [[-125, -83.6], [226, -83.6]], "quay");
  /* The pier: raised deck, steps at the town end, five sails down the middle. */
  const Y = 1.6;
  field(b, "pavers", -331, -131, -289, -84, FLAT, { surf: SURF.walk, tile: 3.4, lift: 0.02 });
  flat(b, "planks", -327, -128, -293, -78, Y, { surf: SURF.deck, tile: 3, cell: 4 });
  for (const [x, s] of [[-327, -1], [-293, 1]]) for (let z = -128; z < -78; z += 10) { const P = [V(x, 0, z + 10), V(x, 0, z), V(x, Y, z), V(x, Y, z + 10)]; b.quad("blockwork", ...(s > 0 ? P : [P[1], P[0], P[3], P[2]]), { surf: SURF.wall, tile: 4 }); }
  b.quad("blockwork", V(-293, 0, -128), V(-327, 0, -128), V(-327, Y, -128), V(-293, Y, -128), { surf: SURF.wall, tile: 4, cell: 5 });
  b.at(-310, 0, -78, 0, () => stairs(b, 18, 4.6, Y, 8, { rails: [-3.4, 3.4], hubbas: true, name: "sail steps", railMat: "metal" }));
  for (const [x, w] of [[-323.5, 7], [-296.5, 7]]) b.at(x, 0, -78, 0, () => bank(b, w, 6, Y));
  for (const x of [-326.6, -293.4]) b.rail([V(x, Y, -127), V(x, Y, -79)], { kind: "concrete", name: "pier edge" });
  b.at(-310, Y, -88, PI / 2, () => ledge(b, 12, 1, 0.45, { name: "pier ledge" }));
  for (const x of [-320, -300]) for (const z of [-94, -112]) b.at(x, Y, z, PI / 2, () => bench(b, 4));
  b.at(-319, Y, -106, 0, () => kick(b, 3, 2.6, 0.85));
  b.layer = "far";
  for (let i = 0; i < 5; i++) b.at(-310, 0, -84.5 - i * 10, 0, () => {
    const T = 15.5, e = 11.5, y = 6;
    for (const s of [-1, 1]) for (const k of [-1, 1]) {
      const A = V(0, T, 0), B = V(s * e, y, k * 4.6), C = V(0, y + 2.2, k * 4.6);
      for (const f of [0, 1]) b.tri("sail", ...(f ? [A, B, C] : [A, C, B]), { surf: null, tile: 6, bake: false, tint: s * k > 0 ? [1, 1, 1] : [0.9, 0.93, 0.94] });
      const D = V(s * e, y, 0), E = V(s * e, y, k * 4.6);
      for (const f of [0, 1]) b.tri("sail", ...(f ? [A, D, E] : [A, E, D]), { surf: null, tile: 6, bake: false, tint: [0.96, 0.98, 0.98] });
    }
    b.tube("metal", V(0, y, 0), V(0, T + 1.4, 0), 0.12, 4, { cell: 9 });
    for (const s of [-1, 1]) b.tube("metal", V(s * e, 0, 0), V(s * e, y, 0), 0.12, 4, { cell: 9 });
  });
  b.layer = null;
  b.at(-330, 0, -66, 0, () => sign(b, signFor("canada"), SPOTS.length, 5));
  /* Coal Harbour walk */
  for (let x = -420; x < -346; x += 18) { b.at(x, 0, -79, 0, () => bench(b, 3)); b.at(x + 9, 0, -81.4, 0, () => lamp(b, 5)); tree(b, "maple", x + 5, 0, -58, 7); }
  for (const x of [-404, -376]) b.at(x, 0, -68, 0, () => planter(b, 11, 2, 0.55, { name: "harbour ledge" }));
  b.at(-390, 0, -72, PI / 2, () => funbox(b, 4.2, 1.8, 0.85, { rail: true }));
  for (let x = -274; x < -132; x += 24) { b.at(x, 0, -80, 0, () => bench(b, 3)); b.at(x + 12, 0, -72, 0, () => ledge(b, 9, 0.9, 0.45, { name: "harbour ledge" })); }
  b.at(-250, 0, -72, PI / 2, () => kick(b, 2.4, 2.6, 0.9));
  b.at(-200, 0, -73, 0, () => train(b, 2));
}

/* ---- 4. downtown ---- */

function downtown(b) {
  const r = seeded(604);
  const G = ["glass", "green", "office", "slabs"];
  const quad = (x0, z0, x1, z1, styles, lo, hi, w, inset = 3.6) => { block(b, x0, z0, x1, z1); terrace(b, r, x0 + inset, z0 + inset, x1 - inset, z1 - inset, 0.15, styles, lo, hi, w); };
  quad(-406, -38, -358, -20, G, 26, 52, 18);
  quad(-346, -38, -298, -20, ["office", "tan"], 24, 46, 18);
  quad(-406, -8, -358, 14, G, 22, 46, 19);
  block(b, -238, -8, -202, 12);
  quad(-406, 26, -358, 50, ["slabs", "green"], 20, 40, 18);
  quad(-346, 26, -298, 50, ["brick", "glass", "green"], 16, 48, 16);
  for (const [x0, z0, x1, z1] of [[-406, -38, -358, -20], [-346, -38, -298, -20], [-406, -8, -358, 14], [-406, 26, -358, 50], [-346, 26, -298, 50]]) for (const s of ["n", "s"]) kerbside(b, r, x0, z0, x1, z1, s);

  /* A tower with a saucer on top, so you can always find downtown. */
  b.layer = "far";
  building(b, -230, -36, -214, -25, 0.15, 58, { ...STYLE.office, shop: "shops" });
  b.at(-222, 58, -30.5, 0, () => { drum(b, "concrete", 10, [[2.6, 0], [2.6, 7], [9, 9.5], [9, 12.5], [4, 14.5], [0, 15.5]], { surf: null, cell: 9 }); drum(b, "officeBand", 10, [[9.06, 9.8], [9.06, 12.2]], { surf: null, tile: 5, cell: 9 }); b.tube("metal", V(0, 15, 0), V(0, 28, 0), 0.3, 4, { cell: 20 }); });
  for (const [x0, z0, x1, z1, h, st] of [[-398, -34, -380, -24, 66, "green"], [-336, -34, -320, -24, 72, "glass"], [-342, 30, -326, 46, 60, "green"], [-400, 30, -384, 44, 54, "slabs"]]) building(b, x0, z0, x1, z1, 0.15, h, { ...STYLE[st] });
  stadium(b);
  b.layer = null;
  b.solid(-282, 0, 28, -206, 14, 50, true);

  /* Library square, between the viaduct ramps. */
  b.at(-220, 0.15, 2, 0, () => { ledge(b, 14, 1.2, 0.5, { name: "library ledge" }); b.at(0, 0, 5.4, 0, () => rail(b, 9, 0.5, { mat: "metal" })); b.at(0, 0, -5.6, 0, () => planter(b, 12, 1.6)); b.at(-15, 0, 0, PI / 2, () => bench(b, 4)); });
  for (const [x, z] of [[-282, 25], [-254, 25.2], [-232, 25.2]]) b.at(x, 0, z + 1.6, 0, () => lamp(b));
}

/* The dome everyone in town can see: an oval drum, a white crown and its masts. */
function stadium(b) {
  const cx = -244, cz = 39, n = 24, at = (i, rx, rz, y) => { const a = (i / n) * PI * 2; return V(cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz); };
  const ring = (mat, r0, y0, r1, y1, o) => { for (let i = 0; i < n; i++) b.quad(mat, at(i + 1, r0[0], r0[1], y0), at(i, r0[0], r0[1], y0), at(i, r1[0], r1[1], y1), at(i + 1, r1[0], r1[1], y1), { surf: SURF.wall, tile: 5, cell: 8, ...o }); };
  ring("concrete", [38, 11], 0, [38, 11], 4);
  ring("officeBand", [38, 11], 4, [39, 11.8], 13);
  ring("sail", [39.4, 12.2], 13, [30, 8], 18, { bake: false });
  ring("sail", [30, 8], 18, [6, 1.6], 20, { bake: false, tint: [0.93, 0.95, 0.95] });
  for (let i = 0; i < n; i += 2) { const p = at(i, 38, 11.4, 12), q = at(i, 40, 12.6, 27); b.tube("sail", p, q, 0.35, 4, { cell: 20 }); const c = at(i, 10, 3, 19.6); b.tube("metal", q, c, 0.06, 3, { cell: 60 }); }
}

/* Steps with ramps let into them, after the ones Arthur Erickson drew for the real square. */
function robson(b) {
  block(b, -286, -8, -250, 12, FLAT, { mat: "pavers" });
  block(b, -346, -8, -298, 14, FLAT);
  const r = seeded(1978);
  terrace(b, r, -343, -5, -301, 10, 0.15, ["office", "glass"], 28, 44, 20);
  kerbside(b, r, -346, -8, -298, 14, "n");
  /* Upper court at 3 m, steps the full width down to Georgia. */
  const H = 3, x0 = -284, x1 = -252, z0 = -6.6, z1 = 1.4, K = 0.15;
  flat(b, "pavers", x0, z0, x1, z1, H, { surf: SURF.walk, tile: 3.4, cell: 4 });
  b.quad("concrete", V(x1, K, z0), V(x0, K, z0), V(x0, H, z0), V(x1, H, z0), { surf: SURF.wall, tile: 4, cell: 5 });
  for (const [x, s] of [[x0, -1], [x1, 1]]) { const P = [V(x, K, z1), V(x, K, z0), V(x, H, z0), V(x, H, z1)]; b.quad("concrete", ...(s > 0 ? P : [P[1], P[0], P[3], P[2]]), { surf: SURF.wall, tile: 4 }); }
  b.at(-268, K, z1, 0, () => {
    stairs(b, 32, 8.4, H - K, 13, { rails: [-11.5, 0, 11.5], name: "robson rail", railMat: "metal" });
    for (const [a, c] of [[-14, -4], [4, 14]]) { /* the ramp that cuts across the flight */
      const y = (t) => (H - K) * (1 - t) + 0.05, w = 1.1;
      b.quad("ledge", V(a, y(0.98), 8.2 + w), V(c, y(0.42), 3.5 + w), V(c, y(0.42), 3.5), V(a, y(0.98), 8.2), { surf: null, tile: 3, tint: [1.1, 1.1, 1.06], cell: 3 });
    }
  });
  /* Way up: a long bank off Dunsmuir on the west side. */
  b.at(x0, K, -2.6, -PI / 2, () => bank(b, 8, 8.5, H - K));
  flat(b, "pavers", -294, -7, x0, 2, K + 0.01, { surf: null });
  b.rail([V(x0 + 0.05, H, z0 + 0.4), V(x1 - 0.05, H, z0 + 0.4)], { kind: "concrete", name: "court edge" });
  b.at(-268, H, -4.8, 0, () => planter(b, 14, 1.6, 0.5, { name: "court ledge" }));
  for (const x of [-279, -257]) b.at(x, H, -1.6, 0, () => ledge(b, 6, 0.9, 0.45, { name: "court ledge" }));
  b.at(-251.4, K, 10, PI / 2, () => sign(b, signFor("robson"), SPOTS.length));
}

/* ---- 5. False Creek and the bay ---- */

function falseCreek(b) {
  const r = seeded(1986);
  flat(b, "pavers", -430, 52, -240, 60, 0.01, { surf: SURF.walk, tile: 3.4, cell: 6 });
  seawall(b, [[-420, 59.6], [-240.4, 59.6]]);
  for (let x = -396; x < -250; x += 17) { b.at(x, 0, 55, 0, () => (r() < 0.5 ? bench(b, 3) : ledge(b, 7, 0.8, 0.44, { name: "seawall ledge" }))); tree(b, pick(r, ["cherry", "maple"]), x + 8, 0, 53.4, 6 + r() * 2); }
  b.at(-300, 0, 56, PI / 2, () => kick(b, 2.4, 2.4, 0.85));

  /* English Bay: sand, logs in rows, palms. The logs grind. */
  flat(b, "sand", -470, 27, -418, 60, 0.03, { surf: SURF.sand, tile: 7, cell: 6 });
  for (const [x, z, a, L] of [[-428, 40, 0.1, 9], [-428, 50, -0.12, 9], [-443, 45, 0.06, 10], [-443, 54, 0, 10], [-456, 38, -0.1, 9], [-458, 49, 0.1, 9]]) b.at(x, 0.03, z, a, () => log(b, L, 0.36, { name: "beach log" }));
  for (const [x, z] of [[-416, 30], [-416, 46], [-434, 32], [-448, 31]]) tree(b, "palm", x, 0, z, 7);
  b.at(-438, 0.03, 48, PI / 2, () => kick(b, 2.6, 2.4, 0.8));
  b.at(-420, 0, 29, PI / 2, () => sign(b, signFor("englishbay"), SPOTS.length));
}

function science(b) {
  /* On its own pad at the head of the creek. */
  flat(b, "pavers", -240, 52, -202, 100, 0.01, { surf: SURF.walk, tile: 3.4, cell: 5 });
  seawall(b, [[-239.6, 60], [-239.6, 100]]);
  b.layer = "far";
  b.at(-224, 0, 80, 0, () => {
    /* Two rings of glass, then the ball itself: triangles, like the real one. */
    drum(b, "officeBand", 12, [[11, 0], [11, 5]], { tile: 5 });
    drum(b, "concrete", 12, [[11.6, 4.7], [11.6, 5.3], [8, 5.3]], { tile: 5, surf: null });
    const R = 11, n = 14, rows = 7, P = (i, k) => { const p = -0.5 + (k / rows) * (PI / 2 + 0.5), a = ((i + (k % 2) / 2) / n) * PI * 2; return V(Math.cos(a) * Math.cos(p) * R, 14 + Math.sin(p) * R, Math.sin(a) * Math.cos(p) * R); };
    for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) {
      const o = { surf: null, uv: [0, 0, 1, 0, 0.5, 1], tint: (i * 7 + k * 3) % 5 === 0 ? [1.14, 1.14, 1.1] : (i + k) % 3 === 0 ? [0.86, 0.9, 0.9] : [1, 1, 1] }, e = k % 2;
      if (k === rows - 1) { b.tri("dome", P(i + 1, k), P(i, k), V(0, 14 + R, 0), o); continue; }
      const u = e ? i + 1 : i;
      b.tri("dome", P(i + 1, k), P(i, k), P(u, k + 1), o);
      b.tri("dome", P(u, k + 1), P(u + 1, k + 1), P(i + 1, k), o);
    }
  });
  b.layer = null;
  b.solid(-235, 0, 69, -213, 24, 91, true);
  for (const [z, x] of [[66, -222], [94, -222]]) b.at(x, 0.01, z, 0, () => ledge(b, 13, 1, 0.46, { name: "dome ledge" }));
  b.at(-207, 0.01, 80, PI / 2, () => planter(b, 12, 1.8, 0.5, { name: "dome ledge" }));
  b.at(-206, 0.01, 66, 0, () => kick(b, 2.4, 2.4, 0.85));
  b.at(-206, 0.01, 95, PI / 2, () => rail(b, 7, 0.5, { mat: "railRed" }));
  b.at(-204, 0.01, 58, PI / 2, () => sign(b, signFor("science"), SPOTS.length));
}

function granville(b) {
  const r = seeded(1979);
  field(b, "tarmac", -330, 72, -250, 100, FLAT, { surf: SURF.road, tile: 6, lift: 0.01 });
  flat(b, "planks", -330, 72, -250, 77, 0.04, { surf: SURF.deck, tile: 3, cell: 4 });
  seawall(b, [[-329.6, 100], [-329.6, 72.4], [-250.4, 72.4], [-250.4, 100]]);
  /* Market sheds with a roof you can get to. */
  const shed = (x0, z0, x1, z1, h, mat, tint) => building(b, x0, z0, x1, z1, 0.01, h, { wall: mat, tile: 4, storey: 4, tint, hvac: false });
  shed(-326, 81, -306, 91, 5.6, "corrAqua"); shed(-280, 80, -258, 91, 6, "corrRust", [1.1, 1, 0.9]);
  b.box({ top: "sail", side: "paintRed" }, -326, 5.7, 90.6, -306, 6.9, 91.2, { surf: null, tile: 4 });
  /* The cement plant's silos, painted. */
  b.at(-300, 0, 0, 0, () => { for (let i = 0; i < 2; i++) b.at(-2 + i * 0, 0, 80 + i * 7.4, 0, () => drum(b, i ? "siloB" : "siloA", 9, [[3.4, 0], [3.4, 11], [1.2, 12.4], [0, 12.4]], { tile: 5.5, tint: i ? [1, 1, 1] : [1.04, 1, 0.96] })); });
  b.at(-289, 0.01, 85, 0, () => { b.quarter(-5, 5, 2, { name: "market quarter", mat: "ramp" }); });
  b.at(-286, 0.04, 75, 0, () => ledge(b, 12, 0.9, 0.45, { name: "dock ledge" }));
  b.at(-316, 0.04, 75, 0, () => { bench(b, 3); b.at(6, 0, 0, 0, () => bench(b, 3)); });
  b.at(-268, 0.01, 95.6, 0, () => rail(b, 9, 0.5, { mat: "railYellow", name: "market rail" }));
  b.at(-314, 0.01, 96, 0, () => ledge(b, 11, 0.9, 0.44, { name: "market ledge" }));
  b.at(-253, 0.01, 82, PI / 2, () => dumpster(b));
  b.at(-300, 0, 99, 0, () => sign(b, signFor("granville"), SPOTS.length));
  /* The bridge over the top of it. */
  const q = ROADS.find((v) => v.n === "Granville Bridge");
  ribbon(b, curveLine(q.p, 7), { hw: q.w, edge: "parapet", name: "granville bridge", deck: 0.8, pier: 24, wide: true, ground: (x, z) => (z > 14 && z < 26) || (z > 116 && z < 132) || (z > 78 && z < 92) ? null : z > 60 && z < 72 ? -3 : z > 134 ? S(z) : 0 });
  b.layer = "far";
  for (const z of [58, 94]) for (const s of [-1, 1]) b.at(-292 + s * 5.6, 0, z, 0, () => { b.box("concrete", -0.7, 0, -0.7, 0.7, 16, 0.7, { tile: 4, cell: 8, surf: null }); b.box("lamp", -0.5, 16, -0.5, 0.5, 17, 0.5, { surf: null, bake: false }); });
  b.layer = null;
  /* Shore road between the island and Broadway. */
  block(b, -286, 108, -212, 118);
  block(b, -330, 104, -300, 118);
  terrace(b, r, -283, 110, -215, 117.6, 0.15, ["green", "glass", "brick"], 12, 24, 15);
  seawall(b, [[-250.4, 99.6], [-240, 99.6]]);
  kerbside(b, r, -286, 108, -212, 118, "n");
}

/* The big one: the pool, drained, ringed with coping. */
function kits(b) {
  const [x0, z0, x1, z1] = HOLES.kits, R = 5, Y = 0.05;
  flat(b, "sand", -430, 100, -346, 113, 0.03, { surf: SURF.sand, tile: 7, cell: 6 });
  field(b, "pavers", -430, 113, -344, 192, FLAT, { surf: SURF.walk, tile: 3.4, lift: 0.04, holes: [HOLES.kits] });
  corners(b, "poolEdge", x0, z0, x1, z1, R, 0.04, { surf: SURF.walk, tile: 4 }, 5);
  bowl(b, roundRect(x0, z0, x1, z1, R, 5), 0.04, 2.3, { name: "pool coping", mat: "poolBlue", floor: "poolBlue", R: 2.45 });
  /* Things people have dragged into the deep end. */
  b.at(-390, 0.04 - 2.3, 147, 0, () => funbox(b, 4.6, 2, 1.1, { mat: "poolBlue", rail: true, name: "deep end rail" }));
  b.at(-408, 0.04 - 2.3, 147, PI / 2, () => ledge(b, 8, 1.1, 0.5, { name: "deep end ledge" }));
  b.at(-370, 0.04 - 2.3, 147, 0, () => rail(b, 9, 0.5, { mat: "railYellow", name: "deep end bar" }));
  seawall(b, [[-429.6, 113], [-429.6, 192]]);
  for (let x = -424; x < -352; x += 14) b.at(x, 0.04, 128, 0, () => bench(b, 4));
  b.at(-389, 0.04, 178, 0, () => { building(b, -22, 0, 22, 10, 0, 5, { wall: "tileWall", tile: 5, storey: 5, hvac: false }); });
  for (const [x, a] of [[-420, 0.1], [-402, -0.1], [-384, 0.05], [-366, 0]]) b.at(x, 0.03, 107, a, () => log(b, 9, 0.36, { name: "beach log" }));
  for (const x of [-418, -360]) b.at(x, 0.04, 170, 0, () => planter(b, 11, 1.8, 0.5, { name: "pool ledge" }));
  for (const [x, z] of [[-426, 118], [-398, 119], [-372, 118], [-350, 172], [-350, 184], [-424, 184]]) tree(b, "maple", x, 0, z, 8);
  b.at(-347, 0.04, 127, PI / 2, () => sign(b, signFor("kits"), SPOTS.length));
  /* Kits houses up against the cut. */
  const r = seeded(1931);
  for (let z = 138; z < 188; z += 12) b.at(-322, 0, z, -PI / 2, () => house(b, 9, 10, 6, pick(r, PAINT), { roof: [0.9, 0.9, 0.95] }));
}

/* ---- 6. the train line ---- */

function expoLine(b) {
  const q = ROADS.find((r) => r.n === "Expo Line"), roadsAt = [-118, -38, 38, 122];
  ribbon(b, curveLine(q.p, 7), { hw: q.w, mat: "track", surf: { id: "concrete", ramp: false, pace: 1.24, road: true }, edge: "parapet", name: "expo line", deck: 1, pier: 24, ground: (x) => (roadsAt.some((k) => Math.abs(x - k) < 9) ? null : 0), tint: [1, 1, 1] });
  /* Station over Main, with a roof. */
  for (const x of [-146, -138, -130]) for (const s of [-1, 1]) b.tube("ironGreen", V(x, 0, 96 + s * 4.6), V(x, 12, 96 + s * 4.6), 0.16, 5, { cell: 9 });
  b.box({ top: "tileGreen", side: "ironGreen" }, -150, 12, 90.6, -126, 12.4, 101.4, { surf: null, tile: 4, faces: "tnsewb" });
  b.at(-138, 0, 91, 0, () => train(b, 1));
}

/* ---- 7. east side ---- */

function east(b) {
  const r = seeded(1998);
  const cols = [[-190, -125], [-111, -44], [-32, 32], [44, 116], [128, 200]];
  cols.forEach(([x0, x1], i) => {
    block(b, x0, 48, x1, 88);
    block(b, x0, 104, x1, 118);
    kerbside(b, r, x0, 48, x1, 88, "n", FLAT, { trees: ["maple", "cherry"] });
    kerbside(b, r, x0, 104, x1, 118, "s", FLAT, { trees: ["maple"] });
    if (i) {
      terrace(b, r, x0 + 3.6, 51.6, x1 - 3.6, 62, 0.15, ["brick", "tan", "red"], 7, 12, 11);
      flat(b, "tarmac", x0, 62, x1, 70, 0.17, { surf: SURF.walk, tile: 6 }); // the alley
      for (let x = x0 + 7; x < x1 - 6; x += 11) {
        const t = pick(r, PAINT);
        b.at(x, 0.15, 78.5, 0, () => (r() < 0.55 ? special(b, 8.4, 11, t) : house(b, 8, 10, 6, t)));
        if (r() < 0.4) b.at(x + 2, 0.17, 63, 0, () => dumpster(b));
      }
      b.at((x0 + x1) / 2, 0.17, 66, 0, () => (i % 2 ? rail(b, 9, 0.5) : ledge(b, 9, 0.9, 0.44, { name: "alley ledge" })));
      terrace(b, r, x0 + 3.6, 106.6, x1 - 3.6, 114.4, 0.15, ["brick", "tan"], 6, 10, 12);
    }
  });
  /* The old railway station, facing the train line. */
  b.at(-157, 0.15, 74, 0, () => {
    building(b, -24, -7, 24, 5, 0, 11, { wall: "stone", tile: 8, storey: 11, cap: "concrete", hvac: false });
    b.box({ top: "ledge", side: "concrete" }, -9, 0, 5, 9, 0.9, 8, { rails: "s", railName: "station steps", tile: 4 });
    b.at(0, 0, 8, 0, () => stairs(b, 18, 2.4, 0.9, 5, { rails: [-5, 5], name: "station rail", railMat: "metal" }));
  });
  b.at(-157, 0.15, 56, 0, () => { planter(b, 20, 2.4, 0.55, { name: "station ledge", tall: 0.8 }); for (const x of [-18, 18]) tree(b, "cherry", x, 0, 0, 7); });
  b.at(-162, 0.15, 111, 0, () => { funbox(b, 4, 1.8, 0.9, { ledge: true }); b.at(16, 0, 0, 0, () => rail(b, 9, 0.5, { mat: "railRed" })); });
  for (const x of [-78, 80, 164]) b.at(x, 0, 96, 0, () => { ledge(b, 12, 0.9, 0.44, { name: "greenway ledge" }); });

  /* Light industry between the lot and the park. */
  block(b, 44, -62, 116, 34);
  const shed = (x0, z0, x1, z1, h, mat, tint) => building(b, x0, z0, x1, z1, 0.15, h, { wall: mat, tile: 4, storey: 4, tint, hvac: false });
  shed(50, -56, 78, -32, 8, "corrAqua"); shed(84, -56, 112, -36, 7, "corrRust"); shed(50, 6, 74, 28, 7, "blockwork"); shed(92, 4, 112, 28, 9, "corrAqua", [0.9, 0.86, 0.8]);
  flat(b, "tarmac", 46, -30, 114, 4, 0.17, { surf: SURF.road, tile: 6 });
  b.at(64, 0.17, -20, 0, () => { b.box({ top: "corrRust", side: "corrRust" }, -6, 0, -1.2, 6, 2.6, 1.2, { surf: SURF.metal, rails: "ns", railKind: "metal", railName: "container", tile: 2.6 }); b.at(8.6, 0, 0, -PI / 2, () => b.at(0, 0, 0, PI, () => kick(b, 2, 2.6, 1.1))); });
  b.at(94, 0.17, -14, 0, () => funbox(b, 5, 2.2, 1.1, { rail: true }));
  b.at(80, 0.17, 1, 0, () => ledge(b, 11, 1, 0.46)); b.at(56, 0.17, -4, 0, () => bus(b));
  b.at(113.6, 0.17, -13, -PI / 2, () => b.quarter(-9, 9, 2.4, { name: "yard quarter", mat: "ramp" }));

  /* Between Clark and the lot, and along Hastings in front of it. */
  block(b, -32, 34.7, 32, 36);
  block(b, -32, -62, -27.6, 34.7);
  block(b, 27.6, -62, 32, -10.6);
  block(b, 27.6, 0.6, 32, 34.7);
  b.at(-41, 0, 18, 0, () => sign(b, signFor("lot"), SPOTS.length));
  b.at(41.6, 0, 52, PI / 2, () => sign(b, signFor("drive"), SPOTS.length));
}

function port(b) {
  const r = seeded(1912), M = ["corrAqua", "corrRust", "corrRust", "corrAqua"], T = [[1, 1, 1], [1, 1, 1], [0.8, 0.88, 0.96], [1.06, 0.92, 0.78]];
  for (let x = -96; x < 190; x += 15) {
    if (Math.abs(x + 38) < 10 || Math.abs(x - 38) < 10 || Math.abs(x - 122) < 10) continue;
    const n = r() < 0.55 ? 2 : 1;
    for (let k = 0; k < n; k++) { const q = Math.floor(r() * 4); b.at(x, k * 2.6, -79.6, 0, () => b.box({ top: M[q], side: M[q] }, -6, 0, -1.2, 6, 2.6, 1.2, { surf: SURF.metal, rails: "ns", railKind: "metal", railName: "container", tile: 2.6, tint: T[q] })); }
    if (n === 1 && r() < 0.6) b.at(x + 9.4, 0, -79.6, PI / 2, () => kick(b, 2, 2.6, 1.1));
  }
  /* Two orange cranes. The inlet is full of them. */
  b.layer = "far";
  for (const x of [-10, 90]) b.at(x, 0, -82, 0, () => {
    const o = { cell: 40, tint: [1, 1, 1] };
    for (const s of [-1, 1]) for (const z of [-0.5, 8]) b.tube("craneOrange", V(s * 7, 0, z), V(s * 5, 26, z), 0.5, 4, o);
    for (const z of [-0.5, 8]) b.tube("craneOrange", V(-6, 14, z), V(6, 14, z), 0.4, 4, o);
    for (const s of [-1, 1]) { b.tube("craneOrange", V(s * 1.6, 26, 14), V(s * 1.6, 27, -34), 0.5, 4, o); b.tube("craneOrange", V(s * 3, 26, 2), V(0, 38, 2), 0.35, 4, o); }
    b.tube("metal", V(0, 38, 2), V(0, 27, -32), 0.1, 3, o); b.tube("metal", V(0, 38, 2), V(0, 26, 14), 0.1, 3, o);
    b.box("craneOrange", -2.4, 26, 6, 2.4, 29, 12, { surf: null, cell: 9 });
  });
  b.layer = null;
}

function hastings(b) {
  const [x0, z0, x1, z1] = HOLES.hastings, Y = 0.15, R = 4, n = 4;
  block(b, 128, -62, 200, 36, FLAT, { holes: [HOLES.hastings] });
  /* An L of concrete with a hip on the inside corner. */
  const mx = 170, mz = 11, full = roundRect(x0, z0, x1, z1, R, n), arc = (k) => full.slice(k * (n + 1), (k + 1) * (n + 1));
  const east1 = roundRect(mx, z0, x1, mz, R, n).slice(2 * (n + 1), 3 * (n + 1)), south1 = roundRect(x0, z0, mx, z1, R, n).slice(2 * (n + 1), 3 * (n + 1));
  bowl(b, [...arc(0), ...arc(1), ...east1, [mx, mz], ...south1, ...arc(3)], Y, 2.2, { name: "bowl coping", mat: "bowl", floor: "bowl", R: 2.35, ears: true });
  flat(b, "sidewalk", mx, mz, x1, z1, Y, { surf: SURF.walk, tile: 4 });
  const c = { surf: SURF.walk, tile: 4 }, fan = (cx, cz, a) => { for (let i = 0; i + 1 < a.length; i++) b.tri("sidewalk", V(cx, Y, cz), V(a[i][0], Y, a[i][1]), V(a[i + 1][0], Y, a[i + 1][1]), c); };
  fan(x0, z0, arc(0)); fan(x1, z0, arc(1)); fan(x1, mz, east1); fan(mx, z1, south1); fan(x0, z1, arc(3));
  b.at(154, Y - 2.2, 10, 0, () => funbox(b, 3.6, 1.4, 1.15, { mat: "bowl" }));
  /* Street course beside it. */
  b.at(180, Y, 19, 0, () => { ledge(b, 11, 1, 0.45, { name: "hastings ledge" }); b.at(0, 0, 5, 0, () => rail(b, 9, 0.5, { mat: "railRed" })); });
  b.at(133, Y, 10, PI / 2, () => ledge(b, 11, 0.9, 0.45, { name: "hastings ledge" }));
  b.at(163, Y, -14, 0, () => { funbox(b, 4.6, 2, 1, { ledge: true }); b.at(-16, 0, 0, 0, () => rail(b, 8, 0.5)); b.at(17, 0, 0, 0, () => planter(b, 10)); });
  b.at(129.6, Y, 30, PI / 2, () => sign(b, signFor("hastings"), SPOTS.length));
  /* The wooden coaster: posts, braces and a rail that goes up and down. Look, do not ride. */
  b.layer = "far";
  const H = (t) => 5 + 8 * Math.abs(Math.sin(t * PI * 3.5)) * (1 - t * 0.35), loop = [];
  for (const [z, a, c2] of [[-54, 132, 196], [-44, 196, 132], [-34, 132, 196]]) for (let i = 0; i <= 14; i++) { const t = i / 14, x = a + (c2 - a) * t; loop.push(V(x, H((t + (z + 54) / 30) % 1), z)); }
  for (let i = 0; i + 1 < loop.length; i++) {
    const p = loop[i], q = loop[i + 1];
    for (const s of [-0.8, 0.8]) b.tube("paintWhite", V(p.x, p.y, p.z + s), V(q.x, q.y, q.z + s), 0.12, 3, { cell: 30 });
    b.quad("trestle", V(p.x, 0, p.z), V(q.x, 0, q.z), q.clone().setY(q.y), p.clone().setY(p.y), { surf: null, uv: [0, 0, 1, Math.max(1, Math.round(p.y / 4))], cell: 30 });
  }
  b.layer = null;
  for (const [z0b, z1b] of [[-56, -52.6], [-45.4, -42.6], [-35.4, -32.6]]) b.box({ top: null, side: null }, 131, Y, z0b, 197, 4, z1b, { surf: SURF.wall });
}

function leeside(b) {
  const q = ROADS.find((r) => r.n === "Second Narrows");
  /* The way on to the bridge climbs over the tunnel. */
  ribbon(b, curveLine(q.p, 8), {
    hw: q.w, edge: "bridge", rail: "lattice", steel: "metal", name: "second narrows", deck: 1.1, pier: 30, wide: true, tint: [1, 1, 1],
    ground: (x, z) => (z > -66 && z < 24) || (z < -62 && z > -78) || (z < -240 && z > -260) ? null : z < -84 && z > -198 ? -3 : 0,
  });
  b.layer = "far";
  for (const s of [-1, 1]) { // the big cantilever trusses
    const X = 206 + s * 6.6, T = [[-90, 12], [-106, 19], [-122, 24], [-140, 18], [-156, 24], [-172, 19], [-190, 12]];
    for (let i = 0; i + 1 < T.length; i++) { b.tube("steelRust", V(X, T[i][1] + 0.6, T[i][0]), V(X, T[i + 1][1] + 0.6, T[i + 1][0]), 0.3, 4, { cell: 40 }); if (i) { b.tube("steelRust", V(X, 12.8, T[i][0]), V(X, T[i][1] + 0.6, T[i][0]), 0.2, 4, { cell: 40 }); b.tube("steelRust", V(X, 12.8, T[i][0]), V(X, T[i + 1][1] + 0.6, T[i + 1][0]), 0.16, 3, { cell: 40 }); } }
  }
  for (const [z, y] of [[-122, 24.6], [-156, 24.6]]) b.tube("steelRust", V(199.4, y, z), V(212.6, y, z), 0.25, 4, { cell: 40 });
  b.layer = null;
  /* Walls and floor of the tunnel, and what is in it. */
  const X0 = 199, X1 = 224, Z0 = -60, Z1 = -14;
  flat(b, "slab", X0, Z0, X1, Z1, 0.02, { surf: { id: "concrete", ramp: false, pace: 1.06 }, tile: 5, cell: 3 });
  b.box({ top: "roofing", side: "mural1" }, X1, 0, Z0, X1 + 1.2, 6.4, Z1, { surf: SURF.wall, tile: 12, cell: 4 });
  b.box({ top: "concrete", side: "concrete" }, 212.6, 5.6, Z0, X1 + 1.2, 6.4, Z1, { surf: SURF.wall, tile: 5, cell: 4, faces: "tnsewb" });
  for (const z of [-56, -44, -32, -20]) b.box("concrete", X0 - 0.6, 0, z - 0.5, X0 + 0.4, 6, z + 0.5, { tile: 4 });
  b.at(X1 - 0.1, 0.02, -37, -PI / 2, () => b.quarter(-20, -4, 2.3, { name: "leeside quarter", mat: "rampGreen", deck: 0 }));
  b.at(X1 - 0.1, 0.02, -37, -PI / 2, () => b.quarter(4, 20, 2.3, { name: "leeside quarter", mat: "ramp", deck: 0 }));
  b.at(210, 0.02, -24, PI / 2, () => rail(b, 9, 0.5, { mat: "railYellow", name: "grind pole" }));
  b.at(210, 0.02, -48, 0, () => funbox(b, 4.2, 1.8, 1, { rail: true, name: "grind pole" }));
  b.at(202.4, 0.02, -36, PI / 2, () => ledge(b, 12, 0.9, 0.46, { name: "leeside ledge" }));
  for (const z of [-50, -37, -24]) b.box("lamp", 213, 5.4, z - 0.12, 217, 5.54, z + 0.12, { surf: null, bake: false });
  b.at(200.4, 0, -12, 0, () => sign(b, signFor("leeside"), SPOTS.length, 3.6));
  /* East edge of the world: trees and a fence. */
  for (let z = -40; z < 262; z += 6.4) { const y = z > 134 ? S(z) : 0; if (z > -14 || z < -62) b.box({ top: "ledge", side: "blockwork" }, 220, y - 1, z, 220.6, Math.max(y, S(z + 6.4)) + 1.6, z + 6.4, { surf: SURF.wall, tile: 4, faces: "wt" }); card(b, "conifer" + (Math.abs(z | 0) % 3), 224 + (z % 3), y, z, 13 + (z % 5), PI / 2 + 0.2, 0.9); }
}

/* The lot has only ever been seen from inside. This is the rest of it, and the gate. */
function lotEdges(b) {
  const w = { surf: SURF.wall, tile: 4 }, X = 27.4;
  const wall = (z0, z1) => {
    b.quad("blockwork", V(X, 0, z1), V(X, 0, z0), V(X, 2.4, z0), V(X, 2.4, z1), w);
    b.quad(null, V(X, 0, z1), V(X, 0, z0), V(X, 14, z0), V(X, 14, z1), w);
    b.quad("concrete", V(27, 2.4, z1), V(X, 2.4, z1), V(X, 2.4, z0), V(27, 2.4, z0), { surf: null });
  };
  wall(-32, -10.5); wall(0.5, 34.6);
  b.quad("blockwork", V(-X, 0, -32), V(-X, 0, 34.6), V(-X, 2.4, 34.6), V(-X, 2.4, -32), w);
  b.quad(null, V(-X, 0, -32), V(-X, 0, 34.6), V(-X, 14, 34.6), V(-X, 14, -32), w);
  b.quad("blockwork", V(-X, 0, 34.6), V(X, 0, 34.6), V(X, 8.4, 34.6), V(-X, 8.4, 34.6), w);
  for (const z of [-10.5, 0.5]) { b.box("blockwork", 26.9, 0, z - (z < 0 ? 0.7 : 0), 27.6, 3, z + (z < 0 ? 0 : 0.7), { tile: 4 }); }
  /* Chain-link gate, folded back against the wall outside. */
  b.quad("fence", V(27.7, 0.1, 0.6), V(27.7, 0.1, 6), V(27.7, 2.6, 6), V(27.7, 2.6, 0.6), { surf: null, tile: 1.5, cell: 3 });
  b.quad("tarmac", V(27, 0, 0.5), V(32, 0, 0.5), V(32, 0, -10.5), V(27, 0, -10.5), { surf: SURF.road, tile: 6 });
  /* The rest of the pressing plant. */
  const o = { surf: SURF.wall, tile: 4, cell: 6 };
  b.quad("brick", V(X, 0, -32), V(X, 0, -60), V(X, 11.5, -60), V(X, 11.5, -32), o);
  b.quad("brick", V(-X, 0, -60), V(-X, 0, -32), V(-X, 11.5, -32), V(-X, 11.5, -60), o);
  b.quad("brick", V(X, 0, -60), V(-X, 0, -60), V(-X, 11.5, -60), V(X, 11.5, -60), o);
  b.quad("roofing", V(-X, 11.5, -32), V(X, 11.5, -32), V(X, 11.5, -60), V(-X, 11.5, -60), { surf: SURF.concrete, tile: 6, cell: 7 });
  b.quad("sign", V(8, 6.5, -60.1), V(-8, 6.5, -60.1), V(-8, 9.6, -60.1), V(8, 9.6, -60.1), { surf: null, uv: [0, 0, 1, 1], cell: 3 });
  for (const x of [-20, -14, 14, 20]) b.quad("window", V(x + 1.8, 4.4, -60.08), V(x - 1.8, 4.4, -60.08), V(x - 1.8, 8.6, -60.08), V(x + 1.8, 8.6, -60.08), { surf: null, uv: [0, 0, 1, 1] });
  ["poster0", "poster1", "poster2", "poster3", "poster4", "poster0", "poster3"].forEach((p, i) => { const x = -18 + i * 6, z = 34.7; b.quad(p, V(x - 1, 1, z), V(x + 1, 1, z), V(x + 1, 3.8, z), V(x - 1, 3.8, z), { surf: null, uv: [0, 0, 1, 1], cell: 1.4 }); });
  for (const x of [-22, 0, 22]) b.at(x, 0.15, 35.3, 0, () => rail(b, 5, 0.45, { mat: "metal" }));
  b.layer = "far";
  for (const [x, h] of [[-19, 26], [-13, 22]]) b.at(x, 11, -52, 0, () => drum(b, "brick", 8, [[1.3, 0], [1, h - 11]], { surf: null, tile: 4, cell: 9 }));
  b.layer = null;
}

/* ---- 8. up the hill ---- */

function south(b) {
  const r = seeded(2010);
  const cols = [[-286, -212], [-200, -125], [-111, -44], [-32, 32], [44, 116], [128, 200]];
  const row = (x0, x1, z, yaw, dz) => { for (let x = x0 + 7; x < x1 - 5; x += 10.6) { const t = pick(r, PAINT); b.at(x, S(z + dz) + 0.15, z, yaw, () => (r() < 0.45 ? special(b, 8.2, 9.6, t) : house(b, 7.8, 9, 6, t, { roof: pick(r, [[1, 1, 1], [0.86, 0.9, 0.96], [1.06, 0.92, 0.84]]) }))); } };
  for (const [z0, z1] of [[130, 168], [180, 218]]) cols.forEach(([x0, x1], i) => {
    block(b, x0, z0, x1, z1, S);
    field(b, "lawn", x0 + 3.2, z0 + 3.2, x1 - 3.2, z1 - 3.2, S, { surf: SURF.grass, tile: 6, lift: 0.17, cell: 6 });
    field(b, "tarmac", x0, (z0 + z1) / 2 - 3, x1, (z0 + z1) / 2 + 3, S, { surf: SURF.road, tile: 6, lift: 0.19, cell: 6 });
    if (i !== 1 || z0 < 170) row(x0, x1, z0 + 9.4, PI, -4.5);
    row(x0, x1, z1 - 9.4, 0, -4.5);
    for (const s of ["e", "w"]) kerbside(b, r, x0, z0, x1, z1, s, S, { trees: ["cherry", "maple"] });
    for (let z = z0 + 5; z < z1 - 12; z += 14) { sloped(b, x1 - 1.4, z, z + 9, (q) => S(q) + 0.15); if (r() < 0.7) sloped(b, x0 + 1.4, z + 2, z + 10, (q) => S(q) + 0.15); }
  });
  /* The far side of King Edward: one row of houses, then forest. */
  for (const [x0, x1] of [[-286, -212], [-111, -44], [-32, 32], [44, 116], [128, 200]]) { block(b, x0, 230, x1, 250, S); row(x0, x1, 241, PI, 0); }
  for (let x = -306; x < 226; x += 7) { card(b, "conifer" + (Math.abs(x | 0) % 3), x, 12, 262 + (x % 4), 12 + (Math.abs(x) % 6), 0.1, 0.9); }
  b.box({ top: "ledge", side: "blockwork" }, -310, 10, 256, -200, 13.4, 256.6, { surf: SURF.wall, tile: 4, cell: 9 }); b.box({ top: "ledge", side: "blockwork" }, -125, 10, 256, 220, 13.4, 256.6, { surf: SURF.wall, tile: 4, cell: 9 });
  b.box({ top: "ledge", side: "blockwork" }, -310, 0, 176, -309.4, 13.4, 256, { surf: SURF.wall, tile: 4, cell: 9 });
  b.at(-108, S(222) + 0.15, 217, -PI / 2, () => sign(b, signFor("main"), SPOTS.length));
}

function hilltop(b) {
  const Y = 12.15;
  block(b, -200, 230, -125, 268, S, { mat: "pavers" });
  field(b, "lawn", -196, 254, -129, 267, S, { surf: SURF.grass, tile: 6, lift: 0.17 });
  b.layer = "far";
  b.at(-162, Y, 257, 0, () => { drum(b, "concrete", 12, [[8.4, 0], [8.4, 1.6]], { tile: 4 }); drum(b, "glassDome", 12, [[8, 1.6], [7.2, 4.4], [5, 6.8], [2.4, 8], [0, 8.4]], { surf: SURF.wall, cell: 4, tile: 3 }); });
  b.layer = null;
  b.at(-184, Y, 243, 0, () => { funbox(b, 4.6, 2, 1, { ledge: true }); });
  b.at(-162, Y, 244.6, 0, () => ledge(b, 12, 1, 0.45, { name: "fountain ledge" }));
  b.at(-140, Y, 243, PI / 2, () => { rail(b, 10, 0.5, { mat: "railRed" }); });
  for (const [x, w] of [[-179, 14], [-145, 14]]) b.at(x, Y, 251.8, PI, () => b.quarter(-w / 2, w / 2, 2, { name: "park quarter", mat: "rampGreen" }));
  for (const x of [-196, -172, -152, -129]) tree(b, "cherry", x, Y, 236, 7);
  b.box({ top: null, side: null }, -200, 12, 267.6, -125, 16, 268, { surf: SURF.wall });
  b.at(-128, Y, 233, 0, () => sign(b, signFor("qe"), SPOTS.length));
}

/* ---- 9. Stanley Park and the way north ---- */

function stanley(b) {
  const r = seeded(1888);
  const q = ROADS.find((v) => v.n === "Causeway"), P = curve(q.p, 7);
  ribbon(b, P, {
    hw: q.w, name: "lions gate", tint: [1, 1, 1], edge: "bridge", rail: "lattice", steel: "steelGreen", deck: 0.9, pier: 26, wide: true,
    skip: (i) => P[i][1] > -52 || P[i][1] < -240, ground: (x, z) => (z > -90 || (z < -196 && z > -262) ? null : z < -140 ? -3 : 0),
  });
  /* Everything below the deck until it is high enough to walk under. */
  for (const s of [-1, 1]) b.quad("rock", ...(s > 0 ? [V(-488.6, -0.1, -40), V(-488.6, -0.1, -92), V(-488.6, 5.6, -92), V(-488.6, 0, -40)] : [V(-499.4, -0.1, -92), V(-499.4, -0.1, -40), V(-499.4, 0, -40), V(-499.4, 5.6, -92)]), { surf: SURF.wall, tile: 6, cell: 8 });
  b.quad("rock", V(-488.6, -0.1, -92), V(-499.4, -0.1, -92), V(-499.4, 5.6, -92), V(-488.6, 5.6, -92), { surf: SURF.wall, tile: 6 });

  /* Towers, main cables and hangers. */
  b.layer = "far";
  const X = [-499.8, -488.2], T = [-146, -194], top = 33;
  for (const z of T) { for (const x of X) b.box("steelGreen", x - 0.7, -3, z - 0.8, x + 0.7, top, z + 0.8, { surf: null, tile: 4, cell: 9 }); for (const y of [20, 27, 32]) b.box("steelGreen", X[0], y, z - 0.5, X[1], y + 0.8, z + 0.5, { surf: null, tile: 4, cell: 12, faces: "tnsb" }); }
  const cable = (z) => (z > T[0] ? top - ((z - T[0]) / 60) * 25 : z < T[1] ? top - ((T[1] - z) / 54) * 25 : 16 + 17 * (((z + 170) / 24) ** 2));
  for (const x of X) for (let z = -88; z > -246; z -= 6) { b.tube("steelGreen", V(x, cable(z), z), V(x, cable(z - 6), z - 6), 0.2, 4, { cell: 30 }); if (cable(z) > 13.6) b.tube("steelGreen", V(x, 12.6, z), V(x, cable(z), z), 0.06, 3, { cell: 40 }); }
  b.layer = null;
  /* The lions, at the city end. */
  for (const s of [-1, 1]) b.at(-494 + s * 8.4, 0, -46, 0, () => {
    b.box({ top: "ledge", side: "concrete" }, -1.3, 0, -2.4, 1.3, 1.4, 2.4, { rails: "nsew", railName: "lion plinth", tile: 3 });
    b.box("stone1", -0.7, 1.4, -1.8, 0.7, 2.5, 1.4, { tile: 2 }); b.box("stone1", -0.8, 2.1, 0.9, 0.8, 3.8, 2.1, { tile: 2 }); b.box("stone1", -0.45, 2.5, 2.1, 0.45, 3.1, 2.5, { tile: 2 });
    for (const k of [-0.5, 0.5]) b.box("stone1", k - 0.25, 1.4, 1.2, k + 0.25, 1.8, 2.4, { tile: 2 });
  });

  /* The seawall path round the outside. */
  const W = curve([[-430, 24], [-436, 42], [-468, 50], [-520, 44], [-556, 34], [-574, -8], [-572, -60], [-568, -92], [-548, -128], [-520, -131], [-480, -131], [-450, -131], [-439, -112], [-438, -82], [-430, -66]], 8);
  ribbon(b, W, { hw: 3, mat: "path", surf: SURF.walk, edge: null, tile: 6 });
  seawall(b, [[-470, 59], [-559, 43.4], [-583, -10], [-579, -96], [-551.6, -139.4], [-446.4, -139.4], [-430.6, -112], [-430.6, -84]]);
  const clear = (x, z) => P.some((p) => Math.hypot(p[0] - x, p[1] - z) < 10) || W.some((p) => Math.hypot(p[0] - x, p[1] - z) < 6);
  for (let i = 0; i < 230; i++) { const x = -574 + r() * 140, z = -128 + r() * 166; if (clear(x, z) || (x > -474 && z > 22)) continue; tree(b, "conifer" + (i % 3), x, -0.1, z, 10 + r() * 11, 0.82 + r() * 0.22); }
  /* A log or two on the inside of the path, and the gun. */
  for (const [x, z, a] of [[-500, -126, 0], [-528, -125, 0.05], [-566, -40, PI / 2], [-560, 16, 1.2], [-500, 41, 0.1]]) b.at(x, 0, z, a, () => log(b, 8, 0.42, { name: "stanley log" }));
  for (const [x, z, a] of [[-466, -134.4, 0], [-512, -134.4, 0], [-576, -76, PI / 2], [-577, -30, PI / 2], [-536, 41, 0.16]]) b.at(x, 0, z, a, () => bench(b, 3.4));
  b.at(-452, 0, -124, 0, () => { // the lighthouse on the point
    drum(b, "paintWhite", 6, [[2.2, 0], [1.6, 8]], { tile: 4 }); drum(b, "paintRed", 6, [[2, 8], [2, 8.5], [1.2, 8.5]], { surf: null, tile: 3 }); drum(b, "lamp", 6, [[1.1, 8.5], [1.1, 10]], { surf: null, bake: false }); drum(b, "paintRed", 6, [[1.5, 10], [0, 11.4]], { surf: null, tile: 3 });
  });
  b.at(-484, 0.02, -124, PI / 2, () => kick(b, 2.6, 2.6, 0.9));
  b.at(-442, 0, -70, 0, () => sign(b, signFor("stanley"), SPOTS.length));
  b.at(-503, 0, -38, 0, () => sign(b, signFor("lions"), SPOTS.length));
}
