/**
 * Shred or Die: rooms.
 *
 * POST /api/skate-room   { room, id, rec? }   → { now, all: { otherId: rec }, store }
 * POST /api/skate-room   { room, id, bye: 1 } → leaves
 * GET  /api/skate-room?surf=1                 → what the sea is doing off Tofino (lib/surf-report.js). It lives here, and
 *                                               not in a file of its own, because the site is at its limit of functions.
 * GET, POST /api/skate-room?comp=1            → THE COMP's board (lib/comp.js). Here for the same reason.
 *
 * This only introduces players to each other: once they have met, the game talks browser to browser. Each player owns one
 * record and keeps posting it, so nothing here has to last. If a copy is lost, the next post puts it back.
 *
 * Rooms live wherever there is somewhere shared to put them:
 *   1. Upstash Redis / Vercel KV, if the same variables Club Credit uses are set
 *   2. otherwise Vercel's runtime cache, which needs no setup
 *   3. otherwise the memory of this one process (local development)
 *
 * Nothing about a player is kept beyond the nickname they typed, and that is gone a minute after they leave.
 */
const { redisConfig } = require("../lib/credit-ledger");
const surf = require("../lib/surf-report");
const { comp } = require("../lib/comp");

const MAX_RIDERS = 6;
const GONE_MS = 20000; // no word for this long: they have left
const KEEP_S = 60; // how long a room outlives its last post
const MAX_REC = 16000; // characters
const MAX_ROOMS = 500; // in this process's memory

const memory = new Map(); // room → { id: { t, r } | { t, bye } }

function send(res, status, body, keep = "no-store") {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", keep);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.end(body === undefined ? "" : JSON.stringify(body));
}

function redisStore() {
  const cfg = redisConfig();
  if (!cfg) return null;
  const run = async (args) => {
    const r = await fetch(cfg.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(2500),
    });
    const d = await r.json();
    if (!r.ok) throw new Error((d && d.error) || `Redis error ${r.status}`);
    return d.result;
  };
  return {
    name: "redis",
    get: async (k) => JSON.parse((await run(["GET", k])) || "null"),
    set: (k, v) => run(["SET", k, JSON.stringify(v), "EX", String(KEEP_S)]),
  };
}

/* What getCache() in @vercel/functions returns inside a function. Reached directly because this site has no packages to install. */
function cacheStore() {
  const ctx = globalThis[Symbol.for("@vercel/request-context")];
  const cache = ctx && ctx.get && (ctx.get() || {}).cache;
  if (!cache || !cache.get || !cache.set) return null;
  return { name: "cache", get: (k) => cache.get(k), set: (k, v) => cache.set(k, v, { ttl: KEEP_S, name: "" }) };
}

/* Two copies of a room: for each rider, whichever heard from them last. */
function merge(a, b) {
  const out = { ...a };
  for (const id in b || {}) if (b[id] && (!out[id] || b[id].t > out[id].t)) out[id] = b[id];
  return out;
}

function parse(req) {
  let b = req.body;
  if (Buffer.isBuffer(b)) b = b.toString("utf8");
  if (typeof b === "string") {
    try {
      b = JSON.parse(b);
    } catch (e) {
      return null;
    }
  }
  return b && typeof b === "object" ? b : null;
}

/* One report for everybody, fetched at most every ten minutes however many people are playing. */
async function sea(res) {
  const r = await surf.report();
  if (r.missing.length) console.warn("surf report", r.missing.join("; "));
  const any = r.sea || r.buoy || r.tide;
  return send(res, any ? 200 : 502, r, any ? `public, max-age=60, s-maxage=${r.missing.length ? 120 : 600}, stale-while-revalidate=1800` : "no-store");
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") return send(res, 204);
  if (req.method === "GET" && /[?&]surf=1\b/.test(req.url || "")) return sea(res);
  if (/[?&]comp=1\b/.test(req.url || "")) {
    const b = req.method === "POST" ? parse(req) : null;
    if (req.method !== "GET" && !b) return send(res, 400, { error: "Bad entry" });
    const [status, out] = await comp(b);
    return send(res, status, out, b ? "no-store" : "public, max-age=5, s-maxage=10");
  }
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });

  const body = parse(req);
  if (!body || !/^[A-Z0-9]{4,8}$/.test(body.room) || !/^[a-z0-9]{8,24}$/.test(body.id)) return send(res, 400, { error: "Bad room or rider" });
  const { room, id, rec, bye } = body;
  if (rec !== undefined && (!rec || typeof rec !== "object" || Array.isArray(rec) || JSON.stringify(rec).length > MAX_REC)) return send(res, 400, { error: "Bad record" });

  const now = Date.now(), key = "skate-room:" + room;
  let store = redisStore() || cacheStore(), far = null;
  if (store) {
    try {
      far = await store.get(key);
    } catch (e) {
      console.warn("skate-room read", store.name, e.message);
      store = null;
    }
  }

  const riders = merge(memory.get(room) || {}, far && typeof far === "object" ? far : {});
  for (const k in riders) if (now - riders[k].t > KEEP_S * 1000) delete riders[k];
  const here = (k) => riders[k] && !riders[k].bye && now - riders[k].t < GONE_MS;
  const others = Object.keys(riders).filter((k) => k !== id && here(k));

  if (bye) riders[id] = { t: now, bye: 1 };
  else if (!here(id) && others.length >= MAX_RIDERS) return send(res, 409, { error: "full", now });
  else if (rec) riders[id] = { t: now, r: rec };
  else if (!here(id)) return send(res, 200, { now, again: 1, all: {}, store: store ? store.name : "memory" }); // lost you: say everything again

  if (bye || rec) {
    memory.delete(room);
    memory.set(room, riders);
    if (memory.size > MAX_ROOMS) memory.delete(memory.keys().next().value);
    if (store) {
      try {
        await store.set(key, riders);
      } catch (e) {
        console.warn("skate-room write", store.name, e.message);
        store = null;
      }
    }
  }

  const all = {};
  for (const k of others) all[k] = riders[k].r;
  return send(res, 200, { now, all, store: store ? store.name : "memory" });
};

module.exports.MAX_RIDERS = MAX_RIDERS;
