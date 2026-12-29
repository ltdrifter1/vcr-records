/* Shred or Die, headless: the map, physics, scoring, saves and the music list. Run: node scripts/test-skate.mjs (Node 22+). */

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => import(path.join(ROOT, "skate/src", f));
const [{ buildPark, spawnAt, GAPS }, { Skater, IDLE, GROUND, AIR }, { Score }, { Progress, TRICKS, GAP_NAMES, GOALS }, { DEMO }, { playTape, seeded, fromMask }, { DECKS, KITS }, { HOUSE_SCORES }, { Music, streamBase }, { siteHome }, { Rig }, { FERRY, ROADS, SPOTS, WORLD }, { Ferry }, { curve }] =
  await Promise.all(["map.js", "skater.js", "score.js", "progress.js", "demo.js", "tape.js", "wardrobe.js", "config.js", "music.js", "screens.js", "rig.js", "places.js", "ferry.js", "shapes.js"].map(src));

const park = buildPark();
const STEP = 1 / 120;
const L = 1, U = 4, J = 16, F = 32, G = 64, S = 128;

function rig(seed = 7, at = park.lot) {
  const seen = [], says = [];
  let sc = null;
  const sk = new Skater(park, (n, d) => { sc.on(n, d); if (n !== "hold" && n !== "grindMove") seen.push([n, d]); }, seeded(seed));
  sc = new Score(sk, (n, d) => says.push([n, d]));
  sk.reset(at);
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
  const r = rig(DEMO.seed, park.spawn), next = playTape(DEMO.runs);
  for (let i = next(); i; i = next()) { r.sk.step(STEP, i); r.sc.tick(STEP); }
  assert.strictEqual(r.sc.stats.bails, 0, "demo bails: physics changed, record it again");
  assert.strictEqual(r.sc.score, DEMO.score);
}

/* ---- mashing, all over the map ---- */
{
  const [x0, z0, x1, z1] = WORLD, starts = [park.lot, park.lot, park.lot, park.lot, ...SPOTS.map(spawnAt)];
  starts.forEach((at, seed) => {
    const { sk, sc } = rig(seed + 1, at), boat = new Ferry(park.gates), r = seeded(seed * 77 + 5), o = {}, lot = seed < 4;
    let m = 0, was = 0, next = 0;
    if (at.p.x < -950) boat.reset("b");
    for (let i = 0; i < 120 * 45; i++) {
      if (i >= next) { next = i + 12 + r() * 84; m = 0; for (let b = 0; b < 8; b++) if (r() < [0.22, 0.22, 0.4, 0.08, 0.4, 0.3, 0.15, 0.4][b]) m |= 1 << b; }
      fromMask(m, was, o, (v) => { was = v; });
      sk.step(STEP, o); sc.tick(STEP); boat.step(STEP, sk);
      const p = sk.p, who = `start ${seed}, step ${i}, at ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`;
      assert.ok(Number.isFinite(p.x + p.y + p.z + sk.speed + sc.score + sc.meter), who + ": not a number");
      assert.ok(p.y > -4.5 && p.y < 90 && p.x > x0 && p.z > z0 && p.x < x1 && p.z < z1, who + ": left the map");
      if (lot && i < 120 * 5) assert.ok(p.y > -1, who + ": fell through the lot");
    }
  });
}

/* ---- the map ---- */
{
  const HURT = new Set(["bail", "splash", "lost", "recover"]);
  /* Steers at each point in turn, holding the push. */
  const ride = (r, path, { near = 7, max = 90, boat = null } = {}) => {
    const o = fromMask(0, 0, {}, () => {}), from = r.seen.length;
    let i = 0, t = 0;
    for (; i < path.length && t < max; t += STEP) {
      const { p, f } = r.sk, dx = path[i][0] - p.x, dz = path[i][1] - p.z;
      if (Math.hypot(dx, dz) < near) { i++; continue; }
      const e = Math.atan2(f.z * dx - f.x * dz, f.x * dx + f.z * dz);
      o.x = Math.abs(e) < 0.03 ? 0 : Math.max(-1, Math.min(1, -e * 3)); o.y = Math.abs(e) < 0.7 ? 1 : 0;
      r.sk.step(STEP, o);
      if (boat) boat.step(STEP, r.sk);
    }
    const hurt = r.seen.slice(from).filter(([n]) => HURT.has(n)).map(([n]) => n);
    return { ok: i >= path.length && !hurt.length, t, why: `stopped at point ${i} of ${path.length}, ${r.sk.p.toArray().map((v) => v.toFixed(1))} ${hurt}` };
  };

  /* everywhere you can start is solid ground, in the open, inside the place it claims to be, and calm for a moment */
  assert.strictEqual(new Set(SPOTS.map((s) => s.id)).size, SPOTS.length);
  for (const s of SPOTS) {
    const at = spawnAt(s), h = park.col.ray(at.p.x, at.p.y + 1, at.p.z, 0, -1, 0, 3);
    assert.ok(h && Math.abs(h.y - at.p.y) < 0.1, s.id + " starts on the ground");
    assert.ok(!park.inside(at.p), s.id + " starts outside");
    assert.strictEqual(park.spotAt(at.p)?.id, s.id);
    const r = drive(rig(5, at), [[60, 0]]);
    assert.ok(!r.seen.some(([n]) => HURT.has(n) || n === "bonk"), s.id + " starts with room to roll");
  }

  /* every road, both ways, with the push held down */
  for (const q of ROADS) for (const back of [false, true]) {
    let pts = q.up ? curve(q.p, 6) : q.p.flatMap((a, k) => { const c = q.p[k + 1]; if (!c) return [a]; const n = Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 10); return Array.from({ length: n }, (_, j) => [a[0] + ((c[0] - a[0]) * j) / n, a[1] + ((c[1] - a[1]) * j) / n]); });
    if (back) pts = pts.slice().reverse();
    const [a, c] = pts, l = Math.hypot(c[0] - a[0], c[1] - a[1]), fx = (c[0] - a[0]) / l, fz = (c[1] - a[1]) / l, x = a[0] + fx * 2, z = a[1] + fz * 2;
    const h = park.col.ray(x, (q.up ? a[2] : 40) + 3, z, 0, -1, 0, 60);
    assert.ok(h, q.n + " has ground");
    const go = ride(rig(5, spawnAt({ go: [x, h.y, z, fx, fz] })), pts.slice(1));
    assert.ok(go.ok, `${q.n}${back ? ", backwards" : ""}: ${go.why}`);
  }

  /* a building stops you with its wall. The rescue for people stuck inside one must never beat it to that. */
  for (const [name, x, z, w, d] of [["stadium", -244, 39, 38, 11], ["dome", -224, 80, 11, 11], ["bastion", -1112, -192, 4, 4]]) {
    let hits = 0;
    for (let a = 0; a < 6.28; a += 0.13) {
      const px = x + Math.cos(a) * (w + 6), pz = z + Math.sin(a) * (d + 6), h = park.col.ray(px, 6, pz, 0, -1, 0, 9);
      if (!h || park.inside({ x: px, y: h.y, z: pz })) continue;
      const r = drive(rig(5, spawnAt({ go: [px, h.y, pz, -Math.cos(a), -Math.sin(a)] })), [[200, U]]);
      if (r.seen.some(([n]) => n === "bonk")) hits++;
      assert.ok(!r.seen.some(([n]) => n === "recover") || r.seen.some(([n]) => n === "splash" || n === "lost" || n === "bail"), name + ": the wall is where it looks, from " + a.toFixed(2));
    }
    assert.ok(hits > 5, name + " can be ridden into");
  }

  /* plaza to the boat in about a minute, over, up the Island, and home again */
  const boat = new Ferry(park.gates), r = rig(5, park.spawn);
  const leg = (name, path, o) => { const go = ride(r, path, { boat, ...o }); assert.ok(go.ok, name + ": " + go.why); return go.t; };
  const sail = (side) => {
    const o = fromMask(0, 0, {}, () => {}); o.x = 0.3;
    let t = 0;
    for (; boat.side !== side && t < 30; t += STEP) { r.sk.step(STEP, o); boat.step(STEP, r.sk); }
    assert.ok(boat.side === side && t < 20, "the boat gets to side " + side);
    assert.ok(boat.aboard(r.sk.p), "and you are still on it");
    return t;
  };
  let t = leg("plaza to Stanley Park", [[-150, 20], [-196, 38], [-196, -30], [-205, -44], [-300, -44], [-404, -44], [-412, -20], [-420, 20], [-440, 19], [-462, 14], [-490, -14]]);
  t += leg("Lions Gate", [[-494, -56], [-494, -100], [-494, -150], [-494, -200], [-496, -240]]);
  t += leg("to Horseshoe Bay", [[-512, -251], [-540, -254], [-576, -270], [-612, -262], [-650, -242], [-690, -234], [-756, -234]]);
  assert.ok(t < 70, "plaza to the boat takes " + t.toFixed(0) + " seconds");
  leg("aboard", [[-790, -234]]);
  sail("b");
  leg("ashore at Nanaimo", [[-1072, FERRY.b[1]], [-1096, -219], [-1150, -219], [-1164, -240], [-1164, -262]]);
  t = leg("north to Cumberland", [[-1166, -300], [-1168, -345], [-1168, -388], [-1172, -412], [-1200, -415], [-1256, -415]]);
  t += leg("up the mountain and down", [[-1262, -415], [-1294, -424], [-1326, -450], [-1334, -490], [-1316, -526], [-1302, -546], [-1290, -558], [-1280, -562], [-1252, -574], [-1222, -566], [-1192, -572], [-1160, -574], [-1140, -572]]);
  t += leg("Cape Scott", [[-1160, -608], [-1190, -634], [-1206, -650], [-1212, -660]]);
  assert.strictEqual(park.spotAt(r.sk.p)?.id, "scott");
  leg("south to Victoria", [[-1206, -650], [-1190, -634], [-1160, -608], [-1138, -572], [-1132, -545], [-1132, -515], [-1140, -480], [-1158, -440], [-1166, -392], [-1168, -345], [-1166, -300], [-1164, -262], [-1164, -180], [-1166, -110], [-1168, -50], [-1172, 2], [-1180, 56], [-1196, 112], [-1186, 168], [-1190, 226], [-1174, 280], [-1166, 318], [-1161, 350]]);
  assert.strictEqual(park.spotAt(r.sk.p)?.id, "victoria");
  r.sk.reset(spawnAt(SPOTS.find((s) => s.id === "nanaimo")));
  leg("back aboard", [[-1130, -219], [-1090, -219], [-1050, FERRY.b[1]]]);
  sail("a");
  leg("home to Horseshoe Bay", [[-756, -234], [-690, -234]]);

  /* step off a wharf and you are back on dry land with nothing banked from the fall */
  const w = place(rig(5), [-600, 0.5, -60], [1, 0, 0], 8);
  drive(w, [[400, 0]]);
  assert.ok(w.seen.some(([n]) => n === "splash"), "the sea is wet");
  assert.ok(w.sk.p.y > -0.3 && w.sc.stats.bails === 1, "and you get out of it");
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
  const r = rig(DEMO.seed, park.spawn), step = playTape(DEMO.runs);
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
  assert.ok(!all.owns("deck", "isle"), "the Island board takes the whole map");
  for (const s of SPOTS) all.d.spots[s.id] = 1;
  all.checkUnlocks();
  assert.strictEqual(all.nextGoal(), null);
  for (const k of DECKS) assert.ok(all.owns("deck", k.id), k.id + " can be unlocked");
  for (const k of KITS) assert.ok(all.owns("kit", k.id), k.id + " can be unlocked");
  assert.strictEqual(new Set(GAP_NAMES).size, GAPS.length + 1);
}

/* ---- a lift: trucks and vans on the Island, all of it worked out from the clock ---- */
{
  const T = park.traffic, all = (t) => { T.set(t); return T.cars.map((c) => [c.p.x, c.p.y, c.p.z, c.v].map((v) => +v.toFixed(4)).join()).join(";"); };
  assert.strictEqual(all(1234.5), (all(9), all(1234.5)), "the same time puts them in the same place");
  assert.ok(T.cars.some((c) => c.kind === "van") && T.cars.some((c) => c.kind === "truck"));
  for (const l of T.lines) for (let i = 0; i < l.rows.length; i++) {
    const [x, y, z, fx, , fz, v] = l.rows[i], b = l.rows[(i + 1) % l.rows.length], q = Math.hypot(fx, fz), at = `${l.n} at ${x.toFixed(0)}, ${z.toFixed(0)}`;
    assert.ok(v > 2 && v < 28 && Math.hypot(b[0] - x, b[2] - z) < 2.9 && Math.abs(b[1] - y) < 1.1, "no jumps: " + at);
    const g = park.col.ray(x, y + 1, z, 0, -1, 0, 1.4);
    assert.ok(g && Math.abs(g.y - y) < 0.35, "on the ground: " + at);
    for (const s of [-1, 1]) { const w = park.col.ray(x, y + 0.45, z, (-fz / q) * s, 0, (fx / q) * s, 1.1); assert.ok(!w || w.ny > 0.5, "clear of the scenery: " + at); }
  }
  /* Two of them never share a spot. */
  for (let t = 0; t < 120; t += 0.5) { T.set(t); for (const a of T.cars) for (const b of T.cars) if (a.i < b.i && a.rows === b.rows) assert.ok(a.p.distanceTo(b.p) > 3, "bumper to bumper"); }

  const ride = (look, setup, input, secs) => {
    const log = [], sk = new Skater(park, (n, v) => { score.on(n, v); log.push(n); }), score = new Score(sk, () => {});
    let t = 0;
    const c = T.cars.find((q) => q.kind === look);
    for (T.set(0); !(c.v > 12 && c.v < 16 && Math.abs(c.f.y) < 0.02); t += 0.1) T.set(t);
    const p = c.p.clone().addScaledVector(c.f, setup.along); p.x -= c.f.z * (setup.side || 0); p.z += c.f.x * (setup.side || 0);
    sk.reset({ p, f: c.f.clone().multiplyScalar(setup.face || 1) }); sk.speed = setup.speed || 0;
    for (let k = 0; k < secs * 120; k++) { t += STEP; T.set(t); sk.step(STEP, { ...IDLE, ...input(k * STEP, sk) }); }
    return { sk, c, log, score };
  };
  for (const look of ["truck", "van"]) {
    const on = ride(look, { along: -5, speed: 14 }, () => ({ grind: true }), 9);
    assert.ok(on.sk.tow && on.sk.speed > 12.5 && on.score.stats.skitch > 60, look + " takes you along: " + JSON.stringify([!!on.sk.tow, on.sk.speed, on.score.stats.skitch]));
    assert.ok(on.score.combo && on.score.pending < 1200, "a lift is not a career: " + on.score.pending);
  }
  const off = ride("truck", { along: -5, speed: 14 }, (t) => ({ grind: t < 4, x: t > 2 && t < 3.6 ? 1 : 0, y: 1 }), 4.4);
  assert.ok(!off.sk.tow && off.sk.speed > off.c.v && off.log.includes("towEnd"), "swing out, let go, go by: " + off.sk.speed);
  const pop = ride("truck", { along: -5, speed: 14 }, (t) => ({ grind: t < 2.2, jump: t > 1.5 && t < 2, jumpR: t >= 2 && t < 2.01, jumpP: t > 1.5 && t < 1.51 }), 2.1);
  assert.ok(pop.sk.state === 1 && !pop.sk.tow && pop.log.includes("ollie"), "jump off the back of it");
  assert.ok(ride("truck", { along: 8, face: -1, speed: 6 }, () => ({}), 1.2).log.includes("bail"), "head on hurts");
  const by = ride("van", { along: 7, side: 0.75 }, () => ({ y: -1 }), 2.5);
  assert.ok(!by.log.includes("bail") && by.log.includes("honk"), "clipped from behind: a horn and a shove");
  T.set(0);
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
