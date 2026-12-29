/**
 * Shred or Die: THE COMP, the server's half.
 *
 * GET  /api/skate-room?comp=1                      → { wk, now, all: [{ k, n, e }], store }
 * POST /api/skate-room?comp=1  { id, n, wk, e }    → the same, plus `you`: which row is yours
 *
 * One row per browser per week: three letters and the best run in each event. `id` is a random string only that browser
 * knows; the board shows a hash of it, so nobody can post over somebody else. Points are worked out by whoever is
 * looking (js/play/comp.js), so there is one formula and it is not here.
 *
 * What this is not: proof. The games run in the browser and so does the scoring. Numbers nobody could get are refused, and
 * that is all.
 *
 * Where it lives, in order: Upstash Redis / Vercel KV if the variables Club Credit uses are set, which does not lose it (a week is kept for 45 days);
 * Vercel's runtime cache, which can forget; this process's memory. Every browser says its own scores again each time it
 * looks at the board, so one that has been forgotten fills back up.
 */
const { createHash } = require("node:crypto");
const { redisConfig } = require("./credit-ledger");

const WEEK = 604800e3, FROM = 374400e3, KEEP_S = 9 * 86400, MAX_ROWS = 400;
const week = (now) => Math.floor((now - FROM) / WEEK);
/* the most a run could be, or for a stage the least time it could take */
const MOST = { skate: 5e6, surf: 2e6, snow: 5e6, bike: 5e6, drift: 1.5e6 };
const RALLY = [95, 600];
/* three letters is enough rope */
const NOT = new Set("ASS CUM FAG FUK FUC FUQ FUX FCK KKK NIG NGR NGA SEX TIT COK KOK CNT KUM DIK DIC GAY JEW KYS WOP GUK SPC PAK KIK KYK HOE SLT WTF RAP JIZ PIS CLT FGT DYK TRN ABO NZI SS0 SSS H88 A88".split(" "));
const memory = new Map(); // week → rows

const pub = (id) => createHash("sha256").update("comp:" + id).digest("hex").slice(0, 10);
const letters = (n) => { const s = String(n || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3); return s.length && !NOT.has(s) ? s : "---"; };
function runs(e) {
  const out = {};
  for (const k in MOST) { const v = Number(e && e[k]); if (v > 0 && v <= MOST[k]) out[k] = Math.round(v); }
  const t = Number(e && e.rally);
  if (t >= RALLY[0] && t <= RALLY[1]) out.rally = Math.round(t * 100) / 100;
  return out;
}
const best = (a, b) => { const o = { ...a }; for (const k in b) if (o[k] === undefined || (k === "rally" ? b[k] < o[k] : b[k] > o[k])) o[k] = b[k]; return o; };
/* two copies of the board: for each player the better of every event */
function merge(a, b) {
  const out = { ...a };
  for (const k in b || {}) { const p = b[k], q = out[k]; if (p && p.e) out[k] = q ? { n: (p.t > q.t ? p : q).n, e: best(q.e, p.e), t: Math.max(p.t, q.t) } : p; }
  return out;
}
function trim(rows) { const K = Object.keys(rows); if (K.length > MAX_ROWS) for (const k of K.sort((a, b) => rows[a].t - rows[b].t).slice(0, K.length - MAX_ROWS)) delete rows[k]; return rows; }

function redis() {
  const cfg = redisConfig(); if (!cfg) return null;
  const run = async (args) => { const r = await fetch(cfg.url, { method: "POST", headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" }, body: JSON.stringify(args), signal: AbortSignal.timeout(2500) }), d = await r.json(); if (!r.ok) throw new Error((d && d.error) || `Redis error ${r.status}`); return d.result; };
  return {
    name: "redis",
    get: async (k) => { const L = (await run(["HGETALL", k])) || [], o = {}; if (Array.isArray(L)) for (let i = 0; i + 1 < L.length; i += 2) { try { o[L[i]] = JSON.parse(L[i + 1]); } catch (e) {} } return o; },
    put: async (k, rows, id) => { await run(["HSET", k, id, JSON.stringify(rows[id])]); await run(["EXPIRE", k, String(5 * KEEP_S)]); },
  };
}
function cache() {
  const ctx = globalThis[Symbol.for("@vercel/request-context")], c = ctx && ctx.get && (ctx.get() || {}).cache;
  return c && c.get && c.set ? { name: "cache", get: (k) => c.get(k), put: (k, rows) => c.set(k, rows, { ttl: KEEP_S, name: "" }) } : null;
}

/* → [status, body] */
async function comp(body, now = Date.now()) {
  const wk = week(now), key = "shred-comp:v1:" + wk; let store = redis() || cache(), rows = memory.get(wk) || {}, far = null, you;
  if (store) { try { far = await store.get(key); if (!far || typeof far !== "object") far = {}; rows = merge(rows, far); } catch (e) { console.warn("comp read", store.name, e.message); store = null; } }
  if (body) {
    if (!/^[a-f0-9]{24}$/.test(body.id)) return [400, { error: "Bad player" }];
    you = pub(body.id); const e = body.wk === wk ? runs(body.e) : {}, was = rows[you], kept = store ? far[you] : was; // what is written down, not what this process happens to remember
    if (Object.keys(e).length) {
      const row = { n: letters(body.n), e: best(was ? was.e : {}, e), t: now }, same = kept && kept.n === row.n && JSON.stringify(kept.e) === JSON.stringify(row.e) && now - kept.t < 6 * 3600e3; rows[you] = same ? was : row; trim(rows);
      if (store && !same) { try { await store.put(key, rows, you); } catch (err) { console.warn("comp write", store.name, err.message); store = null; } }
    }
  }
  memory.set(wk, rows); for (const k of memory.keys()) if (k < wk - 1) memory.delete(k);
  return [200, { wk, now, all: Object.keys(rows).map((k) => ({ k, n: rows[k].n, e: rows[k].e })), you, store: store ? store.name : "memory" }];
}
module.exports = { comp, week, pub, letters, runs, merge, MAX_ROWS };
