"use strict";
/* The station: gapless, the same for everybody, and in the right style at the right hour. */
const assert = require("assert");
const R = require("../js/radio.js");
const catalog = require("../data/catalog.json");

const HOUR = 36e5;
const at = (iso) => Date.parse(iso);
const start = at("2026-12-28T12:00:00Z"); // a Monday, the top of a week

const list = R.order(catalog, start + HOUR, start + 7 * 24 * HOUR).slice();
assert(list.length > 1000);
assert.strictEqual(list[0].at, start);
/* A style where one record is more than half of the tunes cannot help repeating it. */
const thin = {};
for (const s of R.SHOWS) {
  const n = {};
  let all = 0;
  for (const r of catalog.releases) if (!s.genres || s.genres.includes(r.genre)) for (const t of r.tracks) if (t.duration >= 40) { n[r.id] = (n[r.id] || 0) + 1; all++; }
  thin[s.id] = Math.max(0, ...Object.values(n)) * 2 > all;
}
let same = 0, fair = 0;
for (let i = 1; i < list.length; i++) {
  assert.strictEqual(list[i].at, list[i - 1].end, "no gap and no overlap");
  const s = list[i].show;
  if (!thin[s.id]) { fair++; if (list[i].release === list[i - 1].release) same++; }
  assert(!s.genres || s.genres.includes(list[i].release.genre), `${list[i].track.title} does not belong on ${s.name}`);
}
assert(fair > 500);
assert(same / fair < 0.06, "the same record twice running should be rare");

/* A second listener, whose browser asked at a different moment, gets the same list. */
delete require.cache[require.resolve("../js/radio.js")];
const other = require("../js/radio.js");
const t = start + 3.4 * 24 * HOUR;
other.on(catalog, start + 9 * HOUR, 20);
const a = R.on(catalog, t), b = other.on(catalog, t);
assert.strictEqual(a.slot.track.id, b.slot.track.id);
assert.strictEqual(a.offset, b.offset);
assert(a.offset < (a.slot.end - a.slot.at) / 1000);

/* Hours are Cumberland's, summer and winter. */
assert.strictEqual(R.showAt(at("2027-01-06T10:00:00Z")).id, "jungle"); // 02:00 PST
assert.strictEqual(R.showAt(at("2027-07-07T09:00:00Z")).id, "jungle"); // 02:00 PDT
assert.strictEqual(R.showAt(at("2027-01-03T18:00:00Z")).id, "slow");   // Sunday 10:00
assert.strictEqual(R.showAt(at("2027-01-05T02:00:00Z")).id, "garage"); // Monday 18:00

/* Every hour of the week has a show. */
for (const d of R.week()) assert.strictEqual(d.shows.reduce((n, s) => n + s.to - s.from, 0), 24);

console.log("radio ok");
