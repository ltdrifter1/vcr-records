/* Shred or Die, headless: physics, scoring, saves and the music list. Run: node scripts/test-skate.mjs (Node 22+). */

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => import(path.join(ROOT, "skate/src", f));
const [{ buildPark, GAPS }, { Skater, GROUND, AIR }, { Score }, { Progress, TRICKS, GAP_NAMES, GOALS }, { DEMO }, { playTape, seeded, fromMask }, { DECKS, KITS }, { HOUSE_SCORES }, { Music, streamBase }, { siteHome }, { Rig }] =
  await Promise.all(["park.js", "skater.js", "score.js", "progress.js", "demo.js", "tape.js", "wardrobe.js", "config.js", "music.js", "screens.js", "rig.js"].map(src));

const park = buildPark();
const STEP = 1 / 120;
const L = 1, U = 4, J = 16, F = 32, G = 64, S = 128;

function rig(seed = 7) {
  const seen = [], says = [];
  let sc = null;
  const sk = new Skater(park, (n, d) => { sc.on(n, d); if (n !== "hold" && n !== "grindMove") seen.push([n, d]); }, seeded(seed));
  sc = new Score(sk, (n, d) => says.push([n, d]));
  return { sk, sc, seen, says };
}

function drive(r, runs) {
  const o = {};
  for (const [n, m] of runs) for (let i = 0; i < n; i++) { fromMask(m, r.was || 0, o, (v) => { r.was = v; }); r.sk.step(STEP, o); r.sc.tick(STEP); }
  return r;
}

const place = (r, p, f, speed) => { r.sk.p.set(...p); r.sk.f.set(...f).normalize(); r.sk.speed = speed; return r; };

/* ---- the title-screen recording still lands every trick ---- */
{
  const r = rig(DEMO.seed), next = playTape(DEMO.runs);
  for (let i = next(); i; i = next()) { r.sk.step(STEP, i); r.sc.tick(STEP); }
  assert.strictEqual(r.sc.stats.bails, 0, "demo bails: physics changed, record it again");
  assert.strictEqual(r.sc.score, DEMO.score);
}

/* ---- two minutes of mashing, many times over ---- */
for (let seed = 1; seed <= 16; seed++) {
  const { sk, sc } = rig(seed), r = seeded(seed * 77), o = {};
  let m = 0, was = 0, next = 0;
  for (let i = 0; i < 120 * 90; i++) {
    if (i >= next) { next = i + 12 + r() * 84; m = 0; for (let b = 0; b < 8; b++) if (r() < [0.22, 0.22, 0.4, 0.08, 0.4, 0.3, 0.15, 0.4][b]) m |= 1 << b; }
    fromMask(m, was, o, (v) => { was = v; });
    sk.step(STEP, o); sc.tick(STEP);
    assert.ok(Number.isFinite(sk.p.x + sk.p.y + sk.p.z + sk.speed + sc.score + sc.meter), `seed ${seed}: not a number at step ${i}`);
    assert.ok(sk.p.y > -1 && sk.p.y < 20 && Math.abs(sk.p.x) < 40 && sk.p.z > -60 && sk.p.z < 50, `seed ${seed}: left the lot`);
  }
}

/* ---- named lines ---- */
{
  let r = drive(place(rig(3), [9.8, 1.5, -30], [0, 0, 1], 11), [[51, U], [30, U | J], [200, 0]]);
  assert.ok(r.sc.stats.gaps["Bin Day"]);
  r = drive(place(rig(3), [-23.4, 2.6, -4.4], [0, 0, -1], 8), [[10, 0], [30, J], [14, 0], [330, S]]);
  assert.ok(r.sc.stats.gaps["Roof to Pipeline"]);
  assert.ok(r.sc.stats.pipe >= 10, "pipeline goal reachable");
  r = drive(place(rig(3), [-9, 0, 20], [0.45, 0, 1], 12), [[80, U], [45, U | J], [200, 0]]);
  assert.ok(r.sc.stats.gaps["Channel Gap"]);
  r = drive(place(rig(3), [0, 0, -18], [0, 0, 1], 9), [[40, J], [8, 0], [3, F], [170, 0]]);
  assert.deepStrictEqual(Object.keys(r.sc.stats.names), ["Kickflip"]);
  assert.strictEqual(r.sk.state, GROUND);
}

/* ---- the rider: every pose holds together, whatever the tape and a slow frame throw at it ---- */
{
  const body = new Rig(null, null), bits = Object.values(body.parts);
  const sound = (why) => { for (const m of [...bits, body.board, body.root, body.bodyRoot]) assert.ok(m.matrix.elements.every((v) => Number.isFinite(v) && Math.abs(v) < 500), why); };
  for (const k of KITS) { body.fit(k); assert.strictEqual(["beanie", "cap", "bucket"].filter((h) => body.parts[h].visible).length, 1, k.id + " wears one hat"); }
  const r = rig(DEMO.seed), step = playTape(DEMO.runs);
  for (let i = 0, o; (o = step()); i++) {
    const n = r.seen.length;
    r.sk.step(STEP, o); r.sc.tick(STEP);
    for (const [e, d] of r.seen.slice(n)) if (e === "land") body.onLand(d.impact);
    if (i % 2) body.update(STEP * 2, r.sk, r.sk.p, park);
    if (i % 700 === 0) { body.update(0.1, r.sk, r.sk.p, park); sound("demo, step " + i); }
  }
  sound("demo");
  r.sk.bail("flip"); body.onBail(r.sk); body.onBank(true);
  for (let i = 0; i < 200; i++) { r.sk.step(STEP, fromMask(0, 0, {}, () => {})); body.update(STEP, r.sk, r.sk.p, park); }
  sound("after a slam");
}

/* ---- no press is wasted ---- */
{
  const flat = (seed = 3) => place(rig(seed), [0, 0, -18], [0, 0, 1], 9);
  const tricks = (r) => r.seen.filter(([n]) => n === "trick").map(([, d]) => d.name);
  let r = drive(flat(), [[36, J], [4, J | F], [170, 0]]);
  assert.deepStrictEqual(tricks(r), ["Kickflip"], "a flip pressed just before take-off waits for the air, and is not a manual");
  r = drive(flat(), [[40, J], [6, 0], [3, 8 | F], [10, 0], [3, G], [30, G], [130, 0]]);
  assert.deepStrictEqual(tricks(r), ["Pop Shove-It", "Indy"], "a grab pressed mid-flip follows it");
  r = drive(flat(), [[40, J], [6, 0], [25, G], [3, G | F], [150, 0]]);
  assert.deepStrictEqual(tricks(r), ["Indy", "Kickflip"], "a flip lets go of the grab");
  assert.strictEqual(r.sc.stats.bails, 0);
  /* a jump let go just before touchdown still happens */
  r = drive(flat(), [[40, J], [1, 0]]);
  while (r.sk.state === AIR && !(r.sk.v.y < 0 && r.sk.timeToLand() < 0.12)) drive(r, [[1, 0]]);
  const n = r.seen.filter(([k]) => k === "ollie").length;
  drive(r, [[4, J], [40, 0]]);
  assert.strictEqual(r.seen.filter(([k]) => k === "ollie").length, n + 1);
}

/* ---- quick hops link, waiting banks, flat ground runs out ---- */
{
  const land = (r, m = 0) => { for (let i = 0; i < 200 && r.sk.state === AIR; i++) drive(r, [[1, m]]); };
  const flipJump = (r) => drive(r, [[4, 0], [3, F], [20, 0]]);
  const hop = (wait) => {
    const r = drive(place(rig(3), [0, 0, -18], [0, 0, 1], 9), [[40, J]]);
    flipJump(r); land(r, J); drive(r, [[wait, J]]); flipJump(r);
    return r;
  };
  let r = hop(12);
  assert.ok(r.seen.some(([n]) => n === "hop") && r.sc.score === 0 && r.sc.combo.mult === 2, "jumping as you land carries the combo");
  r = hop(39);
  assert.ok(!r.seen.some(([n]) => n === "hop") && r.sc.score > 0 && r.sc.combo.mult === 1, "too slow: it banks and a new one starts");
  const { sk } = r;
  sk.linkT = 0.3; sk.groundT = 0.1; sk.hops = 0;
  assert.ok(sk.canHop);
  sk.hops = 9;
  assert.ok(!sk.canHop, "each hop in a row is tighter");
  const lean = (k) => { sk.manuals = k; sk.startManual({ y: 0 }); return Math.abs(sk.manual.bal); };
  assert.ok(lean(0) < 0.1 && lean(6) > 0.4 && lean(13) >= 1, "each manual in a row is harder");
}

/* ---- scoring ---- */
{
  const { sk, sc, says } = rig();
  sc.on("trick", { name: "Kickflip", pts: 100, kind: "flip" });
  sc.on("trick", { name: "50-50", pts: 100, kind: "grind", rate: 100 });
  sc.on("hold", 0.5);
  assert.strictEqual(sc.pending, 500, "base 250 times 2");
  sc.on("bank");
  assert.strictEqual(sc.score, 500);
  sc.on("trick", { name: "Kickflip", pts: 100, kind: "flip" });
  sc.on("bank");
  assert.strictEqual(sc.score, 575, "repeats are worth less");
  sk.state = AIR;
  sc.on("air");
  sc.on("trick", { name: "Indy", pts: 100, kind: "grab" });
  sc.on("spin", { deg: 360 });
  assert.strictEqual(sc.combo.items[0].label, "360 Indy");
  assert.strictEqual(sc.pending, 280);
  sc.fill(1);
  assert.ok(sc.red && sk.red);
  sc.on("bail", "angle");
  assert.strictEqual(sc.score, 575);
  assert.ok(!sc.combo && !sc.red && !sk.red && sc.meter === 0);
  const lost = says.find(([n]) => n === "lost")[1];
  assert.strictEqual(lost.lost, 280);
  assert.strictEqual(lost.why, "angle");
}

/* ---- saves ---- */
{
  const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
  const stats = (o = {}) => ({ bestCombo: 900, bestCount: 3, bestName: "x", longestGrind: 4, tricks: 5, ...o });
  const store = mem();
  let p = new Progress(store);
  assert.ok(p.owns("deck", "team") && p.owns("kit", "day") && !p.owns("deck", "wax"));
  assert.strictEqual(p.nextRival(0).name, HOUSE_SCORES[0][0]);
  assert.ok(p.finish(12000, stats(), 1).pb);
  assert.ok(!p.finish(300, stats(), 2).pb);
  const third = p.finish(400, stats(), 3);
  assert.ok(third.unlocks.some((u) => u.item.id === "white"), "three runs earns White Label");
  p = new Progress(store);
  assert.strictEqual(p.d.pb, 12000);
  assert.deepStrictEqual(p.d.scores.map((s) => s.score), [12000, 400, 300]);
  assert.ok(p.owns("deck", "spy") && p.owns("deck", "white"));
  assert.strictEqual(p.nextRival(11000).name, "YOUR BEST");
  const aims = new Set();
  for (const n of [0, 1, 2, 3]) { p.d.runs = n; aims.add(p.nextGoal().id); }
  assert.ok(aims.size === 3, "the goal for a run turns over");
  const table = p.table();
  assert.ok(table.every((e, i) => !i || table[i - 1].score >= e.score));
  for (const bad of ["{", "null", "[]", '{"v":9}', '{"v":1,"deck":"nope"}']) {
    const s = mem(); s.setItem("clubcopy-skate-v1", bad);
    assert.strictEqual(new Progress(s).d.deck, "team", "survives a bad save: " + bad);
  }
  assert.strictEqual(new Progress(null).d.runs, 0, "works with storage blocked");
  const all = new Progress(mem());
  for (const g of GOALS) all.d.goals[g.id] = 1;
  for (const t of TRICKS) all.learn(t.name);
  Object.assign(all.d, { pb: 1e6, bestCombo: 1e6, runs: 99 });
  all.checkUnlocks();
  assert.strictEqual(all.nextGoal(), null);
  for (const k of DECKS) assert.ok(all.owns("deck", k.id), k.id + " can be unlocked");
  for (const k of KITS) assert.ok(all.owns("kit", k.id), k.id + " can be unlocked");
  assert.strictEqual(new Set(GAP_NAMES).size, GAPS.length + 1);
}

/* ---- the soundtrack is the shop's catalogue, and nothing else ---- */
{
  globalThis.Audio = class { constructor() { this.volume = 1; } addEventListener() {} load() {} play() { return Promise.resolve(); } pause() {} };
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "data/catalog.json"), "utf8"));
  for (const h of ["clubcopy.shop", "www.clubcopy.shop", "abc.vcr-records.pages.dev"]) assert.strictEqual(streamBase(h), "https://www.clubcopy.ca", h + " has no /api of its own");
  for (const h of ["www.clubcopy.ca", "clubcopy.ca", "localhost", "notclubcopy.shop", ""]) assert.strictEqual(streamBase(h), "", h);
  /* the way out is always the site itself, on the same host when we are already there */
  for (const h of ["www.clubcopy.ca", "clubcopy.ca"]) assert.strictEqual(siteHome(h, "https://" + h), "https://" + h + "/");
  for (const h of ["clubcopy.shop", "abc.pages.dev", "localhost", "notclubcopy.ca", ""]) assert.strictEqual(siteHome(h, "https://" + h), "https://www.clubcopy.ca/", h);
  for (const f of ["skate/index.html", "skate/src/screens.js"]) assert.ok(!/clubcopy\.shop/i.test(fs.readFileSync(new URL("../" + f, import.meta.url), "utf8")), f + " sends people to clubcopy.ca");
  const m = new Music({});
  m.load(catalog);
  const every = catalog.releases.flatMap((r) => r.tracks.map((t) => [r, t]));
  assert.strictEqual(m.tracks.length, every.filter(([, t]) => t.bandcampTrackId || t.preview).length);
  for (const t of m.tracks) {
    for (const u of t.urls) {
      if (u.startsWith("/previews/")) { assert.ok(fs.existsSync(path.join(ROOT, u)), "missing " + u); continue; }
      const q = new URL(u, "https://x").searchParams, r = catalog.releases.find((x) => x.id === q.get("r"));
      assert.ok(r && r.tracks.some((x) => x.id === q.get("t") && x.bandcampTrackId), "stream for " + t.id);
    }
    assert.ok(fs.existsSync(path.join(ROOT, t.cover)), "missing " + t.cover);
    assert.ok(fs.existsSync(path.join(ROOT, t.page + ".html")), "missing " + t.page);
  }
  for (const d of DECKS) if (d.release) { assert.ok(catalog.releases.some((r) => r.id === d.release), d.release); assert.ok(fs.existsSync(path.join(ROOT, d.release + "-cover-480.webp"))); }
}

/* ---- every file the page asks for is there ---- */
{
  const files = ["skate/index.html", "skate/skate.css", ...fs.readdirSync(path.join(ROOT, "skate/src")).map((f) => "skate/src/" + f)];
  for (const f of files) for (const [, u] of fs.readFileSync(path.join(ROOT, f), "utf8").matchAll(/["'(](?:https:\/\/www\.clubcopy\.ca)?(\/(?:skate|data)\/[\w./-]+\.\w+)["')]/g))
    assert.ok(fs.existsSync(path.join(ROOT, u)), f + " wants " + u);
}

console.log("skate ok");
