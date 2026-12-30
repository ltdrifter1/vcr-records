/* From what the sea is doing to what breaks on the beach. The report (lib/surf-report.js) gives trains of waves offshore, the
   tide and the wind; this turns them into the size, angle and shape of every wave that comes in. No DOM, no network, and
   given the same report and the same clock everybody gets the same waves.

   What is real: swell height, period and direction, the way each beach faces, the tide, the wind. What is worked out from
   them: refraction (Snell), breaker height (Komar and Gaughan), and the spread of big and small waves (Rayleigh, in sets).
   What is ours: how fast a wave peels, how hollow it is, and a sea bed steeper than the real one so the surf fits the map. */

const G = 9.81, RAD = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/* Middle hour of each month at La Perouse Bank, 1988 to 2022: 227,074 readings in Fisheries and Oceans Canada's wave archive.
   Only used, and said to be used, when there is no live report. */
export const TYPICAL = {
  hs: [2.75, 2.48, 2.4, 2.07, 1.63, 1.4, 1.26, 1.21, 1.52, 2.12, 2.77, 2.88],
  tp: [12.2, 12.2, 11.1, 11.1, 10.2, 9.5, 8.4, 9, 10.2, 10.7, 11.1, 12.2],
  c: [8.8, 8.5, 8.6, 9.8, 11.4, 13, 13.9, 13.9, 13.1, 11.4, 10.5, 9.5],
};
export const MEAN_TIDE = 2.12; // mean water level at Tofino, metres above chart datum: where the game's sea sits
export const SEA = -2.6; // height of that in the game
export const BED = 0.05; // slope of the sea bed
export const BIGGEST = 5; // metres: a wave can be no taller than this in the game, whatever it is doing out there
const K = Math.sqrt(G * BED) / 2; // how fast a wave crosses a sloping bed
const GAMMA = 0.78; // a wave breaks where the water is this much of its height
const SPREAD = { swell: 14, wind: 30 }; // degrees either side
export const REACH = 185; // how far out the waves are drawn

/* face: which way the beach looks, degrees true, measured off its shoreline on OpenStreetMap. x: where the sand starts to slope. */
export const BREAKS = [
  { id: "long", spot: "tofino", name: "LONG BEACH", town: "Tofino", face: 224, x: -1402, z0: -304, z1: -140, board: [-1383, 1.4, -215, 1.2] },
  { id: "florencia", spot: "ukee", name: "FLORENCIA BAY", town: "Ucluelet", face: 215, x: -1402, z0: -78, z1: 74, board: [-1368.4, 2.6, 6.4, 1.75] },
];

/* The rest of the coast. They are too far apart for the map, so each has a stretch of sand to itself south of it and you go by van.
   face: which way the shore looks, worked out from the terrain the bike game uses, good to about 20 degrees (it puts Long Beach at 206).
   lee: how much of the open swell gets in. Our estimate, from what the surf guides say about which are sheltered.
   coast: whose swell and wind it gets. shore: what it looks like: sand, rock, cliff or stones. */
const AWAY = [
  ["cox", "COX BAY", "Tofino", 250, 1.08, "mid", "sand", "the biggest and the most reliable"],
  ["northchest", "NORTH CHESTERMAN", "Tofino", 230, 0.82, "mid", "sand", "a bit smaller, a bit friendlier"],
  ["southchest", "SOUTH CHESTERMAN", "Tofino", 228, 0.72, "mid", "sand", "gentle. a good place to learn"],
  ["mackenzie", "MACKENZIE BEACH", "Tofino", 240, 0.42, "mid", "sand", "tucked in. winter only, mostly"],
  ["incinerator", "INCINERATOR ROCK", "Tofino", 224, 1.04, "mid", "rock", "the busy end of Long Beach"],
  ["wick", "WICKANINNISH", "Ucluelet", 250, 0.86, "mid", "sand", "softer, and it comes and goes"],
  ["raft", "RAFT COVE", "Holberg", 265, 1.08, "north", "rock", "a long walk in. currents and reef"],
  ["josef", "SAN JOSEF BAY", "Cape Scott", 245, 0.72, "north", "cliff", "sea stacks, and nobody else"],
  ["grant", "GRANT BAY", "Winter Harbour", 205, 0.7, "north", "sand", "surfed since the sixties"],
  ["renfrew", "PORT RENFREW", "Port Renfrew", 228, 0.95, "south", "stones", "lefts and rights. mind the rips"],
  ["sombrio", "SOMBRIO", "Juan de Fuca", 220, 0.85, "south", "stones", "reef and cobble. best in the cold"],
  ["jordan", "JORDAN RIVER", "Juan de Fuca", 192, 0.8, "south", "rock", "the point. wait your turn"],
  ["stories", "STORIES BEACH", "Campbell River", 85, 1, "east", "stones", "flat, until a southeaster"],
  ["kitty", "KITTY COLEMAN", "Courtenay", 45, 1, "east", "stones", "flat, until a southeaster"],
  ["goose", "GOOSE SPIT", "Comox", 170, 0.8, "east", "sand", "flat, until a southeaster"],
  /* Not on any chart, because we made them up. See js/play/secrets.js. */
  ["bside", "THE B-SIDE", "nowhere", 235, 1.15, "mid", "cliff", "you did not see this", 1],
  ["deadwax", "DEAD WAX", "nowhere", 215, 1.1, "south", "rock", "you did not see this either", 1],
];
export const GAP = 190; // metres from the middle of one to the middle of the next
export const FAR = 650; // where the first one is
AWAY.forEach(([id, name, town, face, lee, coast, shore, say, secret], i) => { const m = FAR + i * GAP; BREAKS.push({ id, spot: id, name, town, face, lee, coast, shore, say, secret: !!secret, away: true, x: -1402, z0: m - 62, z1: m + 62, board: [-1383, 1.4, m - 9, 1.2] }); });
for (const b of BREAKS) b.coast = b.coast || "mid";
/* Somewhere to stand at each of those. Same shape as a place on the map, but not one of them. */
export const SHORES = BREAKS.filter((b) => b.away).map((b) => ({ id: b.id, n: b.name, s: b.say, box: [-1720, b.z0 - 26, -1322, b.z1 + 26], go: [-1376, 0, (b.z0 + b.z1) / 2, -1, 0], isle: 1, beach: 1, secret: b.secret }));

/* The inside of the Island has no swell at all. What it gets is what the wind can raise down the Strait of Georgia: next to nothing,
   until it blows a gale from the southeast with a hundred kilometres of open water behind it. Fetch-limited growth, JONSWAP. */
export function strait(w) {
  if (!w || w.ms < 1) return { kind: "wind", h: 0.02, tp: 3, dir: 130 };
  const a = Math.abs(wrap(w.dir - 130)), F = a < 60 ? 100e3 * Math.cos(a * 1.4 * RAD) + 6e3 : 6e3;
  return { kind: "wind", h: 0.0016 * Math.sqrt(F / G) * w.ms, tp: 0.286 * ((G * F) / (w.ms * w.ms)) ** (1 / 3) * (w.ms / G), dir: w.dir };
}
/* Which wind each stretch of coast goes by, of the ones in the report. */
const WIND = { cox: "long", northchest: "long", southchest: "long", mackenzie: "long", incinerator: "long", bside: "long", wick: "florencia", north: "north", south: "south", east: "strait" };
export const windAt = (q, b) => q.wind[b.id] || q.wind[WIND[b.id] || WIND[b.coast]] || null;

/* Not real: every break on its best day. On the inside that is the hour after a southeast gale drops. */
export function firing(b) {
  const east = b.coast === "east", to = east ? 118 : b.face + wrap(258 - b.face) * 0.45;
  return { live: false, dream: true, trains: [east ? { kind: "wind", h: 2.3, tp: 8, dir: to } : { kind: "swell", h: 1.7, tp: 14, dir: (to + 360) % 360 }], scale: 1, tide: MEAN_TIDE, wind: { [b.id]: { ms: 4, dir: (b.face + 180) % 360 } }, water: 9, reach: {} };
}

/* The report, or what is usual for the month if there is none. */
export function reading(r, now = Date.now()) {
  const m = new Date(now).getMonth(), sea = r && r.sea, buoy = r && r.buoy;
  const near = sea && buoy && sea.atBuoy && Math.abs(Date.parse(sea.t) - Date.parse(buoy.t)) < 3 * 3600e3;
  const trains = sea ? sea.trains : [{ kind: "swell", h: buoy ? buoy.hs : TYPICAL.hs[m], tp: (buoy && buoy.tp) || TYPICAL.tp[m], dir: buoy && buoy.dir !== null ? buoy.dir : 255 }];
  return {
    live: !!(sea || buoy),
    trains,
    scale: near ? clamp(buoy.hs / sea.atBuoy, 0.6, 1.6) : 1, // what the buoy measures against what was forecast for it
    checked: !!near,
    tide: r && r.tide ? r.tide.m : MEAN_TIDE,
    wind: (r && r.wind) || {},
    reach: (r && r.reach) || {}, // how the north and south ends compare with the middle, from the same wave model
    water: r && r.water ? r.water.c : TYPICAL.c[m],
  };
}

export const compass = (d) => ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round(((d % 360) + 360) / 22.5) % 16];

/* What all that does at one beach. Angles are from straight in: + comes from the right as you look out to sea. */
export function atBeach(q, brk) {
  let flux = 0, main = null, best = -1;
  const lee = (brk.lee || 1) * ((q.reach && q.reach[brk.coast]) || 1);
  for (const w of brk.coast === "east" && !q.dream ? [strait(windAt(q, brk))] : q.trains) {
    const off = wrap(w.dir - brk.face), sd = SPREAD[w.kind] || 20;
    let e = 0, n = 0;
    for (let k = -3; k <= 3.01; k += 0.5) { const g = Math.exp(-k * k / 2), th = off + k * sd; n += g; if (Math.abs(th) < 90) e += g * Math.cos(th * RAD); } // how much of it gets in, and refraction spreading it thinner
    const p = w.tp * (w.h * (brk.coast === "east" ? 1 : q.scale) * lee) ** 2 * (e / n);
    flux += p;
    if (p > best) { best = p; main = { ...w, off }; }
  }
  const H = Math.max(0.2, 0.39 * G ** 0.2 * flux ** 0.4), T = clamp(main.tp, 5, 22);
  const slow = Math.sqrt((G * Math.min(H, BIGGEST)) / GAMMA) / ((G * T) / (2 * Math.PI));
  const angle = Math.asin(Math.sin(clamp(main.off, -80, 80) * RAD) * Math.min(1, slow)) / RAD;

  const w = windAt(q, brk), d = w ? wrap(w.dir - (brk.face + 180)) : 0, ms = w ? w.ms : 0;
  const off = ms * Math.cos(d * RAD), a = Math.abs(d);
  const chop = clamp((ms - 1.5) / 13) * (off > 0 ? 1 - 0.6 * (off / Math.max(ms, 0.1)) : 1);
  const wind = !w ? null : ms < 1.5 ? "calm" : a < 30 ? "offshore" : a < 67.5 ? "cross-offshore" : a < 112.5 ? "cross-shore" : a < 150 ? "cross-onshore" : "onshore";
  const face = chop < 0.12 ? "clean" : chop < 0.3 ? "a bit of texture" : chop < 0.55 ? "bumpy" : "blown out";

  /* Straight, long, heavy lines shut down all at once; short, small or slanting ones peel. */
  const peel = 43 - clamp((T - 10) * 1.2, 0, 9) - clamp((Math.min(H, BIGGEST) - 2) * 3, 0, 9);
  const right = clamp(peel + angle, 9, 62), left = clamp(peel - angle, 9, 62);
  const hollow = clamp(0.35 + clamp(off, -6, 8) * 0.045 + (T - 10) * 0.03 - chop * 0.25 + (MEAN_TIDE - q.tide) * 0.05);
  return { id: brk.id, H, T, dir: main.dir, angle, right, left, chop, hollow, off, wind, windMs: w ? ms : null, windDir: w ? w.dir : null, face, tide: q.tide };
}

/* Same number for the same wave, on every machine. */
const hash = (n, k) => { let h = Math.imul((n | 0) ^ Math.imul(k, 374761393), 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const bell = (n, k) => Math.sqrt(-2 * Math.log(1 - hash(n, k) * 0.9999)) * Math.cos(6.28318 * hash(n, k + 1));
/* Neighbours are alike, which is what makes sets. */
const drift = (n, k) => (bell(n, k) + bell(n - 1, k) * 0.8 + bell(n - 2, k) * 0.45) / Math.sqrt(1 + 0.64 + 0.2025);

export class Break {
  constructor(def) {
    Object.assign(this, def);
    this.t = 0;
    this.waves = [];
    this.made = new Map();
    this.tune(atBeach(reading(null, 0), def));
  }

  tune(c) {
    this.c = c;
    this.made.clear();
    this.level = SEA + c.tide - MEAN_TIDE;
    this.edge = this.x - (0.02 - this.level) / BED; // where the water starts
    this.mid = (this.z0 + this.z1) / 2;
    this.skew = Math.tan(c.angle * RAD) * 0.7;
    this.deep = c.hollow < 0.44 ? 0 : clamp((c.hollow - 0.3) * 9, 0, 5.5); // metres of tube behind the breaking edge, if there is one
    this.tanR = Math.tan(c.right * RAD); this.tanL = Math.tan(c.left * RAD);
    this.set(this.t);
  }

  /* Close enough to matter, or to see. */
  near(p) { return p.x < -1200 && Math.abs(p.z - this.mid) < 330; }
  has(p, pad = 0) { return p.x < this.x + pad && p.x > this.x - 235 && p.z > this.z0 - pad && p.z < this.z1 + pad; }
  floor(x) { return x > this.x ? 0.02 : 0.02 - (this.x - x) * BED; }
  depth(x) { return this.level - this.floor(x); }

  /* Wave number n: when it reaches the sand, how big it is, where it first breaks. */
  wave(n) {
    let w = this.made.get(n);
    if (w) return w;
    const { c } = this, x = drift(n, 11), y = drift(n, 23);
    const H = clamp((c.H / 2) * Math.hypot(x, y), c.H * 0.28, Math.min(BIGGEST, c.H * 1.65)), span = this.z1 - this.z0;
    w = { n, H, at: n * c.T + (hash(n, 5) - 0.5) * c.T * 0.16, Xb: H / (GAMMA * BED), peaks: [this.mid + (hash(n, 7) - 0.5) * span * 0.45] };
    if (span > 90 && hash(n, 9) < 0.3) w.peaks.push(w.peaks[0] + (w.peaks[0] > this.mid ? -1 : 1) * span * (0.4 + hash(n, 13) * 0.15));
    if (this.made.size > 60) this.made.clear();
    this.made.set(n, w);
    return w;
  }

  set(t) {
    this.t = t;
    const { T } = this.c, out = [];
    for (let n = Math.floor(t / T) - 1; n <= Math.ceil((t + Math.sqrt(REACH + 30) / K) / T) + 1; n++) {
      const w = this.wave(n), left = w.at - t;
      if (left <= 0.4) continue;
      w.X = (K * left) ** 2; // metres out from the water's edge
      if (w.X > REACH + 25) continue;
      w.c = 2 * K * K * left; // and coming in at
      w.h = w.X > w.Xb ? w.H * (w.Xb / w.X) ** 0.25 : w.H * (w.X / w.Xb) ** 0.6;
      out.push(w);
    }
    this.waves = out; // nearest the beach first
  }

  /* Where a crest is, x for a given z. */
  crest(w, z) { return this.edge - w.X - (z - this.mid) * this.skew; }

  /* How far along the wave has broken, seen from z. ahead > 0: still green, that many metres past where it is breaking.
     side: which way it is peeling here. steep: 1 right beside the break, down to 0 out on the shoulder. */
  look(w, z, side = 0) {
    const run = Math.max(0, w.Xb - w.X), out = LOOK;
    out.ahead = Infinity; out.side = 1; out.front = z;
    if (side) { // somebody is on it: the break behind them is the one that counts, unless the next one along is nearly on them
      let f = null, g = Infinity;
      for (const p of w.peaks) {
        const e = p + side * (run / (side > 0 ? this.tanR : this.tanL)), a = side * (z - e);
        if (f === null || Math.abs(a) < Math.abs(side * (z - f))) f = e;
        const m = side * (p - side * (run / (side > 0 ? this.tanL : this.tanR)) - z);
        if (side * (p - z) > 0) g = Math.min(g, m);
      }
      out.side = side; out.front = f; out.ahead = Math.min(side * (z - f), g < 0 ? -1 : Infinity); out.gap = g;
    } else for (const p of w.peaks) {
      const r = p + run / this.tanR, l = p - run / this.tanL, a = z >= p ? z - r : l - z;
      if (a < out.ahead) { out.ahead = a; out.side = z >= p ? 1 : -1; out.front = z >= p ? r : l; }
    }
    const early = w.X > w.Xb ? clamp(1 - (w.X - w.Xb) / (w.Xb * 0.6 + 8)) : 1;
    out.steep = Math.exp(-Math.max(0, out.ahead) / (15 + w.H * 4)) * early;
    out.broken = w.X < w.Xb && out.ahead < 0;
    return out;
  }

  /* The front of a wave as a curve from the flat (p = 0) to the lip (p = 1). */
  shape(w, steep, out = SHAPE) {
    out.H = w.h; out.L = w.h * (4.4 - 2.7 * steep); out.e = 1.25 + 0.8 * steep;
    return out;
  }

  /* Height of the water at a point, above still water. */
  height(x, z) {
    let y = 0;
    for (const w of this.waves) {
      const a = x - this.crest(w, z), H = w.h;
      if (a > H * 5 || a < -H * 7 - 6) continue;
      const k = this.look(w, z), edge = clamp(Math.min(z - this.z0, this.z1 - z) / 12 + 0.3);
      if (k.broken) { const f = H * 0.52 * Math.exp(k.ahead / 45); y = Math.max(y, edge * (a > 0 ? f * clamp(1 - a / (H * 1.3)) : f * Math.exp(a / (H * 3 + 2)))); continue; }
      const s = this.shape(w, k.steep), p = 1 - a / s.L;
      y = Math.max(y, edge * (a > 0 ? (p > 0 ? H * p ** s.e : 0) : H * Math.exp(-((a / (H * 2.6 + 1.5)) ** 2))));
    }
    return y;
  }

  /* The next one worth paddling for: how big, and how long until it stands up. */
  next(min = 0.62) {
    if (this.c.H < 0.35) return null;
    for (let n = Math.floor(this.t / this.c.T), end = n + 20; n < end; n++) {
      const w = this.wave(n), secs = w.at - this.t - Math.sqrt(w.Xb * 1.05) / K;
      if (secs > 0 && w.H > this.c.H * min) return { w, secs };
    }
    return null;
  }
}
const LOOK = {}, SHAPE = {};
