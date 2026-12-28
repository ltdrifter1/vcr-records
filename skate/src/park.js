/* THE REAR LOT. Out the back of a record pressing plant, 1998, overcast.
   North (-z) is the plant and its loading dock. South (+z) is the big wall. Spawn is inside the roller door. */

import { Vector3 } from "../vendor/three.min.js";
import { CollisionWorld } from "./collision.js";
import { Builder, SURF } from "./builder.js";

const V = (x, y, z) => new Vector3(x, y, z);

export const BOUNDS = { x: 27, z0: -45, z1: 34 };
const DOCK = 1.5;

export function buildPark() {
  const col = new CollisionWorld(-32, -50, 32, 40, 2);
  const b = new Builder(col);

  ground(b);
  plant(b);
  dock(b);
  perimeter(b);
  quarters(b);
  funbox(b);
  roofline(b);
  street(b);
  dressing(b);

  col.build();

  return {
    col,
    groups: b.groups,
    rails: b.rails,
    verts: b.verts,
    gaps: GAPS,
    spawn: { p: V(0, 4.6, -43.4), f: V(0, 0, 1) },
    records: [
      V(0, 2.75, -20.2), // over the stair rail
      V(-23.4, 4.15, -14.5), // out on the pipeline
      V(1.7, 3.0, 3.2), // funbox ledge
      V(25.4, 4.9, 11.5), // air off the east wall
      V(-14.8, 3.5, -19.6), // roof of the van
    ],
    testPressing: V(0, 5.5, 32.5), // hanging in the channel
    speakers: SPEAKERS,
    inside: (p) => p.z < -22.15 && p.y < DOCK - 0.2, // under the dock slab: never a place to be
  };
}

/* ------------------------------------------------------------------ */

function ground(b) {
  /* Asphalt lot, then the concrete apron at the south end. */
  b.quad("asphalt", V(-27, 0, 14), V(27, 0, 14), V(27, 0, -22), V(-27, 0, -22), { surf: SURF.asphalt, tile: 6 });
  b.quad("slab", V(-27, 0, 34), V(27, 0, 34), V(27, 0, 14), V(-27, 0, 14), { surf: SURF.concrete, tile: 5 });

  /* Parking bays along the west side, painted a long time ago. */
  for (let i = 0; i < 7; i++) {
    const z = -2 + i * 2.5 - 11;
    b.quad("paint", V(-20.5, 0.012, z + 0.06), V(-16, 0.012, z + 0.06), V(-16, 0.012, z - 0.06), V(-20.5, 0.012, z - 0.06), { surf: null, tile: 2, cell: 2 });
  }
  /* Forklift lane in front of the dock. */
  for (let i = 0; i < 8; i++) {
    const x = -10 + i * 3;
    b.quad("paint", V(x, 0.012, -13.4), V(x + 1.6, 0.012, -13.4), V(x + 1.6, 0.012, -13.6), V(x, 0.012, -13.6), { surf: null, tile: 2, cell: 2 });
  }
  /* The mark, stencilled on the lot where the camera will find it off the stairs. */
  b.quad("stencil", V(-4, 0.014, -6.2), V(4, 0.014, -6.2), V(4, 0.014, -9.9), V(-4, 0.014, -9.9), { surf: null, uv: [1, 1, 0, 0], cell: 1.3 });
  for (const [x, z, r] of [[9, -3, 1.6], [-7, 11, 2.2], [15, 24.5, 1.5], [-17, -14.6, 1.4]]) {
    b.quad("stain", V(x - r, 0.01, z + r), V(x + r, 0.01, z + r), V(x + r, 0.01, z - r), V(x - r, 0.01, z - r), { surf: null, uv: [0, 0, 1, 1], cell: 1.3 });
  }
  b.quad("manhole", V(6.4, 0.012, -9.4), V(7.6, 0.012, -9.4), V(7.6, 0.012, -10.6), V(6.4, 0.012, -10.6), { surf: null, uv: [0, 0, 1, 1] });
}

/* The building: façade, roller door, and the roll-in behind it. */
function plant(b) {
  const Z = -32, TOP = 11, DOOR = 5, LINTEL = 6.2;
  const wall = { surf: SURF.wall, tile: 4 };
  const band = 3.2;
  for (const [x0, x1] of [[-27, -DOOR], [DOOR, 27]]) {
    b.quad("brickAqua", V(x0, DOCK, Z), V(x1, DOCK, Z), V(x1, band, Z), V(x0, band, Z), wall);
    b.quad("brick", V(x0, band, Z), V(x1, band, Z), V(x1, TOP, Z), V(x0, TOP, Z), wall);
  }
  b.quad("brick", V(-DOOR, LINTEL, Z), V(DOOR, LINTEL, Z), V(DOOR, TOP, Z), V(-DOOR, TOP, Z), wall);
  /* Door reveal and the rolled-up shutter. */
  b.quad("rollDoor", V(-DOOR, LINTEL - 0.9, Z + 0.05), V(DOOR, LINTEL - 0.9, Z + 0.05), V(DOOR, LINTEL, Z + 0.05), V(-DOOR, LINTEL, Z + 0.05), { surf: null, tile: 2 });
  for (const x of [-DOOR, DOOR]) {
    const s = Math.sign(x);
    b.box("hazard", Math.min(x, x + s * 0.35), DOCK, Z, Math.max(x, x + s * 0.35), LINTEL, Z + 0.12, { surf: null, tile: 1.2, faces: "sew" });
  }
  b.box("concrete", -27.3, TOP, Z - 0.6, 27.3, TOP + 0.5, Z + 0.25, { surf: null, faces: "stb" });

  /* Signage. */
  b.quad("sign", V(-6.5, 7.4, Z + 0.1), V(6.5, 7.4, Z + 0.1), V(6.5, 9.9, Z + 0.1), V(-6.5, 9.9, Z + 0.1), { surf: null, uv: [0, 0, 1, 1], cell: 2 });
  for (const x of [-22, -17, -12, 12, 17, 22]) {
    b.quad("window", V(x - 1.6, 5.2, Z + 0.06), V(x + 1.6, 5.2, Z + 0.06), V(x + 1.6, 9, Z + 0.06), V(x - 1.6, 9, Z + 0.06), { surf: null, uv: [0, 0, 1, 1] });
  }
  poster(b, "poster0", -8.2, 3.1, Z + 0.08, 1.7);
  poster(b, "poster1", -10.2, 3.0, Z + 0.08, 1.7);
  poster(b, "poster2", 7.9, 3.1, Z + 0.08, 1.7);
  poster(b, "poster3", 9.8, 3.0, Z + 0.08, 1.7);
  poster(b, "poster4", 11.7, 3.1, Z + 0.08, 1.7);
  b.quad("noSkate", V(5.9, 3.7, Z + 0.09), V(6.8, 3.7, Z + 0.09), V(6.8, 4.9, Z + 0.09), V(5.9, 4.9, Z + 0.09), { surf: null, uv: [0, 0, 1, 1] });

  /* Inside: platform, roll-in, walls, ceiling. */
  const Y = 4.6, IN = -46, LIP = -40, FOOT = -33;
  const wood = SURF.wood;
  b.quad("plywood", V(-DOOR, Y, LIP), V(DOOR, Y, LIP), V(DOOR, Y, IN), V(-DOOR, Y, IN), { surf: wood, tile: 2.4 });
  /* Roll-in eased at both ends. */
  const prof = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, e = t * t * (3 - 2 * t) * 0.55 + t * 0.45;
    prof.push([LIP + (FOOT - LIP) * t, Y + (DOCK - Y) * e]);
  }
  for (let i = 0; i < 8; i++) {
    const [z0, y0] = prof[i], [z1, y1] = prof[i + 1];
    b.quad("plywood", V(-DOOR, y1, z1), V(DOOR, y1, z1), V(DOOR, y0, z0), V(-DOOR, y0, z0), { surf: SURF.kicker, tile: 2.4 });
  }
  b.quad("slab", V(-DOOR, DOCK, Z), V(DOOR, DOCK, Z), V(DOOR, DOCK, FOOT), V(-DOOR, DOCK, FOOT), { surf: SURF.concrete, tile: 5 });
  b.quad("darkBrick", V(-DOOR, 0, Z), V(-DOOR, 0, IN), V(-DOOR, 9, IN), V(-DOOR, 9, Z), { surf: SURF.wall, tile: 4 });
  b.quad("darkBrick", V(DOOR, 0, IN), V(DOOR, 0, Z), V(DOOR, 9, Z), V(DOOR, 9, IN), { surf: SURF.wall, tile: 4 });
  b.quad("racks", V(-DOOR, Y, IN), V(DOOR, Y, IN), V(DOOR, 9, IN), V(-DOOR, 9, IN), { surf: SURF.wall, tile: 4.4 });
  b.quad("dark", V(-DOOR, 9, IN), V(DOOR, 9, IN), V(DOOR, 9, Z), V(-DOOR, 9, Z), { surf: SURF.wall });
  /* Strip lights. */
  for (const z of [-43, -38.5, -34.5]) b.box("lamp", -1.4, 8.3, z - 0.15, 1.4, 8.42, z + 0.15, { surf: null, bake: false });
  for (const s of [-1, 1]) {
    b.at(s * 3.9, Y, -44.7, 0, () => crates(b, 2));
  }
}

function dock(b) {
  const Z0 = -32, Z1 = -22;
  b.quad("slab", V(-27, DOCK, Z1), V(27, DOCK, Z1), V(27, DOCK, Z0), V(-27, DOCK, Z0), { surf: SURF.concrete, tile: 5 });
  /* Front face: hazard lip over concrete. */
  for (const [x0, x1] of [[-27, -4], [4, 15], [23, 27]]) {
    b.quad("concrete", V(x0, 0, Z1), V(x1, 0, Z1), V(x1, DOCK - 0.28, Z1), V(x0, DOCK - 0.28, Z1), { surf: SURF.wall, tile: 4 });
    b.quad("hazard", V(x0, DOCK - 0.28, Z1), V(x1, DOCK - 0.28, Z1), V(x1, DOCK, Z1), V(x0, DOCK, Z1), { surf: SURF.wall, tile: 1.1 });
  }
  b.rail([V(-26.4, DOCK, Z1), V(-4.8, DOCK, Z1)], { kind: "metal", name: "dock" });
  b.rail([V(4.8, DOCK, Z1), V(14.3, DOCK, Z1)], { kind: "metal", name: "dock" });
  for (const x of [-20.5, -9, 6.5]) {
    b.box("rubber", x - 0.18, 0.55, Z1, x + 0.18, 1.2, Z1 + 0.16, { surf: null });
  }

  /* Eight stairs. You see steps, the wheels feel a ramp. */
  const N = 8, RUN = 3.6, W = 4;
  for (let i = 0; i < N; i++) {
    const z0 = Z1 + (RUN / N) * i, z1 = z0 + RUN / N;
    const y = DOCK - (DOCK / N) * (i + 1), yp = DOCK - (DOCK / N) * i;
    b.quad("concrete", V(-W, y, z0), V(W, y, z0), V(W, yp, z0), V(-W, yp, z0), { surf: null, tile: 3, tint: [0.72, 0.74, 0.72] });
    if (i < N - 1) b.quad("concrete", V(-W, y, z1), V(W, y, z1), V(W, y, z0), V(-W, y, z0), { surf: null, tile: 3, tint: [1.08, 1.08, 1.05] });
  }
  b.quad(null, V(-W, 0, Z1 + RUN), V(W, 0, Z1 + RUN), V(W, DOCK, Z1), V(-W, DOCK, Z1), { surf: SURF.stairs });

  /* Centre rail, straight in line with the roll-in. */
  const g = (x, z) => (z < Z1 ? DOCK : z > Z1 + RUN ? 0 : DOCK * (1 - (z - Z1) / RUN));
  b.handrail([V(0, 2.32, -23.3), V(0, 2.32, -22.1), V(0, 0.82, -18.4), V(0, 0.82, -17.1)], g, { name: "stairrail", mat: "railYellow" });

  /* Hubbas either side. */
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? W : -W - 0.75, x1 = x0 + 0.75, h = 0.52;
    const P = [[-23.8, DOCK + h], [Z1, DOCK + h], [Z1 + RUN, h], [-17.2, h]];
    for (let i = 0; i < 3; i++) {
      const [z0, y0] = P[i], [z1, y1] = P[i + 1];
      const o = { surf: { id: "concrete", ramp: i === 1 }, tile: 3, tint: [1.1, 1.1, 1.08] };
      b.quad("ledge", V(x0, y1, z1), V(x1, y1, z1), V(x1, y0, z0), V(x0, y0, z0), o);
      b.quad("concrete", V(x1, 0, z1), V(x1, 0, z0), V(x1, y0, z0), V(x1, y1, z1), { surf: SURF.wall, tile: 3 });
      b.quad("concrete", V(x0, 0, z0), V(x0, 0, z1), V(x0, y1, z1), V(x0, y0, z0), { surf: SURF.wall, tile: 3 });
    }
    b.quad("concrete", V(x0, 0, P[3][0]), V(x1, 0, P[3][0]), V(x1, h, P[3][0]), V(x0, h, P[3][0]), { surf: SURF.wall });
    b.quad("concrete", V(x1, DOCK, P[0][0]), V(x0, DOCK, P[0][0]), V(x0, DOCK + h, P[0][0]), V(x1, DOCK + h, P[0][0]), { surf: SURF.wall });
    for (const x of [x0 + 0.04, x1 - 0.04]) b.rail(P.map(([z, y]) => V(x, y, z)), { kind: "concrete", name: "hubba" });
  }

  /* Forklift ramp with a long down-ledge. */
  const RZ = -12;
  b.quad("concrete", V(15, 0, RZ), V(23, 0, RZ), V(23, DOCK, Z1), V(15, DOCK, Z1), { surf: SURF.bank, tile: 4 });
  b.quad("concrete", V(23, 0, RZ), V(23, 0, Z1), V(23, DOCK, Z1), V(23, 0, RZ), { surf: SURF.wall, tile: 4 });
  const L = [[-23, DOCK + 0.5], [Z1, DOCK + 0.5], [RZ, 0.5], [-10.6, 0.5]];
  for (let i = 0; i < 3; i++) {
    const [z0, y0] = L[i], [z1, y1] = L[i + 1];
    b.quad("ledge", V(14.4, y1, z1), V(15, y1, z1), V(15, y0, z0), V(14.4, y0, z0), { surf: { id: "concrete", ramp: true }, tile: 3, tint: [1.1, 1.1, 1.08] });
    b.quad("concrete", V(15, 0, z1), V(15, 0, z0), V(15, y0, z0), V(15, y1, z1), { surf: SURF.wall, tile: 4 });
    b.quad("concrete", V(14.4, 0, z0), V(14.4, 0, z1), V(14.4, y1, z1), V(14.4, y0, z0), { surf: SURF.wall, tile: 4 });
  }
  b.quad("concrete", V(14.4, 0, -10.6), V(15, 0, -10.6), V(15, 0.5, -10.6), V(14.4, 0.5, -10.6), { surf: SURF.wall });
  b.quad("concrete", V(15, DOCK, -23), V(14.4, DOCK, -23), V(14.4, DOCK + 0.5, -23), V(15, DOCK + 0.5, -23), { surf: SURF.wall });
  b.rail(L.map(([z, y]) => V(14.44, y, z)), { kind: "concrete", name: "longdown" });
  b.rail(L.map(([z, y]) => V(14.96, y, z)), { kind: "concrete", name: "longdown" });

  /* Pallets of finished stock on the dock. */
  b.at(-19, DOCK, -30, 0.1, () => pallet(b, 1.5));
  b.at(-16.8, DOCK, -30.2, -0.15, () => pallet(b, 2.1));
  b.at(22.5, DOCK, -30, 0.06, () => pallet(b, 1.2));
}

function perimeter(b) {
  const w = { surf: SURF.wall, tile: 4 };
  /* Low wall, chain-link above, and an invisible lid so nobody leaves the lot. */
  b.quad("blockwork", V(-27, 0, 34), V(-27, 0, -32), V(-27, 2.4, -32), V(-27, 2.4, 34), w);
  b.quad("blockwork", V(27, 0, -32), V(27, 0, 34), V(27, 2.4, 34), V(27, 2.4, -32), w);
  b.quad("fence", V(-27, 2.4, 34), V(-27, 2.4, -32), V(-27, 5.4, -32), V(-27, 5.4, 34), { surf: null, tile: 1.5, cell: 3 });
  b.quad("fence", V(27, 2.4, -32), V(27, 2.4, 34), V(27, 5.4, 34), V(27, 5.4, -32), { surf: null, tile: 1.5, cell: 3 });
  b.quad(null, V(-27, 0, 34), V(-27, 0, -32), V(-27, 30, -32), V(-27, 30, 34), w);
  b.quad(null, V(27, 0, -32), V(27, 0, 34), V(27, 30, 34), V(27, 30, -32), w);
  b.quad(null, V(27, 0, 34), V(-27, 0, 34), V(-27, 30, 34), V(27, 30, 34), w);
  b.quad(null, V(-27, 11, -32), V(27, 11, -32), V(27, 30, -32), V(-27, 30, -32), w);
  for (let i = 0; i < 12; i++) {
    const z = -30 + i * 5.7;
    for (const x of [-27, 27]) b.tube("metal", V(x, 2.3, z), V(x, 5.5, z), 0.05, 4, { cell: 4 });
  }
  /* South wall and the painted mark. Quads face north. */
  b.quad("blockwork", V(27, 0, 34), V(-27, 0, 34), V(-27, 8.4, 34), V(27, 8.4, 34), { surf: null, tile: 4 });
  b.quad("mural", V(11.5, 3.5, 33.93), V(-11.5, 3.5, 33.93), V(-11.5, 8.0, 33.93), V(11.5, 8.0, 33.93), { surf: null, uv: [0, 0, 1, 1], cell: 2 });
  b.box("concrete", -27.2, 8.4, 33.8, 27.2, 8.7, 34.5, { surf: null, faces: "nt" });
}

function quarters(b) {
  b.at(0, 0, 32.8, Math.PI, () => {
    b.quarter(-20, -3, 3, { name: "south" });
    b.quarter(3, 20, 3, { name: "south" });
  });
  b.at(25.8, 0, 0, -Math.PI / 2, () => b.quarter(1.5, 21, 2.5, { name: "east", mat: "rampGreen" }));
  b.at(-25.8, 0, 0, Math.PI / 2, () => b.quarter(-24, -5, 2.5, { name: "west", mat: "rampGreen" }));

  /* Corner fillers behind the ramps. */
  b.at(23.4, 0, 27.6, Math.PI / 4, () => container(b, "corrRust", 6));
  b.at(-24.4, 0, 29.6, 0, () => {
    b.at(0, 0, 0, 0.12, () => pallet(b, 1.4));
    b.at(1.9, 0, 1.6, -0.2, () => pallet(b, 2));
    b.at(-0.4, 0, 2.4, 0.05, () => pallet(b, 2.4));
  });
  b.quad(null, V(-21, 0, 34), V(-27, 0, 27.8), V(-27, 9, 27.8), V(-21, 9, 34), { surf: SURF.wall });
  b.quad(null, V(27, 0, 25.5), V(20.4, 0, 34), V(20.4, 9, 34), V(27, 9, 25.5), { surf: SURF.wall });
}

function funbox(b) {
  const cz = 3, B = 6.6, T = 3.2, H = 1.35;
  b.at(0, 0, cz, 0, () => {
    const o = { surf: SURF.bank, tile: 4, tint: [1.02, 1.04, 1.02] };
    for (let i = 0; i < 4; i++) {
      const yaw = (i * Math.PI) / 2;
      const s = Math.sin(yaw), c = Math.cos(yaw);
      const r = (x, y, z) => V(x * c + z * s, y, -x * s + z * c);
      b.quad("slab", r(-B, 0, B), r(B, 0, B), r(T, H, T), r(-T, H, T), o);
    }
    b.quad("slab", V(-T, H, T), V(T, H, T), V(T, H, -T), V(-T, H, -T), { surf: SURF.concrete, tile: 4, tint: [1.06, 1.06, 1.04] });
    b.box({ top: "ledge", side: "concrete" }, 1, H, -2.4, 2.4, H + 0.46, 2.6, { rails: "ewns", tile: 3, topTint: [1.12, 1.12, 1.08], railName: "funledge" });
    const g = (x, z) => {
      const m = Math.max(Math.abs(x), Math.abs(z));
      return m < T ? H : m > B ? 0 : H * (1 - (m - T) / (B - T));
    };
    b.handrail([V(-2.3, 0.62, -B + 0.1), V(-2.3, H + 0.56, -T), V(-2.3, H + 0.56, T), V(-2.3, 0.62, B - 0.1)], g, { name: "kinkrail", mat: "railRed" });
  });
}

/* Kicker, container roof, pipeline, dock, van: the high line. */
function roofline(b) {
  b.at(-23.4, 0, -7.4, Math.PI / 2, () => container(b, "corrAqua", 6.2));
  /* Kicker aimed north at the roof. */
  b.at(-23.4, 0, 0, 0, () => kicker(b, 1.7, 2.3, 1.02));

  const P = [V(-23.4, 3.02, -9.9), V(-23.4, 3.02, -19.4), V(-23.4, 2.3, -23.6), V(-23.4, 2.3, -25.2)];
  b.bar("pipe", P.map((p) => V(p.x, p.y - 0.13, p.z)), 0.13, { sides: 6, posts: [] });
  b.rail(P, { kind: "metal", name: "pipeline" });
  for (const z of [-12.4, -15.6, -18.8]) {
    b.tube("metal", V(-24.1, 0, z), V(-24.1, 3.6, z), 0.06, 4);
    b.tube("metal", V(-24.1, 2.75, z), V(-23.4, 2.75, z), 0.05, 4);
  }
  b.tube("metal", V(-23.4, DOCK, -25), V(-23.4, 2.1, -25), 0.07, 4);

  /* Delivery van backed onto the dock. */
  b.at(-14.8, 0, -21.5, 0, () => {
    const W = 1.15, R = 2.28;
    const m = SURF.metal, w = SURF.wall;
    b.quad("vanRoof", V(-W, R, 3.7), V(W, R, 3.7), V(W, R, 0), V(-W, R, 0), { surf: m, tile: 2.3 });
    b.quad("vanSide", V(W, 0.32, 3.7), V(W, 0.32, 0), V(W, R, 0), V(W, R, 3.7), { surf: w, uv: [0, 0, 1, 1] });
    b.quad("vanSideR", V(-W, 0.32, 0), V(-W, 0.32, 3.7), V(-W, R, 3.7), V(-W, R, 0), { surf: w, uv: [0, 0, 1, 1] });
    b.quad("vanBack", V(W, 0.32, 0), V(-W, 0.32, 0), V(-W, R, 0), V(W, R, 0), { surf: w, uv: [0, 0, 1, 1] });
    /* Windscreen, bonnet, grille. All rideable. */
    const slope = { id: "metal", ramp: true };
    b.quad("vanGlass", V(-W, 1.22, 4.75), V(W, 1.22, 4.75), V(W, R, 3.7), V(-W, R, 3.7), { surf: slope, uv: [0, 0, 1, 1] });
    b.quad("vanRoof", V(-W, 1.05, 5.5), V(W, 1.05, 5.5), V(W, 1.22, 4.75), V(-W, 1.22, 4.75), { surf: slope, tile: 2.3 });
    b.quad("vanFront", V(-W, 0.32, 5.5), V(W, 0.32, 5.5), V(W, 1.05, 5.5), V(-W, 1.05, 5.5), { surf: w, uv: [0, 0, 1, 1] });
    for (const s of [-1, 1]) {
      const pts = [V(s * W, 0.32, 3.7), V(s * W, 0.32, 5.5), V(s * W, 1.05, 5.5), V(s * W, 1.22, 4.75), V(s * W, R, 3.7)];
      for (let i = 1; i + 1 < pts.length; i++) {
        if (s > 0) b.tri("vanPaint", pts[0], pts[i + 1], pts[i], { surf: w });
        else b.tri("vanPaint", pts[0], pts[i], pts[i + 1], { surf: w });
      }
      for (const z of [0.95, 4.5]) wheel(b, s * (W - 0.02), 0.34, z, 0.36, s);
    }
    b.quad("shadow", V(-W - 0.3, 0.015, 5.7), V(W + 0.3, 0.015, 5.7), V(W + 0.3, 0.015, 0), V(-W - 0.3, 0.015, 0), { surf: null, uv: [0, 0, 1, 1], bake: false });
    b.rail([V(-W + 0.05, R, 0.15), V(-W + 0.05, R, 3.6)], { kind: "metal", name: "van" });
    b.rail([V(W - 0.05, R, 0.15), V(W - 0.05, R, 3.6)], { kind: "metal", name: "van" });
  });

  /* Bins under the dock's east lip. */
  for (const x of [7.4, 9.9]) {
    b.at(x, 0, -20.3, 0, () => {
      b.box({ top: "binLid", side: "bin" }, 0, 0.12, 0, 2.2, 1.34, 1.5, { surf: SURF.metal, rails: "ns", railKind: "metal", railName: "bins", tile: 2.2 });
    });
  }
}

function street(b) {
  /* Flat rail off the bottom of the forklift ramp. */
  b.handrail([V(18.6, 0.52, -8.4), V(18.6, 0.52, -1)], () => 0, { name: "flatrail", mat: "railYellow" });

  /* Two picnic tables, end to end. */
  for (const z of [-9.6, -5.0]) b.at(-11, 0, z, 0, () => picnic(b));

  /* The long ledge. */
  b.box({ top: "ledge", side: "concrete" }, -14.2, 0, 12.5, -12.6, 0.5, 22.5, { rails: "ewns", tile: 3, topTint: [1.12, 1.12, 1.08], railName: "longledge" });

  /* Jersey barriers with a launch ramp behind them. */
  for (const x of [9.2, 12.2]) b.at(x, 0, 12.4, 0, () => barrier(b, 2.9));
  b.rail([V(9.2, 0.84, 12.4), V(15.1, 0.84, 12.4)], { kind: "concrete", name: "barrier" });
  b.at(12.1, 0, 8.7, Math.PI, () => kicker(b, 2, 2.1, 0.78));

  /* Manual pad. */
  b.box({ top: "slab", side: "concrete" }, 8.4, 0, 17.4, 15.4, 0.25, 24, { rails: "ewns", tile: 4, topTint: [1.1, 1.1, 1.07], railName: "pad" });

  /* Parking blocks. */
  for (const x of [-3.9, -0.95, 2]) {
    b.box("hazard", x, 0, 15.4, x + 1.9, 0.2, 15.72, { tile: 1.1, surf: SURF.concrete, rails: "s", railName: "blocks" });
  }

  /* Sound system in the channel between the big quarters. */
  b.box({ top: "dark", side: "dark" }, -3, 0, 32.4, 3, 0.35, 34, { surf: SURF.wood });
  for (const s of SPEAKERS) {
    b.box({ top: "dark", side: "dark", faces: { n: "speaker" } }, s.x - 0.8, s.y - 0.8, 32.6, s.x + 0.8, s.y + 0.8, 33.9, { surf: SURF.wood });
  }
}

export const SPEAKERS = [
  { x: -1.75, y: 1.15, z: 32.6 }, { x: 0, y: 1.15, z: 32.6 }, { x: 1.75, y: 1.15, z: 32.6 },
  { x: -0.9, y: 2.75, z: 32.6 }, { x: 0.9, y: 2.75, z: 32.6 },
];

function dressing(b) {
  /* Lamp posts hug the walls so they never catch a line. */
  for (const [x, z, s] of [[-26.4, 1, 1], [26.4, -4, -1], [26.4, 24, -1], [-26.4, 26.5, 1]]) {
    b.tube("metal", V(x, 0, z), V(x, 7.4, z), 0.09, 5);
    b.tube("metal", V(x, 7.4, z), V(x + s * 1.7, 7.75, z), 0.06, 4);
    b.box("lamp", Math.min(x + s * 1.4, x + s * 2.2), 7.66, z - 0.16, Math.max(x + s * 1.4, x + s * 2.2), 7.8, z + 0.16, { surf: null, bake: false });
  }
  /* Drain pipes and a caged ladder on the façade. */
  for (const x of [-25, -6.4, 14.4, 25]) b.tube("pipe", V(x, DOCK, -31.88), V(x, 11, -31.88), 0.09, 5);
  b.at(19.5, DOCK, -31.95, 0, () => {
    for (const x of [-0.25, 0.25]) b.tube("metal", V(x, 0, 0.12), V(x, 9.4, 0.12), 0.03, 3);
    for (let i = 0; i < 20; i++) b.tube("metal", V(-0.25, 0.3 + i * 0.45, 0.12), V(0.25, 0.3 + i * 0.45, 0.12), 0.02, 3);
  });
  /* Wheat-pasted walls. */
  b.at(26.94, 0, -8.5, -Math.PI / 2, () => {
    ["poster3", "poster0", "poster1", "poster2"].forEach((p, i) => poster(b, p, i * 1.72 - 2.6, 1.25, 0, 1.55));
  });
  b.at(-26.94, 0, 3, Math.PI / 2, () => {
    ["poster2", "poster4"].forEach((p, i) => poster(b, p, i * 1.72, 1.25, 0, 1.55));
  });
  /* Weeds in the expansion joints. */
  for (const [x, z] of [[-26.5, -14], [-26.3, -1.5], [26.5, -14], [26.3, -9.5], [21.6, 0.8], [-21, 4.4], [-26.4, 25.4], [20.8, 31.8], [-20.7, 32.2], [13.9, -21.6], [-5.2, -21.7]]) {
    b.at(x, 0, z, x * 1.7 + z, () => {
      for (const y of [0, Math.PI / 2]) weed(b, y);
    });
  }
}

function weed(b, yaw) {
  const c = Math.cos(yaw) * 0.55, s = Math.sin(yaw) * 0.55;
  b.quad("weed", V(-c, 0, -s), V(c, 0, s), V(c, 0.8, s), V(-c, 0.8, -s), { surf: null, uv: [0, 0, 1, 1], normal: V(0, 1, 0) });
}

/* ---- reusable pieces, all in local space ---- */

function poster(b, mat, x, y, z, w) {
  const h = w * 1.4;
  b.quad(mat, V(x - w / 2, y - h / 2, z), V(x + w / 2, y - h / 2, z), V(x + w / 2, y + h / 2, z), V(x - w / 2, y + h / 2, z), { surf: null, uv: [0, 0, 1, 1], cell: 1 });
}

function container(b, mat, L) {
  const l = L / 2;
  b.box({ top: mat, side: mat }, -l, 0, -1.2, l, 2.6, 1.2, { surf: SURF.metal, rails: "ns", railKind: "metal", railName: "container", tile: 2.6 });
}

/* Lip toward -z. */
function kicker(b, w, run, h) {
  const x = w / 2, N = 4, P = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    P.push([run * (1 - t), h * (t * 0.7 + t * t * 0.3)]);
  }
  for (let i = 0; i < N; i++) {
    const [z0, y0] = P[i], [z1, y1] = P[i + 1];
    b.quad("plywood", V(-x, y0, z0), V(x, y0, z0), V(x, y1, z1), V(-x, y1, z1), { surf: SURF.kicker, tile: 2 });
    b.quad("plywood", V(x, 0, z0), V(x, 0, z1), V(x, y1, z1), V(x, y0, z0), { surf: SURF.wall, tile: 2, tint: [0.7, 0.7, 0.7] });
    b.quad("plywood", V(-x, 0, z1), V(-x, 0, z0), V(-x, y0, z0), V(-x, y1, z1), { surf: SURF.wall, tile: 2, tint: [0.7, 0.7, 0.7] });
  }
  b.quad("plywood", V(x, 0, 0), V(-x, 0, 0), V(-x, h, 0), V(x, h, 0), { surf: SURF.wall, tile: 2, tint: [0.55, 0.55, 0.55] });
}

function picnic(b) {
  const L = 1.35;
  b.box({ top: "plank", side: "plank" }, -0.45, 0.7, -L, 0.45, 0.78, L, { surf: SURF.wood, rails: "ew", railKind: "wood", railName: "tables", tile: 1.6, faces: "tnsewb" });
  for (const s of [-1, 1]) {
    b.box({ top: "plank", side: "plank" }, Math.min(s * 0.62, s * 0.95), 0.38, -L, Math.max(s * 0.62, s * 0.95), 0.45, L, { surf: SURF.wood, tile: 1.6, faces: "tnsewb" });
  }
  for (const z of [-0.85, 0.85]) {
    b.box("plank", -0.9, 0.3, z - 0.05, 0.9, 0.38, z + 0.05, { surf: null, tile: 1.6, tint: [0.7, 0.7, 0.7] });
    for (const s of [-1, 1]) b.tube("plank", V(s * 0.8, 0, z), V(s * 0.25, 0.7, z), 0.06, 4, { tint: [0.7, 0.7, 0.7] });
  }
  /* Solid underneath so nobody rolls through the legs. */
  b.box({ top: null, side: null }, -0.45, 0, -L, 0.45, 0.7, L, { surf: SURF.wood });
}

function barrier(b, L) {
  const P = [[0.32, 0], [0.32, 0.12], [0.16, 0.38], [0.1, 0.84]];
  for (let i = 0; i < 3; i++) {
    const [z0, y0] = P[i], [z1, y1] = P[i + 1];
    b.quad("barrier", V(0, y0, z0), V(L, y0, z0), V(L, y1, z1), V(0, y1, z1), { surf: SURF.wall, uv: [0, y0 / 0.84, 1, y1 / 0.84] });
    b.quad("barrier", V(L, y0, -z0), V(0, y0, -z0), V(0, y1, -z1), V(L, y1, -z1), { surf: SURF.wall, uv: [0, y0 / 0.84, 1, y1 / 0.84] });
    b.quad("concrete", V(L, y0, z0), V(L, y0, -z0), V(L, y1, -z1), V(L, y1, z1), { surf: SURF.wall });
    b.quad("concrete", V(0, y0, -z0), V(0, y0, z0), V(0, y1, z1), V(0, y1, -z1), { surf: SURF.wall });
  }
  b.quad("concrete", V(0, 0.84, 0.1), V(L, 0.84, 0.1), V(L, 0.84, -0.1), V(0, 0.84, -0.1), { surf: SURF.concrete });
}

function wheel(b, x, y, z, r, s) {
  const N = 8;
  const at = (i, rr, xx) => V(xx, y + Math.sin((i / N) * Math.PI * 2) * rr, z + Math.cos((i / N) * Math.PI * 2) * rr);
  for (let i = 0; i < N; i++) {
    const o = { surf: null, tint: [0.32, 0.33, 0.33] }, hub = { surf: null, tint: [1, 1, 1] };
    if (s > 0) {
      b.quad("flat", at(i + 1, r, x + 0.04), at(i, r, x + 0.04), at(i, r * 0.55, x + 0.04), at(i + 1, r * 0.55, x + 0.04), o);
      b.tri("flat", V(x + 0.05, y, z), at(i + 1, r * 0.55, x + 0.05), at(i, r * 0.55, x + 0.05), hub);
    } else {
      b.quad("flat", at(i, r, x - 0.04), at(i + 1, r, x - 0.04), at(i + 1, r * 0.55, x - 0.04), at(i, r * 0.55, x - 0.04), o);
      b.tri("flat", V(x - 0.05, y, z), at(i, r * 0.55, x - 0.05), at(i + 1, r * 0.55, x - 0.05), hub);
    }
  }
}

function pallet(b, h) {
  b.box({ top: "plank", side: "plank" }, -0.75, 0, -0.75, 0.75, 0.16, 0.75, { surf: SURF.wood, tile: 1.6 });
  b.box({ top: "cartonTop", side: "carton" }, -0.68, 0.16, -0.68, 0.68, 0.16 + h, 0.68, { surf: SURF.wood, tile: 0.7 });
}

function crates(b, n) {
  for (let i = 0; i < n; i++) b.box({ top: "cartonTop", side: "carton" }, -0.5, i * 0.7, -0.5, 0.5, (i + 1) * 0.7, 0.5, { surf: SURF.wood, tile: 0.7 });
}

/* ---- gaps: from-box to to-box, airborne or by rail in between ---- */

const box = (x0, y0, z0, x1, y1, z1) => (p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && p.z >= z0 && p.z <= z1;
const onDock = box(-27, 1.35, -32, 27, 2.6, -21.7);
const onRoof = box(-24.7, 2.4, -10.7, -22.1, 3.6, -4.1);
const onVan = box(-16.1, 1.9, -21.8, -13.5, 2.8, -17.5);
const lot = box(-27, -0.2, -21.6, 27, 0.9, 34);

export const GAPS = [
  { name: "Channel Gap", pts: 1500, a: box(-21, 1.5, 28, -2.8, 4, 34), b: box(2.8, -0.2, 28, 21, 4, 34), both: true },
  { name: "Kick to Roof", pts: 900, a: box(-25, -0.2, -2, -21.8, 1.6, 4), b: onRoof },
  { name: "Over the Funbox", pts: 600, a: box(-7, -0.2, -5, 7, 1.7, 0.6), b: box(-7, -0.2, 5.6, 7, 1.7, 13), both: true },
  { name: "Stair Set", pts: 600, a: box(-4.2, 1.35, -28, 4.2, 2.6, -21.7), b: box(-6, -0.2, -18.5, 6, 0.5, -6) },
  { name: "Bin Day", pts: 500, a: box(6.4, 1.35, -28, 13, 2.6, -21.7), b: box(5, -0.2, -18.7, 15, 0.5, -8) },
  { name: "Barrier Hop", pts: 450, a: box(8.5, -0.2, 5, 15.6, 1.4, 12), b: box(7.5, -0.2, 12.8, 16.5, 0.6, 26), both: true },
  { name: "Table to Table", pts: 400, a: box(-12.2, 0.4, -11.2, -9.8, 1.2, -8.1), b: box(-12.2, 0.4, -6.5, -9.8, 1.2, -3.5), both: true },
  { name: "Dock to Van", pts: 400, a: onDock, b: onVan },
  { name: "Out for Delivery", pts: 350, a: onVan, b: lot },
  { name: "Roof Drop", pts: 400, a: onRoof, b: lot },
  { name: "Kick to Pipeline", pts: 900, a: box(-25, -0.2, -2, -21.8, 1.6, 4), b: () => false, grindTo: "pipeline" },
  { name: "Roof to Pipeline", pts: 500, a: onRoof, b: box(-24, 2.1, -20, -22.8, 3.3, -9.6), grindTo: "pipeline" },
  { name: "Off the Dock", pts: 200, a: onDock, b: lot },
];
