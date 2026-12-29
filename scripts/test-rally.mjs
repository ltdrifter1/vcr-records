/* DUSTOUT without a screen: the car, the notes, the stages and what a drift is worth. node scripts/test-rally.mjs */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Car, SURF } from "../js/rally/car.js";
import { crests, ideal, lift, line, notes, say, speeds } from "../js/rally/notes.js";
import { STAGES, STREETS, TIMES, points, LEN, medalP, medalT } from "../js/rally/stages.js";
import { chains, meta, tile } from "./rally/roads.mjs";
import { KIND, resample } from "../js/washout/land.js";

const H = 1 / 120, flat = (s, wet = 1) => ({ wet, ground: (x, d, w) => { w.h = 0; w.s = SURF[s]; } });
const drive = (su, sf, v, secs, hands, wet) => { const c = new Car(su), e = flat(sf, wet); c.put(0, 0, 0, 0, v); for (let i = 0; i < secs * 120; i++) { c.step({ steer: 0, gas: 0, brake: 0, hand: 0, ...(typeof hands === "function" ? hands(c, i * H) : hands) }, H, e); assert.ok(Number.isFinite(c.x + c.d + c.y + c.ph + c.p + c.q), "never falls apart"); } return c; };
const kmh = (c) => c.v * 3.6;

/* --- the car --- */
let c = drive("rally", "gravel", 0, 5, { gas: 1 });
assert.ok(kmh(c) > 95 && kmh(c) < 130, "a hundred in about four seconds: " + kmh(c));
assert.ok(kmh(drive("rally", "gravel", 0, 40, { gas: 1 })) < 200, "and it runs out of gears");
c = drive("rally", "gravel", 27.8, 6, (q) => ({ brake: q.vf > 0.5 ? 1 : 0, hand: q.vf > 0.5 ? 0 : 1 }));
assert.ok(c.v < 0.6 && c.d > 30 && c.d < 60, "stops from a hundred in " + c.d.toFixed(0) + " m");
c = drive("rally", "gravel", 0, 2, { brake: 1 }); assert.ok(c.vf < -2, "the brake is also reverse");
c = drive("rally", "gravel", 0, 3, {}); assert.ok(Math.hypot(c.x, c.d) < 0.05, "left alone it stays put");
c = drive("rally", "gravel", 20, 1.2, { steer: 1, gas: 1 }); assert.ok(c.ph > 0.4 && c.x > 1, "right is right");
const l = drive("rally", "gravel", 20, 1.2, { steer: -1, gas: 1 }); assert.ok(Math.abs(l.ph + c.ph) < 1e-6 && Math.abs(l.x + c.x) < 1e-6, "and left is the same thing the other way");
assert.ok(drive("rally", "gravel", 20, 1.5, { steer: 1, gas: 1 }, 0.85).x < drive("rally", "gravel", 20, 1.5, { steer: 1, gas: 1 }).x * 0.93, "in the rain the nose turns and the car runs wide");
assert.ok(drive("rally", "gravel", 20, 0.9, (q, t) => ({ steer: 1, gas: 1, hand: t < 0.5 ? 1 : 0 })).ph > drive("rally", "gravel", 20, 0.9, { steer: 1, gas: 1 }).ph * 1.25, "the handbrake gets it round");
/* held sideways it stays sideways, and let go of it comes back */
let worst = 0; c = drive("drift", "tar", 17, 6, (q, t) => { if (t > 2) worst = Math.max(worst, Math.abs(q.beta)); return t < 0.4 ? { steer: 1, gas: 1, hand: 1 } : { steer: 1, gas: 1 }; });
assert.ok(Math.abs(c.beta) > 0.5 && worst < 1.25, "a drift hangs at " + Math.round(Math.abs(c.beta) * 57) + " degrees and does not spin");
c = drive("drift", "tar", 17, 6, (q, t) => (t < 0.4 ? { steer: 1, gas: 1, hand: 1 } : t < 2.5 ? { steer: 1, gas: 1 } : { gas: 0.4 })); assert.ok(Math.abs(c.beta) < 0.12, "hands off: straight again");

/* --- the crests are ramps, not walls --- */
for (let u = -20; u < 16; u += 0.5) assert.ok(Math.abs(lift(u + 0.5, 1) - lift(u, 1)) < (u < 0 ? 0.06 : 0.16), "no step at " + u);
assert.ok(lift(0, 1) === 1 && lift(-19, 1) === 0 && lift(14, 1) === 0);
{ const j = new Car("rally"), e = { wet: 1, ground: (x, d, w) => { w.h = lift(d - 60, 1); w.s = SURF.gravel; } }; j.put(0, 0, 0, 0, 27); let up = 0; for (let i = 0; i < 600; i++) { j.step({ steer: 0, gas: 1, brake: 0, hand: 0 }, H, e); if (!j.down) up += H; } assert.ok(up > 0.25 && up < 1.4 && Math.abs(j.x) < 0.5 && Math.abs(j.p) < 0.2, "a crest at 100 km/h is " + up.toFixed(2) + " s of air and a straight landing"); }

/* --- reading the road --- */
const arc = (R, turn, dir) => { const P = []; let x = 0, d = 0, th = 0; for (let i = 0; i < 12; i++) { P.push(x, d); d += 10; } const n = Math.round((R * turn) / 10); for (let i = 0; i < n; i++) { P.push(x, d); th += (dir * 10) / R; x += Math.sin(th) * 10; d += Math.cos(th) * 10; } for (let i = 0; i < 14; i++) { P.push(x, d); x += Math.sin(th) * 10; d += Math.cos(th) * 10; } return line(P, () => 0); };
const grade = (R, turn = 1.4, dir = 1) => notes(arc(R, turn, dir)).filter((n) => n.g);
assert.equal(grade(4000, 0.05).length, 0, "a straight is not a corner");
const G = [16, 30, 48, 75, 120, 200].map((R) => { const n = grade(R, R < 20 ? 2.6 : 1.2); assert.equal(n.length, 1, "one corner of " + R + " m"); assert.equal(n[0].dir, 1); return n[0].g; });
assert.ok(G.every((g, i) => !i || g >= G[i - 1]) && G[0] <= 2 && G[5] >= 5, "wider is a bigger number: " + G);
assert.equal(grade(200, 0.2).length, 0, "a kink you can straight-line is left alone"); assert.equal(grade(110, 0.5)[0].g, 5, "half a radian at 110 m is called");
assert.equal(grade(30, 1.2, -1)[0].dir, -1);
assert.ok(grade(16, 3)[0].hair); assert.match(say(grade(16, 3)[0]), /hairpin/i); assert.match(say(grade(30, 1.2, -1)[0]), /left/i); assert.match(say({ jump: 1, h: 1 }), /jump/i);

/* --- the stages are pieces of the real roads, and every one of them can be driven --- */
const D = JSON.parse(readFileSync(new URL("../data/rally/stages.json", import.meta.url)));
const by = new Map(); for (const k of meta.tiles) { const t = tile(Math.floor(k / 64), k % 64); if (t) for (const w of t.ways) if (w.n) (by.get(w.n) || by.set(w.n, []).get(w.n)).push(w); }
const away = (P, x, d) => { let b = 1e9; for (const p of P) for (let i = 0; i < p.length - 2; i += 2) { const ax = p[i], ad = p[i + 1], ex = p[i + 2] - ax, ed = p[i + 3] - ad, u = Math.max(0, Math.min(1, ((x - ax) * ex + (d - ad) * ed) / (ex * ex + ed * ed || 1))); b = Math.min(b, Math.hypot(ax + ex * u - x, ad + ed * u - d)); } return b; };
assert.equal(new Set(STAGES.map((s) => s.id)).size, 6);
assert.deepEqual(Object.keys(D).sort(), [...STAGES, ...STREETS].map((s) => s.id).filter((s) => s !== "dunsmuir").sort());
for (const S of STAGES) {
  const q = D[S.id], roads = by.get(S.road).filter((w) => w.k === 3).map((w) => resample(w.P.flat(), KIND.main.st)); let far = 0; for (let i = 0; i < q.p.length; i += 2) far = Math.max(far, away(roads, q.p[i], q.p[i + 1]));
  assert.ok(far < 1.5, S.id + " is on " + S.road + " all the way: " + far.toFixed(2) + " m off it at most"); assert.ok(Math.abs(q.len - LEN) < 20);
  const L = line(q.p, () => 0), J = crests(L), N = notes(L, J); assert.ok(N.filter((n) => n.g).length >= 15 && J.length >= 2, S.id + " has corners and jumps"); assert.ok(N.every((n, i) => n.i === i && (!i || n.s >= N[i - 1].s)), "called in order"); assert.ok(N.every((n) => say(n).length > 3));
  for (const j of J) for (let i = j.s / 4 - 4; i < j.s / 4 + 18; i++) assert.ok(Math.abs(L.K[i]) < 0.012, S.id + ": somewhere straight to land");
  assert.ok(ideal(L, S) > 100 && ideal(L, S) < 150); assert.ok(speeds(L).every((v) => v > 0 && v < 50));
}
for (const S of STREETS) if (D[S.id]) { const q = D[S.id], roads = by.get(S.road).map((w) => resample(w.P.flat(), KIND[w.k === 3 ? "main" : w.k < 2 ? "highway" : "street"].st)); let far = 0; for (let i = 0; i < q.p.length; i += 2) far = Math.max(far, away(roads, q.p[i], q.p[i + 1])); assert.ok(far < 1.5, S.id + " is on " + S.road + ": " + far.toFixed(1)); assert.ok(q.len > 350 && Math.hypot(q.p[0] - S.at[0], q.p[1] - S.at[1]) < 1500); }
assert.ok(chains([{ P: [[0, 0], [10, 0]] }, { P: [[20, 0], [10, 1]] }]).length === 1, "two halves of a road are one road");
assert.deepEqual([medalT(100, 100), medalT(100 * TIMES[2], 100), medalT(100 * TIMES[1], 100), medalT(100 * TIMES[0], 100), medalT(300, 100)], [3, 3, 2, 1, 0]);
for (const S of STREETS) assert.deepEqual([0, ...points(S)].map((p) => medalP(p, S)), [0, 1, 2, 3]);
assert.deepEqual(STREETS.map((S) => points(S)[2]), [100000, 50000, 20000, 100000]);

/* --- what sideways is worth --- */
globalThis.document = globalThis.document || { getElementById: () => null };
const { Drift, LINK } = await import("../js/rally/drift.js");
const game = () => { const g = { state: "run", gap: 9, car: { beta: 0, v: 18, vf: 14, r: 0.6, down: 4, off: 0 }, sfx: { blip() {}, bank() {} }, ui: { log: [], toast(...a) { this.log.push(a[0]); }, pop(...a) { this.log.push(a[0]); } } }; g.d = new Drift(g); g.go = (s, o) => { Object.assign(g.car, o); for (let i = 0; i < Math.round(s / H); i++) g.d.step(H); }; return g; };
let g = game(); g.go(3, { beta: 0.05 }); assert.equal(g.d.pot, 0, "straight is worth nothing");
g.go(2, { beta: 0.6 }); const two = g.d.pot; assert.ok(two > 500 && g.d.score === 0, "still in the pot"); g.go(LINK + 0.1, { beta: 0 }); assert.ok(g.d.score >= two && g.d.pot === 0, "straighten up and it is yours");
g = game(); g.go(2, { beta: 0.3 }); const small = g.d.pot; g = game(); g.go(2, { beta: 0.75 }); assert.ok(g.d.pot > small * 2, "more angle, more points"); const slow = game(); slow.go(2, { beta: 0.75, v: 9 }); assert.ok(slow.d.pot < g.d.pot * 0.6, "more speed, more points");
g = game(); g.go(5, { beta: 0.7 }); assert.ok(g.d.mult >= 3); g.d.hit(2); assert.ok(g.d.pot > 0, "a brush is fine"); g.d.hit(9); assert.deepEqual([g.d.pot, g.d.score, g.d.mult], [0, 0, 1], "a wall is not");
g = game(); for (let i = 0; i < 6; i++) { g.go(1.2, { beta: i % 2 ? 0.6 : -0.6 }); g.go(0.3, { beta: 0 }); } assert.ok(g.ui.log.filter((t) => /^SWITCH/.test(t)).length >= 4 && g.d.mult >= 3, "side to side keeps it alive");
g = game(); g.go(4, { beta: 0.7, off: 1 }); assert.equal(g.d.pot, 0, "not on somebody's lawn"); g = game(); g.go(60, { beta: 0.8, v: 25 }); assert.equal(g.d.mult, 8, "the most it multiplies by");
console.log("rally ok");
