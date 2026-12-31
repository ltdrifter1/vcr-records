"use strict";
/* The Decks, without a browser: sync, scratch, rewind, kills, and a mix that
   comes back out of a link sounding the same as it went in. */
const assert = require("assert");
const { Decks, OP } = require("../js/decks/engine.js");
const mix = require("../js/decks/mix.js");
const dj = require("../data/dj.json");
const SR = 44100;

/* A record that is only clicks, dead on the beat. */
function clicks(bpm, first, seconds) {
  const pcm = new Int16Array(SR * seconds * 2);
  for (let b = 0; ; b++) {
    const at = Math.round((first + (b * 60) / bpm) * SR);
    if (at + 60 >= SR * seconds) break;
    for (let i = 0; i < 60; i++) pcm[(at + i) * 2] = pcm[(at + i) * 2 + 1] = 20000 * Math.cos(i / 3) * (1 - i / 60);
  }
  return pcm;
}
function run(d, seconds) {
  const n = Math.round((seconds * SR) / 128), out = new Float32Array(n * 128), L = new Float32Array(128), R = new Float32Array(128);
  for (let i = 0; i < n; i++) { d.fill(L, R); out.set(L, i * 128); }
  return out;
}
/* When the clicks are heard, in seconds. */
function heard(out) {
  const at = [];
  for (let i = 0; i < out.length; i++) if (Math.abs(out[i]) > 0.12) { at.push(i / SR); i += SR * 0.03; }
  return at;
}
function pair(a, b) {
  const d = new Decks(SR);
  d.give("a", clicks(a[0], a[1], 60), SR, a);
  d.give("b", clicks(b[0], b[1], 60), SR, b);
  d.act(OP.load, 0, "a"); d.act(OP.load, 1, "b");
  return d;
}

const waited = [];
/* Sync: 128 against 124, dropped at a silly moment, lands on the beat. */
for (const [a, b] of [[[128, 0.21], [124, 0.4]], [[174, 0.1], [87, 0.3]], [[87, 0], [170, 0.05]], [[134, 0.2], [132.431, 0.01]]]) {
  const d = pair(a, b);
  d.act(OP.play, 0); run(d, 3.137);
  d.act(OP.sync, 1, 1); d.act(OP.play, 1);
  waited.push(d.decks[1].armed > 0);
  let w = 0;
  while (d.decks[1].armed && w < 4) { run(d, 0.01); w += 0.01; }
  run(d, 1);
  const f = d.match(1), bar = (((d.decks[1].pos - b[1]) * b[0]) / 60 - (((d.decks[0].pos - a[1]) * a[0]) / 60) * f.m) / 4;
  assert(Math.abs(bar - Math.round(bar)) < 0.002, "on the one");
  assert(Math.abs(d.off(1, d.match(1).m)) < 0.0005, `${a[0]} and ${b[0]} are in step`);
  d.act(OP.fader, 1, 1000); run(d, 0.2);
  const beats = heard(run(d, 6)), gap = (60 / b[0]) / d.decks[1].pitch;
  for (let i = 1; i < beats.length; i++) assert(Math.abs(beats[i] - beats[i - 1] - gap) < 0.0015, "steady");
  /* The one it follows speeds up, and it stays with it. */
  d.act(OP.pitch, 0, 10300); run(d, 2);
  assert(Math.abs(d.off(1, d.match(1).m)) < 0.001, "keeps up when the other deck moves");
}
assert(waited.includes(true) && waited.includes(false), "early waits for the bar, late goes straight in");
/* Too far apart is refused, not forced. */
{
  const d = pair([98, 0], [136, 0]);
  d.act(OP.play, 0); d.act(OP.sync, 1, 1);
  assert.strictEqual(d.decks[1].sync, false);
}
/* A rewind goes back to the cue, waits, and drops. */
{
  const d = pair([174, 0], [174, 0]);
  d.act(OP.cue, 0, 500); d.act(OP.seek, 0, 500); d.act(OP.play, 0); run(d, 8);
  d.act(OP.pull, 0, 0); run(d, 0.5);
  assert(d.decks[0].rate < -3, "spinning back");
  let t = 0;
  while (d.decks[0].pull && t < 4) { run(d, 0.01); t += 0.01; }
  assert(t < 3 && d.decks[0].on && Math.abs(d.decks[0].pos - 0.5) < 0.05, "back at the cue and playing");
}
/* A hand on the record can take it backwards. */
{
  const d = pair([120, 0], [120, 0]);
  d.act(OP.seek, 0, 10000); d.act(OP.play, 0); run(d, 1);
  const was = d.decks[0].pos;
  d.act(OP.hold, 0, -200); run(d, 0.5);
  assert(d.decks[0].pos < was - 0.8);
  d.act(OP.drop, 0); run(d, 0.3);
  assert(d.decks[0].rate > 0.95);
}
/* Kills: a bass note goes, a high one stays. Flat, the mixer is transparent. */
{
  const tone = (hz) => { const p = new Int16Array(SR * 4); for (let i = 0; i < SR * 2; i++) p[i * 2] = p[i * 2 + 1] = 12000 * Math.sin((2 * Math.PI * hz * i) / SR); return p; };
  const level = (hz, kill) => {
    const d = new Decks(SR);
    d.give("t", tone(hz), SR); d.act(OP.load, 0, "t"); d.act(OP.fader, 0, 0);
    if (kill != null) d.act(kill, 0, 0);
    d.act(OP.play, 0); run(d, 0.6);
    return Math.max(...run(d, 0.4));
  };
  const flat = level(60);
  for (const hz of [60, 250, 1000, 2500, 8000]) assert(Math.abs(level(hz) / flat - 1) < 0.03, `flat at ${hz}`);
  assert(level(60, OP.low) < flat * 0.02, "bass gone");
  assert(level(8000, OP.low) > flat * 0.97, "hats stay");
  assert(level(8000, OP.high) < flat * 0.02, "hats gone");
}
/* A mix: played, recorded, packed into a link, unpacked, played again. */
(async () => {
  const d = pair([128, 0.21], [124, 0.4]);
  d.act(OP.play, 0); run(d, 1.3);
  d.record();
  const live = [run(d, 4)];
  const then = (op, i, v, s) => { d.act(op, i, v); live.push(run(d, s)); };
  then(OP.sync, 1, 1, 0.2); then(OP.low, 1, 0, 0.3); then(OP.play, 1, null, 4.01); then(OP.fader, 0, 700, 1);
  then(OP.low, 0, 0, 0.1); then(OP.low, 1, 100, 3); then(OP.hold, 1, -140, 0.2); then(OP.drop, 1, null, 2); then(OP.pull, 1, 0, 3);
  then(OP.pitch, 0, 9500, 1); then(OP.stop, 0, null, 2);
  const log = d.finish();
  const text = await mix.toText("Señor 'Mix' <b>", log);
  assert(/^[zr][\w-]+$/.test(text) && text.length < 400, "small enough for a link: " + text.length);
  const back = await mix.fromText(text);
  assert.deepStrictEqual(back.log, log);
  assert.strictEqual(back.name, "Señor 'Mix' <b>");
  assert.deepStrictEqual(mix.tracklist(log, OP).map((x) => x.id), ["a", "b"]);

  const p = new Decks(SR);
  p.replay(back.log);
  run(p, 1);                                   /* nothing to play yet: it waits */
  assert.strictEqual(p.asked, "a");
  assert.strictEqual(p.state().t, 0);
  p.give("a", clicks(128, 0.21, 60), SR, [128, 0.21]);
  p.give("b", clicks(124, 0.4, 60), SR, [124, 0.4]);
  const again = heard(run(p, 23)), first = heard(Float32Array.from(live.flatMap((x) => Array.from(x))));
  const steady = first.filter((t) => t < 12);
  let worst = 0;
  steady.forEach((t) => { worst = Math.max(worst, Math.min(...again.map((u) => Math.abs(u - t)))); });
  assert(steady.length > 15 && worst < 0.004, `the same beats at the same times (${(worst * 1000).toFixed(2)} ms)`);
  assert(p.ended && !p.plan);

  for (const bad of ["", "z", "zAAAA", "r____", "x123", "zz<script>", "r" + "gICA".repeat(50)]) await assert.rejects(mix.fromText(bad), undefined, bad);

  /* Every grid on file is one the decks can use. */
  let grids = 0;
  for (const [id, x] of Object.entries(dj)) if (x.beat) {
    grids++;
    assert(Math.round(x.beat[0]) === x.bpm && x.beat[1] > -0.12 && x.beat[1] < 60 / x.beat[0] + 0.01, id);
  }
  assert(grids > 40);
  console.log(`decks ok (${grids} grids, replay within ${(worst * 1000).toFixed(2)} ms, ${text.length} letters)`);
})().catch((e) => { console.error(e); process.exit(1); });
