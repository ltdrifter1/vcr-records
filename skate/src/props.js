/* Street furniture, buildings and trees. Everything is in local space with its front toward +z; place it with b.at(). */

import { SURF } from "./builder.js";
import { V, bank, stairs } from "./shapes.js";

const WHITE = [1.12, 1.12, 1.08];

/* ---- things to skate ---- */

export function ledge(b, L, w = 0.9, h = 0.45, o = {}) {
  b.box({ top: "ledge", side: o.side || "concrete" }, -L / 2, 0, -w / 2, L / 2, h, w / 2, { rails: "nsew", tile: 3, topTint: WHITE, tint: o.tint, railName: o.name || "ledge", cell: 3 });
}

export function planter(b, L, w = 1.6, h = 0.55, o = {}) {
  ledge(b, L, w, h, o);
  b.box({ top: "hedge", side: "hedge" }, -L / 2 + 0.4, h, -w / 2 + 0.4, L / 2 - 0.4, h + (o.tall || 0.5), w / 2 - 0.4, { surf: SURF.wall, tile: 2 });
}

export function bench(b, L = 2.4) {
  b.box({ top: "plank", side: "plank" }, -L / 2, 0.36, -0.28, L / 2, 0.46, 0.28, { surf: SURF.wood, rails: "ns", railKind: "wood", railName: "bench", tile: 1.6, faces: "tnsew" });
  b.box("concrete", -L / 2 + 0.2, 0, -0.2, L / 2 - 0.2, 0.36, 0.2, { faces: "nsew", tint: [0.55, 0.56, 0.55] });
}

export function rail(b, L, h = 0.5, o = {}) { b.handrail([V(-L / 2, h, 0), V(L / 2, h, 0)], () => 0, { name: o.name || "flatbar", mat: o.mat || "railYellow" }); }

export function rack(b, n = 4) { for (let i = 0; i < n; i++) b.at((i - (n - 1) / 2) * 0.9, 0, 0, Math.PI / 2, () => { b.tube("metal", V(-0.35, 0, 0), V(-0.35, 0.72, 0), 0.03, 4); b.tube("metal", V(0.35, 0, 0), V(0.35, 0.72, 0), 0.03, 4); b.tube("metal", V(-0.35, 0.72, 0), V(0.35, 0.72, 0), 0.03, 4); }); b.rail([V(-n * 0.45, 0.74, 0), V(n * 0.45, 0.74, 0)], { kind: "metal", name: "bike rack" }); b.box({ top: null, side: null }, -n * 0.45, 0, -0.1, n * 0.45, 0.6, 0.1); }

export function hydrant(b) { b.box("paintRed", -0.14, 0, -0.14, 0.14, 0.62, 0.14, { tint: [1, 1, 1] }); b.box("paintRed", -0.24, 0.36, -0.08, 0.24, 0.48, 0.08, { surf: null }); }

export function kick(b, w, run, h) {
  const x = w / 2, N = 4, P = [];
  for (let i = 0; i <= N; i++) { const t = i / N; P.push([run * (1 - t), h * (t * 0.7 + t * t * 0.3)]); }
  for (let i = 0; i < N; i++) {
    const [z0, y0] = P[i], [z1, y1] = P[i + 1], d = { surf: SURF.wall, tile: 2, tint: [0.7, 0.7, 0.7] };
    b.quad("plywood", V(-x, y0, z0), V(x, y0, z0), V(x, y1, z1), V(-x, y1, z1), { surf: SURF.kicker, tile: 2 });
    b.quad("plywood", V(x, 0, z0), V(x, 0, z1), V(x, y1, z1), V(x, y0, z0), d);
    b.quad("plywood", V(-x, 0, z1), V(-x, 0, z0), V(-x, y0, z0), V(-x, y1, z1), d);
  }
  b.quad("plywood", V(x, 0, 0), V(-x, 0, 0), V(-x, h, 0), V(x, h, 0), { surf: SURF.wall, tile: 2, tint: [0.55, 0.55, 0.55] });
}

/* Pyramid with a flat top and, if asked, a ledge or rail over it. */
export function funbox(b, B, T, H, o = {}) {
  const mat = o.mat || "slab";
  for (let i = 0; i < 4; i++) b.at(0, 0, 0, (i * Math.PI) / 2, () => b.quad(mat, V(-B, 0, B), V(B, 0, B), V(T, H, T), V(-T, H, T), { surf: SURF.bank, tile: 4 }));
  b.quad(mat, V(-T, H, T), V(T, H, T), V(T, H, -T), V(-T, H, -T), { surf: SURF.concrete, tile: 4, tint: [1.06, 1.06, 1.04] });
  if (o.ledge) b.at(0, H, 0, 0, () => ledge(b, T * 1.7, 1, 0.42, { name: o.name }));
  if (o.rail) b.handrail([V(-B - 0.2, 0.55, 0), V(-T, H + 0.55, 0), V(T, H + 0.55, 0), V(B + 0.2, 0.55, 0)], (x) => (Math.abs(x) < T ? H : Math.abs(x) > B ? 0 : H * (1 - (Math.abs(x) - T) / (B - T))), { name: o.name || "kinkrail", mat: "railRed" });
}

export function log(b, L, r = 0.38, o = {}) {
  b.tube("bark", V(-L / 2, r, 0), V(L / 2, r, 0), r, 7, { cell: 5 });
  b.box({ top: null, side: null }, -L / 2, 0, -r * 0.8, L / 2, r * 1.9, r * 0.8, { surf: SURF.wood });
  for (const s of [-1, 1]) b.quad("logEnd", V((s * L) / 2, 0.02, s * r), V((s * L) / 2, 0.02, -s * r), V((s * L) / 2, r * 2, -s * r), V((s * L) / 2, r * 2, s * r), { surf: null, uv: [0, 0, 1, 1] });
  b.rail([V(-L / 2, r * 2 + 0.01, 0), V(L / 2, r * 2 + 0.01, 0)], { kind: "wood", name: o.name || "log" });
}

/* ---- traffic ---- */

/* Local x is the length. The roof edges grind. */
export function car(b, tint = [1, 1, 1], o = {}) {
  const W = 0.86, L = 2.05, metal = SURF.metal;
  b.box({ top: "carTop", side: "carSide" }, -L, 0.08, -W, L, 0.84, W, { surf: metal, sideUv: [0, 0, 1, 1], tile: 2, tint, cell: 3 });
  b.box({ top: "carTop", side: "carGlass" }, -1.05, 0.84, -W + 0.1, 0.85, 1.36, W - 0.1, { surf: metal, sideUv: [0, 0, 1, 1], tile: 2, topTint: tint, rails: "ns", railKind: "metal", railName: "car", cell: 3 });
  for (const s of [-1, 1]) b.rail([V(-L, 0.86, s * W), V(-1.05, 0.86, s * W)], { kind: "metal", name: "car" });
  b.quad("shadow", V(-L - 0.2, 0.02, W + 0.2), V(L + 0.2, 0.02, W + 0.2), V(L + 0.2, 0.02, -W - 0.2), V(-L - 0.2, 0.02, -W - 0.2), { surf: null, uv: [0, 0, 1, 1], bake: false });
}

export function bus(b) {
  b.box({ top: "carTop", side: "busSide", faces: { e: "busEnd", w: "busEnd" } }, -5.6, 0.1, -1.25, 5.6, 3, 1.25, { surf: SURF.metal, sideUv: [0, 0, 1, 1], tile: 3, rails: "ns", railKind: "metal", railName: "bus", cell: 4 });
  b.quad("shadow", V(-6, 0.02, 1.7), V(6, 0.02, 1.7), V(6, 0.02, -1.7), V(-6, 0.02, -1.7), { surf: null, uv: [0, 0, 1, 1], bake: false });
  for (const s of [-0.5, 0.5]) b.tube("metal", V(1, 3, s), V(5.4, 5.2, s), 0.05, 3, { cell: 6 }); // trolley poles
}

export function train(b, n = 2) {
  for (let i = 0; i < n; i++) b.at((i - (n - 1) / 2) * 13, 0, 0, 0, () => b.box({ top: "carTop", side: "trainSide", faces: { e: "trainEnd", w: "trainEnd" } }, -6.3, 0.35, -1.2, 6.3, 3.1, 1.2, { surf: SURF.metal, sideUv: [0, 0, 1, 1], tile: 3, rails: "ns", railKind: "metal", railName: "train", cell: 5 }));
}

export function dumpster(b, tint) { b.box({ top: "binLid", side: "bin" }, -1.1, 0.1, -0.7, 1.1, 1.24, 0.7, { surf: SURF.metal, rails: "ns", railKind: "metal", railName: "bins", tile: 2.2, tint }); }

/* ---- upright things, thin enough not to spoil a line ---- */

export function lamp(b, h = 7) {
  b.tube("metal", V(0, 0, 0), V(0, h, 0), 0.08, 4, { cell: 8 });
  b.tube("metal", V(0, h, 0), V(0, h + 0.3, 1.6), 0.05, 4);
  b.box("lamp", -0.14, h + 0.2, 1.3, 0.14, h + 0.33, 2, { surf: null, bake: false });
}

export function globes(b) {
  b.tube("ironGreen", V(0, 0, 0), V(0, 3.1, 0), 0.07, 5);
  for (const [x, y] of [[-0.42, 3], [0.42, 3], [0, 3.35]]) b.box("lamp", x - 0.17, y, -0.17, x + 0.17, y + 0.34, 0.17, { surf: null, bake: false });
  b.tube("ironGreen", V(-0.42, 2.98, 0), V(0.42, 2.98, 0), 0.04, 4);
}

/* Trees are pairs of crossed cards, the way the hardware liked them. */
export function tree(b, kind, x, y, z, h, tone = 1) {
  const w = h * (kind.startsWith("conifer") ? 0.46 : 0.86), t = [tone, tone, tone], o = { surf: null, uv: [0, 0, 1, 1], cell: 99, bake: false, tint: t, normal: V(0, 1, 0) };
  const a = (x * 7.3 + z * 3.1) % 1.5, c = (Math.cos(a) * w) / 2, s = (Math.sin(a) * w) / 2;
  b.quad(kind, V(x - c, y - 0.15, z - s), V(x + c, y - 0.15, z + s), V(x + c, y + h, z + s), V(x - c, y + h, z - s), o);
  b.quad(kind, V(x + s, y - 0.15, z - c), V(x - s, y - 0.15, z + c), V(x - s, y + h, z + c), V(x + s, y + h, z - c), o);
}

/* One card, for the back rows. */
export function card(b, kind, x, y, z, h, yaw, tone = 1) {
  const w = h * 0.5, c = (Math.cos(yaw) * w) / 2, s = (Math.sin(yaw) * w) / 2;
  b.quad(kind, V(x - c, y - 0.3, z - s), V(x + c, y - 0.3, z + s), V(x + c, y + h, z + s), V(x - c, y + h, z - s), { surf: null, uv: [0, 0, 1, 1], cell: 99, bake: false, tint: [tone, tone, tone], normal: V(0, 1, 0) });
}

export function giant(b, x, z, r, h) {
  b.at(x, 0, z, 0, () => {
    const n = 7, at = (i, q, y) => V(Math.cos((i / n) * 6.2832) * q, y, Math.sin((i / n) * 6.2832) * q);
    for (let i = 0; i < n; i++) { b.quad("bark", at(i + 1, r * 1.35, -0.2), at(i, r * 1.35, -0.2), at(i, r, 2), at(i + 1, r, 2), { surf: SURF.wall, uvLocal: true, tile: 3, cell: 3 }); b.quad("bark", at(i + 1, r, 2), at(i, r, 2), at(i, r * 0.8, h), at(i + 1, r * 0.8, h), { surf: SURF.wall, uvLocal: true, tile: 3, cell: 8 }); }
  });
}

/* ---- buildings ---- */

/* Plain block with a shopfront band, a wall above and a roof. style: { wall, tile, shop, roof, tint } */
export function building(b, x0, z0, x1, z1, y, h, st = {}) {
  const g = st.shop ? st.shopH || 3.6 : 0, base = st.base === undefined ? y : st.base, o = { surf: SURF.wall, tile: st.tile || 8, tint: st.tint, cell: h > 14 ? 9 : 5 };
  const side = (mat, lo, hi, opt) => {
    b.quad(mat, V(x0, lo, z1), V(x1, lo, z1), V(x1, hi, z1), V(x0, hi, z1), opt(x1 - x0));
    b.quad(mat, V(x1, lo, z0), V(x0, lo, z0), V(x0, hi, z0), V(x1, hi, z0), opt(x1 - x0));
    b.quad(mat, V(x1, lo, z1), V(x1, lo, z0), V(x1, hi, z0), V(x1, hi, z1), opt(z1 - z0));
    b.quad(mat, V(x0, lo, z0), V(x0, lo, z1), V(x0, hi, z1), V(x0, hi, z0), opt(z1 - z0));
  };
  if (base < y) side(st.wall, base, y, () => o);
  if (g) side(st.shop, y, y + g, (w) => ({ surf: SURF.wall, uv: [0, 0, Math.max(1, Math.round(w / 9)) * 0.5, 1], cell: 5, tint: st.shopTint }));
  /* Whole windows only: the texture is stretched to land on a storey and a bay. */
  const u = (w) => Math.max(1, Math.round(w / o.tile)), v = Math.max(1, Math.round((h - g) / (st.storey || o.tile)));
  side(st.wall, y + g, y + h, (w) => ({ ...o, uv: [0, 0, u(w), v] }));
  b.quad(st.roof || "roofing", V(x0, y + h, z1), V(x1, y + h, z1), V(x1, y + h, z0), V(x0, y + h, z0), { surf: SURF.concrete, tile: 6, cell: 7 });
  if (st.cap) b.box(st.cap, x0 - 0.3, y + h - 0.5, z0 - 0.3, x1 + 0.3, y + h + 0.35, z1 + 0.3, { surf: null, faces: "tnsewb", tile: 4, cell: 8 });
  if (st.hvac !== false && h > 9) { const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, q = Math.min(x1 - x0, z1 - z0) * 0.22; b.box("concrete", mx - q, y + h, mz - q, mx + q, y + h + 2.2, mz + q, { surf: null, tile: 4, cell: 6 }); }
  b.solid(x0, y, z0, x1, y + h, z1);
}

/* Pitched-roof house, gable end to the street. w along x, d along z, front at z = d / 2. */
export function house(b, w, d, h, tint, o = {}) {
  const x = w / 2, z = d / 2, r = h + w * 0.34, e = 0.5, s = { surf: SURF.wall, tint, cell: 5 };
  b.box({ top: null, side: "siding", faces: { s: o.front || "houseFront" } }, -x, -1.5, -z, x, h, z, { ...s, tile: 5, faces: "nsew" });
  for (const k of [1, -1]) b.tri("siding", V(-x * k, h, z * k), V(x * k, h, z * k), V(0, r, z * k), { surf: null, tint, tile: 5 });
  for (const k of [1, -1]) {
    const E = V(k * (x + e), h - 0.3, z + e), F = V(k * (x + e), h - 0.3, -z - e), T = V(0, r + 0.05, z + e), U = V(0, r + 0.05, -z - e);
    if (k > 0) b.quad("shingle", E, F, U, T, { surf: SURF.out, tile: 5, cell: 5, tint: o.roof }); else b.quad("shingle", F, E, T, U, { surf: SURF.out, tile: 5, cell: 5, tint: o.roof });
    b.quad("shingle", ...(k > 0 ? [F, E, T, U] : [E, F, U, T]), { surf: null, tile: 5, cell: 9, tint: [0.4, 0.4, 0.42] });
  }
  b.solid(-x, 0, -z, x, h, z);
}

/* The Vancouver Special: low roof, balcony across the front, brick veneer below. */
export function special(b, w, d, tint) {
  const x = w / 2, z = d / 2;
  b.box({ top: "roofing", side: "siding", faces: { s: "special" } }, -x, -1.5, -z, x, 5.4, z, { surf: SURF.wall, tint, tile: 5, cell: 5 });
  b.box({ top: "concrete", side: "railWhite" }, -x, 2.75, z, x, 3.65, z + 1.2, { surf: null, tile: 2, cell: 4, faces: "sew" });
  b.box({ top: "concrete", side: "concrete" }, -x, 2.6, z, x, 2.78, z + 1.2, { surf: SURF.wall, tile: 3, cell: 4, faces: "tsewb" });
  b.solid(-x, 0, -z, x, 5.4, z);
}

/* Board on two posts with a place name on it. n is its row in the sign sheet. */
export function sign(b, n, of, w = 4.4, y = 2.6) {
  const h = w * 0.25, v1 = 1 - n / of, v0 = 1 - (n + 1) / of;
  for (const s of [-1, 1]) b.tube("metal", V(s * w * 0.36, 0, 0), V(s * w * 0.36, y + h, 0), 0.05, 4, { cell: 6 });
  b.quad("signs", V(-w / 2, y, 0.07), V(w / 2, y, 0.07), V(w / 2, y + h, 0.07), V(-w / 2, y + h, 0.07), { surf: null, uv: [0, v0, 1, v1], cell: 5 });
  b.quad("signBack", V(w / 2, y, -0.02), V(-w / 2, y, -0.02), V(-w / 2, y + h, -0.02), V(w / 2, y + h, -0.02), { surf: null, tile: 4, cell: 5 });
}

/* Many-sided wall or cone round the origin. rings: [[radius, y], ...] from the bottom up. */
export function drum(b, mat, n, rings, o = {}) {
  const at = (i, [r, y]) => { const a = (i / n) * Math.PI * 2 + (o.turn || 0); return V(Math.cos(a) * r, y, Math.sin(a) * r); };
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) {
    const A = at(i + 1, rings[k]), B = at(i, rings[k]), C = at(i, rings[k + 1]), D = at(i + 1, rings[k + 1]);
    const op = { surf: o.surf === undefined ? SURF.wall : o.surf, tint: o.tint, bake: o.bake, tile: o.tile || 4, cell: o.cell || 6, uvLocal: true };
    if (rings[k + 1][0] < 0.02) b.tri(mat, A, B, C, { ...op, uv: o.tri }); else if (o.tri) { b.tri(mat, A, B, C, { ...op, uv: o.tri }); b.tri(mat, A, C, D, { ...op, uv: o.tri }); } else b.quad(mat, A, B, C, D, op);
  }
}

export { stairs, bank };
