/**
 * Boardroom — profiles, buddies, leaderboards and dares.
 *
 * Storage: Upstash Redis / Vercel KV REST (KV_REST_API_URL + KV_REST_API_TOKEN,
 * or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN). Without them the API
 * answers 503 OFFLINE and the game keeps its save on the device.
 * BOARDROOM_MEMORY=1 swaps in an in-process store for local development.
 *
 * Keys
 *   br:p:<handle>   public profile + buddy list (JSON)
 *   br:s:<handle>   full save (JSON)
 *   br:t:<sha256>   save key -> handle
 *   br:lb:<world>   all-time bests (ZSET)
 *   br:dr:<date>    Daily Course raw scores, no rank multiplier (ZSET, 3 days)
 *   br:dg:<date>:<handle>  ghost of that rider's best Daily Course run (JSON, 2 days)
 *   br:w:<monday>   weekly total of Daily Course bests (ZSET, 15 days)
 *   br:in:<handle>  dare ids, newest first (LIST, 30)
 *   br:c:<id>       dare (JSON, 14 days)
 */
const crypto = require("crypto");
const Core = require("../js/boardroom-core");

const MAX_BUDDIES = 50;
const MAX_SCORE = 5000000;
const MAX_GHOST = 9000;
const DARE_TTL = 14 * 86400;
const dailyKey = (date) => `br:dr:${date}`;
const weekKey = (date) => `br:w:${Core.weekKey(date)}`;

function cleanGhost(list) {
  return Array.isArray(list) ? list.slice(0, MAX_GHOST).map((n) => Math.max(-99999, Math.min(9999999, Math.round(Number(n) || 0)))) : [];
}

function redisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

function redisStore(cfg) {
  return {
    async cmd(args) {
      const res = await fetch(cfg.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(args.map(String)),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) throw new Error(data.error || `Redis error ${res.status}`);
      return data.result;
    },
  };
}

/** Just enough Redis for this module: strings, sorted sets, lists. */
function memoryStore() {
  const kv = new Map();
  const live = (k) => {
    const e = kv.get(k);
    if (!e) return null;
    if (e.exp && e.exp < Date.now()) {
      kv.delete(k);
      return null;
    }
    return e;
  };
  const zset = (k) => {
    let e = live(k);
    if (!e) {
      e = { v: new Map() };
      kv.set(k, e);
    }
    return e.v;
  };
  const list = (k) => {
    let e = live(k);
    if (!e) {
      e = { v: [] };
      kv.set(k, e);
    }
    return e.v;
  };
  return {
    kv,
    async cmd(args) {
      const [op, key, ...rest] = args.map(String);
      switch (op.toUpperCase()) {
        case "GET": {
          const e = live(key);
          return e ? e.v : null;
        }
        case "SET": {
          const flags = rest.slice(1).map((x) => x.toUpperCase());
          if (flags.includes("NX") && live(key)) return null;
          const exAt = flags.indexOf("EX");
          kv.set(key, { v: rest[0], exp: exAt >= 0 ? Date.now() + Number(rest[exAt + 2]) * 1000 : 0 });
          return "OK";
        }
        case "DEL":
          return kv.delete(key) ? 1 : 0;
        case "MGET":
          return [key, ...rest].map((k) => {
            const e = live(k);
            return e ? e.v : null;
          });
        case "EXPIRE": {
          const e = live(key);
          if (!e) return 0;
          e.exp = Date.now() + Number(rest[0]) * 1000;
          return 1;
        }
        case "ZADD": {
          const z = zset(key);
          let i = 0;
          const gt = rest[0].toUpperCase() === "GT";
          if (gt) i = 1;
          const score = Number(rest[i]);
          const member = rest[i + 1];
          const had = z.has(member);
          if (!had || !gt || score > z.get(member)) z.set(member, score);
          return had ? 0 : 1;
        }
        case "ZSCORE": {
          const z = zset(key);
          return z.has(rest[0]) ? String(z.get(rest[0])) : null;
        }
        case "ZINCRBY": {
          const z = zset(key);
          const next = (z.get(rest[1]) || 0) + Number(rest[0]);
          z.set(rest[1], next);
          return String(next);
        }
        case "ZCARD":
          return zset(key).size;
        case "ZREVRANK": {
          const z = zset(key);
          if (!z.has(rest[0])) return null;
          const sorted = [...z.entries()].sort((a, b) => b[1] - a[1]);
          return sorted.findIndex(([m]) => m === rest[0]);
        }
        case "ZREVRANGE": {
          const z = zset(key);
          const sorted = [...z.entries()].sort((a, b) => b[1] - a[1]);
          const stop = Number(rest[1]);
          const slice = sorted.slice(Number(rest[0]), stop < 0 ? undefined : stop + 1);
          return rest[2] && rest[2].toUpperCase() === "WITHSCORES"
            ? slice.flatMap(([m, s]) => [m, String(s)])
            : slice.map(([m]) => m);
        }
        case "LPUSH": {
          const l = list(key);
          rest.forEach((v) => l.unshift(v));
          return l.length;
        }
        case "LTRIM": {
          const l = list(key);
          const keep = l.slice(Number(rest[0]), Number(rest[1]) + 1);
          l.length = 0;
          l.push(...keep);
          return "OK";
        }
        case "LRANGE": {
          const l = list(key);
          const stop = Number(rest[1]);
          return l.slice(Number(rest[0]), stop < 0 ? undefined : stop + 1);
        }
        case "LREM": {
          const l = list(key);
          let n = 0;
          for (let i = l.length - 1; i >= 0; i--) if (l[i] === rest[1]) { l.splice(i, 1); n++; }
          return n;
        }
        default:
          throw new Error("memory store: unsupported " + op);
      }
    },
  };
}

let devStore = null;
function defaultStore() {
  const cfg = redisConfig();
  if (cfg) return redisStore(cfg);
  if (process.env.BOARDROOM_MEMORY === "1") {
    if (!devStore) devStore = memoryStore();
    return devStore;
  }
  return null;
}

function fail(status, code, message) {
  const err = new Error(message || code);
  err.status = status;
  err.code = code;
  return err;
}

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const parse = (raw) => {
  if (raw == null) return null;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
};

function newKey() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(16);
  let out = "";
  for (let i = 0; i < 16; i++) out += alphabet[bytes[i] % alphabet.length];
  return out.match(/.{4}/g).join("-");
}
function normalizeKey(k) {
  const raw = String(k || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return raw.length === 16 ? raw.match(/.{4}/g).join("-") : "";
}

function publicFrom(save, prev) {
  return {
    handle: save.handle,
    name: save.name || save.handle,
    rider: save.rider,
    deck: save.deck,
    level: save.level,
    rank: Core.rankOf(save),
    best: save.best,
    streak: save.streak.count,
    buddies: (prev && prev.buddies) || [],
    created: (prev && prev.created) || Date.now(),
    seen: Date.now(),
  };
}

function summary(p) {
  if (!p) return null;
  return { handle: p.handle, name: p.name, rider: p.rider, deck: p.deck, level: p.level, rank: p.rank, best: p.best, streak: p.streak, seen: p.seen };
}

function createApi(store) {
  const cmd = (args) => store.cmd(args);
  const getJSON = async (k) => parse(await cmd(["GET", k]));
  const setJSON = (k, v, ex) => cmd(ex ? ["SET", k, JSON.stringify(v), "EX", ex] : ["SET", k, JSON.stringify(v)]);

  async function auth(token) {
    const key = normalizeKey(token);
    if (!key) throw fail(401, "AUTH", "Save key required.");
    const handle = await cmd(["GET", `br:t:${sha(key)}`]);
    if (!handle) throw fail(401, "AUTH", "That save key doesn't match a profile.");
    const profile = await getJSON(`br:p:${handle}`);
    if (!profile) throw fail(401, "AUTH", "Profile not found.");
    return { handle, profile };
  }

  async function postBests(handle, save) {
    for (const w of Core.WORLD_IDS) {
      const s = Math.min(MAX_SCORE, save.best[w] || 0);
      if (s > 0) await cmd(["ZADD", `br:lb:${w}`, "GT", s, handle]);
    }
  }

  async function saveAll(handle, save, prev) {
    const pub = publicFrom(save, prev);
    await setJSON(`br:s:${handle}`, save);
    await setJSON(`br:p:${handle}`, pub);
    return pub;
  }

  const actions = {
    async register(body) {
      const handle = Core.normalizeHandle(body.handle);
      if (!Core.HANDLE_RE.test(handle)) throw fail(400, "HANDLE", "Handles are 3–15 letters, numbers or _.");
      const save = Core.normalizeSave(body.save) || Core.newSave({ handle });
      save.handle = handle;
      save.name = Core.cleanName(body.name || save.name) || handle;
      const pub = publicFrom(save, null);
      const claimed = await cmd(["SET", `br:p:${handle}`, JSON.stringify(pub), "NX"]);
      if (claimed !== "OK") throw fail(409, "TAKEN", "That handle is taken.");
      const key = newKey();
      await cmd(["SET", `br:t:${sha(key)}`, handle]);
      await setJSON(`br:s:${handle}`, save);
      await postBests(handle, save);
      return { key, save, profile: summary(pub) };
    },

    async restore(body, token) {
      const { handle, profile } = await auth(token || body.key);
      const save = Core.normalizeSave(await getJSON(`br:s:${handle}`)) || Core.newSave({ handle });
      save.handle = handle;
      return { save, profile: summary(profile), key: normalizeKey(token || body.key) };
    },

    async sync(body, token) {
      const { handle, profile } = await auth(token);
      const server = await getJSON(`br:s:${handle}`);
      const merged = Core.mergeSave(server, body.save) || Core.newSave({ handle });
      merged.handle = handle;
      if (body.name != null) merged.name = Core.cleanName(body.name) || merged.name;
      const pub = await saveAll(handle, merged, profile);
      await postBests(handle, merged);
      return { save: merged, profile: summary(pub) };
    },

    async run(body, token) {
      const { handle } = await auth(token);
      const world = Core.WORLDS[body.world] ? body.world : null;
      const score = Math.min(MAX_SCORE, Math.max(0, Math.floor(Number(body.score) || 0)));
      if (!world || !score) return { ok: true };
      await cmd(["ZADD", `br:lb:${world}`, "GT", score, handle]);
      const out = { ok: true };
      const today = Core.dayKey();
      if (body.daily && body.date === today) {
        const course = Core.dailyFor(today).course;
        if ((Number(body.seed) >>> 0) === course.seed && world === course.world) {
          const dk = dailyKey(today);
          const prev = Math.floor(Number(await cmd(["ZSCORE", dk, handle])) || 0);
          if (score > prev) {
            await cmd(["ZADD", dk, "GT", score, handle]);
            await cmd(["EXPIRE", dk, 3 * 86400]);
            await cmd(["ZINCRBY", weekKey(today), score - prev, handle]);
            await cmd(["EXPIRE", weekKey(today), 15 * 86400]);
            const ghost = cleanGhost(body.ghost);
            if (ghost.length >= 30) await setJSON(`br:dg:${today}:${handle}`, ghost, 2 * 86400);
            out.dailyBest = true;
          }
          const rank = await cmd(["ZREVRANK", dk, handle]);
          out.dailyRank = rank == null ? null : Number(rank) + 1;
        }
      }
      return out;
    },

    /** The rider just above you on today's Daily Course who left a ghost to race. */
    async rival(body, token) {
      let handle = "";
      if (token) handle = (await auth(token)).handle;
      const today = Core.dayKey();
      const dk = dailyKey(today);
      const count = Number(await cmd(["ZCARD", dk])) || 0;
      if (!count) return { rival: null };
      const mine = handle ? await cmd(["ZREVRANK", dk, handle]) : null;
      let at = mine == null ? count - 1 : Number(mine) - 1;
      for (let tries = 0; at >= 0 && tries < 10; tries++, at--) {
        const flat = (await cmd(["ZREVRANGE", dk, at, at, "WITHSCORES"])) || [];
        const other = flat[0];
        if (!other || other === handle) continue;
        const ghost = await getJSON(`br:dg:${today}:${other}`);
        if (!Array.isArray(ghost) || !ghost.length) continue;
        const p = parse(await cmd(["GET", `br:p:${other}`])) || {};
        return { rival: { handle: other, name: p.name || other, rider: p.rider || "dex", place: at + 1, score: Math.floor(Number(flat[1])), ghost } };
      }
      return { rival: null };
    },

    async buddies(body, token) {
      const { handle, profile } = await auth(token);
      const list = profile.buddies || [];
      const today = Core.dayKey();
      let rows = [];
      if (list.length) {
        const raw = await cmd(["MGET", ...list.map((h) => `br:p:${h}`)]);
        rows = await Promise.all(
          raw.map(async (r) => {
            const p = summary(parse(r));
            if (!p) return null;
            const d = await cmd(["ZSCORE", dailyKey(today), p.handle]);
            p.daily = d == null ? 0 : Math.floor(Number(d));
            return p;
          })
        );
      }
      const mine = await cmd(["ZSCORE", dailyKey(today), handle]);
      const me = summary(profile);
      me.daily = mine == null ? 0 : Math.floor(Number(mine));
      return { me, buddies: rows.filter(Boolean) };
    },

    async "buddy-add"(body, token) {
      const { handle, profile } = await auth(token);
      const other = Core.normalizeHandle(body.handle);
      if (!other || other === handle) throw fail(400, "HANDLE", "Enter a buddy's handle.");
      const them = await getJSON(`br:p:${other}`);
      if (!them) throw fail(404, "NOT_FOUND", `No rider called @${other}.`);
      profile.buddies = profile.buddies || [];
      them.buddies = them.buddies || [];
      if (profile.buddies.length >= MAX_BUDDIES) throw fail(400, "FULL", "Your Buddy List is full.");
      if (!profile.buddies.includes(other)) profile.buddies.push(other);
      if (!them.buddies.includes(handle) && them.buddies.length < MAX_BUDDIES) them.buddies.push(handle);
      await setJSON(`br:p:${handle}`, profile);
      await setJSON(`br:p:${other}`, them);
      return { buddy: summary(them) };
    },

    async "buddy-remove"(body, token) {
      const { handle, profile } = await auth(token);
      const other = Core.normalizeHandle(body.handle);
      profile.buddies = (profile.buddies || []).filter((h) => h !== other);
      await setJSON(`br:p:${handle}`, profile);
      const them = await getJSON(`br:p:${other}`);
      if (them) {
        them.buddies = (them.buddies || []).filter((h) => h !== handle);
        await setJSON(`br:p:${other}`, them);
      }
      return { ok: true };
    },

    async leaderboard(body) {
      const board = body.board === "daily" || body.board === "week" ? body.board : Core.WORLDS[body.board] ? body.board : "skate";
      const today = Core.dayKey();
      const key = board === "daily" ? dailyKey(today) : board === "week" ? weekKey(today) : `br:lb:${board}`;
      const flat = (await cmd(["ZREVRANGE", key, 0, 19, "WITHSCORES"])) || [];
      const pairs = [];
      for (let i = 0; i < flat.length; i += 2) pairs.push([flat[i], Math.floor(Number(flat[i + 1]))]);
      const profiles = pairs.length ? await cmd(["MGET", ...pairs.map(([h]) => `br:p:${h}`)]) : [];
      return {
        board,
        rows: pairs.map(([h, score], i) => {
          const p = parse(profiles[i]) || {};
          return { place: i + 1, handle: h, name: p.name || h, rider: p.rider || "dex", level: p.level || 1, score };
        }),
      };
    },

    async dare(body, token) {
      const { handle, profile } = await auth(token);
      const to = Core.normalizeHandle(body.to);
      if (!(profile.buddies || []).includes(to)) throw fail(400, "NOT_BUDDY", "You can only dare riders on your Buddy List.");
      const world = Core.WORLDS[body.world] ? body.world : "skate";
      const score = Math.min(MAX_SCORE, Math.max(0, Math.floor(Number(body.score) || 0)));
      const ghost = cleanGhost(body.ghost);
      const id = crypto.randomBytes(9).toString("base64url");
      const dare = {
        id,
        from: handle,
        fromName: profile.name,
        fromRider: profile.rider,
        to,
        world,
        seed: Number(body.seed) >>> 0,
        score,
        ghost,
        created: Date.now(),
        result: null,
      };
      await setJSON(`br:c:${id}`, dare, DARE_TTL);
      for (const h of [to, handle]) {
        await cmd(["LPUSH", `br:in:${h}`, id]);
        await cmd(["LTRIM", `br:in:${h}`, 0, 29]);
      }
      return { id };
    },

    async inbox(body, token) {
      const { handle } = await auth(token);
      const ids = (await cmd(["LRANGE", `br:in:${handle}`, 0, 29])) || [];
      const raw = ids.length ? await cmd(["MGET", ...ids.map((id) => `br:c:${id}`)]) : [];
      const dares = raw
        .map(parse)
        .filter(Boolean)
        .map((d) => {
          const { ghost, ...rest } = d;
          return { ...rest, mine: d.from === handle };
        });
      return { dares };
    },

    async "dare-get"(body, token) {
      const { handle } = await auth(token);
      const dare = await getJSON(`br:c:${String(body.id || "")}`);
      if (!dare || (dare.to !== handle && dare.from !== handle)) throw fail(404, "NOT_FOUND", "That dare has expired.");
      return { dare };
    },

    async "dare-result"(body, token) {
      const { handle } = await auth(token);
      const key = `br:c:${String(body.id || "")}`;
      const dare = await getJSON(key);
      if (!dare || dare.to !== handle) throw fail(404, "NOT_FOUND", "That dare has expired.");
      if (dare.result) return { dare: { ...dare, ghost: undefined }, already: true };
      const score = Math.min(MAX_SCORE, Math.max(0, Math.floor(Number(body.score) || 0)));
      dare.result = { score, won: score > dare.score, at: Date.now() };
      await setJSON(key, dare, DARE_TTL);
      const { ghost, ...rest } = dare;
      return { dare: rest };
    },
  };

  return async function call(action, body, token) {
    const fn = Object.prototype.hasOwnProperty.call(actions, action) ? actions[action] : null;
    if (!fn) throw fail(400, "ACTION", "Unknown action.");
    return fn(body || {}, token || "");
  };
}

async function handler(req, res, store) {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
  };
  if (req.method !== "POST") return send(405, { error: "POST only", code: "METHOD" });
  const s = store === undefined ? defaultStore() : store;
  if (!s) return send(503, { error: "Buddy List is offline.", code: "OFFLINE" });
  let body = req.body;
  if (typeof body === "string") body = parse(body);
  if (!body || typeof body !== "object") body = {};
  const authz = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || "");
  const token = authz.replace(/^Bearer\s+/i, "");
  try {
    const out = await createApi(s)(String(body.action || ""), body, token);
    return send(200, out);
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error("boardroom", err);
    return send(status, { error: status >= 500 ? "Server error." : err.message, code: err.code || "ERROR" });
  }
}

module.exports = { createApi, handler, memoryStore, redisConfig, normalizeKey, newKey };
