/* Puts the whole map together and answers questions about it: what is near, where am I, where do I go back to. */

import { Vector3 } from "../vendor/three.min.js";
import { CollisionWorld } from "./collision.js";
import { Builder } from "./builder.js";
import { LOT, LOT_GAPS, SPEAKERS, box, lot } from "./park.js";
import { city } from "./city.js";
import { northShore } from "./northshore.js";
import { island } from "./island.js";
import { buildFerry } from "./ferry.js";
import { SPOTS, START, WORLD, spotAt } from "./places.js";
import { Traffic } from "./traffic.js";
import { BREAKS, Break } from "./swell.js";

const V = (x, y, z) => new Vector3(x, y, z);
const CELL = 16, SEA = -2.45;

/* 1 on the edge of the oval in a box, less inside it. The walls are many-sided, so they cut a little closer than that. */
const oval = (p, s) => ((2 * p.x - s[0] - s[2]) / (s[2] - s[0])) ** 2 + ((2 * p.z - s[1] - s[3]) / (s[3] - s[1])) ** 2;

export const spawnAt = (s) => ({ p: V(...s.go.slice(0, 3)), f: V(s.go[3], 0, s.go[4]) });

export function buildPark(only) {
  const col = new CollisionWorld(...WORLD, 2);
  const b = new Builder(col);
  lot(b);
  if (only !== "lot") { city(b); northShore(b); island(b); }
  const gates = buildFerry(b);
  col.build();
  /* Stand people on whatever the ground turned out to be. */
  if (only !== "lot") for (const s of SPOTS) { const h = col.ray(s.go[0], s.go[1] + 1.5, s.go[2], 0, -1, 0, 4); if (h) s.go[1] = h.y; }

  /* Rails by 16 metre square, in the order they were made, padded by the furthest a grind can reach. */
  const rails = new Map(), solids = new Map(), none = [];
  const file = (map, x0, z0, x1, z1, item) => {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const k = i * 4096 + j, l = map.get(k);
      if (l) l.push(item); else map.set(k, [item]);
    }
  };
  for (const r of b.rails) file(rails, Math.min(r.a.x, r.b.x) - 1.8, Math.min(r.a.z, r.b.z) - 1.8, Math.max(r.a.x, r.b.x) + 1.8, Math.max(r.a.z, r.b.z) + 1.8, r);
  for (const s of b.solids) file(solids, s[0], s[1], s[2], s[3], s);
  const key = (p) => Math.floor(p.x / CELL) * 4096 + Math.floor(p.z / CELL);

  /* Where you can surf. The tide comes and goes there, so being low down is not the same as being lost. */
  const breaks = only === "lot" ? [] : BREAKS.map((q) => new Break(q)), breakAt = (p, pad = 0) => (p.x < -1380 ? breaks.find((q) => q.has(p, pad)) || null : null);
  const dry = (p) => { const q = breakAt(p, 24); return !!q && p.y > q.level - 0.7; };

  return {
    col,
    chunks: b.chunks,
    rails: b.rails,
    verts: b.verts,
    gates,
    traffic: only === "lot" ? null : new Traffic(col),
    breaks,
    breakAt,
    /* Ways into the places nobody mentions: see js/play/secrets.js. */
    doors: only === "lot" ? [] : [["runout", -190, 262], ["locked", -1230, -690]].map(([id, x, z]) => { const h = col.ray(x, 60, z, 0, -1, 0, 80); return { id, x, y: h ? h.y : 0, z }; }),
    gaps: GAPS,
    spots: SPOTS,
    spawn: spawnAt(START),
    lot: LOT.spawn,
    records: [V(-150.5, 2.7, 3), V(-251, 1.7, -44), V(-310, 2.6, -75.5), V(-268, 3.4, 5), V(-155, 8.6, 20)], // a lap of downtown, and home over the viaduct
    testPressing: V(-1220, 3.1, -416.5), // over the middle of the avenue, outside the shop
    speakers: SPEAKERS,
    near: (p) => rails.get(key(p)) || none,
    spotAt,
    /* Inside a building, or under the dock slab: never a place to be. */
    inside(p) {
      if (LOT.has(p)) return LOT.under(p);
      const l = solids.get(key(p));
      return !!l && l.some((s) => p.x > s[0] && p.z > s[1] && p.x < s[2] && p.z < s[3] && p.y > s[4] - 0.4 && p.y < s[5] && (!s[6] || oval(p, s) < 0.9));
    },
    lost: (p) => (p.y < (LOT.has(p) ? -1 : SEA) && !dry(p)) || p.y > 90 || !(p.x > WORLD[0] + 4 && p.z > WORLD[1] + 4 && p.x < WORLD[2] - 4 && p.z < WORLD[3] - 4),
    /* Which way to point somebody who is stuck. */
    open(p, out) {
      if (LOT.has(p)) return out.set(-p.x, 0, -p.z);
      let best = -1;
      for (let i = 0; i < 12; i++) {
        const t = i * 0.5236, x = Math.sin(t), z = Math.cos(t), h = col.ray(p.x, p.y + 0.5, p.z, x, 0, z, 14), d = h ? h.t : 14;
        if (d > best) { best = d; out.set(x, 0, z); }
      }
      return out;
    },
  };
}

/* ---- gaps: from-box to to-box, airborne or by rail in between ---- */

const under = (y) => (p) => p.y < y;
const both = (f, g) => (p) => f(p) && g(p);
const never = () => false, any = () => true;

export const GAPS = [
  ...LOT_GAPS,
  { name: "Plaza Set", pts: 500, a: box(-147, 1.2, -9.5, -126, 2.6, 15.5), b: box(-162, -0.2, -6, -148.8, 1.3, 12) },
  { name: "Viaduct Drop", pts: 2000, a: box(-206, 6, -20, -104, 9, 26), b: both(box(-206, -0.5, -30, -104, 2.8, 40), under(2.8)) },
  { name: "Sail Steps", pts: 500, a: box(-320, 1.4, -92, -300, 2.6, -77.4), b: box(-320, -0.2, -74, -300, 0.6, -60) },
  { name: "Thirteen Down", pts: 900, a: box(-285, 2.8, -7, -251, 3.8, 1.8), b: box(-287, -0.2, 9, -249, 0.6, 26) },
  { name: "Into the Deep End", pts: 700, a: box(-430, -0.1, 113, -344, 1.2, 192), b: box(-424, -2.4, 137, -356, -1.9, 157) },
  { name: "Off the Bridge", pts: 1800, a: box(-298, 7.6, 34, -286, 10.4, 104), b: box(-332, -0.3, 70, -250, 1.4, 104) },
  { name: "Ride the Expo Line", pts: 2500, a: never, b: never, grindTo: "expo line", metres: 90 },
  { name: "Whole Seawall", pts: 1500, a: never, b: never, grindTo: "seawall", metres: 110 },
  { name: "Onto the Drive", pts: 400, a: box(20, -0.2, -10.5, 27.2, 0.6, 0.5), b: box(30, -0.2, -12, 48, 1, 2) },
  { name: "Lonsdale Launch", pts: 800, a: box(-60, 8.4, -372, -40, 32, -296), b: box(-60, -0.2, -396, -40, 30.4, -250), air: 9 },
  { name: "Gangway", pts: 600, a: box(-775, -0.2, -246, -760, 1.2, -222), b: box(-834, -0.2, -246, -770.5, 2.4, -222), air: 5 },
  { name: "Bath Time", pts: 400, a: any, b: never, grindTo: "bathtub" },
  { name: "Three Layers", pts: 400, a: any, b: never, grindTo: "nanaimo bar" },
  { name: "Order in the House", pts: 600, a: box(-1176, 1.4, 398, -1146, 3, 406), b: box(-1176, -0.2, 380, -1146, 0.6, 395) },
  { name: "Timber", pts: 500, a: any, b: never, grindTo: "fallen giant" },
  { name: "Last Chair", pts: 900, a: box(-1284, 3, -590, -1156, 40, -550), b: box(-1156, -0.2, -590, -1120, 3.4, -550) },
];
