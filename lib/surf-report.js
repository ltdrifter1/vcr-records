/**
 * What the sea is doing around Vancouver Island right now, for Shred or Die.
 *
 * Measured:  La Perouse Bank buoy (46206), Environment and Climate Change Canada, hourly; NOAA's copy of it if that is down
 *            Tofino tide gauge (08615), Canadian Hydrographic Service
 * Forecast:  swell and wind waves (GDWPS), wind at each beach (HRDPS), water temperature (CIOPS-West), all ECCC
 * Warnings:  ECCC marine forecast, West Coast Vancouver Island South
 *
 * Every part carries its own time, and is null if its source did not answer. Nothing is filled in or guessed here.
 */
const GEOMET = "https://geo.weather.gc.ca/geomet";
const DATAMART = "https://dd.weather.gc.ca/today/observations/swob-ml/marine/moored-buoys";
const NDBC = "https://www.ndbc.noaa.gov/data/realtime2/46206.txt";
const TIDES = "https://api-iwls.dfo-mpo.gc.ca/api/v1/stations/5cebf1e23d0f4a073c4bc07c/data";
const WARNINGS = "https://weather.gc.ca/rss/marine/16200_e.xml";

const BUOY = [48.835, -125.998];
const OFFSHORE = [49.0, -126.25]; // open water, deep enough that the bottom has not touched the swell yet
const BEACH = { long: [49.05, -125.74], florencia: [48.99, -125.64] };
/* Winds for the rest of the coast: Cape Scott, Port Renfrew, and the Strait of Georgia off Comox, which is all the east side gets. */
const COAST = { north: [50.66, -128.45], south: [48.53, -124.48], strait: [49.75, -124.8] };
/* Open water off each end, to compare with OFFSHORE. */
const ENDS = { north: [50.6, -128.9], south: [48.45, -124.95] };
const HOUR = 3600e3, STALE = 4 * HOUR;

const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(+v) ? null : +v);
const round = (v, k = 100) => (v === null ? null : Math.round(v * k) / k);

async function report({ now = Date.now(), get = fetch, wait = 6000 } = {}) {
  const end = Date.now() + 9000; // all of it, however many of them are slow: what has not come by then is missing
  const ask = async (url) => {
    const r = await get(url, { headers: { "User-Agent": "surf-report/1.0" }, signal: AbortSignal.timeout(Math.max(1, Math.min(wait, end - Date.now()))) });
    if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
    return r;
  };
  const missing = [];
  const part = (name, p) => p.catch((e) => { missing.push(`${name}: ${e.message}`); return null; });

  const hour = Math.round(now / HOUR) * HOUR;
  /* One number off one forecast map. */
  const at = async (layer, [lat, lon]) => {
    const d = 0.05, q = new URLSearchParams({
      SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetFeatureInfo", LAYERS: layer, QUERY_LAYERS: layer, CRS: "EPSG:4326",
      BBOX: [lat - d, lon - d, lat + d, lon + d].map((v) => v.toFixed(4)).join(","), WIDTH: 3, HEIGHT: 3, I: 1, J: 1, INFO_FORMAT: "application/json", TIME: iso(hour),
    });
    const p = ((await (await ask(`${GEOMET}?${q}`)).json()).features || [])[0];
    const v = num(p && p.properties && p.properties.value);
    return { v: v === null || Math.abs(v) > 9000 ? null : v, run: p && p.properties ? p.properties.dim_reference_time : null };
  };

  const [buoy, tide, sea, long, florencia, water, warning, north, south, strait, reach] = await Promise.all([
    part("buoy", buoyNow(ask, now)),
    part("tide", tideNow(ask, now)),
    part("swell", swell(at, hour)),
    part("wind", wind(at, BEACH.long, hour)),
    part("wind", wind(at, BEACH.florencia, hour)),
    part("water", at("CIOPS-West_2km_SeaWaterPotentialTemp_0.5m", [49.02, -125.76]).then(({ v }) => { if (v === null) throw new Error("no value"); return { c: round(v > 200 ? v - 273.15 : v, 10), t: iso(hour) }; })),
    part("warning", ask(WARNINGS).then((r) => r.text()).then(warn)),
    ...["north", "south", "strait"].map((k) => part("wind " + k, wind(at, COAST[k], hour))),
    part("reach", ends(at)),
  ]);
  return { at: iso(now), buoy, tide, sea, wind: long || florencia || north || south || strait ? { long, florencia, north, south, strait } : null, reach, water, warning: warning || null, missing };
}

async function wind(at, where, hour) {
  const [s, d] = await Promise.all([at("HRDPS-WEonG_2.5km_WindSpeed", where), at("HRDPS-WEonG_2.5km_WindDir", where)]);
  if (s.v === null || d.v === null) throw new Error("no value");
  return { ms: round(s.v, 10), dir: Math.round(d.v), t: iso(hour) };
}

/* How big the sea is off each end of the coast, against the middle. */
async function ends(at) {
  const L = "GDWPS_25km_HTSGW_PT1H", [m, n, s] = await Promise.all([OFFSHORE, ENDS.north, ENDS.south].map((p) => at(L, p)));
  if (!(m.v > 0.1)) throw new Error("no value");
  const k = (q) => (q.v > 0.05 ? round(Math.max(0.4, Math.min(1.6, q.v / m.v))) : 1);
  return { north: k(n), south: k(s) };
}

/* Up to three trains of waves crossing each other: two swells and whatever the local wind is making. */
async function swell(at, hour) {
  const layer = (n) => `GDWPS_25km_${n}_PT1H`;
  const train = async (kind, h, tp, dir) => {
    const [a, b, c] = await Promise.all([h, tp, dir].map((n) => at(layer(n), OFFSHORE)));
    return a.v > 0.05 && b.v > 1 && c.v !== null ? { kind, h: round(a.v), tp: round(b.v, 10), dir: Math.round(c.v) } : null;
  };
  const [total, there, ...parts] = await Promise.all([
    at(layer("HTSGW"), OFFSHORE), at(layer("HTSGW"), BUOY),
    train("swell", "SWHFSWEL", "PWPFSWEL", "MWDFSWEL"), train("swell", "SWHSSWEL", "PWPSSWEL", "MWDSSWEL"), train("wind", "WVHGT", "PPERWW", "WVDIR"),
  ]);
  const trains = parts.filter(Boolean);
  if (total.v === null || !trains.length) throw new Error("no value");
  return { hs: round(total.v), atBuoy: round(there.v), trains, t: iso(hour), run: total.run };
}

async function buoyNow(ask, now) {
  let b = null, why = null;
  try { b = await datamart(ask, now); } catch (e) { why = e; }
  if (!b) b = ndbc(await (await ask(NDBC)).text());
  if (!b) throw why || new Error("no reading");
  if (now - Date.parse(b.t) > STALE) throw new Error("last heard from " + b.t);
  return b;
}

async function datamart(ask, now) {
  for (const day of [now, now - 24 * HOUR]) {
    const dir = `${DATAMART}/${iso(day).slice(0, 10).replace(/-/g, "")}/4600206/`;
    let page = "";
    try { page = await (await ask(dir)).text(); } catch (e) { if (day !== now) throw e; continue; } // just after midnight there is no folder yet
    const last = [...new Set(page.match(/\d{4}-\d\d-\d\d-\d{4}-4600206-AUTO-swob\.xml/g) || [])].sort().pop();
    if (last) return swob(await (await ask(dir + last)).text());
  }
  return null;
}

/* ECCC's hourly buoy report. */
function swob(xml) {
  const v = (n) => { const m = xml.match(new RegExp(`<element name="${n}"[^>]*?value="([^"]*)"`)); return m && m[1] !== "MSNG" ? m[1] : null; };
  const hs = num(v("avg_sig_wave_hgt_pst20mts")), t = v("date_tm"), ms = num(v("avg_wnd_spd_pst10mts"));
  if (hs === null || !t) return null;
  return { hs, tp: num(v("pk_wave_pd_pst20mts")), dir: num(v("avg_pk_wave_dir_pst20mts")), max: num(v("max_wave_hgt_pst20mts")), wind: ms === null ? null : round(ms / 3.6, 10), windDir: num(v("avg_wnd_dir_pst10mts")), t: iso(Date.parse(t)), via: "ECCC" };
}

/* NOAA's copy: the newest line with a wave height in it. */
function ndbc(text) {
  for (const l of text.split("\n")) {
    if (!l || l[0] === "#") continue;
    const f = l.trim().split(/\s+/), n = (i) => (f[i] === "MM" ? null : num(f[i]));
    if (n(8) === null) continue;
    return { hs: n(8), tp: n(9), dir: n(11), max: null, wind: n(6), windDir: n(5), t: iso(Date.UTC(f[0], f[1] - 1, f[2], f[3], f[4])), via: "NOAA" };
  }
  return null;
}

async function tideNow(ask, now) {
  const get = async (code, from, to, res) => (await (await ask(`${TIDES}?time-series-code=${code}&from=${iso(from)}&to=${iso(to)}${res ? "&resolution=" + res : ""}`)).json()).map((r) => ({ t: iso(Date.parse(r.eventDate)), m: num(r.value) })).filter((r) => r.m !== null);
  const [seen, turns] = await Promise.all([get("wlo", now - 3 * HOUR, now, "FIFTEEN_MINUTES").catch(() => []), get("wlp-hilo", now - 7 * HOUR, now + 14 * HOUR)]);
  let last = seen[seen.length - 1], kind = "gauge";
  if (!last) { const p = await get("wlp", now - HOUR, now, "FIFTEEN_MINUTES"); last = p[p.length - 1]; kind = "tables"; }
  if (!last) throw new Error("no reading");
  const i = turns.findIndex((q) => Date.parse(q.t) > now), next = i < 0 ? null : turns[i], other = i > 0 ? turns[i - 1] : turns[i + 1];
  return { m: round(last.m), t: last.t, kind, next: next ? { ...next, high: !other || next.m > other.m } : null };
}

function warn(xml) {
  const t = [...xml.matchAll(/<title>([^<]*)<\/title>/g)].map((m) => m[1].trim()).find((s) => /\b(WARNING|WATCH)\b.*IN EFFECT/i.test(s) && !/^no /i.test(s));
  return t ? t.replace(/\s+IN EFFECT.*$/i, "").toUpperCase() : null;
}

module.exports = { report, swob, ndbc, warn };
