/* Vancouver Island: one road, end to end, with the towns hung off it. South is Victoria over the Malahat, west is the
   beach through Cathedral Grove, north is Cumberland, the snow, the pier, and a lighthouse where the road stops. */

import { SURF } from "./builder.js";
import { V, bank, curve, field, flat, land, ribbon, roundRect, stairs } from "./shapes.js";
import { bench, building, bus, car, card, drum, funbox, giant, globes, house, kick, lamp, ledge, log, planter, rail, sign, tree } from "./props.js";
import { block, pick, roads, seawall, signFor, terrace } from "./city.js";
import { ISLAND, ISLETS, ROADS, SPOTS } from "./places.js";
import { seeded } from "./tape.js";

const PI = Math.PI, FLAT = () => 0;
const PAINT = [[1, 1, 1], [0.86, 0.66, 0.54], [0.72, 0.84, 0.82], [0.94, 0.86, 0.62], [0.64, 0.72, 0.8], [0.78, 0.84, 0.68]];
const road = (n) => ROADS.find((q) => q.n === n);
const at = (id) => signFor(id);

export function island(b) {
  land(b, "forest", ISLAND, -0.1, { surf: SURF.woods });
  for (const p of ISLETS) land(b, "forest", p, -0.6, { surf: SURF.out });
  roads(b, "island", FLAT);
  highways(b);
  nanaimo(b);
  victoria(b);
  grove(b);
  tofino(b);
  cumberland(b);
  washington(b);
  river(b);
  scott(b);
  woods(b);
}

const LINES = {};
function highways(b) {
  for (const n of ["Malahat", "Island Highway", "Oceanside Route", "Highway 4", "Mountain Road", "Inland Highway", "Highway 19"]) {
    const q = road(n), P = (LINES[n] = curve(q.p, 7)), high = P.some((p) => p[2] > 3);
    ribbon(b, P, { hw: q.w, edge: high ? "guard" : null, name: "guardrail", bank: true, slope: high ? "rock" : "grass", skip: (i) => i < 2 || i > P.length - 4 || P[i][2] < 1 || (n === "Highway 19" && Math.hypot(P[i][0] + 1138, P[i][1] + 574) < 17) });
  }
  LINES["The Run"] = curve(road("The Run").p, 6);
}

/* ---- the ferry side ---- */

function nanaimo(b) {
  const r = seeded(1853);
  field(b, "tarmac", -1178, -270, -1087, -168, FLAT, { surf: SURF.road, tile: 6, cell: 6 });
  block(b, -1156, -266, -1096, -230);
  block(b, -1156, -208, -1102, -174);
  terrace(b, r, -1152, -264, -1100, -254, 0.15, ["brick", "tan", "red"], 7, 13, 11);
  for (const x of [-1148, -1126, -1104]) b.at(x, 0.15, -232, 0, () => lamp(b));
  /* The Bastion: eight sides, whitewashed, the top storey hanging over the rest. */
  b.at(-1112, 0.15, -192, 0, () => {
    drum(b, "bastion", 8, [[4, 0], [4, 5.6]], { tile: 4, turn: PI / 8 });
    drum(b, "plank", 8, [[4, 5.5], [4.9, 5.6]], { surf: null, tile: 3, turn: PI / 8 });
    drum(b, "bastion", 8, [[4.9, 5.6], [4.9, 8.2]], { tile: 4, turn: PI / 8 });
    drum(b, "shingle", 8, [[5.5, 8.1], [0, 11.6]], { surf: null, tile: 4, turn: PI / 8, tint: [0.9, 0.62, 0.54] });
    b.tube("metal", V(0, 11, 0), V(0, 15, 0), 0.06, 4);
    b.solid(-4, 0, -4, 4, 8, 4, true);
  });
  /* Bathtubs, for the race. Every one of them has coping. */
  for (const [x, z, a] of [[-1140, -196, 0], [-1128, -201, 0.4], [-1140, -184, -0.3]]) b.at(x, 0.15, z, a, () => {
    b.box({ top: "paintWhite", side: "paintWhite" }, -1.9, 0, -0.95, 1.9, 0.72, 0.95, { rails: "nsew", railName: "bathtub", tile: 3 });
    b.quad("poolBlue", V(-1.5, 0.735, 0.6), V(1.5, 0.735, 0.6), V(1.5, 0.735, -0.6), V(-1.5, 0.735, -0.6), { surf: null, tile: 3 });
    b.tube("gold", V(1.7, 0.72, 0), V(1.7, 1.1, 0), 0.05, 4); b.tube("gold", V(1.7, 1.1, 0), V(1.3, 1.05, 0), 0.05, 4);
  });
  /* Nanaimo bars: crumb, custard, chocolate. */
  for (const [x, z, L] of [[-1144, -244, 7], [-1126, -244, 9], [-1108, -244, 6]]) b.at(x, 0.15, z, 0, () => {
    b.box("barBase", -L / 2, 0, -0.8, L / 2, 0.22, 0.8, { tile: 2, faces: "nsew" });
    b.box("barCustard", -L / 2, 0.22, -0.8, L / 2, 0.38, 0.8, { tile: 2, faces: "nsew" });
    b.box("barTop", -L / 2, 0.38, -0.8, L / 2, 0.52, 0.8, { tile: 2, rails: "nsew", railName: "nanaimo bar" });
  });
  b.at(-1126, 0.15, -179, 0, () => rail(b, 10, 0.5, { mat: "railRed", name: "harbour rail" }));
  b.at(-1150, 0.15, -190, PI / 2, () => b.quarter(-9, 9, 2.4, { name: "nanaimo quarter", mat: "ramp" }));
  seawall(b, [[-1087.4, -264], [-1087.4, -229.6]]); seawall(b, [[-1087.4, -208.4], [-1087.4, -170]]);
  b.at(-1100, 0, -208.6, 0, () => sign(b, at("nanaimo"), SPOTS.length, 5, 2.8));
  b.at(-1090.6, 0, -246, PI / 2, () => car(b, [0.5, 0.68, 0.7])); b.at(-1090.6, 0, -188, PI / 2, () => bus(b));
  for (const x of [-1099, -1153]) tree(b, "maple", x, 0.15, -176, 8);
}

/* ---- south ---- */

function victoria(b) {
  const r = seeded(1862);
  field(b, "tarmac", -1214, 316, -1098, 418, FLAT, { surf: SURF.road, tile: 6, cell: 6 });
  flat(b, "pavers", -1214, 352, -1202, 418, 0.03, { surf: SURF.walk, tile: 3.4, cell: 5 });
  seawall(b, [[-1213.6, 352], [-1213.6, 418]], "causeway");
  for (let z = 358; z < 416; z += 9) b.at(-1211, 0.03, z, 0, () => globes(b));
  for (const z of [366, 384, 402]) b.at(-1207, 0.03, z, PI / 2, () => ledge(b, 9, 0.9, 0.45, { name: "causeway ledge" }));
  /* Parliament, across the bottom, with every step it can manage. */
  const Z = 402;
  block(b, -1196, 366, -1126, 416);
  field(b, "lawn", -1192, 370, -1166, 392, FLAT, { surf: SURF.grass, tile: 6, lift: 0.17 });
  field(b, "lawn", -1156, 370, -1130, 392, FLAT, { surf: SURF.grass, tile: 6, lift: 0.17 });
  b.at(-1161, 0.15, Z, 0, () => {
    const st = { wall: "stone", tile: 8, storey: 11, hvac: false, cap: "concrete" };
    building(b, -30, 3, 30, 13, 0, 11, st);
    b.layer = "far";
    for (const x of [-31, 31]) b.at(x, 0, 6, 0, () => { building(b, -5, -4, 5, 8, 0, 13, { ...st, storey: 13 }); drum(b, "domeGreen", 8, [[4.4, 13], [3.6, 16.4], [1.6, 18.4], [0, 19.4]], { surf: null, tile: 4, cell: 8, turn: PI / 8 }); });
    b.at(0, 0, 8, 0, () => { building(b, -6, -5, 6, 5, 0, 16, { ...st, storey: 16 }); drum(b, "stone1", 10, [[5, 16], [5, 20.5]], { surf: null, tile: 4, cell: 8 }); drum(b, "domeGreen", 10, [[5.4, 20.5], [5, 24], [3.4, 27], [1.2, 28.6], [1, 31], [0, 31.4]], { surf: null, tile: 4, cell: 8 }); b.tube("gold", V(0, 31, 0), V(0, 34, 0), 0.2, 4); });
    b.layer = null;
    /* Terrace and steps facing the lawn. */
    b.box({ top: "pavers", side: "stone1" }, -14, 0, -3, 14, 1.5, 3, { faces: "tew", tile: 3.4, cell: 4 });
    b.at(0, 0, -3, PI, () => stairs(b, 18, 4.2, 1.5, 8, { rails: [-4, 4], hubbas: true, name: "parliament rail", railMat: "metal" }));
    for (const s of [-1, 1]) b.at(s * 12, 0, -3, PI, () => bank(b, 4, 5, 1.5));
    b.at(0, 1.5, 0.6, 0, () => ledge(b, 12, 0.9, 0.45, { name: "parliament ledge" }));
  });
  /* Fountain in the middle of the lawn walk: an empty one, naturally. */
  b.at(-1161, 0.15, 380, 0, () => {
    const L = roundRect(-5, -5, 5, 5, 4.9, 3);
    for (let i = 0; i < L.length; i++) { const [ax, az] = L[i], [cx, cz] = L[(i + 1) % L.length], n = Math.hypot(cx - ax, cz - az); if (n < 0.3) continue; b.at(ax, 0, az, Math.atan2(-(cz - az), cx - ax), () => b.box({ top: "ledge", side: "stone1" }, 0, 0, -0.3, n, 0.5, 0.3, { tile: 3, topTint: [1.1, 1.1, 1.06] })); }
    b.rail([...L, L[0]].filter(([x, z], i, a) => !i || Math.hypot(x - a[i - 1][0], z - a[i - 1][1]) > 0.3).map(([x, z]) => V(x, 0.5, z)), { kind: "concrete", name: "fountain" });
    drum(b, "stone1", 8, [[0.9, 0], [0.5, 1.6], [1.4, 2], [0, 2.1]], { tile: 3 });
  });
  /* The big hotel on the harbour: ivy, steep green roofs, afternoon tea. It looks west, as it should. */
  b.at(-1106, 0.15, 356, 0, () => {
    const st = { wall: "chateau", tile: 7, storey: 7, hvac: false };
    b.layer = "far";
    building(b, -4, -28, 8, 28, 0, 17, st);
    for (const z of [-28, 28]) building(b, -7, z - 5, 8, z + 5, 0, 21, st);
    building(b, -6.5, -7, 8, 7, 0, 23, st);
    const roof = (z0, z1, y, x0, h) => { const m = (x0 + 8) / 2, q = (z1 - z0) * 0.12; for (const f of [[V(x0, y, z0), V(x0, y, z1), V(m, y + h, z1 - q), V(m, y + h, z0 + q)], [V(8, y, z1), V(8, y, z0), V(m, y + h, z0 + q), V(m, y + h, z1 - q)]]) b.quad("domeGreen", ...f, { surf: null, tile: 5, cell: 9 }); b.tri("domeGreen", V(8, y, z0), V(x0, y, z0), V(m, y + h, z0 + q), { surf: null, tile: 5 }); b.tri("domeGreen", V(x0, y, z1), V(8, y, z1), V(m, y + h, z1 - q), { surf: null, tile: 5 }); };
    roof(-23, 23, 17, -4, 6); roof(-33, -23, 21, -7, 8); roof(23, 33, 21, -7, 8); roof(-7, 7, 23, -6.5, 9);
    b.layer = null;
    b.box({ top: "ledge", side: "stone1" }, -10.4, 0, -6, -6.5, 0.9, 6, { rails: "w", railName: "portico", tile: 4 });
    b.at(-10.4, 0, 0, -PI / 2, () => stairs(b, 8, 2.4, 0.9, 5, { rails: [0], name: "tea rail", railMat: "gold" }));
    for (const z of [-17, 17]) b.at(-9, 0, z, PI / 2, () => planter(b, 14, 1.8, 0.55, { name: "tea ledge" }));
  });
  /* Government Street end: shops and a small park to warm up in. */
  block(b, -1200, 322, -1178, 346); block(b, -1154, 320, -1120, 334);
  terrace(b, r, -1199, 324, -1179, 334, 0.15, ["red", "brick"], 8, 12, 10);
  terrace(b, r, -1153, 321, -1121, 329, 0.15, ["brick", "tan", "red"], 8, 12, 11);
  b.at(-1189, 0.15, 341, 0, () => { ledge(b, 12, 0.9, 0.44); });
  b.at(-1138, 0, 346, 0, () => { funbox(b, 4.8, 2.1, 1, { ledge: true }); b.at(-14, 0, 0, 0, () => rail(b, 9, 0.5, { mat: "railYellow" })); });
  b.at(-1185, 0, 358, 0, () => kick(b, 2.4, 2.6, 0.9));
  b.at(-1176.6, 0, 325, -PI / 2, () => sign(b, at("victoria"), SPOTS.length));
  for (const [x, z] of [[-1192, 396], [-1130, 396], [-1190, 372], [-1132, 372]]) tree(b, "cherry", x, 0.15, z, 8);
  for (let z = 322; z < 416; z += 8) card(b, "conifer" + (z % 3), -1099, 0, z, 9 + (z % 5), PI / 2, 0.9);
  b.quad(null, V(-1098.5, -1, 416), V(-1098.5, -1, 316), V(-1098.5, 9, 316), V(-1098.5, 9, 416), { surf: SURF.wall }); b.quad(null, V(-1098.6, -1, 316), V(-1098.6, -1, 416), V(-1098.6, 9, 416), V(-1098.6, 9, 316), { surf: SURF.wall });
  /* Boats in the harbour. */
  for (const [x, z, a] of [[-1224, 366, 0.3], [-1232, 384, -0.2], [-1222, 402, 0.1]]) b.at(x, -2.6, z, a, () => { b.box({ top: "planks", side: "paintWhite" }, -4, -0.3, -1.2, 4, 0.9, 1.2, { surf: null, tile: 3 }); b.tube("metal", V(0, 0.9, 0), V(0, 10, 0), 0.07, 4, { cell: 20 }); b.box("paintWhite", -1.4, 0.9, -0.8, 1.2, 1.8, 0.8, { surf: null }); });
}

/* ---- west ---- */

function grove(b) {
  const P = LINES["Highway 4"], r = seeded(800);
  const near = (x, z, d) => P.some((p) => Math.hypot(p[0] - x, p[1] - z) < d);
  for (let i = 0, n = 0; i < 400 && n < 40; i++) {
    const x = -1276 + r() * 84, z = -372 + r() * 92, R = 1.2 + r() * 0.9;
    if (near(x, z, 10.5 + R)) continue;
    n++;
    giant(b, x, z, R, 26 + r() * 10);
    b.solid(x - R * 0.7, -0.1, z - R * 0.7, x + R * 0.7, 20, z + R * 0.7);
    for (const k of [0, 1.2]) card(b, "conifer" + (n % 3), x, 12, z, 24, k, 0.72);
    tree(b, "fern", x + R * 2, -0.1, z + 1, 1.5);
  }
  /* The ones that came down, and a boardwalk between them. */
  for (const [x, z, a, L, R] of [[-1222, -336.5, 0.06, 16, 0.7], [-1250, -333.4, -0.03, 15, 0.62], [-1236, -309, 0.1, 15, 0.66], [-1210, -314.6, -0.1, 12, 0.6]]) b.at(x, -0.1, z, a, () => log(b, L, R, { name: "fallen giant" }));
  flat(b, "planks", -1256, -346, -1206, -342, 0.22, { surf: SURF.deck, tile: 3, cell: 5 });
  b.box({ top: null, side: "plank" }, -1256, -0.1, -346, -1206, 0.22, -342, { surf: null, faces: "nsew", tile: 3, cell: 6 });
  b.at(-1230, 0.22, -344, 0, () => rail(b, 12, 0.5, { mat: "railYellow", name: "boardwalk rail" }));
  b.at(-1196, 0, -334.5, -0.3, () => sign(b, at("grove"), SPOTS.length));
}

function tofino(b) {
  const r = seeded(1971);
  land(b, "sand", [[-1390, -134], [-1334, -134], [-1334, -200], [-1334, -240], [-1334, -298], [-1402, -298], [-1410, -200]], 0.02, { surf: SURF.sand, cliff: null, tile: 7 });
  flat(b, "planks", -1366, -240, -1330, -214, 0.06, { surf: SURF.deck, tile: 3, cell: 5 });
  /* Surf shack and a mini ramp with a spine: the reason anyone comes in winter. */
  b.at(-1338, 0.06, -206, 0, () => building(b, -6, -5, 6, 5, 0, 4.4, { wall: "corrAqua", tile: 4, storey: 4.4, shop: null, hvac: false }));
  b.at(-1383, 0.03, -192, PI / 2, () => {
    flat(b, "plywood", -7, 0, 7, 15, 0.03, { surf: SURF.wood, tile: 3, cell: 4 });
    b.quarter(-7, 7, 2.1, { name: "surf shack mini", mat: "rampGreen" });
    b.at(0, 0, 15, PI, () => b.quarter(-7, 7, 2.1, { name: "surf shack mini", mat: "rampGreen" }));
  });
  /* Boards stood up for a bench, boards laid down for a ledge. */
  for (let i = 0; i < 5; i++) b.at(-1331.6, 0, -201 - i * 1.6, PI / 2, () => b.box("board" + (i % 3), -0.3, 0, -0.05, 0.3, 2.6, 0.05, { surf: null, tile: 3 }));
  b.at(-1366, 0.06, -221, 0, () => ledge(b, 11, 0.9, 0.45, { name: "shack ledge" }));
  b.at(-1366, 0.06, -234, 0, () => rail(b, 10, 0.5, { mat: "railYellow", name: "shack rail" }));
  /* Driftwood, thrown up in lines. */
  for (const [x, z, a, L] of [[-1378, -150, 1.5, 12], [-1366, -158, 1.7, 10], [-1352, -150, 1.4, 11], [-1382, -262, 1.6, 12], [-1366, -270, 1.45, 11], [-1352, -262, 1.6, 10], [-1392, -240, 1.55, 11], [-1380, -284, 0.1, 13], [-1350, -286, -0.08, 12], [-1362, -176, 0.12, 11]]) b.at(x, 0.02, z, a, () => log(b, L, 0.42, { name: "driftwood" }));
  b.at(-1368, 0.03, -254, 0, () => kick(b, 2.6, 2.6, 0.9)); b.at(-1368, 0.03, -168, PI, () => kick(b, 2.6, 2.6, 0.9));
  b.at(-1341, 0.02, -246, PI / 2, () => sign(b, at("tofino"), SPOTS.length));
  /* Swell coming in: three long rollers of painted water, past where you can ride. */
  for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) { const x = -1420 - k * 11, z = -150 - i * 26 - k * 7; b.quad("foam", V(x, -2.5, z + 24), V(x, -2.5, z), V(x - 1.6, -1.7 + k * 0.1, z), V(x - 1.6, -1.7 + k * 0.1, z + 24), { surf: null, uv: [0, 0, 5, 1], cell: 12, bake: false }); }
  for (let i = 0; i < 40; i++) card(b, "conifer" + (i % 3), -1328 + r() * 12, -0.1, -138 - r() * 160 > -236 && i % 2 ? -146 - r() * 40 : -250 - r() * 48, 9 + r() * 8, PI / 2 + (r() - 0.5) * 0.6, 0.84);
}

/* ---- north ---- */

function cumberland(b) {
  const r = seeded(1888);
  field(b, "tarmac", -1264, -440, -1152, -390, FLAT, { surf: SURF.road, tile: 6, cell: 6 });
  block(b, -1252, -440, -1176, -423); block(b, -1252, -407, -1176, -390);
  /* Dunsmuir Avenue: false fronts, one of everything. */
  const front = (x, w, h, z0, z1, tint, mat = "falseFront") => building(b, x, z0, x + w, z1, 0.15, h, { wall: mat, tile: 6, storey: h - 3.6, shop: "shops", hvac: false, tint });
  let x = -1250;
  for (const [w, h, t] of [[10, 7.4, 1], [9, 8.4, 2], [12, 7, 3], [9, 9, 4], [11, 7.6, 5], [10, 8.2, 0], [11, 7.2, 1]]) { front(x, w, h, -439, -428, PAINT[t]); x += w + 0.02; }
  x = -1250;
  for (const [w, h, t] of [[11, 7.6, 3], [10, 8.6, 0]]) { front(x, w, h, -402, -391, PAINT[t]); x += w; }
  /* Ours. */
  building(b, -1228, -402, -1212, -391, 0.15, 8.4, { wall: "brick", tile: 4, storey: 4.8, shop: "clubShop", hvac: false });
  b.quad("sign", V(-1213.4, 5, -402.08), V(-1226.6, 5, -402.08), V(-1226.6, 7.6, -402.08), V(-1213.4, 7.6, -402.08), { surf: null, uv: [0, 0, 1, 1], cell: 3 });
  for (const [i, px] of [[0, -1229.4], [1, -1210.4]]) b.at(px, 0.15, -402.6, PI, () => b.quad("poster" + i, V(-0.8, 0.6, 0), V(0.8, 0.6, 0), V(0.8, 2.84, 0), V(-0.8, 2.84, 0), { surf: null, uv: [0, 0, 1, 1], cell: 1.4 }));
  x = -1210;
  for (const [w, h, t] of [[11, 7.2, 5], [10, 8.8, 2], [12, 7.4, 4]]) { front(x, w, h, -402, -391, PAINT[t]); x += w; }
  for (const px of [-1240, -1206, -1184]) { b.at(px, 0.15, -424.4, 0, () => ledge(b, 8, 0.8, 0.44, { name: "dunsmuir ledge" })); b.at(px - 6, 0.15, -406, 0, () => lamp(b, 5)); }
  b.at(-1220, 0.15, -405.4, 0, () => rail(b, 9, 0.5, { mat: "railRed", name: "shop rail" }));
  b.at(-1190, 0.15, -405.6, 0, () => bench(b, 3)); b.at(-1244, 0.15, -405.6, 0, () => bench(b, 3));
  for (const [px, z, t] of [[-1232, -419.6, 1], [-1198, -419.6, 3], [-1206, -410.4, 0], [-1236, -410.4, 4]]) b.at(px, 0, z, 0, () => car(b, [[1, 1, 1], [0.86, 0.5, 0.42], [0.5, 0.68, 0.7], [0.86, 0.76, 0.5], [0.42, 0.46, 0.46]][t]));
  /* Ore cart and the end of the coal line, at the top of the street. */
  b.at(-1168, 0, -400, 0, () => { funbox(b, 4.4, 1.9, 0.95, { rail: true, name: "coal line" }); });
  b.at(-1168, 0, -431, 0, () => { b.box({ top: "dark", side: "corrRust" }, -2, 0.3, -1, 2, 1.5, 1, { surf: SURF.metal, rails: "ns", railKind: "metal", railName: "coal cart", tile: 2.6 }); });
  b.at(-1162, 0, -409, 0, () => sign(b, at("cumberland"), SPOTS.length));
  for (let i = 0; i < 9; i++) b.at(-1248 + i * 11.5, -0.05, i % 2 ? -452 : -380, i % 2 ? 0 : PI, () => house(b, 7.6, 8.6, 5.4, pick(r, PAINT)));
}

function washington(b) {
  const Y = 34;
  /* The top: a snow pad on a rock, a lodge, a lift, and only one sensible way down. */
  flat(b, "snow", -1322, -580, -1277, -540, Y, { surf: SURF.snow, tile: 7, cell: 6 });
  for (const [a, c, e, f] of [[-1322, -580, -1322, -540], [-1322, -540, -1277, -540], [-1277, -580, -1322, -580], [-1277, -540, -1277, -580]]) { const dx = e - a, dz = f - c, l = Math.hypot(dx, dz), ox = -dz / l, oz = dx / l, w = 26; b.quad("rock", V(e + ox * w, -0.1, f + oz * w), V(a + ox * w, -0.1, c + oz * w), V(a, Y, c), V(e, Y, f), { surf: SURF.out, tile: 7, cell: 9 }); }
  building(b, -1320, -579, -1300, -570, Y, 5, { wall: "plank", tile: 4, storey: 5, hvac: false });
  b.quad("snow", V(-1321, Y + 5.2, -569), V(-1299, Y + 5.2, -569), V(-1299, Y + 8, -575), V(-1321, Y + 8, -575), { surf: null, tile: 6 }); b.quad("snow", V(-1299, Y + 5.2, -580.5), V(-1321, Y + 5.2, -580.5), V(-1321, Y + 8, -575), V(-1299, Y + 8, -575), { surf: null, tile: 6 });
  b.at(-1311, Y, -548, 0, () => ledge(b, 10, 0.9, 0.45, { name: "lodge ledge" })); b.at(-1284, Y, -545, 0, () => rail(b, 8, 0.5, { mat: "railRed", name: "park rail" }));
  b.at(-1296, Y, -565, PI / 2, () => sign(b, at("washington"), SPOTS.length));
  const P = LINES["The Run"], q = road("The Run");
  ribbon(b, P, { hw: q.w, mat: "snow", surf: SURF.snow, tile: 14, edge: null, bank: true, slope: "snow", verge: "snow" });
  /* Fences and logs on the way down, off the racing line. */
  const mid = (t) => { const i = Math.min(P.length - 2, Math.floor(t * (P.length - 1))), p = P[i], n = P[i + 1]; return { p, yaw: Math.atan2(-(n[1] - p[1]), n[0] - p[0]), s: (n[2] - p[2]) / Math.hypot(n[0] - p[0], n[1] - p[1]) }; };
  for (const [t, off, L] of [[0.2, 4.6, 9], [0.45, -4.6, 10], [0.7, 4.6, 9]]) { const m = mid(t); b.at(m.p[0], m.p[2], m.p[1], m.yaw, () => b.handrail([V(-L / 2, 0.55 - (m.s * L) / 2, off), V(L / 2, 0.55 + (m.s * L) / 2, off)], (x) => m.s * x, { name: "park rail", mat: "railYellow" })); }
  /* The chairlift. */
  b.layer = "far";
  const T = [[-1284, -548, 34], [-1240, -552, 22], [-1200, -556, 11], [-1166, -560, 0]];
  for (const [x, z, y] of T) { b.tube("metal", V(x, y - 1, z), V(x, y + 9, z), 0.3, 5, { cell: 12 }); b.box("metal", x - 0.3, y + 8.8, z - 2.2, x + 0.3, y + 9.2, z + 2.2, { surf: null }); }
  for (let i = 0; i + 1 < T.length; i++) for (const s of [-2, 2]) { const p = T[i], n = T[i + 1]; b.tube("dark", V(p[0], p[2] + 9, p[1] + s), V(n[0], n[2] + 9, n[1] + s), 0.05, 3, { cell: 60 }); for (let k = 1; k < 4; k++) { const x = p[0] + ((n[0] - p[0]) * k) / 4, y = p[2] + 9 + ((n[2] - p[2]) * k) / 4, z = p[1] + ((n[1] - p[1]) * k) / 4 + s; b.tube("dark", V(x, y - 2, z), V(x, y, z), 0.05, 3, { cell: 9 }); b.box("paintRed", x - 0.3, y - 2.6, z - 0.8, x + 0.3, y - 2, z + 0.8, { surf: null }); } }
  /* A white shoulder behind it all, seen from half the Island. */
  /* Two rows of broken peaks: rock low down, snow above, each face catching the light differently. */
  const rng = seeded(41);
  for (const [n, xa, xb, za, zb, h0, h1] of [[6, -1372, -1238, -590, -604, 34, 52], [5, -1356, -1250, -606, -620, 56, 74]]) {
    const base = [], mid = [], top = [];
    for (let i = 0; i <= n; i++) { const t = i / n, x = xa + (xb - xa) * t, z = za + (zb - za) * t, k = Math.sin(t * PI) ** 0.6; base.push(V(x, -0.2, z)); mid.push(V(x + (rng() - 0.5) * 8, 8 + (h0 - 20) * k * (0.7 + rng() * 0.6), z - 7 - rng() * 6)); top.push(V(x + (rng() - 0.5) * 12, 6 + (i % 2 ? h1 : h0 * 0.8) * k * (0.85 + rng() * 0.3), z - 18 - rng() * 6)); }
    for (let i = 0; i < n; i++) { b.quad("rock", base[i], base[i + 1], mid[i + 1], mid[i], { surf: SURF.wall, tile: 9, cell: 14 }); b.quad("snow", mid[i], mid[i + 1], top[i + 1], top[i], { surf: null, tile: 12, cell: 14 }); }
  }
  b.layer = null;
}

function river(b) {
  const r = seeded(1987);
  field(b, "tarmac", -1164, -542, -1090, -510, FLAT, { surf: SURF.road, tile: 6, cell: 6 });
  block(b, -1162, -541, -1146, -512);
  terrace(b, r, -1161.6, -538, -1150, -516, 0.15, ["shed"], 5, 7, 16);
  /* The pier. */
  flat(b, "planks", -1092, -531, -1058, -521, 0.04, { surf: SURF.deck, tile: 3, cell: 4 });
  flat(b, "planks", -1066, -542, -1056, -510, 0.05, { surf: SURF.deck, tile: 3, cell: 4 });
  const edge = (x0, z0, x1, z1) => { b.box({ top: "ledge", side: "plank" }, Math.min(x0, x1) - 0.18, -0.6, Math.min(z0, z1) - 0.18, Math.max(x0, x1) + 0.18, 0.5, Math.max(z0, z1) + 0.18, { tile: 3, cell: 5 }); b.rail([V(x0, 0.5, z0), V(x1, 0.5, z1)], { kind: "wood", name: "pier edge" }); };
  edge(-1084, -531, -1066, -531); edge(-1084, -521, -1066, -521); edge(-1066, -542, -1066, -531); edge(-1066, -521, -1066, -510); edge(-1056, -542, -1056, -510); edge(-1066, -542, -1056, -542); edge(-1066, -510, -1056, -510);
  for (let x = -1080; x < -1056; x += 8) for (const z of [-529, -523]) b.tube("bark", V(x, -4, z), V(x, 0, z), 0.3, 5, { cell: 6 });
  b.at(-1061, 0.05, -526, PI / 2, () => bench(b, 4)); b.at(-1076, 0.04, -526, 0, () => ledge(b, 9, 0.9, 0.45, { name: "pier ledge" }));
  b.at(-1104, 0, -517, 0, () => funbox(b, 4.6, 2.1, 1, { rail: true, name: "tackle rail" })); b.at(-1106, 0, -536, 0, () => ledge(b, 12, 0.9, 0.45, { name: "tackle ledge" }));
  b.at(-1120, 0, -541.4, 0, () => b.quarter(-6, 6, 2.2, { name: "river quarter", mat: "ramp", deck: 0.6 }));
  seawall(b, [[-1090.4, -512], [-1090.4, -520.4]]); seawall(b, [[-1090.4, -531.6], [-1090.4, -541]]);
  b.at(-1122, 0, -512, 0, () => sign(b, at("river"), SPOTS.length));
}

function scott(b) {
  flat(b, "slab", -1246, -688, -1180, -648, 0, { surf: SURF.concrete, tile: 5, cell: 5 });
  /* Lighthouse on its own plinth, with a bank all the way round. */
  b.at(-1228, 0, -672, 0, () => {
    funbox(b, 7.4, 4.2, 1.3);
    b.layer = "far";
    drum(b, "paintWhite", 8, [[2.3, 1.3], [1.5, 13]], { tile: 5, cell: 6 }); drum(b, "paintRed", 8, [[2.2, 13], [2.2, 13.6], [1.3, 13.6]], { surf: null, tile: 3 }); drum(b, "lamp", 8, [[1.2, 13.6], [1.2, 15.4]], { surf: null, bake: false }); drum(b, "paintRed", 8, [[1.7, 15.4], [0, 17.2]], { surf: null, tile: 3 });
    b.layer = null;
    b.solid(-1.8, 1.3, -1.8, 1.8, 13, 1.8, true);
  });
  b.at(-1196, 0, -684, 0, () => b.quarter(-11, 11, 2.6, { name: "last quarter", mat: "ramp" }));
  b.at(-1194, 0, -670, 0, () => ledge(b, 12, 0.9, 0.46, { name: "last ledge" }));
  b.at(-1194, 0, -660, 0, () => rail(b, 10, 0.5, { mat: "railRed", name: "last rail" }));
  b.at(-1243, 0, -668, PI / 2, () => b.quarter(-10, 10, 2.2, { name: "last quarter", mat: "rampGreen" }));
  b.at(-1218, 0, -651, 0, () => sign(b, at("scott"), SPOTS.length));
  b.at(-1236, 0, -654, 0, () => building(b, -5, -3, 5, 3, 0, 4, { wall: "paintWhite", tile: 4, storey: 4, hvac: false, roof: "shingle" }));
}

/* Forest along every road that has not got a town on it. */
function woods(b) {
  const r = seeded(456), all = Object.values(LINES).flat(), box = SPOTS.filter((s) => s.isle && !["malahat", "grove"].includes(s.id)).map((s) => s.box);
  const inside = (x, z) => { let c = false; for (let i = 0, j = ISLAND.length - 1; i < ISLAND.length; j = i++) { const [ax, az] = ISLAND[i], [bx, bz] = ISLAND[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; };
  let n = 0;
  for (const p of all) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const h = p[2] * 1.35 + 8.5, a = r() * 6.28, d = h + 2 + r() * (10 + k * 12), x = p[0] + s * Math.cos(a) * d, z = p[1] + Math.sin(a) * d;
    if (!inside(x, z) || box.some((q) => x > q[0] - 3 && x < q[2] + 3 && z > q[1] - 3 && z < q[3] + 3)) continue;
    if (all.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] * 1.35 + 9)) continue;
    n++;
    (k ? card : tree)(b, "conifer" + (n % 3), x, -0.1, z, 11 + r() * 13, k ? (r() - 0.5) * 2.4 : 0.78 + r() * 0.2, 0.8 + r() * 0.16);
  }
}
