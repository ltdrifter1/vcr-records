/* THE COMP: the weeks, the points, the board and the server behind it. node scripts/test-comp.mjs */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Comp, EVENTS, IDEAL, better, course, ends, name, nth, par, place, points, rank, raw, seed, total, until, url, week } from "../js/play/comp.js";
import { STAGES, STREETS } from "../js/rally/stages.js";
const require = createRequire(import.meta.url), S = require("../lib/comp.js"), api = require("../api/skate-room.js");

/* Monday, 08:00 UTC, on the dot */
const mon = Date.UTC(2026, 11, 28, 8);
assert.equal(new Date(mon).getUTCDay(), 1);
assert.equal(week(mon), week(mon - 1) + 1);
assert.equal(ends(week(mon)), mon + 7 * 86400e3);
for (const t of [mon - 1, mon, mon + 5e8, 0, Date.now()]) assert.equal(S.week(t), week(t), "the server and the page agree on the week");

/* six events, all of them somewhere real, and every stage and street comes round */
assert.deepEqual(EVENTS.map((e) => e.id), ["skate", "surf", "snow", "bike", "rally", "drift"]);
const wk = week(mon);
assert.equal(new Set(EVENTS.map((e) => url(e.id, wk))).size, 6);
for (const e of EVENTS) { assert.match(url(e.id, wk), /[?&]comp=1\b/); assert.ok(place(e.id, wk).length > 8 && place(e.id, wk).length < 34, place(e.id, wk)); }
assert.equal(new Set([0, 1, 2, 3, 4, 5].map((k) => course("rally", wk + k).id)).size, STAGES.length);
assert.equal(new Set([0, 1, 2, 3].map((k) => course("drift", wk + k).id)).size, STREETS.length);
assert.ok(seed(wk) !== seed(wk + 1) && Number.isInteger(seed(wk)) && seed(wk) >= 0);
const built = JSON.parse(readFileSync(new URL("../data/rally/stages.json", import.meta.url)));
for (const s of STAGES) assert.equal(IDEAL[s.id], built[s.id].t, s.id + ": the comp's par is the stage's own");

/* a good run is a thousand, more is more, and it flattens out */
for (const e of EVENTS) {
  const good = e.time ? IDEAL[course(e.id, wk).id] * 1.34 : par(e.id, wk), up = e.time ? 0.9 : 2;
  assert.equal(points(e.id, good, wk), 1000, e.id);
  assert.ok(points(e.id, good * up, wk) > 1000 && points(e.id, 0, wk) === 0 && points(e.id, -5, wk) === 0 && points(e.id, NaN, wk) === 0);
}
for (const w of [0, 1, 2, 3]) assert.equal(points("drift", 45000 * (course("drift", wk + w).k || 1), wk + w), 1000, "every street pays the same for a silver");
assert.ok(points("skate", 40000, wk) - points("skate", 20000, wk) > points("skate", 60000, wk) - points("skate", 40000, wk));
assert.ok(better("rally", 120, 130) && !better("rally", 140, 130) && better("rally", 140, 0) && !better("rally", 0, 0) && better("skate", 5, 4) && !better("skate", 4, 5));
assert.equal(total({ skate: 20000, surf: 4000 }, wk), 2000);
assert.equal(total(null, wk), 0);
const R = rank([{ k: "a", e: { skate: 20000 } }, { k: "b", e: { skate: 60000 } }, { k: "c", e: {} }, { k: "d", e: { surf: 4000 } }], wk);
assert.deepEqual(R.map((r) => [r.k, r.at, r.c]), [["b", 1, 1], ["a", 2, 1], ["d", 2, 1]]);
assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 102, 111].map(nth), ["1ST", "2ND", "3RD", "4TH", "11TH", "12TH", "13TH", "21ST", "102ND", "111TH"]);
assert.deepEqual([raw("rally", 151.23), raw("rally", 59.96), raw("drift", 40211.4), raw("skate", 0), name("lü-k9x"), until(3 * 86400e3), until(5 * 3600e3), until(60e3)], ["2:31.2", "1:00.0", "40,211", "-", "LK9", "3 DAYS", "5 HOURS", "1 MINUTES"]);

/* the server: what it takes, what it will not */
const id = (c) => c.repeat(24);
const go = async (b, now = mon + 1000) => S.comp(b, now);
assert.equal((await go({ id: "nope", n: "AAA", wk, e: { skate: 5 } }))[0], 400);
let [st, d] = await go({ id: id("a"), n: "luk", wk, e: { skate: 12000.4, surf: 9e9, rally: 20, nonsense: 4, bike: "x", drift: -3 } });
assert.equal(st, 200);
assert.deepEqual(d.all, [{ k: S.pub(id("a")), n: "LUK", e: { skate: 12000 } }], "impossible numbers are left out");
assert.equal(d.you, S.pub(id("a")));
assert.ok(!JSON.stringify(d).includes(id("a")), "nobody is shown anybody's key");
[, d] = await go({ id: id("a"), n: "LUK", wk, e: { skate: 9000, rally: 150.456 } });
[, d] = await go({ id: id("a"), n: "LUK", wk, e: { skate: 11000, rally: 160 } });
assert.deepEqual(d.all[0].e, { skate: 12000, rally: 150.46 }, "the best of each stays");
[, d] = await go({ id: id("b"), n: "ASS", wk, e: { drift: 50 } });
assert.equal(d.all.find((r) => r.k === d.you).n, "---");
[, d] = await go({ id: id("c"), n: "NEW", wk: wk - 1, e: { skate: 5e5 } });
assert.equal(d.all.length, 2, "last week's scores do not count this week");
[, d] = await go(null, ends(wk) + 5);
assert.deepEqual([d.wk, d.all.length], [wk + 1, 0], "Monday: a clean board");
/* two servers that have each heard half of it */
assert.deepEqual(S.merge({ x: { n: "OLD", e: { skate: 5, rally: 140 }, t: 1 } }, { x: { n: "NEW", e: { skate: 3, rally: 130, surf: 2 }, t: 2 }, y: { n: "Y", e: { bike: 1 }, t: 1 } }), { x: { n: "NEW", e: { skate: 5, rally: 130, surf: 2 }, t: 2 }, y: { n: "Y", e: { bike: 1 }, t: 1 } });
/* full: the ones who have been quiet longest go first */
for (let i = 0; i < S.MAX_ROWS + 5; i++) [, d] = await go({ id: i.toString(16).padStart(24, "0"), n: "P" + (i % 10), wk: wk + 3, e: { skate: 100 + i } }, ends(wk + 2) + 10 + i);
assert.equal(d.all.length, S.MAX_ROWS);
assert.ok(!d.all.some((r) => r.e.skate === 100) && d.all.some((r) => r.e.skate === 100 + S.MAX_ROWS + 4));

/* the runtime cache: kept, and lost again without anybody noticing */
const box = new Map(), ctx = Symbol.for("@vercel/request-context");
globalThis[ctx] = { get: () => ({ cache: { get: async (k) => box.get(k), set: async (k, v, o) => { assert.ok(o.ttl > 7 * 86400); box.set(k, JSON.parse(JSON.stringify(v))); } } }) };
[, d] = await go({ id: id("d"), n: "DAN", wk: wk + 5, e: { surf: 700 } }, ends(wk + 4) + 9);
assert.equal(d.store, "cache"); assert.equal(box.size, 1);
box.clear(); await go({ id: id("d"), n: "DAN", wk: wk + 5, e: { surf: 700 } }, ends(wk + 4) + 9.5); assert.equal(box.size, 1, "forgotten by the cache: the next look at the board writes it down again");
globalThis[ctx] = { get: () => ({ cache: { get: async () => { throw new Error("down"); }, set: async () => {} } }) };
const warn = console.warn; console.warn = () => {};
[st, d] = await go({ id: id("d"), n: "DAN", wk: wk + 5, e: { surf: 900 } }, ends(wk + 4) + 10); console.warn = warn;
assert.deepEqual([st, d.store, d.all[0].e.surf], [200, "memory", 900], "a cache that is down is not the end of it");
delete globalThis[ctx];

/* over the wire, through the endpoint it shares */
const call = (method, u, body) => new Promise((ok) => { const h = {}, res = { statusCode: 0, setHeader: (k, v) => { h[k] = v; }, end: (b) => ok({ s: res.statusCode, h, b: b ? JSON.parse(b) : null }) }; api({ method, url: u, body }, res); });
let r = await call("POST", "/api/skate-room?comp=1", JSON.stringify({ id: id("e"), n: "EVE", wk: week(), e: { bike: 4200 } }));
assert.deepEqual([r.s, r.b.all.find((q) => q.k === r.b.you).e.bike, r.h["Cache-Control"], r.h["Access-Control-Allow-Origin"]], [200, 4200, "no-store", "*"]);
r = await call("GET", "/api/skate-room?comp=1"); assert.ok(r.s === 200 && r.b.all.length === 1 && r.b.you === undefined);
r = await call("POST", "/api/skate-room?comp=1", "{nope"); assert.equal(r.s, 400);
r = await call("PUT", "/api/skate-room?comp=1"); assert.equal(r.s, 400);
r = await call("POST", "/api/skate-room", JSON.stringify({ room: "ABCD", id: "abcdefgh1", rec: { a: 1 } })); assert.equal(r.s, 200, "the rooms still work");

/* the browser's half, against the real server */
const mk = (now, keep = { v: null }, down) => new Comp({ box: { get: () => keep.v, set: (v) => { keep.v = JSON.parse(JSON.stringify(v)); } }, now: () => now.t, fetch: async (u, q) => { if (down && down.v) throw new Error("offline"); const [s, b] = await S.comp(q ? JSON.parse(q.body) : null, now.t); return { ok: s === 200, json: async () => JSON.parse(JSON.stringify(b)) }; } });
const now = { t: ends(wk + 9) + 1000 }, keep = { v: null }, down = { v: false }, A = mk(now, keep, down), B = mk(now);
assert.deepEqual([A.total, A.me, A.board.length, A.next("skate").id, A.next("drift").id], [0, null, 0, "surf", "skate"]);
assert.deepEqual(A.put("skate", 20000), { up: true, was: 0, now: 20000 });
assert.deepEqual(A.put("skate", 500), { up: false, was: 20000, now: 20000 });
await A.sync(); assert.deepEqual([A.state, A.rows.length, A.me.at, A.me.n], ["live", 0, 1, "YOU"], "no letters: not on the board, but you can see where you would be");
A.call("luk"); await A.sync(); B.call("bee"); B.put("skate", 90000); B.put("surf", 4000); await B.sync(); await A.sync();
assert.deepEqual(A.board.map((q) => [q.n, q.at, !!q.me]), [["BEE", 1, false], ["LUK", 2, true]]);
assert.deepEqual([A.next("skate").id, B.next("skate").id], ["surf", "snow"]);
down.v = true; await A.sync(); assert.deepEqual([A.state, A.me.n], ["off", "LUK"], "offline: still yours, still here"); down.v = false;
assert.equal(mk(now, keep).total, 1000, "a new page picks it up");
now.t += 7 * 86400e3; await A.sync(); assert.deepEqual([A.total, A.board.length], [0, 0], "and Monday wipes it");
console.log("comp ok");
