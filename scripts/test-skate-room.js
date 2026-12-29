#!/usr/bin/env node
/** Shred or Die rooms: who is in, who has left, what happens when a copy goes missing. No network. */
for (const k of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) delete process.env[k];

const assert = require("assert");
const path = require.resolve("../api/skate-room");
const load = () => { delete require.cache[path]; return require(path); };
const real = Date.now;
let clock = 1e12;
Date.now = () => clock;

const call = (fn, body, method = "POST") => new Promise((done) => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(s) { done({ status: this.statusCode, body: s ? JSON.parse(s) : null, headers: this.headers }); } };
  fn({ method, body: typeof body === "string" ? body : JSON.stringify(body) }, res);
});

(async () => {
  const A = "aaaaaaaa1", B = "bbbbbbbb2", room = "BCDFG";
  let api = load();

  assert.strictEqual((await call(api, "", "OPTIONS")).status, 204);
  assert.strictEqual((await call(api, {}, "GET")).status, 405);
  for (const bad of ["nope", "[]", { room: "x", id: A }, { room, id: "../../etc" }, { room, id: A, rec: [] }, { room, id: A, rec: "hi" }, { room, id: A, rec: { x: "y".repeat(16001) } }]) assert.strictEqual((await call(api, bad)).status, 400, JSON.stringify(bad).slice(0, 60));

  /* Two riders meet, and rooms do not leak into each other. */
  let r = await call(api, { room, id: A, rec: { n: "ANA" } });
  assert.deepStrictEqual([r.status, r.body.all, r.body.now, r.body.store], [200, {}, clock, "memory"]);
  assert.strictEqual(r.headers["Access-Control-Allow-Origin"], "*");
  r = await call(api, { room, id: B, rec: { n: "BO" } });
  assert.deepStrictEqual(r.body.all, { [A]: { n: "ANA" } });
  assert.deepStrictEqual((await call(api, { room, id: A })).body.all, { [B]: { n: "BO" } });
  assert.deepStrictEqual((await call(api, { room: "OTHER", id: "cccccccc3", rec: {} })).body.all, {});

  /* Leaving is at once; vanishing takes a while; a rider the server lost is asked to speak up. */
  await call(api, { room, id: B, bye: 1 });
  assert.deepStrictEqual((await call(api, { room, id: A, rec: { n: "ANA" } })).body.all, {});
  await call(api, { room, id: B, rec: { n: "BO" } });
  clock += 21000;
  assert.deepStrictEqual((await call(api, { room, id: A, rec: { n: "ANA" } })).body.all, {});
  assert.strictEqual((await call(api, { room, id: B })).body.again, 1);

  /* Six riders and no more, but the six can keep talking. */
  for (let i = 0; i < 6; i++) assert.strictEqual((await call(api, { room: "FULL", id: "rider000" + i, rec: { i } })).status, 200);
  assert.strictEqual((await call(api, { room: "FULL", id: "rider0009", rec: {} })).status, 409);
  assert.strictEqual((await call(api, { room: "FULL", id: "rider0003", rec: { i: 3 } })).status, 200);

  /* Two processes sharing the runtime cache see each other, even when they write over one another. */
  const shared = new Map(), sym = Symbol.for("@vercel/request-context");
  globalThis[sym] = { get: () => ({ cache: { get: async (k) => (shared.has(k) ? JSON.parse(shared.get(k)) : null), set: async (k, v) => { shared.set(k, JSON.stringify(v)); } } }) };
  const one = load(), two = load();
  assert.notStrictEqual(one, two);
  r = await call(one, { room, id: A, rec: { n: "ANA" } });
  assert.strictEqual(r.body.store, "cache");
  assert.deepStrictEqual((await call(two, { room, id: B, rec: { n: "BO" } })).body.all, { [A]: { n: "ANA" } });
  assert.deepStrictEqual((await call(one, { room, id: A })).body.all, { [B]: { n: "BO" } });
  clock += 10;
  await Promise.all([call(one, { room, id: A, rec: { n: "ANA", v: 2 } }), call(two, { room, id: B, rec: { n: "BO", v: 2 } })]);
  clock += 10;
  await call(one, { room, id: A, rec: { n: "ANA", v: 3 } }); await call(two, { room, id: B, rec: { n: "BO", v: 3 } });
  assert.deepStrictEqual((await call(one, { room, id: A })).body.all, { [B]: { n: "BO", v: 3 } });
  /* A goodbye is not undone by an older copy somewhere else. */
  clock += 10;
  await call(one, { room, id: A, bye: 1 });
  assert.deepStrictEqual((await call(two, { room, id: B, rec: { n: "BO" } })).body.all, {});
  /* The cache can drop everything at any moment. */
  shared.clear();
  assert.deepStrictEqual(Object.keys((await call(one, { room, id: A, rec: { n: "ANA" } })).body.all), [B]);

  /* Broken storage: carry on from memory. */
  globalThis[sym] = { get: () => ({ cache: { get: async () => { throw new Error("down"); }, set: async () => { throw new Error("down"); } } }) };
  const warn = console.warn; console.warn = () => {};
  r = await call(one, { room, id: "dddddddd4", rec: {} });
  console.warn = warn;
  assert.deepStrictEqual([r.status, r.body.store, Object.keys(r.body.all).length], [200, "memory", 2]);
  delete globalThis[sym];
  Date.now = real;
  console.log("skate room: ok");
})().catch((e) => { console.error(e); process.exit(1); });

