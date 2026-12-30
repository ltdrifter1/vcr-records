/* What ties the five games together, headless: what you ride where, the seventeen breaks, dares, today's tape, secret spots, and keeping
   up on a slow phone. No network. Run: node scripts/test-extras.mjs (Node 22+). */
import assert from "node:assert";
import path from "node:path";
import { fileURLToPath } from "node:url";

const store = new Map(); globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), src = (f) => import(path.join(ROOT, "skate/src", f)), play = (f) => import(path.join(ROOT, "js/play", f));
const [S, { SurfReport }, { buildPark, spawnAt }, P, { Skater, IDLE }, { EASY, TUNE }, { Dares }] = await Promise.all(["swell.js", "surf.js", "map.js", "places.js", "skater.js", "config.js", "dares.js"].map(src));
const X = await play("secrets.js"), D = await play("daily.js"), PACE = await play("pace.js");
const park = buildPark(), at = (p) => { const s = new Skater(park, () => {}, () => 0.5); s.reset(p); return s; }, go = (s, n, inp) => { for (let i = 0; i < n; i++) s.step(1 / 120, { ...IDLE, ...inp }); return s; };

/* ---- what you ride is decided by the ground ---- */
{
  const on = (id) => go(at(spawnAt(P.SPOTS.find((s) => s.id === id))), 300, { y: 1 }).ride;
  assert.strictEqual(on("tofino"), "foot"); assert.strictEqual(on("ukee"), "foot"); assert.strictEqual(on("plaza"), "deck");
  const s = go(at(spawnAt(P.SPOTS.find((q) => q.id === "tofino"))), 240, { y: 1 });
  assert.strictEqual(s.ride, "foot"); assert.ok(s.speed < 9, "no rolling on sand, " + s.speed);
}

/* ---- every beach: on the sand on foot, facing the sea, in nobody else's way ---- */
{
  const want = ["cox", "northchest", "southchest", "mackenzie", "incinerator", "wick", "raft", "josef", "grant", "renfrew", "sombrio", "jordan", "stories", "kitty", "goose"];
  for (const id of want) assert.ok(S.SHORES.some((b) => b.id === id && !b.secret), "missing " + id);
  assert.strictEqual(park.breaks.filter((b) => !S.SHORES.find((q) => q.id === b.id && q.secret)).length, 17);
  assert.strictEqual(P.SPOTS.length, 32); // the new ones do not change what "32 places" means
  for (const s of P.HIDDEN) {
    const k = go(at(spawnAt(s)), 120, {});
    assert.strictEqual(k.ride, s.beach ? "foot" : "deck", s.id + " rides " + k.ride); assert.ok(k.p.y > -0.5, s.id + " fell through"); assert.strictEqual(park.spotAt(k.p)?.id, s.id);
    assert.ok(Math.abs(k.p.z) < 4000, s.id + " is past what friends can sync");
  }
}

/* ---- the east side is flat until it blows southeast ---- */
{
  const calm = S.reading(null), gale = { ...calm, wind: { strait: { ms: 17, dir: 130 } } }, wrong = { ...calm, wind: { strait: { ms: 17, dir: 310 } } };
  for (const b of park.breaks) {
    const c = S.atBeach(calm, b).H, g = S.atBeach(gale, b).H;
    if (b.coast === "east") { assert.ok(c < 0.4, `${b.id} is ${c} on a calm day`); assert.ok(g > 1.2 && g < 3.5, `${b.id} is ${g} in a gale`); assert.ok(S.atBeach(wrong, b).H < 0.5, b.id + " needs a southeaster"); }
    else assert.ok(c > 0.6, `${b.id} is ${c}`);
    const f = S.atBeach(S.firing(b), b).H; assert.ok(f > 1 && f < 3.6, `${b.id} firing is ${f}`);
  }
  const s = new SurfReport(park, () => {}); { s.fire(true); assert.ok(s.firing); s.fire(false); assert.ok(!s.firing); }
}

/* ---- easier for people, strict for the tape ---- */
assert.strictEqual(at(park.spawn).K, TUNE);
for (const k of ["landClean", "landSketchy", "grindReach", "grindReachGround", "grindUp", "linkWindow", "hopWindow"]) assert.ok(EASY[k] > TUNE[k], k);
assert.ok(EASY.bailTime < TUNE.bailTime && EASY.landSketchy < Math.PI / 2);

/* ---- dares ---- */
{
  const said = [], d = new Dares((w, v) => said.push([w, v]), () => 0), combo = (items, total = 500) => ({ total, combo: { mult: items.length, items } });
  d.step(1, "deck", false); assert.ok(!d.cur); d.step(6, "deck", false); assert.strictEqual(d.cur.text, "LAND ANY FLIP");
  assert.strictEqual(d.bank(combo([{ kind: "grab", name: "Indy", label: "Indy" }])), 0);
  assert.strictEqual(d.bank(combo([{ kind: "flip", name: "Kickflip", label: "Kickflip" }])), 300); assert.strictEqual(d.row, 1);
  d.step(2, "deck", false); assert.notStrictEqual(d.cur.text, "LAND ANY FLIP"); // never the same twice running
  d.step(30, "deck", true); assert.ok(d.cur, "time is not called on a combo that is going"); d.step(0.1, "deck", false); assert.ok(!d.cur); assert.strictEqual(d.row, 0); assert.strictEqual(said.at(-1)[0], "missed");
  d.step(0.1, "sea", false); d.step(6, "sea", false); assert.strictEqual(d.cur.of, 60); d.step(0.1, null, false); assert.ok(!d.cur, "nothing to do on foot");
  d.reset(); d.wait = 0; d.step(0.1, "deck", false); d.cur = { text: "x", test: (c) => c.spin >= 350, pts: 300, t: 9, of: 9 }; assert.ok(d.bank(combo([{ kind: "flip", name: "Kickflip", label: "360 Kickflip" }])) > 0);
}

/* ---- today's tape ---- */
{
  const day = 864e5, t0 = Date.UTC(2026, 11, 30, 12); store.clear();
  for (let i = 0; i < 400; i++) { const j = D.jobs(20000 + i); assert.strictEqual(j.length, 5); assert.ok(j.every((q) => q.t && q.v > 0)); }
  assert.deepStrictEqual(D.jobs(20500), D.jobs(20500)); assert.strictEqual(D.today(Date.UTC(2026, 0, 2, 6, 59)) + 1, D.today(Date.UTC(2026, 0, 2, 7, 1))); // midnight in BC
  const all = (now) => { for (const j of D.jobs(D.today(now))) { assert.strictEqual(D.report(j.g, { [j.k]: j.v - 1 }, now), null); assert.ok(D.report(j.g, { [j.k]: j.v }, now)); assert.strictEqual(D.report(j.g, { [j.k]: j.v }, now), null, "once a day"); } return D.daily(now); };
  let s = all(t0); assert.deepStrictEqual([s.n, s.row, s.full], [5, 1, 1]);
  s = D.daily(t0 + day); assert.deepStrictEqual([s.n, s.row], [0, 1]); s = all(t0 + day); assert.deepStrictEqual([s.row, s.full], [2, 2]);
  assert.strictEqual(D.daily(t0 + 3 * day).row, 0); assert.strictEqual(all(t0 + 3 * day).row, 1); // a missed day starts again
  store.set("cc.daily.v1", "{nonsense"); assert.strictEqual(D.daily(t0).n, 0);
}

/* ---- secrets ---- */
{
  store.clear(); assert.strictEqual(X.SECRETS.length, 10); assert.strictEqual(new Set(X.SECRETS.map((s) => s.id)).size, 10); assert.strictEqual(X.total(), 0);
  assert.deepStrictEqual([...new Set(X.SECRETS.map((s) => s.g))].sort(), ["bike", "rally", "skate", "snow", "surf"]);
  for (const s of X.SECRETS) { assert.ok(X.clue() && X.clue().clue); assert.ok(X.find(s.id), "first time"); assert.ok(!X.find(s.id), "only once"); } assert.strictEqual(X.total(), 10); assert.ok(!X.clue());
  for (const s of X.SECRETS.filter((q) => q.g === "skate")) assert.ok(park.doors.some((d) => d.id === s.id), "no way in to " + s.id);
}

/* ---- keeping up ---- */
{
  globalThis.devicePixelRatio = 3; const run = (dt, secs) => { let n = 0; for (let t = 0; t < secs; t += dt) if (PACE.pace(dt)) n++; return n; };
  assert.strictEqual(PACE.dpr(), 2); assert.strictEqual(run(1 / 60, 20), 0); assert.strictEqual(PACE.dpr(), 2);
  assert.strictEqual(run(1 / 30, 5), 1); assert.strictEqual(PACE.dpr(), 1.5); run(1 / 30, 30); assert.strictEqual(PACE.dpr(), 1); assert.strictEqual(run(1 / 20, 20), 0); assert.ok(!PACE.pace(5));
}
console.log("extras: ok");
