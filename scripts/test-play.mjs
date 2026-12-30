/* SHRED OR DIE: the shelf, the shared link and the one trick button. node scripts/test-play.mjs */
import assert from "node:assert/strict";
import { GAMES, KEYS, SURFED, progress, fmt } from "../js/play/link.js";
import { trick } from "../skate/src/simple.js";
import { existsSync, readFileSync } from "node:fs";

/* nothing saved, and nonsense saved, are both a fresh start */
for (const get of [() => null, () => "x", () => ({ cain: 3, lines: null, modes: [] })]) {
  const p = progress(get);
  assert.deepEqual([p.skate.best, p.surf.best, p.snow.best, p.bike.best, p.surf.a[0], p.surf.b[0]], [0, 0, 0, 0, 0, 0]);
  assert.equal(p.bike.a[0], 0);
}
const saves = {
  "clubcopy-skate-v1": { pb: 900, spots: { a: 1, b: 1 }, goals: { wv: 1 }, tricks: { "Drop In": 4, Kickflip: 2 }, surf: 640 },
  "cc.whiteout.v1": { best: 10, cain: { day: { best: 700 }, tour: { best: 50 }, lines: { Ridge: { m: 2 }, Hell: { m: 0 } } } },
  "cc.dustout.v1": { t: { comox: { v: 141, m: 3 }, cain: { v: 300, m: 0 } }, p: { dunsmuir: { v: 41000, m: 2 }, tofino: { v: 9000, m: 0 } } },
  "cc.washout.v1": { modes: { day: { best: 300 }, island: { best: 4000 } }, lines: { a: { m: 1 } }, found: { Nanaimo: 1 } },
};
const p = progress((k) => saves[k]);
assert.deepEqual(p.skate, { best: 900, a: [2, 32, "PLACES"], b: [1, 22, "GOALS"] });
assert.deepEqual(p.surf, { best: 640, a: [1, 17, "TRICKS"], b: [1, 3, "GOALS"] });
assert.deepEqual(p.snow.b, [3, 4, "WAYS DOWN"]);
assert.deepEqual([p.snow.best, p.snow.a[0], p.bike.best, p.bike.a[0], p.bike.b[0]], [700, 1, 4000, 1, 1]);

const { STAGES, STREETS } = await import("../js/rally/stages.js");
assert.deepEqual(p.rally, { best: 41000, a: [1, STAGES.length, "STAGES"], b: [1, STREETS.length, "STREETS"] });
assert.deepEqual([progress(() => null).rally.best, progress(() => "x").rally.a[0]], [0, 0]);

/* the totals on the shelf are the real ones */
const [{ SPOTS }, { GOALS }] = await Promise.all([import("../skate/src/places.js"), import("../skate/src/progress.js")]);
assert.deepEqual([p.skate.a[1], p.skate.b[1]], [SPOTS.length, GOALS.length]);
const { SURF } = await import("../skate/src/tricks.js");
assert.deepEqual([...SURFED].sort(), Object.values(SURF).map((t) => t.name).sort(), "surf's tricks are the ones in the trick book");
assert.deepEqual(["wv", "sa", "ht"].map((k) => GOALS.find((g) => g.id === k).name), ["Catch a wave at Tofino or Ucluelet", "Ride a wave all the way to the sand", "Hang ten"]);

/* every tape on the shelf is built the same: a cover, a name and two rows on the tag */
for (const g of GAMES) for (const k of ["a", "b"]) assert.ok(Array.isArray(p[g.id][k]) && p[g.id][k].length === 3, g.id + " has both rows");

/* the page has the same tapes as the list, in the same order, and a cover for each */
const page = readFileSync(new URL("../play.html", import.meta.url), "utf8");
for (const t of page.match(/<a class="tape".*<\/a>/g)) assert.match(t, /^<a class="tape" data-id="\w+" href="[^"]+"><img src="\/img\/play\/\w+\.webp(\?v=\d+)?" width="480" height="600" alt=""\/><b>[A-Z]+<\/b><\/a>$/);
assert.deepEqual([...page.matchAll(/class="tape" data-id="(\w+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]), GAMES.map((g) => [g.id, g.url]));
for (const g of GAMES) assert.ok(page.includes(`/img/play/${g.id}.webp`) && existsSync(new URL(`../img/play/${g.id}.webp`, import.meta.url)), g.id + " has a cover");
const data = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url)));
const places = data("washout/island/island.json").places;
assert.equal(p.bike.b[1], places.length);
assert.ok(["Nanaimo", "Mount Cain", "Cumberland"].every((n) => places.some((q) => q.n === n)), "every door is on the map");
/* and the North Shore's trail book is what is on its maps */
const { BOOK } = await import("../js/washout/shore.js"), book = new Set(data("washout/cumberland.json").trails.map((t) => t.n)), cumb = book.size;
let shore = 0;
for (const [hill, rows] of Object.entries(BOOK)) {
  const m = data("washout/shore/" + hill + ".json");
  assert.deepEqual(rows.map((r) => [r[0], r[1], r[2]]), m.trails.map((t) => [t.n, t.g, t.e]), hill);
  for (const [n, g, , len] of rows) { assert.ok(!book.has(n), n + " is in the book once"); book.add(n); shore++; assert.ok(g >= 0 && g < 4 && len > 150, n); }
  assert.ok(m.home.x > 0 && m.home.d > 0 && m.home.x < (m.near.nx - 1) * 10 && m.home.d < (m.near.ny - 1) * 10, "the lot is on the map");
}
assert.equal(p.bike.a[1], cumb + shore);
const cain = data("whiteout/cain.json");
assert.equal(p.snow.a[1], new Set([...cain.runs, cain.park, ...cain.lines].map((r) => r.n).filter((n) => n && n !== "Cat Track")).size);

/* five tapes, and no way back to the old three-part run */
assert.deepEqual(GAMES.map((g) => g.id), ["skate", "surf", "snow", "bike", "rally"]);
const link = await import("../js/play/link.js");
assert.ok(!("LEGS" in link) && !("tripAdd" in link) && !/triple/i.test(page) && page.includes('id="comp"'));
assert.equal(fmt(1234567), "1,234,567");
assert.equal(KEYS.length, 5);

/* one button */
const GROUND = 0, AIR = 1, GRIND = 2;
const inp = (o = {}) => ({ x: 0, y: 0, trick: false, trickP: false, flip: false, grab: false, grind: false, flipP: false, grabP: false, grindP: false, ...o });
const sk = (o = {}) => ({ state: AIR, flip: null, grab: null, red: false, vert: null, v: { y: 5 }, timeToLand: () => 0.8, ...o });
let m = {}, o = trick(inp(), sk(), m);
assert.deepEqual([o.flip, o.grab, o.grind], [false, false, false], "hands off does nothing");
o = trick(inp({ trick: true, trickP: true }), sk(), m);
assert.ok(o.flipP && o.grind && !o.grab, "a press in the air flips, and is ready for a rail");
o = trick(inp({ trick: true }), sk({ flip: {} }), m);
assert.ok(!o.grab, "not while the board is still turning");
o = trick(inp({ trick: true }), sk(), m);
assert.ok(o.grabP && o.grab, "still holding, with room: a grab");
o = trick(inp({ trick: true }), sk({ grab: {}, timeToLand: () => 0.1 }), m);
assert.ok(!o.grab, "lets go before the ground");
m = {}; trick(inp({ trick: true, trickP: true }), sk(), m);
o = trick(inp({ trick: true }), sk({ timeToLand: () => 0.2 }), m);
assert.ok(!o.grab, "no grab without the room for one");
m = {}; o = trick(inp({ trick: true, trickP: true }), sk({ red: true, v: { y: 8 } }), m);
assert.ok(o.flip && o.grab, "in the red with a full pop: a special");
m = {}; o = trick(inp({ trick: true, trickP: true }), sk({ red: true, v: { y: 2 } }), m);
assert.ok(o.flip && !o.grab, "in the red without the height: just a flip");
m = {}; o = trick(inp({ trick: true, trickP: true }), sk({ state: GROUND }), m);
assert.ok(o.flip && o.grind && !o.grab, "on the ground: manual, or a tow");
m = {}; o = trick(inp({ trick: true, trickP: true }), sk({ state: GRIND, red: true }), m);
assert.ok(o.flip && o.grab, "on a rail in the red: the rail special");
o = trick(inp({ flip: true, flipP: true }), sk(), {});
assert.ok(o.flip && !o.grind, "the separate keys are left alone");
console.log("play ok");
