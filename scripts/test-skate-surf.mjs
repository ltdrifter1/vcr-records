/* Shred or Die in the water, headless: reading the report, turning it into waves, and riding them. No network: every source
   is a short made-up answer in the shape the real one has. Run: node scripts/test-skate-surf.mjs (Node 22+). */

import assert from "node:assert";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => import(path.join(ROOT, "skate/src", f)), need = createRequire(import.meta.url);
const { report, swob, ndbc, warn } = need(path.join(ROOT, "lib/surf-report.js"));
const [S, { SurfReport }, { buildPark, spawnAt }, { SPOTS, WORLD }, { Skater, IDLE, GROUND, BAIL }, { Score }, { seeded }, { Track, pack, valid }, { SURF, allTricks }, { trick }] =
  await Promise.all(["swell.js", "surf.js", "map.js", "places.js", "skater.js", "score.js", "tape.js", "motion.js", "tricks.js", "simple.js"].map(src));
const close = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ""} ${a} is not within ${e} of ${b}`);

/* ---- reading the sources ---- */
const NOW = Date.UTC(2026, 11, 29, 17, 20), HOUR = 3600e3, z = (ms) => new Date(ms).toISOString().replace(/\.\d+Z/, "Z");
const XML = (o = {}) => `<x>${Object.entries({ avg_sig_wave_hgt_pst20mts: 4.1, pk_wave_pd_pst20mts: 11.1, avg_pk_wave_dir_pst20mts: 198, max_wave_hgt_pst20mts: 7, avg_wnd_spd_pst10mts: 54, avg_wnd_dir_pst10mts: 120, date_tm: z(NOW - HOUR), ...o }).map(([k, v]) => `<element name="${k}" uom="m" value="${v}"/>`).join("")}</x>`;
{
  const b = swob(XML());
  assert.deepStrictEqual([b.hs, b.tp, b.dir, b.wind], [4.1, 11.1, 198, 15]); // km/h in, m/s out
  assert.strictEqual(swob(XML({ avg_sig_wave_hgt_pst20mts: "MSNG" })), null);
  assert.strictEqual(swob(XML({ avg_pk_wave_dir_pst20mts: "MSNG" })).dir, null);
  const n = ndbc("#YY MM\n#yr mo\n2026 12 29 16 00 120 15.0 18.0 MM MM MM MM 1 2 3\n2026 12 29 15 00 120 15.0 18.0 3.9 11 8.0 200 1 2 3\n");
  assert.deepStrictEqual([n.hs, n.tp, n.dir, n.via, n.t], [3.9, 11, 200, "NOAA", "2026-12-29T15:00:00Z"]);
  assert.strictEqual(ndbc("nothing"), null);
  assert.strictEqual(warn("<title>Marine</title><title>STORM WARNING IN EFFECT, West Coast</title>"), "STORM WARNING");
  assert.strictEqual(warn("<title>No watches or warnings in effect</title>"), null);
}

/* A pretend coast. off: sources that are down. */
const LAYER = { GDWPS_25km_HTSGW_PT1H: 4.05, GDWPS_25km_SWHFSWEL_PT1H: 2.25, GDWPS_25km_PWPFSWEL_PT1H: 16, GDWPS_25km_MWDFSWEL_PT1H: 265, GDWPS_25km_SWHSSWEL_PT1H: 1.13, GDWPS_25km_PWPSSWEL_PT1H: 11, GDWPS_25km_MWDSSWEL_PT1H: 214, GDWPS_25km_WVHGT_PT1H: 3.29, GDWPS_25km_PPERWW_PT1H: 7.6, GDWPS_25km_WVDIR_PT1H: 166, "HRDPS-WEonG_2.5km_WindSpeed": 9.5, "HRDPS-WEonG_2.5km_WindDir": 107, "CIOPS-West_2km_SeaWaterPotentialTemp_0.5m": 283.1 };
const coast = (off = []) => async (url, o) => {
  const u = new URL(url), say = (b, ok = true) => ({ ok, status: ok ? 200 : 503, text: async () => (typeof b === "string" ? b : JSON.stringify(b)), json: async () => b });
  assert.strictEqual(o.headers["User-Agent"], "surf-report/1.0"); // says what it is and nothing about who
  if (off.some((h) => url.includes(h))) return say("", false);
  if (u.host === "dd.weather.gc.ca") return say(url.endsWith("/") ? '<a href="2026-12-29-1500-4600206-AUTO-swob.xml">a</a><a href="2026-12-29-1600-4600206-AUTO-swob.xml">b</a>' : XML());
  if (u.host === "www.ndbc.noaa.gov") return say(`2026 12 29 16 00 120 15.0 18.0 4.0 11 8.0 200 1 2 3\n`);
  if (u.host === "weather.gc.ca") return say("<title>STORM WARNING IN EFFECT</title>");
  if (u.host === "geo.weather.gc.ca") return say({ features: [{ properties: { value: LAYER[u.searchParams.get("LAYERS")], dim_reference_time: "2026-12-29T12:00:00Z" } }] });
  const code = u.searchParams.get("time-series-code");
  return say(code === "wlp-hilo" ? [{ eventDate: z(NOW - 4 * HOUR), value: 3.4 }, { eventDate: z(NOW + 2 * HOUR), value: 1.4 }] : [{ eventDate: z(NOW - 0.2 * HOUR), value: 2.58 }]);
};
const full = await report({ now: NOW, get: coast() });
{
  assert.deepStrictEqual(full.missing, []);
  assert.deepStrictEqual([full.buoy.hs, full.buoy.via, full.tide.m, full.tide.kind, full.tide.next.high, full.water.c, full.warning], [4.1, "ECCC", 2.58, "gauge", false, 10, "STORM WARNING"]); // 283.1 K is 9.95 C
  assert.deepStrictEqual(full.sea.trains.map((t) => [t.kind, t.h, t.tp, t.dir]), [["swell", 2.25, 16, 265], ["swell", 1.13, 11, 214], ["wind", 3.29, 7.6, 166]]);
  assert.strictEqual(full.wind.long.ms, 9.5);
  let r = await report({ now: NOW, get: coast(["dd.weather.gc.ca"]) });
  assert.strictEqual(r.buoy.via, "NOAA");
  /* One source down leaves a hole with its name on it, never a made-up number. */
  r = await report({ now: NOW, get: coast(["geo.weather"]) });
  assert.deepStrictEqual([r.sea, r.wind, r.water, r.buoy.hs], [null, null, null, 4.1]);
  assert.ok(r.missing.some((s) => s.startsWith("swell")));
  r = await report({ now: NOW, get: coast(["code=wlo"]) });
  assert.strictEqual(r.tide.kind, "tables");
  r = await report({ now: NOW + 9 * HOUR, get: coast(["ndbc"]) });
  assert.strictEqual(r.buoy, null, "a buoy that went quiet hours ago is not today's sea");
}

/* ---- the endpoint: cached for everyone, and honest when there is nothing ---- */
{
  const api = need(path.join(ROOT, "api/skate-room.js")), real = globalThis.fetch;
  const call = () => new Promise((done) => { const res = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(s) { done({ status: this.statusCode, headers: this.headers, body: JSON.parse(s) }); } }; api({ method: "GET", url: "/api/skate-room?surf=1", query: { surf: "1" } }, res); });
  globalThis.fetch = coast();
  const now = Date.now; Date.now = () => NOW;
  let r = await call();
  assert.strictEqual(r.status, 200); assert.match(r.headers["cache-control"], /s-maxage=600/); assert.strictEqual(r.body.buoy.hs, 4.1);
  globalThis.fetch = coast(["water"]); r = await call();
  globalThis.fetch = coast(["dd.weather", "ndbc", "geo.weather", "iwls", "rss"]); r = await call();
  assert.strictEqual(r.status, 502); assert.match(r.headers["cache-control"], /no-store/);
  globalThis.fetch = real; Date.now = now;
}

/* ---- the sea on the beach ---- */
const day = (h, tp, dir, ms = 3, wd = 44, tide = S.MEAN_TIDE) => ({ live: true, water: 10, trains: [{ kind: "swell", h, tp, dir }], scale: 1, tide, wind: { long: { ms, dir: wd }, florencia: { ms, dir: wd } } });
const [LONG, FLO] = S.BREAKS, on = (q, b = LONG) => S.atBeach(q, b);
{
  assert.deepStrictEqual([LONG.face, FLO.face], [224, 215]);
  assert.ok(on(day(2, 14, 260)).H > on(day(1, 14, 260)).H && on(day(1, 16, 260)).H > on(day(1, 8, 260)).H, "bigger and longer swell breaks bigger");
  /* Komar and Gaughan by hand: 0.39 g^0.2 (T H^2)^0.4, less what the coast turns away. */
  const straight = on(day(2, 14, 224)).H, sum = 0.39 * 9.81 ** 0.2 * (14 * 4) ** 0.4;
  assert.ok(straight <= sum && straight > sum * 0.93, `${straight} against ${sum}`);
  assert.ok(on(day(3, 12, 10)).H < 0.5, "a north swell does not get into a beach that looks south-west");
  assert.ok(on(day(2, 14, 270)).right > on(day(2, 14, 270)).left && on(day(2, 14, 190)).left > on(day(2, 14, 190)).right, "a wave from the right of the beach peels the other way");
  assert.strictEqual(on(day(2, 14, 260, 6, 44)).wind, "offshore");
  assert.strictEqual(on(day(2, 14, 260, 6, 224)).wind, "onshore");
  assert.strictEqual(on(day(2, 14, 260, 1, 224)).wind, "calm");
  assert.ok(on(day(2, 14, 260, 10, 224)).chop > on(day(2, 14, 260, 10, 44)).chop * 2, "onshore wind ruins it, offshore holds it up");
  assert.deepStrictEqual([0, 90, 224, 359].map(S.compass), ["N", "E", "SW", "N"]);

  const live = S.reading(full, NOW);
  assert.ok(live.live && live.checked); close(live.scale, 4.1 / 4.05, 0.01, "scaled to the buoy"); assert.strictEqual(live.tide, 2.58);
  close(on(live).H, 4, 0.35, "the day this was built");
  /* No report: the usual for the month, and it says so. */
  const jan = S.reading(null, Date.UTC(2027, 0, 15)), jul = S.reading(null, Date.UTC(2027, 6, 15));
  assert.ok(!jan.live && !jul.live && on(jan).H > on(jul).H * 1.8);
}

/* ---- the waves ---- */
{
  const mk = (q) => { const b = new S.Break(LONG); b.tune(on(q)); return b; }, q = day(1.8, 14, 260), a = mk(q), b = mk(q);
  for (const t of [3, 512.4, 90210]) { a.set(t); b.set(t); assert.deepStrictEqual(a.waves, b.waves, "same report, same clock, same waves"); }
  /* The tide covers the sand. A beach falling one in twenty: a metre up is twenty metres in. */
  const low = mk(day(1.8, 14, 260, 3, 44, 1)), high = mk(day(1.8, 14, 260, 3, 44, 3));
  close(high.level - low.level, 2, 1e-9); close(high.edge - low.edge, 2 / S.BED, 1e-6);
  /* Heights are spread the way real ones are: the top third averages the size on the board. */
  const all = []; for (let t = 0; t < 9000; t += 5) { a.set(t); for (const w of a.waves) all[w.n - 0] = w.H; }
  const hs = Object.values(all).sort((x, y) => y - x), top = hs.slice(0, Math.floor(hs.length / 3)); close(top.reduce((s, v) => s + v, 0) / top.length / a.c.H, 1, 0.08, "top third");
  /* "Next wave in 9" is right: nine seconds on, it is there. And a lull between sets is not a flat day. */
  for (let t = 0; t < 900; t += 7) { a.set(t); const { w, secs } = a.next(0.45), n = w.n; assert.ok(secs < 14 * 9); a.set(t + secs); const v = a.waves.find((q) => q.n === n); assert.ok(v && Math.abs(v.X / v.Xb - 1.05) < 0.01, `${t}: wave ${n} said ${secs} s`); }
  const huge = mk(day(9, 18, 230)); let max = 0; for (let t = 0; t < 600; t++) { huge.set(t); for (const w of huge.waves) max = Math.max(max, w.h); } assert.ok(max <= S.BIGGEST + 1e-9 && max > 4);
}

/* ---- the browser's side of it ---- */
const park = buildPark();
{
  const s = new SurfReport(park, async () => full);
  assert.ok(!s.live && s.rows().every((r) => r[0] === "AVERAGE"), "before it answers, everything is marked as an average");
  await s.ask(NOW); assert.strictEqual(s.state, "live");
  const before = park.breaks[0].level; s.tick({ sea: {} }, NOW); assert.strictEqual(park.breaks[0].level, before, "the sea does not jump while someone is in it");
  s.tick({ sea: null }, NOW); close(park.breaks[0].level, S.SEA + 2.58 - S.MEAN_TIDE, 1e-9);
  const rows = s.rows(), tag = (w) => rows.find((r) => r[1] === w)[0];
  assert.deepStrictEqual(["Offshore", "Tide", "Swell", "Wind", "Water", "On the beach"].map(tag), ["MEASURED", "MEASURED", "FORECAST", "FORECAST", "FORECAST", "OUR MATHS"]);
  assert.match(rows.find((r) => r[1] === "Tide")[2], /^2\.6 m, falling to 1\.4 m at 12:20 pm$/); // 19:20 UTC, and BC is on UTC-7 in December too
  assert.match(rows.find((r) => r[1] === "On the beach")[2], /none tops 5 m/);
  assert.match(s.line("tofino"), /^today: \d\.\d m every 16 s/); assert.strictEqual(s.line("plaza"), "");
  s.report = { ...full, buoy: null, tide: { ...full.tide, kind: "tables" }, wind: null }; assert.deepStrictEqual(s.rows().slice(0, 2).map((r) => r[0]), ["NO DATA", "FORECAST"]); assert.ok(s.rows().some((r) => r[1] === "Wind" && r[0] === "NO DATA"));
  s.get = async () => { throw new Error("offline"); }; await s.ask(NOW + HOUR); assert.strictEqual(s.state, "old");
  s.asked = NOW + 7 * HOUR; s.tick({ sea: null }, NOW + 7 * HOUR); assert.ok(!s.live && s.state === "none", "yesterday's surf is not today's");
}

/* ---- riding ---- */
const STYLE = {
  trim: () => ({}),
  mash: (sk, s, r) => { if (r() < 0.04) s.k = { x: Math.floor(r() * 3) - 1, y: Math.floor(r() * 3) - 1, jump: r() < 0.4, flip: r() < 0.3, grab: r() < 0.3, grind: r() < 0.3 }; return s.k || {}; },
  lips: (sk, s) => { const d = s.side; if (s.q < 0.2) s.up = 1; if (s.q > 0.97) s.up = 0; return { y: 1, x: s.up ? (Math.sin(s.phi) < 0.8 ? d : 0) : Math.sin(s.phi) > -0.7 ? -d : 0 }; },
  fly: (sk, s) => { if (s.mode === "air") return { grab: s.vy > -4 }; const d = s.side; if (s.q < 0.2) s.up = 1; if (s.q > 0.99) s.up = 0; return { y: 1, jump: !!s.up && s.q < 0.93, x: s.up ? (Math.sin(s.phi) < 0.8 ? d : 0) : Math.sin(s.phi) > -0.7 ? -d : 0 }; },
  tube: (sk, s) => ({ grind: s.t > 0.6, y: s.ahead > 2.2 ? -1 : s.ahead < -1 ? 1 : 0 }),
  nose: (sk, s) => ({ flip: s.t > 1, y: sk.manual ? (sk.manual.bal > 0.1 ? -1 : sk.manual.bal < -0.1 ? 1 : 0) : 0 }),
};
/* The same with nothing but the stick, jump and the one trick button. */
Object.assign(STYLE, {
  xtube: (sk, s) => ({ trick: s.tube > 0 || (s.t > 0.6 && s.ahead < 4.5), y: s.ahead > 2.2 ? -1 : s.ahead < -1 ? 1 : 0 }),
  xnose: (sk, s) => ({ trick: s.t > 1, y: STYLE.nose(sk, s).y }),
  xfloat: (sk, s) => ({ ...STYLE.lips(sk, s), trick: s.float > 0 || (s.q > 0.86 && Math.sin(s.phi) > 0.5) }),
  xfly: (sk, s) => (s.mode === "air" ? { trick: s.vy > -4 } : STYLE.fly(sk, s)),
});
function session(q, id, style, secs, seed = 5) {
  const one = style[0] === "x", easy = {};
  for (const b of park.breaks) b.tune(S.atBeach(q, b));
  const brk = park.breaks.find((b) => b.id === id), ev = [], r = seeded(seed), out = { ev, names: {}, sent: 0 };
  let sc = null, t = 1000 + seed * 137, was = {}, mode = null;
  const sk = new Skater(park, (n, d) => { sc.on(n, d); ev.push(n); if (n === "trick") out.names[d.name] = 1; if (n === "bail") out.names["bail:" + d] = 1; }, seeded(seed));
  sc = new Score(sk, () => {});
  brk.set(t); sk.reset(spawnAt(SPOTS.find((s) => s.id === brk.spot)));
  const mate = new Track();
  for (let i = 0; i < secs * 120; i++) {
    t += 1 / 120; brk.set(t);
    const s = sk.sea, z0 = sk.p.z; let k;
    if (!s) k = { y: sk.f.x < -0.3 ? 1 : 0, x: sk.f.x > -0.9 ? 1 : 0 };
    else if (s.mode === "ride" || s.mode === "air") k = STYLE[style](sk, s, r);
    else if (style === "mash" && r() < 0.5) k = STYLE.mash(sk, s, r);
    else {
      const d = brk.edge - sk.p.x, w = brk.waves.find((v) => brk.crest(v, z0) < sk.p.x + 0.5), dw = w ? sk.p.x - brk.crest(w, z0) : 99, L = w ? { ...brk.look(w, z0) } : null, go = brk.waves.find((v) => brk.crest(v, z0) < sk.p.x - 1 && v.H > brk.c.H * 0.45);
      const pk = go ? go.peaks.reduce((a, c) => (Math.abs(c - z0) < Math.abs(a - z0) ? c : a)) : brk.mid, dz = pk + 3 - z0;
      if (L && L.broken && dw < w.h * 1.6 + 1) k = { grind: true, y: 1 };
      else if (w && w.H > brk.c.H * 0.45 && w.X < w.Xb * 1.5 + 6 && dw < 13 && !L.broken && L.ahead < 16) k = { y: -1 };
      else k = { y: d < (brk.c.H * 0.85) / 0.039 ? 1 : 0, x: Math.abs(dz) > 3 ? -Math.sign(dz) : 0 };
    }
    const inp = { ...IDLE, ...k };
    for (const b of ["jump", "flip", "grab", "grind"]) { inp[b] = !!k[b]; inp[b + "P"] = !!k[b] && !was[b]; }
    if (one) { inp.trick = !!(k.trick || k.grind); inp.trickP = inp.trick && !was.trick; inp.grind = inp.grindP = false; k.trick = inp.trick; }
    inp.jumpR = !k.jump && !!was.jump; was = { ...k };
    if (one) trick(inp, sk, easy);
    sk.step(1 / 120, inp); sc.tick(1 / 120);
    const { p } = sk;
    assert.ok([p.x, p.y, p.z, sk.speed, sk.f.x, sk.n.y].every(Number.isFinite), `${style} ${i}: not a number`);
    if (sk.sea) {
      assert.ok(p.z > brk.z0 && p.z < brk.z1 && p.x > WORLD[0] && p.x < brk.edge + 2, `${style} ${i}: swam off the edge at ${p.x} ${p.z}`);
      assert.ok(p.y > brk.level - 2.6 && p.y < brk.level + S.BIGGEST + 6, `${style} ${i}: at ${p.y} in a sea at ${brk.level}`);
      assert.ok(!sk.fakie && sk.state !== 2);
      /* What it says its speed is has to be how far it went: the others in the room draw from that. */
      if (mode && sk.sea.mode === mode && mode === "air") assert.ok(sk.v.length() < 40, `${style} ${i}: ${mode} at ${sk.v.length()} m/s`);
      /* What the others in the room are sent. */
      if (i % 40 === 0) {
        const row = pack(sk, 1e6 + i * 8.3); assert.ok(valid(row), JSON.stringify(row)); mate.rows = []; mate.at = 0; mate.add([row], 1e6 + i * 8.3 + 50); mate.step(0, 1e6 + i * 8.3 + 50); out.sent++;
        assert.strictEqual(mate.wet && mate.wet.mode, sk.sea.mode); assert.strictEqual(mate.tow, null); assert.strictEqual(mate.safe, null);
        if (sk.sea.mode === "ride") close(mate.wet.q, Math.max(0, Math.min(1, sk.sea.q)), 0.011);
      }
      mode = sk.sea.mode;
    }
  }
  return { ...out, score: sc.score, stats: sc.stats, sk, n: (e) => ev.filter((x) => x === e).length };
}
{
  const clean = day(1.6, 14, 265, 4, 44), solid = day(2.6, 15, 255, 5, 60), small = day(0.9, 9, 270, 3, 290, 1.2), junk = day(2.4, 8, 200, 12, 200, 3.4), seen = {};
  const go = (q, id, st, secs, seed) => { const r = session(q, id, st, secs, seed); Object.assign(seen, r.names); return r; };
  let r = go(clean, "long", "trim", 150);
  assert.ok(r.n("catch-wave") >= 2 && r.stats.sand >= 1 && r.n("bail") === 0, "standing there gets you to the beach on a good day");
  assert.ok(r.n("ashore") >= 1 && r.n("wade") >= 2, "and then you can go back out");
  /* Nobody should sit out there bored: whatever the day, if there is surf, two minutes is enough to be riding. */
  for (const q of [clean, solid, small, junk, S.reading(full, NOW)]) for (const id of ["long", "florencia"]) for (const seed of [5, 6, 7]) { r = go(q, id, "trim", 120, seed); assert.ok(r.stats.waves >= 1, `${id} ${seed}: no waves in two minutes`); }
  r = go(clean, "florencia", "lips", 120); assert.ok(r.stats.waves >= 2 && r.score > 1000, "florencia " + r.score);
  r = go(clean, "long", "fly", 120); assert.ok(r.names.Punt && r.names.Indy && r.score > 3000);
  r = go(solid, "long", "tube", 120); assert.ok(r.names["Tube Ride"]);
  r = go(small, "long", "nose", 200); assert.ok(r.names["Hang Ten"] && !r.names["Tube Ride"], "no tubes in small onshore surf");
  go(solid, "long", "lips", 150); go(junk, "long", "lips", 120);
  for (const [q, id, seed] of [[solid, "long", 11], [junk, "florencia", 12], [small, "florencia", 13], [clean, "long", 14]]) go(q, id, "mash", 100, seed);
  /* One button does all of it, and which thing it does is the one you meant. */
  r = go(solid, "long", "xtube", 120); assert.ok(r.names["Tube Ride"] && r.n("ducked") >= 1 && !r.names["Hang Five"], "X by the foam: " + Object.keys(r.names));
  r = go(small, "long", "xnose", 200); assert.ok(r.names["Hang Ten"] && !r.names["Hand Drag"], "X on the open face: " + Object.keys(r.names));
  r = go(clean, "long", "xfly", 150); assert.ok(r.names.Punt && r.stats.waves >= 2, "X in the air: " + Object.keys(r.names)); assert.ok(Object.keys(r.names).some((n) => allTricks().some((t) => t.name === n) && !Object.values(SURF).some((t) => t.name === n)), "a flip or a grab off the lip: " + Object.keys(r.names));
  r = go(solid, "long", "xfloat", 200, 6); assert.ok(r.names.Floater, "X at the top: " + Object.keys(r.names));
  assert.ok(seen["bail:foam"], "the white water gets somebody");
  r = go(day(0.08, 6, 280), "long", "trim", 120); assert.strictEqual(r.stats.waves, 0, "flat is flat");
  assert.strictEqual(park.breaks[0].next(), null);
  const book = new Set(allTricks().map((t) => t.name)); for (const k of Object.values(SURF)) assert.ok(book.has(k.name), k.name);
  for (const k of ["Drop In", "Off the Lip", "Hand Drag", "Hang Five", "All the Way In"]) assert.ok(seen[k], "never saw a " + k);
  console.log("ridden:", Object.keys(seen).filter((k) => Object.values(SURF).some((t) => t.name === k)).join(", "));

  /* Put back on dry land, nothing of the sea is left. */
  const sk = r.sk; sk.reset(spawnAt(SPOTS[0])); assert.ok(!sk.sea && sk.state === GROUND);
}
console.log("skate surf: ok");
