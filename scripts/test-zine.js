#!/usr/bin/env node
/* Night Shift: the way from story to story, the links, the play keys, the sign
   picker, and that nothing spills off a page at phone or desktop width. Build
   first. Needs Playwright. About a minute.
     node scripts/test-zine.js
     node scripts/test-zine.js offline   # with the web fonts blocked */
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const json = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const file = (u) => {
  const p = decodeURIComponent(u.split(/[?#]/)[0]);
  return [p, p + ".html", p + "/index.html"].map((x) => path.join(root, x)).find((f) => f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile());
};
const news = json("data/news.json").articles, issues = json("data/issues.json");
const html = (slug) => fs.readFileSync(path.join(root, slug + ".html"), "utf8");

/* 1. Following "Next" from the new cover reaches every story and comes back. */
const cover = issues.volumes.find((v) => v.number === issues.current).coverSlug;
const seen = new Set();
for (let at = cover; !seen.has(at); ) {
  seen.add(at);
  at = (html(at).match(/class="z-next[^"]*" href="([^"]+)"/) || [])[1];
  assert(at, "a story has no next one");
  if (seen.has(at)) assert.equal(at, cover, "Next loops before the end");
}
const missed = news.filter((a) => !a.archived && !seen.has(a.slug));
assert.deepEqual(missed.map((a) => a.slug), [], "stories Next never reaches");
console.log("next:", seen.size, "stories in one loop");

/* 2. Every link and picture on a Night Shift page is a page or a file here. */
const pages = ["/news"].concat(fs.readdirSync(path.join(root, "news")).filter((f) => f.endsWith(".html")).map((f) => "/news/" + f.slice(0, -5)));
const redirects = (json("vercel.json").redirects || []).concat(json("vercel.json").rewrites || []).map((r) => r.source);
const dead = new Set();
for (const p of pages) {
  const h = fs.readFileSync(file(p), "utf8"), main = h.slice(h.indexOf("<main"), h.indexOf("</main>"));
  for (const [, u] of main.matchAll(/(?:href|src)="(\/[^"/][^"]*)"/g)) if (!file(u) && !redirects.includes(u.split(/[?#]/)[0])) dead.add(u + " on " + p);
}
assert.deepEqual([...dead], [], "dead links");
console.log("links:", pages.length, "pages");

const server = http.createServer((q, r) => {
  const f = q.url === "/" ? path.join(root, "index.html") : file(q.url);
  if (!f) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});

(async () => {
  await new Promise((ok) => server.listen(0, ok));
  const base = "http://localhost:" + server.address().port;
  const browser = await chromium.launch();
  const offline = process.argv.includes("offline");
  const local = (c) => c.route((u) => u.hostname !== "localhost" && (offline || !/^fonts\./.test(u.hostname)), (r) => r.abort());

  /* 3. Nothing wider than its page, no cutting on top of the words. */
  const bad = [];
  let queue = [];
  for (const w of [390, 768, 1440]) for (const p of pages) queue.push([w, p]);
  await Promise.all(Array.from({ length: 6 }, async () => {
    const c = await browser.newContext();
    await local(c);
    const page = await c.newPage();
    page.on("pageerror", (e) => bad.push("error " + page.url() + " " + e.message));
    for (let job; (job = queue.shift()); ) {
      const [w, p] = job;
      await page.setViewportSize({ width: w, height: 850 });
      await page.goto(base + p, { waitUntil: "load" });
      /* Measure the cuttings where they land, not on their way in. */
      await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; }" });
      await page.evaluate(() => document.body.offsetWidth && document.fonts.ready.then(() => new Promise((ok) => requestAnimationFrame(() => ok()))));
      const look = () => page.evaluate(() => {
        const out = [], win = document.querySelector("#winBody"), edge = win.getBoundingClientRect();
        if (win.scrollWidth > win.clientWidth + 1) out.push("page is " + (win.scrollWidth - win.clientWidth) + "px too wide");
        for (const e of document.querySelectorAll(".zine-headline span, .z-next strong span, .scrap > *, .story-hook, .front-card-hook, .mast-head strong span"))
          for (const b of e.getClientRects()) if (b.right > edge.right + 1 || b.left < edge.left - 1) out.push("off the edge: " + e.textContent.slice(0, 40));
        const words = [...document.querySelectorAll(".news-body > p:not(:first-of-type), .news-body > h2")].flatMap((e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()]; });
        for (const s of document.querySelectorAll(".scrap")) {
          const b = s.getBoundingClientRect();
          if (words.some((t) => t.width > 1 && t.left < b.right - 6 && t.right > b.left + 6 && t.top < b.bottom - 8 && t.bottom > b.top + 8)) out.push("on the words: " + s.textContent.slice(0, 40));
        }
        return out;
      });
      /* A fault has to outlast the page settling: fonts swap in late. */
      let faults = await look();
      if (faults.length) { await page.waitForTimeout(700); faults = await look(); }
      faults.forEach((f) => bad.push(`${w} ${p} ${f}`));
    }
    await c.close();
  }));
  assert(!bad.length, "layout:\n" + bad.join("\n"));
  console.log("layout:", pages.length, "pages at 390, 768 and 1440");

  /* 4. The sign is remembered, one card shows, and it can be sent on. */
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await local(c);
  const page = await c.newPage();
  await page.goto(base + "/news", { waitUntil: "load" });
  const cards = () => page.locator("[data-sign-card]:visible").count();
  assert.equal(await cards(), 0);
  await page.click('[data-sign="leo"]');
  assert.equal(await cards(), 1);
  await page.reload({ waitUntil: "load" });
  assert.equal(await page.locator("[data-sign-card]:visible").getAttribute("data-sign-card"), "leo");
  const url = await page.locator("[data-sign-share]:visible").getAttribute("data-url");
  assert(html(url.split("#")[0]).includes(`id="${url.split("#")[1]}"`), "the shared link lands on the sign");
  await page.click("[data-sign-share]:visible");
  await page.waitForFunction(() => document.querySelector("dialog[open], .share-sheet, [class*=share][role=dialog]"));
  console.log("signs: ok");

  /* 5. Play keys: a mix goes to the player, a record to its own track, and a
     track that is not in the catalogue opens where it stands. */
  await page.goto(base + "/news", { waitUntil: "load" });
  const asked = await page.evaluate(async () => {
    const got = [], real = VCRPlayer.playMix;
    VCRPlayer.playMix = (m) => got.push(m.id);
    document.querySelector(".z-listen [data-play-mix]").click();
    VCRPlayer.playMix = real;
    return got;
  });
  assert.equal(asked.length, 1);
  const id = asked[0];
  await page.evaluate((id) => window.dispatchEvent(new CustomEvent("vcr:player", { detail: { playing: true, track: { id } } })), id);
  assert.equal(await page.locator(".z-listen .z-key.is-playing").count(), 1);
  await page.click("[data-play-embed]");
  assert.equal(await page.locator(".front-card .z-embed").count(), 1);
  assert.equal(new URL(page.url()).pathname, "/news", "a play key does not open the story");
  const rec = page.locator(".front-card [data-play-release]").first();
  const want = await rec.getAttribute("data-play-track");
  await rec.click();
  await page.waitForFunction((t) => VCRPlayer.current() && VCRPlayer.current().id === t, want);
  console.log("play keys: ok");

  /* 6. Music stays on when a story opens. */
  await page.click(".front-card-link >> nth=0");
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => VCRPlayer.current() && VCRPlayer.current().id), want, "the tune survives opening a story");
  console.log("opening a story keeps the tune");

  /* 7. The key inside an opened story works the same player, and shows it. */
  const room = page.frames().find((f) => f !== page.mainFrame() && f.url().includes("/news/"));
  assert(room, "the story opened in a window of its own");
  await page.goto(base + "/news", { waitUntil: "load" });
  await page.click(".front-card-link >> nth=3");
  await page.waitForTimeout(1500);
  const story = page.frames().find((f) => f !== page.mainFrame() && f.url().includes("/news/"));
  await page.evaluate(() => { window.asked = []; VCRPlayer.playMix = (m) => asked.push(m.id); });
  const key = await story.evaluate(() => { const k = document.querySelector(".z-listen .z-key"); k.click(); return { mix: k.dataset.playMix ? JSON.parse(k.dataset.playMix).id : "", track: k.dataset.playTrack || "" }; });
  await page.waitForFunction((k) => (k.mix ? asked.includes(k.mix) : VCRPlayer.current() && VCRPlayer.current().id === k.track), key);
  console.log("play key in a story window: ok");
  /* 8. The remote counts down, and the end of a story stamps it read. */
  const pc = await browser.newContext({ viewport: { width: 390, height: 850 } });
  await local(pc);
  const ph = await pc.newPage();
  await ph.goto(base + "/news/dubstep-warz", { waitUntil: "load" });
  const to = (y) => ph.evaluate((y) => { const w = document.querySelector("#winBody"); w.scrollTo(0, y === "end" ? w.scrollHeight : y); }, y);
  await to(1500);
  await ph.waitForFunction(() => { const r = document.querySelector("[data-remote]"); return !r.hidden && /min left/.test(r.textContent); });
  assert.equal(await ph.evaluate(() => localStorage.getItem("cc-nightshift-read")), null, "not read at the top");
  await to("end");
  await ph.waitForFunction(() => localStorage.getItem("cc-nightshift-read") === '["dubstep-warz"]');
  await ph.goto(base + "/news", { waitUntil: "load" });
  assert.deepEqual(await ph.locator(".front-card:has(.z-read) .row-title").allInnerTexts(), ["DUBSTEP WARZ"]);
  console.log("remote and stamps: ok");

  /* 8b. Chapters are tracks, a cutting becomes a picture, sources stay out of the story. */
  await ph.goto(base + "/news/in-your-mind", { waitUntil: "load" });
  await to(2500);
  await ph.click(".z-tracks summary");
  await ph.click(".z-tracks li:nth-child(3) a");
  await ph.waitForFunction(() => document.querySelector("[data-remote-track]").textContent === "03" && document.activeElement.id === "track-3");
  assert.equal(await ph.locator(".news-body").getByText("Discogs, Phuture").count(), 0);
  assert.equal(await ph.locator(".liner li").count(), 5);
  await ph.evaluate(() => {
    const t = document.querySelector(".news-body > p").firstChild, g = document.createRange();
    g.setStart(t, 0); g.setEnd(t, 40);
    t.parentNode.scrollIntoView({ block: "center" });
    getSelection().removeAllRanges(); getSelection().addRange(g);
  });
  await ph.click(".cut-key");
  const [saved] = await Promise.all([ph.waitForEvent("download"), ph.click("text=Save picture")]);
  assert.equal(saved.suggestedFilename(), "night-shift-in-your-mind.png");
  assert(fs.statSync(await saved.path()).size > 30000, "the picture has something on it");
  await ph.click(".cut-keys >> text=Close");
  await ph.evaluate(() => getSelection().removeAllRanges());
  await ph.locator(".scrap--line").first().click();
  await ph.waitForSelector(".cut-sheet[open]");
  console.log("tracks and cuttings: ok");

  /* 9. The press prints the cover, and holds still for people who ask it to. */
  await ph.goto(base + "/news", { waitUntil: "load" });
  await ph.waitForFunction(() => document.querySelectorAll(".mast-print.is-pressed canvas").length === 4);
  const qc = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await local(qc);
  const q = await qc.newPage();
  await q.goto(base + "/news", { waitUntil: "load" });
  await q.waitForSelector(".mast-pic--cover canvas");
  const shot = () => q.evaluate(() => document.querySelector(".mast-pic--cover canvas").toDataURL().length);
  await q.waitForTimeout(300);
  const one = await shot();
  await q.evaluate(() => { VCRPlayer.getState = () => ({ playing: true, currentTime: performance.now() / 1000, track: { id: "sb-01" } }); window.dispatchEvent(new CustomEvent("vcr:player", { detail: VCRPlayer.getState() })); });
  await q.waitForTimeout(400);
  assert(one > 5000, "the cover has printed");
  assert.equal(await shot(), one, "no movement with reduced motion");
  console.log("press: ok");
  await browser.close();
  server.close();
  console.log("Night Shift: ok");
})().catch((e) => { console.error(e); process.exit(1); });
