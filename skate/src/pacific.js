/* The open side of the Island: Long Beach at Tofino and Florencia Bay at Ucluelet, and the road between them.
   Both beaches run on down under the sea at the slope swell.js expects, so the tide has something to cover. */

import { SURF } from "./builder.js";
import { V, bank, flat, land, stairs } from "./shapes.js";
import { building, card, drum, house, kick, lamp, ledge, log, rail, sign } from "./props.js";
import { signFor } from "./city.js";
import { SPOTS } from "./places.js";
import { BED, BREAKS } from "./swell.js";
import { seeded } from "./tape.js";

const PI = Math.PI;
const WET = [0.74, 0.79, 0.8]; // sand the sea has been over

/* From the dry sand down to well below the lowest tide. */
function shore(b, brk, z0, z1) {
  const X = brk.x, n = Math.ceil((z1 - z0) / 14), y = (d) => 0.02 - d * BED;
  const rows = [0, 7, 14, 21, 28, 35, 49, 63, 77, 91, 105, 126], DRY = [0.94, 0.95, 0.94];
  for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < n; i++) {
    const a = rows[k], c = rows[k + 1], p = z0 + ((z1 - z0) * i) / n, q = z0 + ((z1 - z0) * (i + 1)) / n, w = Math.min(1, (k + 0.5) / 5);
    b.quad("sand", V(X - c, y(c), q), V(X - a, y(a), q), V(X - a, y(a), p), V(X - c, y(c), p), { surf: SURF.sand, tile: 7, cell: 7, tint: DRY.map((v, j) => v + (WET[j] - v) * w) });
  }
}

/* Black rock, broken by the sea. Closes a beach off at either end. */
function reef(b, list) {
  for (const [x, z, r, h, turn = 0] of list) b.at(x, -0.3, z, turn, () => {
    drum(b, "rock", 7, [[r * 1.25, -7], [r, h * 0.35], [r * 0.72, h * 0.8], [r * 0.34, h]], { tile: 5, cell: 7, tint: [0.72, 0.76, 0.78] });
    drum(b, "rock", 7, [[r * 0.34, h], [0, h + 0.3]], { tile: 5, tint: [0.8, 0.84, 0.84] });
    b.solid(-r * 0.6, -6, -r * 0.6, r * 0.6, h, r * 0.6, true);
  });
}

const wood = (b, list) => { for (const [x, z, a, L] of list) b.at(x, 0.02, z, a, () => log(b, L, 0.42, { name: "driftwood" })); };

export function pacific(b) {
  tofino(b);
  ucluelet(b);
  /* Something to nail today's report to. */
  BREAKS.forEach(({ board: [x, y, z, a] }, i) => b.at(x, 0, z, a, () => { for (const s of [-0.75, 0.75]) b.box("plank", s - 0.05, i ? 1.3 : 0, -0.09, s + 0.05, y + 0.72, -0.02, { surf: null, tile: 3 }); }));
  /* The headland between the two, and what the swell has left of each end. */
  reef(b, [[-1410, -122, 9, 5.4], [-1424, -113, 7, 3.4, 0.5], [-1408, -98, 8, 4.6, 1.1], [-1440, -106, 5, 1.6, 0.3], [-1412, -326, 9, 6, 0.4], [-1428, -336, 7, 3.6, 0.9], [-1410, 92, 9, 5, 0.2], [-1424, 104, 7, 3.2, 0.8], [-1398, 110, 8, 4.4, 1.3], [-1441, 97, 4.6, 1.4, 0.2]]);
}

function tofino(b) {
  const r = seeded(1971), q = BREAKS[0];
  land(b, "sand", [[-1402, -302], [-1356, -300], [-1356, -138], [-1402, -136]], 0.02, { surf: SURF.sand, cliff: null, tile: 7 });
  shore(b, q, -322, -124);
  flat(b, "planks", -1375, -240, -1355, -206, 0.06, { surf: SURF.deck, tile: 3, cell: 5 });
  /* Surf shack and a mini ramp: the reason anyone comes in winter. */
  building(b, -1366, -204, -1355, -194, 0.02, 4.4, { wall: "corrAqua", tile: 4, storey: 4.4, shop: null, hvac: false });
  b.at(-1384, 0.03, -172, PI / 2, () => {
    flat(b, "plywood", -7, 0, 7, 15, 0.03, { surf: SURF.wood, tile: 3, cell: 4 });
    b.quarter(-7, 7, 2.1, { name: "surf shack mini", mat: "rampGreen" });
    b.at(0, 0, 15, PI, () => b.quarter(-7, 7, 2.1, { name: "surf shack mini", mat: "rampGreen" }));
  });
  /* Boards stood up along the wall, on the side that faces the water. */
  for (let i = 0; i < 4; i++) b.at(-1366.35, 0, -203 + i * 1.5, PI / 2, () => b.box("board" + (i % 3), -0.3, 0, -0.05, 0.3, 2.6, 0.05, { surf: null, tile: 3 }));
  b.at(-1364, 0.06, -213, 0, () => ledge(b, 10, 0.9, 0.45, { name: "shack ledge" }));
  b.at(-1364, 0.06, -234, 0, () => rail(b, 10, 0.5, { mat: "railYellow", name: "shack rail" }));
  wood(b, [[-1376, -150, 1.5, 12], [-1364, -148, 1.7, 10], [-1382, -262, 1.6, 12], [-1366, -270, 1.45, 11], [-1392, -246, 1.55, 11], [-1380, -288, 0.1, 13], [-1392, -186, 1.62, 11]]);
  /* Wheels are no good on sand, so there are boards down from the shack to the ramp, and a kicker where you can get a run at it. */
  flat(b, "planks", -1380, -208, -1372, -179.2, 0.06, { surf: SURF.deck, tile: 3, cell: 5 });
  b.at(-1371, 0.06, -232, PI, () => kick(b, 2.6, 2.6, 0.9));
  b.at(-1357, 0.02, -247, PI / 2, () => sign(b, signFor("tofino"), SPOTS.length));
  for (let i = 0; i < 40; i++) card(b, "conifer" + (i % 3), -1328 + r() * 12, -0.1, -138 - r() * 160 > -236 && i % 2 ? -146 - r() * 40 : -250 - r() * 48, 9 + r() * 8, PI / 2 + (r() - 0.5) * 0.6, 0.84);
}

function ucluelet(b) {
  const r = seeded(1908), q = BREAKS[1];
  land(b, "sand", [[-1402, -84], [-1366, -82], [-1362, 0], [-1366, 82], [-1402, 80]], 0.02, { surf: SURF.sand, cliff: null, tile: 7 });
  shore(b, q, -96, 94);
  /* Florencia Bay is at the bottom of a staircase. This one has a rail. */
  flat(b, "planks", -1369, -9, -1349, 9, 1.3, { surf: SURF.deck, tile: 3, cell: 4 });
  b.box({ top: null, side: "plank" }, -1369, 0, -9, -1349, 1.3, 9, { surf: SURF.wall, faces: "ns", tile: 3, cell: 4 });
  b.at(-1369, 0, 0, -PI / 2, () => stairs(b, 18, 3.8, 1.3, 7, { rails: [-4.4, 4.4], name: "beach stairs", mat: "plank", railMat: "metal" }));
  b.at(-1349, 0, 0, PI / 2, () => bank(b, 18, 5.4, 1.3, { mat: "planks", side: "plank", surf: { id: "wood", ramp: true, pace: 1.22 } }));
  b.at(-1358, 1.3, -6.4, 0, () => ledge(b, 9, 0.9, 0.45, { name: "lookout ledge" }));
  flat(b, "tarmac", -1354, 18, -1324, 56, 0.03, { surf: SURF.road, tile: 6, cell: 6 });
  /* A few houses out of the wind, on the other side of the road. */
  [[-46, 9, "cream"], [-30, 8, "blue"], [-15, 9, "red"], [2, 8, "green"]].forEach(([z, w], i) => b.at(-1319, 0, z, -PI / 2, () => house(b, w, 9, 4.6 + (i % 2) * 0.8, [[0.95, 0.9, 0.76], [0.66, 0.78, 0.86], [0.88, 0.6, 0.5], [0.7, 0.82, 0.7]][i])));
  for (const z of [-38, -6, 14]) b.at(-1327.4, 0, z, 0, () => lamp(b, 5));
  /* The light at Amphitrite Point: low, square-shouldered, built to be hit by waves. */
  b.at(-1372, -0.1, 98, 0, () => {
    b.box("paintWhite", -3.4, 0, -3.4, 3.4, 3.6, 3.4, { surf: SURF.wall, tile: 4, cell: 4 });
    b.box("paintWhite", -2.4, 3.6, -2.4, 2.4, 6.4, 2.4, { surf: SURF.wall, tile: 4, cell: 4 });
    b.layer = "far";
    drum(b, "paintRed", 8, [[2, 6.4], [2, 7]], { surf: null, tile: 3 }); drum(b, "lamp", 8, [[1.2, 7], [1.2, 8.7]], { surf: null, bake: false }); drum(b, "paintRed", 8, [[1.6, 8.7], [0, 9.9]], { surf: null, tile: 3 });
    b.layer = null;
    b.solid(-3.4, 0, -3.4, 3.4, 6.4, 3.4);
  });
  wood(b, [[-1386, -40, 1.5, 12], [-1376, -52, 1.62, 11], [-1388, 38, 1.6, 13], [-1374, 52, 1.45, 11], [-1390, -20, 1.55, 10], [-1384, 66, 0.12, 12]]);
  b.at(-1339, 0.03, 36, 0, () => kick(b, 2.6, 2.6, 0.9));
  b.at(-1346, 0, 13, PI / 2, () => sign(b, signFor("ukee"), SPOTS.length));
  for (let i = 0; i < 46; i++) { const z = -100 + r() * 206; card(b, "conifer" + (i % 3), -1306 + r() * 12, -0.1, z, 9 + r() * 9, PI / 2 + (r() - 0.5) * 0.6, 0.84); }
}
