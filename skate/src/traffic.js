/* Traffic on the Island: logging pickups and camper vans, round and round three routes at the speed people really drive there.
   Where each one is depends on the clock and nothing else, so everyone in a room sees the same truck in the same place.
   Hold grind beside one and it will take you along. No DOM. */

import { Vector3 } from "../vendor/three.min.js";
import { ROADS } from "./places.js";
import { curve } from "./shapes.js";

const road = (n) => curve(ROADS.find((r) => r.n === n).p, 7);
const TOP = 27, TOWN = 13, GRIP = 11, PEDAL = 5, TICK = 0.1; // m/s, m/s, m/s² sideways, m/s² along, seconds per table row

/* via: down the middle of these, there and back, keeping right by `lane` metres. ends: turning circles, [x, z, y, radius]. slow: boxes with people in them. */
const ROUTES = [
  { n: "coast", cars: 11, lane: 2.7, via: ["Malahat", "Island Highway", "Nanaimo Bypass", "Oceanside Route", "Inland Highway", "Highway 19"], ends: [[-1166, 344, 0, 5], [-1208, -663, 0, 5]], slow: [[-1214, 300, -1098, 420], [-1156, -240, -1084, -200], [-1190, -444, -1140, -392], [-1170, -544, -1090, -508], [-1250, -690, -1180, -640]],
    /* Going north they all call at the boat. */
    call: [[-1161.3, -202], [-1160.6, -212], [-1155, -217.4], [-1130, -217.4], [-1112, -217], [-1107, -214.5], [-1101.5, -215], [-1099.3, -219], [-1101.5, -221.8], [-1106, -221.6], [-1111, -220.8], [-1130, -220.8], [-1154, -221], [-1160.2, -224.5], [-1161.3, -233]] },
  { n: "beach", cars: 3, lane: 2.5, via: ["Highway 4", "Pacific Rim Highway"], ends: [[-1178, -322, 0.1, 3.4], [-1338, 38, 0, 4.2]], slow: [[-1420, -300, -1332, -160], [-1360, -60, -1318, 80]] },
  { n: "mountain", cars: 3, lane: 2, via: ["Dunsmuir Avenue", "Mountain Road"], ends: [[-1189, -415, 0, 3.2], [-1297, -553, 34, 4.6]], slow: [[-1262, -440, -1150, -390], [-1322, -580, -1277, -540]] },
];

/* What is on the road. half: from the middle to the back bumper. */
export const RIDES = {
  truck: { name: "LOGGING TRUCK", half: 3.1, wide: 1.05, tall: 2 },
  van: { name: "CAMPER VAN", half: 2.3, wide: 0.9, tall: 2.1 },
};
const ORDER = ["truck", "van0", "truck", "van1", "truck", "van2", "truck", "truck"];

function path(r, ground) {
  /* The middle of the road, end to end. */
  let mid = [];
  for (const n of r.via) for (const p of road(n)) { const q = mid[mid.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 3) mid.push(p); }
  const cap = ([x, z, y, R]) => ({ x, z, y, R }), A = cap(r.ends[0]), B = cap(r.ends[1]);
  /* Leave off anything a turning circle already covers. */
  mid = mid.filter((p) => Math.hypot(p[0] - A.x, p[1] - A.z) > A.R + 7 && Math.hypot(p[0] - B.x, p[1] - B.z) > B.R + 7);
  if (!r.call) mid = mid.filter((p) => (A.x - p[0]) * (A.x - mid[mid.length - 1][0]) + (A.z - p[1]) * (A.z - mid[mid.length - 1][1]) > 0);
  const lane = (pts) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); return [p[0] - (dz / l) * r.lane, p[1] + (dx / l) * r.lane, p[2]]; });
  let out = lane(mid);
  if (r.call) { const [a, b] = [r.call[0][1], r.call[r.call.length - 1][1]], at = out.findIndex((p) => p[1] < a); out = [...out.slice(0, at), ...r.call.map(([x, z]) => [x, z, 0]), ...out.slice(at).filter((p) => p[1] < b)]; }
  const back = lane([...mid].reverse());
  /* Keeping right means going round to the left at the end. */
  const turn = (c, from) => { const h = Math.atan2(from[1] - c.z, from[0] - c.x), pts = []; for (let i = 0; i <= 8; i++) { const a = h + 0.75 - (i / 8) * (Math.PI * 2 - 1.5) - 1.5; pts.push([c.x + Math.cos(a) * c.R, c.z + Math.sin(a) * c.R, c.y]); } return pts; };
  const end = mid[mid.length - 1], loop = [...out, ...turn(B, end), ...back, ...turn(A, mid[0])];
  /* Round the corners off, then walk it in half metres. */
  let pts = loop;
  for (let k = 0; k < 3; k++) pts = pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length], m = (t) => p.map((v, j) => v + (q[j] - v) * t); return [m(0.25), m(0.75)]; });
  const fine = [];
  let left = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); while (left < l) { const t = left / l; fine.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); left += 0.5; } left -= l; });
  const n = fine.length, w = (i) => ((i % n) + n) % n;
  for (const p of fine) p[2] = ground(p[0], p[2], p[1]);
  /* Slow for bends and for towns, brake in good time, pull away gently. */
  const v = fine.map((p, i) => { const a = fine[w(i - 6)], c = fine[w(i + 6)], h1 = Math.atan2(p[1] - a[1], p[0] - a[0]), h2 = Math.atan2(c[1] - p[1], c[0] - p[0]), d = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1))); return Math.min(r.slow.some((s) => p[0] > s[0] && p[1] > s[1] && p[0] < s[2] && p[1] < s[3]) ? TOWN : TOP, Math.sqrt((GRIP * 3) / Math.max(d, 1e-3))); });
  for (let k = 0; k < 2; k++) { for (let i = 0; i < n * 2; i++) v[w(i)] = Math.min(v[w(i)], Math.sqrt(v[w(i - 1)] ** 2 + PEDAL)); for (let i = n * 2; i > 0; i--) v[w(i)] = Math.min(v[w(i)], Math.sqrt(v[w(i + 1)] ** 2 + PEDAL * 1.3)); }
  /* One row per tenth of a second: x, y, z, heading (unit), speed. */
  const rows = [];
  let t = 0, next = 0;
  for (let i = 0; i < n; i++) {
    const dt = 0.5 / v[i];
    while (next < t + dt) { const k = (next - t) / dt, p = fine[i], q = fine[w(i + 1)], a = fine[w(i - 3)], c = fine[w(i + 4)], f = new Vector3(c[0] - a[0], c[2] - a[2], c[1] - a[1]).normalize(); rows.push([p[0] + (q[0] - p[0]) * k, p[2] + (q[2] - p[2]) * k, p[1] + (q[1] - p[1]) * k, f.x, f.y, f.z, v[i]]); next += TICK; }
    t += dt;
  }
  return rows;
}

export class Traffic {
  constructor(col) {
    const ground = (x, y, z) => { const h = col.ray(x, y + 2.2, z, 0, -1, 0, 5); return h ? h.y : y; };
    this.cars = [];
    this.lines = ROUTES.map((r) => ({ n: r.n, rows: path(r, ground) }));
    ROUTES.forEach((r, k) => { for (let i = 0; i < r.cars; i++) { const look = ORDER[(i + k * 3) % ORDER.length], kind = look.startsWith("van") ? "van" : "truck"; this.cars.push({ i: this.cars.length, look, kind, ...RIDES[kind], rows: this.lines[k].rows, at: i / r.cars, p: new Vector3(), f: new Vector3(0, 0, 1), v: 0 }); } });
    this.t = 0;
    this.set(0);
  }

  /* Seconds on whatever clock you like. */
  set(t) {
    this.t = t;
    for (const c of this.cars) {
      const n = c.rows.length, s = (((t / TICK + c.at * n) % n) + n) % n, i = Math.floor(s), k = s - i, a = c.rows[i], b = c.rows[(i + 1) % n];
      c.p.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
      c.f.set(a[3] + (b[3] - a[3]) * k, a[4] + (b[4] - a[4]) * k, a[5] + (b[5] - a[5]) * k).normalize();
      c.v = a[6] + (b[6] - a[6]) * k;
    }
  }

  /* Where somebody holding on to the back of this one is, `side` metres to its right. */
  behind(c, side, out, gap = 0.62) { const k = c.half + gap, l = Math.hypot(c.f.x, c.f.z) || 1; return out.set(c.p.x - c.f.x * k - (c.f.z / l) * side, c.p.y - c.f.y * k, c.p.z - c.f.z * k + (c.f.x / l) * side); }

  /* The nearest one, and how far. */
  near(p) { let best = null, bd = Infinity; for (const c of this.cars) { const d = Math.hypot(c.p.x - p.x, c.p.y - p.y, c.p.z - p.z); if (d < bd) { bd = d; best = c; } } return { car: best, d: bd }; }
}
