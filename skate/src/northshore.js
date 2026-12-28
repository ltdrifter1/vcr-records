/* North Vancouver, the road west, and the terminal at Horseshoe Bay. The hill is the point: Lonsdale drops from the
   top of the map to the water in three steps, and Seylynn runs down beside it. */

import { SURF } from "./builder.js";
import { V, curve, field, flat, land, loft, profile, ribbon } from "./shapes.js";
import { bench, building, bus, car, card, drum, funbox, globes, house, kick, lamp, ledge, planter, rail, sign, special, tree } from "./props.js";
import { block, kerbside, pick, roads, signFor, sloped, terrace } from "./city.js";
import { HOLES, NORTH, ROADS, SPOTS } from "./places.js";
import { seeded } from "./tape.js";

const PI = Math.PI, FLAT = () => 0;
export const N = profile([-406, 31], [-364, 19.5], [-352, 19.5], [-312, 9], [-300, 9], [-262, 0]);
const PAINT = [[1, 1, 1], [0.8, 0.88, 0.86], [0.94, 0.84, 0.68], [0.7, 0.76, 0.8], [0.84, 0.74, 0.66], [0.76, 0.82, 0.7]];

export function northShore(b) {
  land(b, "forest", NORTH, -0.1, { surf: SURF.woods, holes: [[-150, -470, 226, -200], [-764, -262, -690, -206]] });
  field(b, "tarmac", -150, -262, 226, -200, FLAT, { surf: SURF.road, tile: 6, cell: 6 });
  field(b, "tarmac", -150, -444, 226, -262, N, { surf: SURF.road, tile: 6, cell: 6, holes: [HOLES.seylynn] });
  flat(b, "tarmac", -512, -258, -150, -242, 0, { surf: SURF.road, tile: 6 });
  roads(b, "north", N);
  hill(b);
  quay(b);
  seylynn(b);
  ambleside(b);
  seaToSky(b);
  terminal(b);
}

function hill(b) {
  const r = seeded(1907);
  /* The avenue: shops both sides, ledges down the pavements. */
  for (const [z0, z1] of [[-298, -260], [-350, -314], [-404, -366]]) {
    for (const [x0, x1, s] of [[-84, -59, "e"], [-41, -16, "w"]]) {
      block(b, x0, z0, x1, z1, N);
      for (let z = z0 + 1; z < z1 - 8; z += 12) {
        const w = Math.min(11.4, z1 - z - 1), hi = N(z), lo = N(z + w), a = s === "e" ? x0 + 1 : x0 + 5.4, c = s === "e" ? x1 - 5.4 : x1 - 1, st = pick(r, ["heritage", "heritage", "office"]);
        building(b, a, z, c, z + w, hi + 0.15, 6.5 + r() * 6, { wall: st, tile: st === "office" ? 8 : 6, storey: 4, shop: "shops", base: lo - 0.4, tint: pick(r, [[1, 1, 1], [1.08, 1.03, 0.94], [0.92, 0.96, 1], [1.05, 0.92, 0.86]]), cap: "concrete" });
        const e = s === "e" ? x1 - 1.4 : x0 + 1.4;
        if (r() < 0.75) sloped(b, e, z + 1, z + 9.6, (q) => N(q) + 0.15); else b.at(e, N(z + 6) + 0.15, z + 6, s === "e" ? PI / 2 : -PI / 2, () => lamp(b, 6));
      }
    }
    /* Houses on the streets behind. */
    for (const [x0, x1] of [[-148, -88], [-12, 74], [130, 198]]) {
      block(b, x0, z0, x1, z1, N);
      field(b, "lawn", x0 + 3, z0 + 3, x1 - 3, z1 - 3, N, { surf: SURF.grass, tile: 6, lift: 0.17, cell: 6 });
      for (let x = x0 + 7; x < x1 - 5; x += 11.4) for (const [z, yaw] of [[z0 + 9.5, PI], [z1 - 9.5, 0]]) { const t = pick(r, PAINT); b.at(x, N(z - 4.5) + 0.15, z, yaw, () => (r() < 0.35 ? special(b, 8.2, 9.4, t) : house(b, 8, 9, 6, t, { roof: pick(r, [[1, 1, 1], [0.8, 0.88, 0.86]]) }))); }
      for (let i = 0; i < 4; i++) { const x = x0 + 6 + r() * (x1 - x0 - 12), z = (z0 + z1) / 2 + (r() - 0.5) * 8; tree(b, "conifer" + (i % 3), x, N(z), z, 9 + r() * 6); }
    }
  }
  /* The flat cross streets each have one thing to hit. */
  for (const [z, y] of [[-306, 9], [-358, 19.5]]) {
    b.at(-76, y, z - 2.4, 0, () => ledge(b, 11, 0.9, 0.44, { name: "terrace ledge" }));
    b.at(-24, y, z + 2.4, 0, () => rail(b, 10, 0.5, { mat: "railYellow", name: "terrace rail" }));
    b.at(-112, y, z, 0, () => funbox(b, 4.2, 1.9, 0.95, { ledge: true }));
    b.at(30, y, z - 2.4, 0, () => ledge(b, 12, 0.9, 0.44, { name: "terrace ledge" }));
  }
  /* The top: a lookout with a way in off a quarter. */
  block(b, -84, -444, -16, -424, N, { mat: "pavers" });
  b.at(-50, 31.15, -443, 0, () => b.quarter(-14, 14, 2.4, { name: "lookout quarter", mat: "ramp" }));
  for (const x of [-72, -28]) { b.at(x, 31.15, -430, 0, () => ledge(b, 10, 0.9, 0.44, { name: "lookout ledge" })); b.at(x, 31.15, -437, 0, () => bench(b, 3)); }
  b.at(-40, 31, -417, 0, () => sign(b, signFor("lonsdale"), SPOTS.length));
  for (let x = -148; x < 224; x += 6) for (const z of [-448, -456]) if (z < -450 || x < -86 || x > -14) card(b, "conifer" + (Math.abs((x * 7 + z) | 0) % 3), x + (z % 3), 30.6, z, 13 + (Math.abs(x * 3) % 7), 0.12, 0.86);
  b.box({ top: "ledge", side: "blockwork" }, -150, 30, -445, 226, 33, -444, { surf: SURF.wall, tile: 4, cell: 10 });
  /* West and east shoulders of the hill. */
  const zs = [-444, -406, -364, -352, -312, -300, -262];
  for (let i = 0; i + 1 < zs.length; i++) {
    const [p, q] = [zs[i], zs[i + 1]], a = N(p), c = N(q), w = (y) => -150 - y * 1.5;
    b.quad("grass", V(w(a), -0.1, p), V(w(c), -0.1, q), V(-150, c, q), V(-150, a, p), { surf: SURF.out, tile: 7, cell: 9 });
    for (let z = p; z < q; z += 7) { const y = N(z), t = r(); if (y > 2) card(b, "conifer" + (Math.abs(z | 0) % 3), -150 - y * 1.5 * t, y * (1 - t), z, 11 + r() * 7, PI / 2 - 0.5, 0.88); }
    b.box({ top: "ledge", side: "blockwork" }, 219, c - 1, p, 219.6, a + 1.8, q, { surf: SURF.wall, tile: 4, cell: 9 });
    for (let z = p; z < q; z += 6) card(b, "conifer" + (Math.abs(z | 0) % 3), 223, N(z), z, 13 + r() * 5, PI / 2 + 0.2, 0.88);
  }
  for (let z = -262; z < -200; z += 6) card(b, "conifer" + (Math.abs(z | 0) % 3), 223, 0, z, 13 + r() * 5, PI / 2 + 0.2, 0.88);
  b.box({ top: "ledge", side: "blockwork" }, 219, -1, -262, 219.6, 1.8, -200, { surf: SURF.wall, tile: 4, cell: 9 });
  /* Along Marine Drive on the flat, and the shipyard side of it. */
  for (const [x0, x1] of [[2, 74], [84, 194]]) {
    block(b, x0, -243, x1, -222);
    terrace(b, r, x0 + 1, -238.6, x1 - 1, -224, 0.15, ["brick", "shed", "rust", "tan"], 6, 10, 14);
    kerbside(b, r, x0, -243, x1, -222, "n", FLAT, { trees: false });
  }
  for (const x of [20, 60, 110, 160]) b.at(x, 0, -211, 0, () => funbox(b, 4.6, 2, 1, x % 40 ? { ledge: true } : { rail: true }));
  for (const x of [40, 86, 135]) b.at(x, 0, -207, 0, () => ledge(b, 12, 0.9, 0.45, { name: "shipyard ledge" }));
  b.at(182, 0, -211, -PI / 2, () => b.quarter(-9, 9, 2.4, { name: "shipyard quarter", mat: "rampGreen" }));
  seawallAt(b, [[-56, -200.4], [226, -200.4]]);
}

function seawallAt(b, pts) { // same wall as the city side, kept short so the water stays in view
  const [[x0, z], [x1]] = pts, n = Math.max(1, Math.round((x1 - x0) / 28));
  for (let k = 0; k < n; k++) b.box({ top: "ledge", side: "blockwork" }, x0 + ((x1 - x0) * k) / n, -0.1, z - 0.28, x0 + ((x1 - x0) * (k + 1)) / n, 0.46, z + 0.28, { tile: 4, topTile: 3, topTint: [1.1, 1.1, 1.06], cell: 5 });
  b.rail([V(x0, 0.46, z), V(x1, 0.46, z)], { kind: "concrete", name: "seawall" });
}

function quay(b) {
  const Y = 0.02;
  flat(b, "pavers", -100, -243, -12, -200, Y, { surf: SURF.walk, tile: 3.4, cell: 5 });
  flat(b, "planks", -84, -200, -56, -176, Y, { surf: SURF.deck, tile: 3, cell: 4 });
  /* The market: glass shed, and the big red letter on its tower. */
  building(b, -98, -238, -76, -222, Y, 8, { wall: "corrAqua", tile: 4, storey: 4, shop: "shops", hvac: false });
  b.box({ top: "tileGreen", side: "ironGreen" }, -99, 8, -239, -75, 8.5, -221, { surf: null, tile: 4, faces: "tnsewb" });
  b.layer = "far";
  b.at(-80, 0, -214, 0, () => {
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.tube("metal", V(x, 0, z), V(x, 17, z), 0.14, 4, { cell: 20 });
    for (const y of [5, 10, 15]) b.box("metal", -1.1, y, -1.1, 1.1, y + 0.2, 1.1, { surf: null });
    b.box({ top: "paintRed", side: "paintRed", faces: { n: "bigQ", s: "bigQ", e: "bigQ", w: "bigQ" } }, -2.2, 17, -2.2, 2.2, 21.4, 2.2, { surf: null, bake: false });
  });
  b.layer = null;
  b.box({ top: null, side: null }, -81.2, 0, -215.2, -78.8, 12, -212.8, { surf: SURF.wall });
  /* The little ferry across the inlet, tied up. */
  b.at(-70, -2.6, -168.6, 0, () => {
    b.box({ top: "paintWhite", side: "seabus" }, -11, -0.4, -4.6, 11, 4.4, 4.6, { surf: null, sideUv: [0, 0, 1, 1], tile: 4, cell: 4 });
    b.box({ top: "paintWhite", side: "officeBand" }, -4, 4.4, -2.6, 4, 6.4, 2.6, { surf: null, tile: 4 });
  });
  b.at(-70, Y, -188, PI / 2, () => ledge(b, 13, 1, 0.45, { name: "quay ledge" }));
  for (const x of [-80, -60]) b.at(x, Y, -190, PI / 2, () => bench(b, 4));
  b.at(-42, Y, -211, 0, () => { funbox(b, 4.6, 2.1, 1, { ledge: true }); });
  b.at(-26, Y, -208, 0, () => rail(b, 9, 0.5, { mat: "railRed", name: "quay rail" }));
  b.at(-28, Y, -220, 0, () => planter(b, 12, 1.8, 0.55, { name: "quay ledge" }));
  b.at(-13.4, Y, -212, -PI / 2, () => b.quarter(-7, 7, 2.2, { name: "quay quarter", mat: "ramp" }));
  for (const [x0, x1] of [[-100, -84.4], [-55.6, -12]]) seawallAt(b, [[x0, -200.4], [x1, -200.4]]);
  for (const x of [-94, -62, -36, -18]) b.at(x, Y, -201.8, 0, () => globes(b));
  for (const [x, s] of [[-84.2, 1], [-55.8, -1]]) { b.box({ top: "ledge", side: "plank" }, x - 0.2, -0.1, -200, x + 0.2, 0.46, -176, { tile: 3, cell: 5 }); b.rail([V(x, 0.46, -199), V(x, 0.46, -176.6)], { kind: "wood", name: "quay edge" }); }
  b.box({ top: "ledge", side: "plank" }, -84, -0.1, -176.4, -56, 0.46, -176, { tile: 3, cell: 5 });
  b.rail([V(-83, 0.46, -176.2), V(-57, 0.46, -176.2)], { kind: "wood", name: "quay edge" });
  b.at(-64, Y, -242, 0, () => sign(b, signFor("quay"), SPOTS.length));
  b.at(-24, 0, -238.6, 0, () => bus(b));
}

/* The snake: poured in 1978, still the best bad idea on the North Shore. */
function seylynn(b) {
  const [x0, z0, x1, z1] = HOLES.seylynn, mid = 103, rows = [];
  const cut = [-354, -352, -347, -342, -337, -332, -327, -322, -317, -312, -306, -300, -295, -290, -285, -280, -275, -270, -266, -262];
  const lines = [[], []];
  for (const z of cut) {
    const y = N(z) + 0.0, open = Math.min(1, (z - z0) / 9, (z1 - z) / 13), d = 1.75 * Math.max(0, open), w = 3 + 1.2 * Math.sin(z * 0.19), cx = mid + 7.5 * Math.sin((z + 354) * 0.125) * Math.max(0.0, open);
    rows.push([z, [[x0, y], [cx - w - 3.4, y], [cx - w - 2.7, y - d * 0.42], [cx - w - 1.7, y - d * 0.78], [cx - w, y - d], [cx + w, y - d], [cx + w + 1.7, y - d * 0.78], [cx + w + 2.7, y - d * 0.42], [cx + w + 3.4, y], [x1, y]]]);
    if (open > 0.3) { lines[0].push(V(cx - w - 3.4, y + 0.04, z)); lines[1].push(V(cx + w + 3.4, y + 0.04, z)); }
  }
  const lip = { mat: "lawn", surf: SURF.grass, tile: 6, cell: 8 }, wall = { mat: "bowl", surf: SURF.pool, cell: 4 }, floor = { mat: "bowl", surf: { id: "concrete", ramp: false, pace: 1.2, road: true }, cell: 4 };
  loft(b, rows, { pick: (i, n) => (i === 0 || i === n - 1 ? lip : i === 4 ? floor : wall) });
  for (const l of lines) b.rail(l, { kind: "coping", name: "snake lip" });
  for (const l of lines) for (let i = 0; i + 1 < l.length; i++) b.tube("concrete", l[i].clone().setY(l[i].y - 0.06), l[i + 1].clone().setY(l[i + 1].y - 0.06), 0.1, 4, { cell: 6 });
  /* A pocket at the bottom to throw what is left of the speed at. */
  b.at(104, 0, -257, 0, () => sign(b, signFor("seylynn"), SPOTS.length));
  for (const x of [83, 123]) for (let z = -346; z < -264; z += 9) tree(b, "conifer" + (Math.abs(z | 0) % 3), x, N(z), z, 9 + (Math.abs(z) % 5));
}

function ambleside(b) {
  const r = seeded(1912);
  /* West along the water: grass, a sea wall and a few low blocks on the uphill side. */
  for (const [x0, x1] of [[-240, -156], [-340, -252], [-440, -352]]) {
    block(b, x0, -278, x1, -258);
    terrace(b, r, x0 + 1, -277, x1 - 1, -262.4, 0.15, ["brick", "tan", "office"], 6, 16, 15);
    kerbside(b, r, x0, -278, x1, -258, "s", FLAT);
  }
  field(b, "lawn", -478, -242, -104, -208, FLAT, { surf: SURF.grass, tile: 6, lift: 0.02, cell: 7 });
  field(b, "path", -478, -208, -100, -201, FLAT, { surf: SURF.walk, tile: 6, lift: 0.04, cell: 7 });
  seawallAt(b, [[-478, -200.4], [-100, -200.4]]);
  for (let x = -468; x < -110; x += 23) { tree(b, pick(r, ["maple", "cherry", "conifer1"]), x, 0, -214 - r() * 14, 8 + r() * 4); b.at(x + 11, 0.04, -203.6, 0, () => (r() < 0.5 ? bench(b, 3) : ledge(b, 8, 0.8, 0.44, { name: "seawall ledge" }))); }
  for (const x of [-430, -300, -200]) { flat(b, "slab", x - 16, -234, x + 16, -215, 0.05, { surf: SURF.concrete, tile: 5, cell: 5 }); b.at(x, 0.05, -224, 0, () => { funbox(b, 4.6, 2, 1, { rail: x === -300, ledge: x !== -300 }); b.at(-12, 0, 0, PI / 2, () => ledge(b, 9, 0.9, 0.44, { name: "park ledge" })); b.at(12, 0, 0, PI / 2, () => rail(b, 8, 0.5, { mat: "railYellow" })); }); }
  for (let i = 0; i < 90; i++) { const x = -505 + r() * 345, z = -286 - r() * 70; card(b, "conifer" + (i % 3), x, -0.1, z, 12 + r() * 11, (r() - 0.5) * 0.8, 0.82 + r() * 0.12); }
  /* Nobody goes up the mountain from here. */
  b.quad(null, V(-512, -1, -290), V(-150, -1, -290), V(-150, 14, -290), V(-512, 14, -290), { surf: SURF.wall });
}

function seaToSky(b) {
  const q = ROADS.find((r) => r.n === "Sea to Sky"), P = curve(q.p, 7), r = seeded(99);
  ribbon(b, P, { hw: q.w, edge: ["guard", "guard"], name: "guardrail", bank: true, slope: "rock", skip: (i) => i < 3 || i > P.length - 5 });
  for (let i = 0; i < 150; i++) {
    const p = P[Math.floor(r() * P.length)], s = r() < 0.6 ? -1 : 1, d = 17 + r() * 34, x = p[0] + (r() - 0.5) * 20, z = p[1] + s * d;
    if (s > 0 && z > -222) continue;
    if (P.some((v) => Math.hypot(v[0] - x, v[1] - z) < 15)) continue;
    card(b, "conifer" + (i % 3), x, -0.1, z, 12 + r() * 11, (r() - 0.5) * 0.9, 0.82 + r() * 0.14);
  }
}

function terminal(b) {
  flat(b, "tarmac", -764, -262, -690, -206, 0, { surf: SURF.road, tile: 6, cell: 6 });
  flat(b, "tarmac", -690, -240, -684, -228, 0, { surf: SURF.road, tile: 6 });
  /* Lanes, cars waiting, and the toll booths you do not stop at. */
  for (let i = 0; i <= 6; i++) for (let x = -752; x < -704; x += 7) b.quad("laneY", V(x, 0.02, -245.9 + i * 4), V(x + 4, 0.02, -245.9 + i * 4), V(x + 4, 0.02, -246.1 + i * 4), V(x, 0.02, -246.1 + i * 4), { surf: null, tile: 2, cell: 9 });
  const C = [[0.86, 0.5, 0.42], [0.5, 0.68, 0.7], [1, 1, 1], [0.86, 0.76, 0.5]];
  for (const [i, x, z] of [[0, -716, -244], [1, -724, -244], [2, -734, -244], [3, -720, -224], [0, -730, -224], [2, -741, -224]]) b.at(x, 0, z, 0, () => car(b, C[i]));
  b.at(-748, 0, -244, 0, () => bus(b));
  for (const z of [-240, -228]) b.at(-706, 0, z, 0, () => { b.box({ top: "tileGreen", side: "tileWall" }, -1.6, 0, -0.9, 1.6, 2.8, 0.9, { tile: 3 }); ledge(b, 7, 1.4, 0.32, { name: "booth kerb" }); });
  building(b, -742, -261, -712, -251, 0, 6, { wall: "corrAqua", tile: 4, storey: 6, shop: "shops", hvac: false });
  b.at(-756, 0, -254, 0, () => rail(b, 9, 0.5, { mat: "railYellow", name: "foot passenger rail" }));
  b.at(-726, 0, -213, 0, () => funbox(b, 4.6, 2.1, 1, { ledge: true, name: "terminal ledge" }));
  b.at(-744, 0, -212, 0, () => ledge(b, 12, 0.9, 0.45, { name: "terminal ledge" }));
  b.at(-703, 0, -212, -PI / 2, () => kick(b, 2.4, 2.6, 0.9));
  b.at(-760, 0, -223, PI / 2, () => sign(b, signFor("horseshoe"), SPOTS.length, 5.6, 3));
  /* Edges: a rail along the water either side of the berth. */
  for (const [z0, z1] of [[-262, -244.6], [-223.4, -206]]) { b.box({ top: "ledge", side: "blockwork" }, -764, -0.1, z0, -763.4, 0.5, z1, { tile: 4, topTile: 3, cell: 5 }); b.rail([V(-763.7, 0.5, z0 + 0.3), V(-763.7, 0.5, z1 - 0.3)], { kind: "concrete", name: "berth wall" }); }
  for (let i = 0; i < 26; i++) card(b, "conifer" + (i % 3), -766 + i * 3.2, -0.1, -267 - (i % 3) * 3, 14 + (i % 5) * 1.4, 0.1, 0.84);
  b.at(-690, 0, -262, 0, () => { drum(b, "paintWhite", 6, [[0.3, 0], [0.24, 12]], { surf: null, tile: 3 }); });
}
