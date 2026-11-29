"use strict";
const assert = require("assert");
const rom = require("../js/cc-rom");
const ccrom = require("./site/pages/ccrom");
const catalog = require("../data/catalog.json");

const html = ccrom();
assert.ok(html.includes('href="/cc-rom"'), "special menu links to CC-ROM");
assert.ok(html.includes("CC-ROM…"), "menu item uses the desk-accessory ellipsis");
const special = html.slice(html.indexOf("menu--special"), html.indexOf("menu--special") + 700);
assert.ok(special.indexOf("/cc-rom") < special.indexOf("Clean Up"), "CC-ROM sits above Clean Up");
assert.ok(html.includes("/js/cc-rom.js"), "page loads the game");
assert.ok(html.includes('id="cromCanvas"'), "page has the playfield");

const game = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
assert.ok(!/music|catalogue|shuffle|record|track/i.test(game), "game copy stays a game");
const gameJs = require("fs").readFileSync(require("path").join(__dirname, "../js/cc-rom.js"), "utf8");
const copy = (gameJs.match(/textContent = "[^"]*"/g) || []).join(" ");
assert.ok(!/music|catalogue|shuffle|record|track/i.test(copy), "dialog copy stays a game");

const pile = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
rom.shuffle(pile);
assert.strictEqual(pile.map((x) => x.id).sort().join(","), "a,b,c,d");

const tracks = rom.collectTracks(catalog, false);
assert.ok(tracks.length >= 40, "background pile, got " + tracks.length);
tracks.forEach((t) => assert.ok(t.src.indexOf("/api/bandcamp-stream?") === 0 && t.src.indexOf("pipe=1") > 0, t.key));

const local = rom.collectTracks({
  releases: [
    { id: "demo", page: "/demo", tracks: [{ id: "t1", bandcampTrackId: 1, preview: "previews/demo/01.mp3" }, { id: "t2" }] },
    { id: "off", tracks: [{ id: "x", bandcampTrackId: 2 }] },
  ],
}, true);
assert.strictEqual(local.length, 1);
assert.strictEqual(local[0].src, "/previews/demo/01.mp3");

console.log("cc-rom ok (" + tracks.length + " tracks)");
