/* The boat to the Island. While it sails nothing on deck moves: the skater, the rails and the collision all stay in the
   berth they left, and it is the rest of the world that slides past. At the far side everyone is moved over in one step. */

import { SURF } from "./builder.js";
import { V, flat } from "./shapes.js";
import { building, car, ledge, rail } from "./props.js";
import { FERRY } from "./places.js";

const PI = Math.PI, L = FERRY.half, W = FERRY.wide;
export const SHIFT = { x: FERRY.b[0] - FERRY.a[0], z: FERRY.b[1] - FERRY.a[1] };
const SAIL = 15, BOARD = 0.7; // seconds at sea, and how long the gate waits once you are on

function deck(b, gates) {
  flat(b, "deckPlate", -L, -W, L, W, 0, { surf: { id: "metal", ramp: false, pace: 1.14 }, tile: 5, cell: 4 });
  for (const s of [-1, 1]) {
    const z = s * W, P = (a, c, y0, y1, d = 0) => (s > 0 ? [V(a, y0, z + d), V(c, y0, z + d), V(c, y1, z + d), V(a, y1, z + d)] : [V(c, y0, z - d), V(a, y0, z - d), V(a, y1, z - d), V(c, y1, z - d)]), F = (q) => [q[1], q[0], q[3], q[2]];
    b.quad("hull", ...P(-L, L, -3.2, 1.1, 0.3), { surf: null, uv: [0, 0, 8, 1], cell: 5 });
    b.quad("paintWhite", ...F(P(-L, L, 0, 1.1)), { surf: SURF.wall, tile: 4, cell: 5 });
    b.quad(null, ...F(P(-L, L, 0, 16)), { surf: SURF.wall });
    b.box("paintWhite", -L, 1.02, Math.min(z, z + s * 0.3), L, 1.12, Math.max(z, z + s * 0.3), { surf: null, tile: 4, cell: 6, faces: "tn" + (s > 0 ? "s" : "") });
    b.rail([V(-L + 0.4, 1.12, z), V(L - 0.4, 1.12, z)], { kind: "metal", name: "ferry rail" });
    /* Side houses with the passenger lounge in them, and a mini ramp built against each. */
    const z0 = s > 0 ? 8.4 : -W, z1 = s > 0 ? W : -8.4;
    building(b, -14, z0, 14, z1, 0, 6, { wall: "ferrySide", tile: 6, storey: 6, hvac: false, roof: "deckPlate" });
    b.at(0, 0, s * 8.4, s > 0 ? PI : 0, () => b.quarter(-11, 11, 1.9, { name: "car deck quarter", mat: s > 0 ? "rampGreen" : "ramp", deck: 0 }));
    for (const x of [-24, 24]) b.at(x, 0, s * 7.8, 0, () => car(b, s * x > 0 ? [0.86, 0.5, 0.42] : [0.5, 0.68, 0.7]));
  }
  /* Wheelhouse on a gantry, high enough to ride under. */
  b.box({ top: "deckPlate", side: "ferrySide" }, -4, 6, -W, 4, 9, W, { surf: SURF.wall, tile: 6, faces: "tnsewb", cell: 5 });
  b.box({ top: "paintWhite", side: "paintWhite" }, -4.4, 9, -W - 0.4, 4.4, 9.3, W + 0.4, { surf: null, tile: 4, faces: "tnsewb", cell: 8 });
  b.at(0, 9.3, 0, 0, () => { b.box({ top: "dark", side: "paintRed" }, -1.4, 0, -1.4, 1.4, 3.4, 1.4, { surf: null, tile: 3 }); b.tube("metal", V(2.6, 0, 0), V(2.6, 6, 0), 0.08, 4, { cell: 8 }); });
  /* Down the middle. */
  b.at(0, 0, 0, 0, () => ledge(b, 11, 1, 0.46, { name: "life jacket locker" }));
  b.at(-19, 0, 0, 0, () => rail(b, 8, 0.5, { mat: "railYellow", name: "deck rail" }));
  b.at(19, 0, 0, 0, () => rail(b, 8, 0.5, { mat: "railYellow", name: "deck rail" }));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.quad("laneY", V(-28 + i * 10, 0.015, s * 4 + 0.06), V(-24 + i * 10, 0.015, s * 4 + 0.06), V(-24 + i * 10, 0.015, s * 4 - 0.06), V(-28 + i * 10, 0.015, s * 4 - 0.06), { surf: null, tile: 2, cell: 6 });
  /* Ends: a gate each, there or not. */
  const g = [["e", L, 1], ["w", -L, -1]], was = b.layer;
  for (const [k, x, s] of g) {
    const P = (y0, y1, d = 0) => (s > 0 ? [V(x + d, y0, W), V(x + d, y0, -W), V(x + d, y1, -W), V(x + d, y1, W)] : [V(x + d, y0, -W), V(x + d, y0, W), V(x + d, y1, W), V(x + d, y1, -W)]), F = (q) => [q[1], q[0], q[3], q[2]];
    b.quad(null, ...F(P(0, 16)), { surf: gates[k] }); b.quad(null, ...P(0, 16), { surf: gates[k] });
    b.quad("hull", ...P(-3.2, 0), { surf: null, uv: [0, 0.4, 2, 0.75], cell: 5 });
    b.layer = "gate" + k;
    b.quad("lattice", ...F(P(0, 1.2)), { surf: null, uv: [0, 0, 12, 1], cell: 3 }); b.quad("lattice", ...P(0, 1.2), { surf: null, uv: [0, 0, 12, 1], cell: 3 });
    b.tube("railRed", V(x, 1.2, -W), V(x, 1.2, W), 0.06, 5);
    b.layer = was;
  }
}

/* Both berths get the same deck to stand on. Only one of them is ever drawn. */
export function buildFerry(b) {
  const g = { a: { e: { id: "wall", off: true }, w: { id: "wall" } }, b: { e: { id: "wall" }, w: { id: "wall", off: true } } };
  const r0 = b.rails.length, v0 = b.verts.length;
  b.layer = "boat";
  b.at(FERRY.a[0], 0, FERRY.a[1], 0, () => deck(b, g.a));
  b.layer = null;
  const r1 = b.rails.length, v1 = b.verts.length;
  b.ghost = true;
  b.at(FERRY.b[0], 0, FERRY.b[1], 0, () => deck(b, g.b));
  b.ghost = false;
  for (let i = 0; i < r1 - r0; i++) { b.rails[r0 + i].twin = b.rails[r1 + i]; b.rails[r1 + i].twin = b.rails[r0 + i]; }
  for (let i = 0; i < v1 - v0; i++) { b.verts[v0 + i].twin = b.verts[v1 + i]; b.verts[v1 + i].twin = b.verts[v0 + i]; }
  /* Ramps from the land to the boat. */
  const road = { surf: SURF.road, tile: 5, cell: 5 }, w = W - 0.4;
  for (const [x0, x1, z] of [[FERRY.a[0] + L, -764, FERRY.a[1]], [-1087, FERRY.b[0] - L, FERRY.b[1]]]) {
    flat(b, "deckPlate", x0, z - w, x1, z + w, 0, road);
    for (const s of [-1, 1]) {
      b.box({ top: "hazard", side: "steelRust" }, x0, -1.4, z + s * w - 0.2, x1, 0.62, z + s * w + 0.2, { surf: SURF.wall, tile: 2, cell: 4 });
      b.quad(null, V(x0, 0, z + s * w), V(x1, 0, z + s * w), V(x1, 5, z + s * w), V(x0, 5, z + s * w), { surf: SURF.wall }); b.quad(null, V(x1, 0, z + s * w), V(x0, 0, z + s * w), V(x0, 5, z + s * w), V(x1, 5, z + s * w), { surf: SURF.wall });
      b.tube("bark", V((x0 + x1) / 2, -4, z + s * (w + 1.2)), V((x0 + x1) / 2, 2.4, z + s * (w + 1.2)), 0.45, 6, { cell: 6 });
    }
  }
  return g;
}

export class Ferry {
  constructor(gates, emit = () => {}) {
    this.gates = gates;
    this.emit = emit;
    this.reset();
  }

  reset(side = "a") {
    this.side = side;
    this.state = "dock";
    this.t = 0;
    this.armed = true;
    this.off = { x: 0, z: 0 }; // how far the world has slid
    this.open(true);
  }

  open(yes) {
    this.gates.a.e.off = yes && this.side === "a";
    this.gates.b.w.off = yes && this.side === "b";
    this.isOpen = yes;
  }

  /* On the plates of whichever berth the boat is in, with `clear` metres of deck behind you. */
  aboard(p, clear = 0) {
    const c = FERRY[this.side], dx = p.x - c[0];
    return Math.abs(p.z - c[1]) < W + 0.2 && p.y > -1 && dx > -L + (this.side === "b" ? clear : 0) && dx < L - (this.side === "a" ? clear : 0);
  }

  get sailing() { return this.state === "sail"; }
  get to() { return this.side === "a" ? "island" : "mainland"; }
  get frac() { return this.sailing ? this.t / SAIL : 0; }

  step(dt, sk) {
    const p = sk.p;
    if (this.state === "dock") {
      /* She waits wherever you are. Nobody has ever watched her come in empty. */
      if (!this.aboard(p, -8)) { const near = p.x < (FERRY.a[0] + FERRY.b[0]) / 2 ? "b" : "a"; if (near !== this.side) this.reset(near); this.armed = true; }
      const on = this.armed && this.aboard(p, 6);
      this.t = on ? this.t + dt : 0;
      if (this.t > BOARD) { this.state = "sail"; this.t = 0; this.open(false); this.emit("sail", this.to); }
      return;
    }
    this.t += dt;
    const k = Math.min(1, this.t / SAIL), e = k < 0.12 ? (k * k) / 0.24 : k > 0.88 ? 0.88 - ((1 - k) * (1 - k)) / 0.24 : k - 0.06, s = this.side === "a" ? 1 : -1;
    this.off.x = -s * SHIFT.x * (e / 0.88); this.off.z = -s * SHIFT.z * (e / 0.88);
    if (k < 1) return;
    sk.shift(s * SHIFT.x, s * SHIFT.z);
    this.side = s > 0 ? "b" : "a";
    this.state = "dock";
    this.t = 0;
    this.armed = false;
    this.off.x = this.off.z = 0;
    this.open(true);
    this.emit("dock", this.side === "b" ? "island" : "mainland", s * SHIFT.x, s * SHIFT.z);
  }
}
