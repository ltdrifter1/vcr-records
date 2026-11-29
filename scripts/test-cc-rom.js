"use strict";
const assert = require("assert");
const rom = require("../js/cc-rom");
const ccrom = require("./site/pages/ccrom");
const catalog = require("../data/catalog.json");

const html = ccrom();
assert.ok(html.includes('href="/cc-rom"'), "special menu links to CC-ROM");
assert.ok(html.includes("CC-ROM…"), "menu item uses the desk-accessory ellipsis");
assert.ok(html.includes('class="menu menu--special"'), "item lives in the Special menu");
assert.ok(html.includes("/js/cc-rom.js"), "page loads the game");
assert.ok(html.includes('id="cromCanvas"'), "page has the playfield");
assert.ok(html.includes("shuffled"), "page says the catalogue is shuffled");
const special = html.slice(html.indexOf("menu--special"), html.indexOf("menu--special") + 700);
assert.ok(special.indexOf("/cc-rom") < special.indexOf("Clean Up"), "CC-ROM sits above Clean Up");

const one = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
const copy = one.map((x) => x.id);
rom.shuffle(one);
assert.strictEqual(one.map((x) => x.id).sort().join(","), copy.sort().join(","));
assert.deepStrictEqual(rom.shuffle([{ id: "only" }]).map((x) => x.id), ["only"]);

const tracks = rom.collectTracks(catalog, false);
assert.ok(tracks.length >= 40, "catalogue yields a shuffle pile, got " + tracks.length);
tracks.forEach((t) => {
  assert.ok(t.src.indexOf("/api/bandcamp-stream?") === 0, t.key);
  assert.ok(t.src.indexOf("pipe=1") > 0, t.key);
  assert.ok(t.page.charAt(0) === "/", t.key);
  assert.ok(t.title, t.key);
});
const keys = {};
tracks.forEach((t) => {
  assert.ok(!keys[t.key], "duplicate " + t.key);
  keys[t.key] = 1;
});

const local = rom.collectTracks({
  releases: [
    {
      id: "demo",
      page: "/demo",
      title: "Demo",
      artist: "L.T. Drifta",
      catalogue: "CC001",
      coverThumb: "demo-cover.webp",
      tracks: [
        { id: "t1", title: "One", bandcampTrackId: 1, preview: "previews/demo/01.mp3" },
        { id: "t2", title: "Quiet" },
      ],
    },
    { id: "off", title: "Off", tracks: [{ id: "x", bandcampTrackId: 2 }] },
  ],
}, true);
assert.strictEqual(local.length, 1);
assert.strictEqual(local[0].src, "/previews/demo/01.mp3");
assert.strictEqual(local[0].artist, "LT Drifta");
assert.strictEqual(local[0].cover, "/demo-cover.webp");
assert.strictEqual(rom.sleevesFrom(local).length, 1);

let differed = 0;
for (let n = 0; n < 8; n++) {
  const pile = tracks.map((t) => t.key);
  rom.shuffle(pile);
  if (pile.join("|") !== tracks.map((t) => t.key).join("|")) differed += 1;
}
assert.ok(differed >= 5, "shuffle actually reorders the catalogue");

console.log("cc-rom ok (" + tracks.length + " tracks)");
