#!/usr/bin/env node
/* The pictures links carry: img/share/<id>.jpg, 1200 x 630, one per record and
   one for each main page. Needs Playwright (npm i -g playwright).
     node scripts/share-cards.js          makes the ones that changed
     node scripts/share-cards.js --all    makes them all again
   Then run node scripts/build-site.js. The build works without this: a page
   whose card is missing or out of date uses the sleeve instead. */
"use strict";
const fs = require("fs");
const path = require("path");
const L = require("./site/lib");
const { chromium } = require("playwright");
const DIR = path.join(L.ROOT, "img/share");
const all = process.argv.includes("--all");
const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
const uri = (f, type) => `data:${type};base64,${fs.readFileSync(path.join(L.ROOT, f)).toString("base64")}`;
const pic = (f) => uri(String(f).replace(/^\//, "").replace(/\?.*$/, ""), /\.png/.test(f) ? "image/png" : /\.jpe?g/.test(f) ? "image/jpeg" : "image/webp");
const font = uri("fonts/ChicagoFLF.woff2", "font/woff2");

const css = `@font-face{font-family:C;src:url(${font})}*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#8f9398;font-family:C;color:#000;padding:22px}
.w{height:586px;display:flex;flex-direction:column;background:#d8d9db;border:2px solid #000;border-radius:12px;box-shadow:inset 2px 2px 0 #fff,0 10px 26px rgba(0,0,0,.35);overflow:hidden}
.b{flex:none;height:46px;display:flex;align-items:center;gap:14px;padding:0 14px;font-size:22px;white-space:nowrap}
.b i{flex:1;height:22px;background:repeating-linear-gradient(#fff 0 2px,#777 2px 4px)}.b u{width:22px;height:22px;border:2px solid #000;background:#eee}
.c{flex:1;display:flex;min-height:0;margin:0 8px 8px;background:#fff;border:2px solid #000}
.c>img{height:100%;aspect-ratio:1;object-fit:cover;border-right:2px solid #000}
.t{flex:1;min-width:0;display:flex;flex-direction:column;padding:32px 34px 28px}
h1{font-weight:400;line-height:1.06;text-wrap:balance;overflow-wrap:break-word}.a{font-size:32px;margin-top:16px;line-height:1.15}
.f{margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;font-size:23px;line-height:1.35}
.k{width:66px;height:66px;border:2px solid #000;border-radius:8px;background:#d8d9db;box-shadow:inset 2px 2px 0 #fff;display:grid;place-items:center}
.k::after{content:"";border:solid transparent;border-width:15px 0 15px 25px;border-left-color:#000;margin-left:6px}
.p .c{position:relative;background:#fff}.p .t{padding:30px 40px}.p h1{font-size:96px}.p .a{font-size:30px;margin-top:12px;white-space:nowrap}
.g{display:grid;grid-template-columns:repeat(8,1fr);gap:0;margin-top:auto;border:2px solid #000}.g img{width:100%;aspect-ratio:1;object-fit:cover;display:block}
.r{display:flex;gap:56px;margin-top:auto;justify-content:center;align-items:center}
.r div{width:270px;height:270px;border-radius:50%;background:repeating-radial-gradient(circle,#0e0e0e 0 3px,#2b2b2b 3px 5px);display:grid;place-items:center}.r img{width:118px;height:118px;border-radius:50%;object-fit:cover}
.r s{width:220px;height:6px;background:#000;position:relative}.r s::after{content:"";position:absolute;left:78px;top:-32px;width:46px;height:66px;background:#d8d9db;border:2px solid #000;border-radius:6px}`;
const win = (title, body, cls) => `<!doctype html><style>${css}</style><body class="${cls || ""}"><div class="w"><div class="b"><u></u><i></i>${esc(title)}<i></i><u></u></div><div class="c">${body}</div></div>`;

(async () => {
  const { releases } = L.readJSON("data/catalog.json");
  const shelf = releases.slice(0, 16).map((r) => r.coverThumb || r.cover);
  const grid = `<div class="g">${shelf.map((f) => `<img src="${pic(f)}">`).join("")}</div>`;
  const discs = `<div class="r"><div><img src="${pic(shelf[1])}"></div><s></s><div><img src="${pic(shelf[2])}"></div></div>`;
  const pages = {
    home: ["Club Copy", "Club Copy", "House, jungle and instrumental hip-hop. Vancouver Island.", grid],
    radio: ["Radio", "On air now", "Club Copy Radio. Everybody hears the same record.", grid],
    decks: ["The Decks", "The Decks", "Mix any two records in your browser. Send it as a link.", discs],
    crate: ["Crate", "A crate", "Tunes somebody put by. Play them, keep them, mix them.", grid],
  };
  const jobs = releases.filter((r) => r.page).map((r) => {
    const size = r.title.length > 34 ? 46 : r.title.length > 18 ? 58 : 76;
    return { ...L.releaseCard(r), html: () => win(r.catalogue, `<img src="${pic(r.cover)}"><div class="t"><h1 style="font-size:${size}px">${esc(r.title)}</h1><p class="a">${esc(r.artist)}</p><div class="f"><span>${esc(r.genre)}<br>clubcopy.ca</span><span class="k"></span></div></div>`) };
  }).concat(Object.entries(pages).map(([id, [bar, h, p, art]]) => ({
    id, key: L.cardKey(id, [bar, h, p, shelf]), html: () => win(bar, `<div class="t"><h1>${h}</h1><p class="a">${p}</p>${art}</div>`, "p"),
  })));

  fs.mkdirSync(DIR, { recursive: true });
  const list = path.join(DIR, "cards.json");
  const had = fs.existsSync(list) ? JSON.parse(fs.readFileSync(list, "utf8")) : {};
  const file = (id) => path.join(DIR, id + ".jpg");
  const todo = jobs.filter((j) => all || had[j.id] !== j.key || !fs.existsSync(file(j.id)));
  if (todo.length) {
    const b = await chromium.launch();
    await Promise.all([0, 1, 2, 3].map(async (n) => {
      const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
      for (let i = n; i < todo.length; i += 4) {
        await p.setContent(todo[i].html(), { waitUntil: "load" });
        await p.evaluate(() => document.fonts.ready);
        await p.screenshot({ path: file(todo[i].id), type: "jpeg", quality: 84 });
      }
    }));
    await b.close();
  }
  const keep = Object.fromEntries(jobs.map((j) => [j.id, j.key]));
  fs.readdirSync(DIR).forEach((f) => { if (/\.jpg$/.test(f) && !keep[f.slice(0, -4)]) fs.unlinkSync(path.join(DIR, f)); });
  fs.writeFileSync(list, JSON.stringify(keep, null, 1) + "\n");
  console.log(`${todo.length} made, ${jobs.length - todo.length} already right`);
})();
