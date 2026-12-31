#!/usr/bin/env node
/* Nothing in the Visuals may flash more than three times a second (WCAG 2.3.1).
   This steps every scene through ten seconds of real tunes at thirty frames a
   second, splits the screen in sixteen, and counts swings in brightness of a
   tenth or more. Needs Playwright.   node scripts/test-visuals.js */
"use strict";
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const TYPES = { ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".woff2": "font/woff2" };
const cat = JSON.parse(fs.readFileSync(path.join(root, "data/catalog.json"), "utf8"));
/* Four tunes from the fastest to the slowest that have been measured, whatever is in the catalogue today. */
const dj = JSON.parse(fs.readFileSync(path.join(root, "data/dj.json"), "utf8"));
const measured = cat.releases.flatMap((r) => r.tracks || []).filter((t) => dj[t.id] && dj[t.id].beat && t.duration > 60 && fs.existsSync(path.join(root, "data/pulse", t.id + ".bin")))
  .sort((a, b) => dj[b.id].beat[0] - dj[a.id].beat[0]);
const TUNES = [0, 1, 2, 3].map((i) => measured[Math.floor(i * (measured.length - 1) / 3)]).map((t) => [t.id, Math.floor(t.duration * 0.4)]);

const server = http.createServer((q, r) => {
  const p = path.join(root, path.normalize(decodeURIComponent(q.url.split("?")[0])));
  if (q.url === "/") { r.writeHead(200, { "content-type": "text/html" }); return r.end("<!doctype html><html class=mac><body></body></html>"); }
  if (!p.startsWith(root) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(r);
});

function flashes(frames, k) {
  let ext = frames[0][k], dir = 0, turns = [], most = 0;
  frames.forEach((f, i) => {
    const v = f[k];
    if (dir === 0) { if (Math.abs(v - ext) >= 0.1) { dir = v > ext ? 1 : -1; ext = v; } }
    else if ((v - ext) * dir > 0) ext = v;
    else if (Math.abs(v - ext) >= 0.1) { turns.push(i); dir = -dir; ext = v; }
  });
  turns.forEach((t, i) => { most = Math.max(most, turns.filter((x, j) => j >= i && x < t + 30).length); });
  return most / 2;
}

server.listen(0, "127.0.0.1", async () => {
  const url = `http://127.0.0.1:${server.address().port}/`, b = await chromium.launch();
  let bad = 0;
  await Promise.all(TUNES.map(async ([id, from]) => {
    const rel = cat.releases.find((r) => (r.tracks || []).some((t) => t.id === id)), t = rel.tracks.find((x) => x.id === id);
    const p = await b.newPage({ viewport: { width: 640, height: 400 } });
    p.on("pageerror", (e) => { console.log(e.message); bad++; });
    await p.goto(url);
    await p.evaluate(([t, art, from]) => {
      window.now = 0;
      let n = 7;
      Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647;   /* the same every run */
      performance.now = () => window.now * 1000;
      window.requestAnimationFrame = (f) => { window.next = f; return 1; };
      window.cancelAnimationFrame = () => {};
      window.VCRPlayer = { getState: () => ({ playing: true, currentTime: from + window.now, duration: t.duration, track: { id: t.id, title: t.title, artist: "x", cover: art } }), catalog: () => Promise.resolve({ releases: [] }) };
    }, [t, "/" + rel.cover, from]);
    await p.addScriptTag({ url: "/js/visuals.js" });
    for (let scene = 0; scene < 6; scene++) {
      const frames = await p.evaluate(async (scene) => {
        window.CCVisuals.open({ scene, ink: 0 });
        const step = () => { window.now += 1 / 30; const f = window.next; f(window.now * 1000); };
        step();
        for (let i = 0; i < 100 && !(CCVisuals._look().pulse && CCVisuals._look().art); i++) await new Promise((r) => setTimeout(r, 20));
        if (!CCVisuals._look().pulse) throw new Error("no pulse");
        const v = document.querySelector(".vis canvas"), c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }), out = [];
        c.width = 64; c.height = 40;
        for (let i = 0; i < 330; i++) {
          step();
          if (i < 30) continue;
          g.drawImage(v, 0, 0, 64, 40);
          const d = g.getImageData(0, 0, 64, 40).data, s = Array(16).fill(0);
          for (let y = 0; y < 40; y++) for (let x = 0; x < 64; x++) s[((y / 10) | 0) * 4 + ((x / 16) | 0)] += d[(y * 64 + x) * 4] / 255 / 160;
          out.push(s);
        }
        window.CCVisuals.close();
        return out;
      }, scene);
      const rate = Array.from({ length: 16 }, (_, k) => flashes(frames, k)), top = Math.max(...rate);
      if (top > 2.5) bad++;                       /* three is the limit; stay clear of it */
      console.log(`${id} scene ${scene}: ${top} a second at most${top > 2.5 ? "   TOO MANY" : ""}`);
    }
  }));
  await b.close();
  server.close();
  console.log(bad ? "FAILED" : "visuals ok");
  process.exit(bad ? 1 : 0);
});
