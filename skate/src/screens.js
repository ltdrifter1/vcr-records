/* Menus. Each screen draws itself and answers up/down/left/right/ok/back. g is the game (main.js). */

import { C, fmt } from "./ui.js";
import { GAP_NAMES, GOALS, TRICKS } from "./progress.js";
import { SPOTS } from "./places.js";
import { pin, you } from "./chart.js";
import { BUTTERS, DROPS, FLIPS, GRABS, GRINDS, SLIDES, SNOW_FLIPS, SPECIALS, SURF } from "./tricks.js";
import { DECKS, KITS } from "./wardrobe.js";
import { MAX, cleanCode, cleanName, goodCode } from "./net.js";

/* On the site already? Stay on this exact host, so the song can carry on in its player. Every other copy sends people to the real one. */
const here = typeof location === "undefined" ? "" : location.hostname;
export const siteHome = (host, origin) => (/^(www\.)?clubcopy\.ca$/.test(host) ? origin + "/" : "https://www.clubcopy.ca/");
const HOME = siteHome(here, here && location.origin);
import { SHORES } from "./swell.js";
import { has } from "../../js/play/secrets.js";
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/* Vertical list with the 45 as a cursor. */
function list(g, items, x, y, o = {}) {
  const { ui } = g, step = o.step || 25, size = o.size || 21, w = o.w || 190;
  items.forEach((it, i) => {
    const on = i === g.sel, yy = y + i * step;
    if (on) {
      ui.rect(x - 4, yy - size * 0.86, w, step - 2, C.aquaD, 0.95);
      ui.rect(x - 4, yy - size * 0.86, 3, step - 2, C.rust);
      ui.disc(x + 11, yy - size * 0.36, 8, g.time * 6);
    }
    ui.text(it.label, x + (on ? 25 : 8), yy, { face: "big", size, col: on ? C.white : C.mist });
    if (it.note) ui.text(it.note, x + w - 12, yy - 2, { size: 9, align: "right", col: on ? C.white : C.grey, shadow: 0 });
    if (it.fresh) ui.tab("NEW", x + w - 12, yy - 14, { align: "right", size: 8 });
    ui.hit((o.id || "li") + i, x - 4, yy - size * 0.86, w, step - 1, it.label + (it.note ? ", " + it.note : ""), it.fn || (() => { g.sel = i; g.go(it.act); }), { hover: () => g.hover(i) });
  });
}

function head(g, title, sub) {
  const { ui } = g;
  ui.rect(0, 0, ui.W, ui.H, "#0c1010", 0.62);
  ui.rect(0, 22, ui.W, 34, C.aquaD, 0.95); ui.rect(0, 56, ui.W, 2, C.rust);
  ui.text(title, 24, 49, { face: "big", size: 28 });
  if (sub) ui.text(sub, ui.W - 24, 44, { size: 10, align: "right", col: C.paper });
}

function foot(g, s, back = true) {
  const { ui } = g, y = ui.H - 24;
  if (g.input.touched) { // a thumb needs something to hit, not the name of a key
    const k = ui.W / 844 > 1 || ui.H > ui.W ? 1.5 : 1.1, w = 74 * k, h = 30 * k, x = 20, t = ui.H - 14 - h;
    if (back) { ui.panel(x, t, w, h, { col: C.rust, a: 1 }); ui.text("BACK", x + w / 2, t + h * 0.72, { face: "big", size: 18 * k, align: "center" }); ui.hit("back", x - 6, t - 6, w + 12, h + 12, "Back", () => g.back()); }
    const more = s.replace(/\[ESC\] back/g, "").trim(); if (/ENTER/.test(more) && g.screen.ok) { const o = x + w + 10; ui.panel(o, t, w, h, { col: C.aquaD, a: 1 }); ui.text("OK", o + w / 2, t + h * 0.72, { face: "big", size: 18 * k, align: "center" }); ui.hit("okay", o, t - 6, w, h + 12, "OK", () => g.screen.ok(g)); }
    return;
  }
  const w = ui.keys(s, 24, y, { size: 10 });
  if (back) ui.hit("back", 20, y - 14, Math.max(60, w), 22, "Back", () => g.back());
}

/* ------------------------------------------------------------------ */

export const title = {
  items(g) {
    const d = g.progress.d;
    return [
      { label: "SKATE", note: "2 MINUTES", act: "run" },
      { label: "FREE SKATE", note: "NO CLOCK", act: "free" },
      { label: "SURF", note: (g.surf.live ? "TODAY " : "ABOUT ") + g.surf.words(g.park.breaks[0]).size.toUpperCase(), act: "report" },
      { label: "WITH FRIENDS", note: "2 TO " + MAX, act: "friends" },
      { label: "THE MAP", act: "map", note: g.progress.spotCount + "/" + SPOTS.length },
      { label: "BOARDS + KIT", act: "boards", fresh: Object.keys(d.isNew).length > 0 },
      { label: "TRICK BOOK", act: "book", note: g.progress.trickCount + "/" + TRICKS.length },
      { label: "GOALS + SCORES", act: "goals", note: g.progress.goalCount + "/" + GOALS.length },
      { label: "OPTIONS", act: "options" },
      { label: "SNOW + BIKE", act: "hop", note: "SWAP TAPES" },
    ];
  },
  count(g) { return this.items(g).length; },
  draw(g) {
    const { ui } = g, { W, H } = ui, pw = 236;
    if (H > W) return this.tall(g);
    ui.panel(0, 0, pw, H, { a: 0.88, edge: false });
    ui.rect(pw, 0, 2, H, C.rust); ui.rect(pw + 2, 0, 3, H, C.aquaD);
    ui.logo("stacked", 22, 20, 176);
    ui.text("SHRED", 20, 140, { face: "big", size: 47, col: C.aqua });
    const c = ui.x;
    c.save(); c.translate(159, 142); c.rotate(-0.09); ui.text("or die", 0, 0, { face: "pen", size: 24, col: C.rust, shadow: 1 }); c.restore();
    list(g, this.items(g), 22, 171, { w: 204, step: 17.3, size: 16 });

    ui.text("VANCOUVER, B.C.", 22, H - 14, { size: 8, col: C.grey, shadow: 0 });
    const lw = ui.width("CLUBCOPY.CA", "ui", 9);
    ui.text("CLUBCOPY.CA", pw - 18 - lw, H - 14, { size: 9, col: C.aqua, shadow: 0 }); ui.rect(pw - 18 - lw, H - 12, lw, 1, C.aqua, 0.6);
    ui.hit("shop", pw - 24 - lw, H - 27, lw + 12, 20, "Go to the Club Copy shop, clubcopy.ca", () => g.leave(), { href: HOME });

    if (g.mode === "demo" && Math.floor(g.time * 1.2) % 2) ui.tab("DEMO", W - 14, 14, { align: "right" });
    const pb = g.progress.d.pb;
    ui.text(pb ? "YOUR BEST" : "TO BEAT", W - 15, pb ? 44 : 44, { size: 9, align: "right", col: C.paper, out: C.ink, outW: 3 });
    ui.text(fmt(pb || 4000), W - 14, 72, { face: "big", size: 28, align: "right", out: C.ink, outW: 5 });
    if (!pb) ui.text("THE INTERN", W - 15, 86, { size: 9, align: "right", col: C.mist, out: C.ink, outW: 3 });
    if (g.touch && !g.input.touched) ui.text("Best with a keyboard. Touch works too.", pw + 16, 23, { size: 9, col: C.paper, out: C.ink, outW: 3 });
  },
  /* A phone held upright: the game on top, and rows a thumb can hit below it. */
  tall(g) {
    const { ui } = g, { W, H } = ui, y0 = Math.round(H * 0.3), it = this.items(g), step = Math.min(58, (H - y0 - 168) / it.length), pb = g.progress.d.pb;
    ui.panel(0, y0, W, H - y0, { a: 0.93, edge: false }); ui.rect(0, y0, W, 3, C.rust); ui.rect(0, y0 + 3, W, 4, C.aquaD);
    ui.logo("oval", W - 122, y0 + 20, 96, C.paper);
    ui.text("SHRED", 22, y0 + 62, { face: "big", size: 58, col: C.aqua });
    const c = ui.x; c.save(); c.translate(190, y0 + 66); c.rotate(-0.09); ui.text("or die", 0, 0, { face: "pen", size: 29, col: C.rust, shadow: 1 }); c.restore();
    list(g, it, 22, y0 + 80 + step * 0.72, { w: W - 36, step, size: Math.min(30, step * 0.62) });
    ui.text(pb ? "YOUR BEST" : "TO BEAT", W - 18, 34, { size: 12, align: "right", col: C.paper, out: C.ink, outW: 3 });
    ui.text(fmt(pb || 4000), W - 17, 68, { face: "big", size: 34, align: "right", out: C.ink, outW: 5 });
    ui.text("CLUBCOPY.CA", 22, H - 22, { size: 12, col: C.aqua, shadow: 0 });
    ui.hit("shop", 12, H - 44, 130, 36, "Go to the Club Copy shop, clubcopy.ca", () => g.leave(), { href: HOME });
  },
  ok(g) { g.go(this.items(g)[g.sel].act); },
  back() {},
};

export const pause = {
  items(g) {
    const f = g.friends, on = f.on;
    if (on && f.vs) return [{ label: "KEEP SKATING", act: "resume" }, { label: "THE MAP", act: "map" }, { label: "OPTIONS", act: "options" }, { label: "QUIT THE BATTLE", act: "room" }];
    if (on) return [{ label: "KEEP SKATING", act: "resume" }, { label: "MEET UP", act: "meet" }, { label: "START A BATTLE", act: "battle", note: f.watch ? "ONE IS ON" : "" }, { label: "THE MAP", act: "map" }, { label: "THE ROOM", act: "room", note: f.code }, { label: "OPTIONS", act: "options" }];
    return [{ label: "KEEP SKATING", act: "resume" }, { label: "THE MAP", act: "map" }, ...(g.mode === "free" ? [{ label: "SURF REPORT", act: "report" }] : []), { label: "START OVER", act: "restart" }, { label: "OPTIONS", act: "options" }, { label: "QUIT TO MENU", act: "title" }].map((i) => (g.mode === "free" && i.act === "restart" ? { ...i, label: "BACK TO", note: g.here ? g.here.n : "" } : i));
  },
  count(g) { return this.items(g).length; },
  draw(g) {
    const { ui } = g, { W, H } = ui;
    ui.rect(0, 0, W, H, "#0c1010", 0.55);
    if (H > W || g.input.touched) { // big rows
      const it = this.items(g), up = H > W, w = up ? W - 48 : 300, step = up ? 58 : Math.min(44, (H - 74) / it.length), h = step * it.length + 58, x = Math.round((W - w) / 2), y = Math.max(6, Math.round((H - h) / 2) - (up ? 30 : 0));
      g.sel = Math.min(g.sel, it.length - 1);
      ui.panel(x, y, w, h, { a: 0.94 }); ui.rect(x, y, w, 38, C.aquaD); ui.text("PAUSED", x + 14, y + 29, { face: "big", size: 26 }); ui.logo("oval", x + w - 86, y + 8, 76, C.paper);
      return list(g, it, x + 18, y + 48 + step * 0.72, { w: w - 28, id: "pa", step, size: Math.min(30, step * 0.62) });
    }
    const x = Math.round(W / 2 - 120), y = Math.round(H / 2 - 116);
    ui.panel(x, y, 240, 222, { a: 0.94 });
    ui.rect(x, y, 240, 32, C.aquaD);
    ui.text("PAUSED", x + 14, y + 25, { face: "big", size: 24 });
    ui.logo("oval", x + 158, y + 6, 72, C.paper);
    const it = this.items(g);
    g.sel = Math.min(g.sel, it.length - 1);
    list(g, it, x + 20, y + 62 - (it.length > 5 ? 4 : 0), { w: 208, id: "pa", step: it.length > 5 ? 24 : 27, size: it.length > 5 ? 19 : 21 });
    ui.keys(g.friends.vs ? "[ESC] resume. The clock is still going" : "[ESC] resume  [R] start over", W / 2, y + 206, { align: "center", size: 9 });
  },
  ok(g) { g.go(this.items(g)[g.sel].act); },
  back(g) { g.go("resume"); },
};

export const results = {
  count() { return 2; },
  draw(g) {
    const { ui } = g, { W, H } = ui, r = g.result, t = g.screenT, st = r.stats;
    ui.rect(0, 0, W, H, "#0c1010", 0.6);
    const k = clamp((t - 0.15) / 0.9), shown = r.score * (1 - (1 - k) ** 3), done = k >= 1;
    if (!done && Math.floor(t * 18) !== this.last) { this.last = Math.floor(t * 18); g.sfx.play("tick", 0.5, 0.8 + k * 0.6); }
    if (done && !r.rung) { r.rung = true; g.sfx.play(r.pb ? "goal" : "bank"); if (r.pb) g.kick(); }

    const L = Math.max(24, W / 2 - 296), RX = L + 312;
    ui.tab("VANCOUVER  2:00", L, 26, { bg: C.aquaD, size: 10 });
    ui.text(fmt(shown), L - 2, 92, { face: "big", size: 54, col: r.pb && done ? C.gold : C.white, out: C.ink, outW: 7 });
    if (done && r.pb) { ui.x.save(); ui.x.translate(L + 4, 118); ui.x.rotate(-0.05); ui.text(r.before ? "new personal best!" : "first one on the board!", 0, 0, { face: "pen", size: 19, col: C.rust, out: C.ink, outW: 4 }); ui.x.restore(); }
    else if (done) ui.text(r.score ? fmt(r.before - r.score) + " off your best" : "Nothing landed. Hold a trick to the end, then land.", L, 112, { size: 11, col: C.paper });

    const rows = [
      ["BEST COMBO", fmt(st.bestCombo), st.bestCount ? st.bestCount + (st.bestCount === 1 ? " trick" : " tricks") : ""],
      ["LONGEST GRIND", st.longestGrind.toFixed(1) + " m", ""],
      ["TRICKS LANDED", "" + st.tricks, ""],
      ["45s FOUND", st.records + " / 5", st.press ? "+ test pressing" : ""],
      ["PLACES", Object.keys(st.spots).length + "", st.ferry ? "and a boat ride" : g.progress.spotCount + " of " + SPOTS.length + " all told"],
      ["BAILS", "" + st.bails, st.bails ? "" : st.tricks ? "clean" : ""],
    ];
    rows.forEach(([a, b, c], i) => {
      if (t < 0.35 + i * 0.09) return;
      const y = 144 + i * 19;
      ui.rect(L, y - 13, 268, 18, i % 2 ? C.ink : C.ink2, 0.85);
      ui.text(a, L + 8, y + 1, { size: 10, col: C.mist, shadow: 0 });
      ui.text(b, L + 176, y + 2, { face: "big", size: 15, align: "right", shadow: 1 });
      if (c) ui.text(c, L + 184, y + 1, { size: 9, col: C.grey, shadow: 0 });
    });
    if (st.bestName && t > 0.9) ui.wrap(st.bestName.toUpperCase(), "ui", 8, 262).slice(0, 2).forEach((s, i) => ui.text(s, L, 261 + i * 11, { size: 8, col: C.mist }));

    /* ladder around you */
    const tab = g.progress.table(), me = tab.findIndex((e) => e.at === r.entry.at && !e.house);
    const from = clamp((me < 0 ? tab.length : me) - 3, 0, Math.max(0, tab.length - 7));
    const RW = Math.min(268, W - RX - 20);
    ui.tab("THE BOARD", RX, 26, { size: 10 });
    tab.slice(from, from + 7).forEach((e, i) => {
      const y = 58 + i * 19, mine = from + i === me;
      ui.rect(RX, y - 13, RW, 18, mine ? C.aquaD : i % 2 ? C.ink : C.ink2, mine ? 1 : 0.85);
      if (mine) ui.rect(RX, y - 13, 3, 18, C.gold);
      ui.text(from + i + 1 + ".", RX + 24, y, { size: 10, align: "right", col: mine ? C.white : C.grey, shadow: 0 });
      ui.text(e.name, RX + 32, y, { size: 10, col: mine ? C.white : e.house ? C.mist : C.paper, shadow: 0 });
      ui.text(fmt(e.score), RX + RW - 8, y + 1, { face: "big", size: 14, align: "right", col: mine ? C.gold : e.house ? C.mist : C.white, shadow: 1 });
    });

    /* what this run earned */
    const earn = [...r.unlocks.map((u) => [u.type === "deck" ? "NEW BOARD" : "NEW KIT", u.item.name, C.gold]), ...r.goals.map((x) => ["GOAL", x.name, C.aqua])];
    let y = 204;
    if (earn.length) {
      earn.slice(0, 4).forEach(([tag, name, col], i) => { if (t < 1.1 + i * 0.22) return; ui.rect(RX, y - 12, RW, 18, C.ink, 0.9); ui.rect(RX, y - 12, 3, 18, col); ui.text(tag, RX + 9, y + 1, { size: 9, col, shadow: 0 }); ui.text(name, RX + 78, y + 1, { size: 10, shadow: 0, max: RW - 84 }); y += 20; });
      if (earn.length > 4 && t > 1.9) ui.text("and " + (earn.length - 4) + " more", RX + 9, y + 1, { size: 9, col: C.mist });
    } else {
      const next = g.progress.nextGoal(), rv = g.progress.nextRival(r.score);
      const hint = rv && !rv.name.startsWith("YOUR") ? fmt(rv.score - r.score) + " more and you pass " + rv.name : "";
      if (hint && t > 1) { ui.text(hint, RX, y, { size: 10, col: C.paper, max: RW }); y += 17; }
      if (next && t > 1.1) ui.text("Next goal: " + next.name, RX, y, { size: 10, col: C.aqua, max: RW });
    }

    if (g.input.touched) { // the two things a thumb wants, as big as they will go
      const up = H > W, h = up ? 86 : 44, w1 = up ? W - 48 : 220, w2 = up ? w1 : 110, y1 = up ? H - 286 : H - 56;
      [["RUN IT BACK", "restart", w1, up ? 24 : L, y1], ["MENU", "title", w2, up ? 24 : L + w1 + 12, up ? y1 + h + 12 : y1]].forEach(([label, act, w, x, yy], i) => { ui.panel(x, yy, w, h, { col: i ? C.ink2 : C.rust, a: 1 }); ui.text(label, x + w / 2, yy + h * 0.7, { face: "big", size: h * 0.55, align: "center", col: C.white }); ui.hit("re" + i, x, yy, w, h, label, () => g.go(act)); });
      return;
    }
    const by = H - 62, bw = 166;
    [["RUN IT BACK", "R", "restart"], ["MENU", "ESC", "title"]].forEach(([label, k2, act], i) => {
      const x = L + i * (bw + 10), on = g.sel === i, w = i ? 104 : bw;
      ui.panel(x, by, w, 30, { col: on ? C.rust : C.ink2, a: 1 });
      ui.text(label, x + 10, by + 22, { face: "big", size: 18, col: C.white });
      ui.key(k2, x + w - (i ? 32 : 22), by + 8);
      ui.hit("re" + i, x, by, w, 30, label, () => g.go(act), { hover: () => g.hover(i) });
    });
  },
  ok(g) { if (g.screenT > 0.55) g.go(g.sel ? "title" : "restart"); },
  back(g) { g.go("title"); },
};

/* ------------------------------------------------------------------ */

export const boards = {
  tab: 0,
  lists: [DECKS, KITS],
  enter(g) { this.tab = 0; g.sel = Math.max(0, DECKS.findIndex((d) => d.id === g.progress.d.deck)); this.look(g); },
  count() { return this.lists[this.tab].length; },
  item(g) { return this.lists[this.tab][g.sel]; },
  type() { return this.tab ? "kit" : "deck"; },
  look(g) {
    const it = this.item(g), k = this.type() + ":" + it.id;
    if (g.progress.d.isNew[k]) { delete g.progress.d.isNew[k]; g.progress.save(); }
    g.showroom.show(this.type(), it, g.progress.owns(this.type(), it.id));
  },
  moved(g) { this.look(g); },
  side(g) { this.tab ^= 1; const cur = g.progress.d[this.type()]; g.sel = Math.max(0, this.lists[this.tab].findIndex((d) => d.id === cur)); g.sfx.play("move"); this.look(g); },
  draw(g) {
    const { ui } = g, { W, H } = ui, d = g.progress.d, type = this.type(), items = this.lists[this.tab];
    ui.rect(0, 22, W, 34, C.aquaD, 0.95); ui.rect(0, 56, W, 2, C.rust);
    ["BOARDS", "KIT"].forEach((s, i) => { const on = this.tab === i, x = 24 + i * 124; ui.text(s, x, 49, { face: "big", size: on ? 28 : 20, col: on ? C.white : C.mist }); ui.hit("tab" + i, x - 6, 22, 116, 34, s, () => { if (this.tab !== i) this.side(g); }); });
    ui.text(items.filter((k) => g.progress.owns(type, k.id)).length + " of " + items.length + " unlocked", W - 24, 44, { size: 10, align: "right", col: C.paper });
    const step = this.tab ? 26 : 23;
    items.forEach((it, i) => {
      const y = 82 + i * step, on = i === g.sel, own = g.progress.owns(type, it.id), used = d[type] === it.id;
      ui.rect(20, y - 14, 194, step - 3, on ? C.aquaD : C.ink, on ? 0.96 : 0.8);
      if (on) ui.rect(20, y - 14, 3, step - 3, C.rust);
      ui.text(it.name, 30, y + 1, { size: 11, col: own ? (on ? C.white : C.mist) : on ? "#a9bdb6" : C.grey, shadow: 0 });
      if (!own) ui.lock(197, y - 7, on ? "#a9bdb6" : C.grey);
      if (used) ui.tick(196, y - 7, C.gold); else if (d.isNew[type + ":" + it.id]) ui.tab("NEW", 208, y - 10, { align: "right", size: 8 });
      ui.hit("b" + type + i, 20, y - 14, 194, step - 3, (own ? it.name : it.name + ", locked. " + it.hint) + (used ? ", in use" : ""), () => { const same = g.sel === i; g.sel = i; this.look(g); if (same || own) this.ok(g); else g.sfx.play("move"); });
    });
    const it = this.item(g), own = g.progress.owns(type, it.id), x = W - 24;
    ui.text(it.name, x, H - 104, { face: "big", size: 26, align: "right", col: own ? C.white : C.mist, out: C.ink, outW: 5 });
    ui.text(own ? it.note : it.hint, x, H - 88, { size: 10, align: "right", col: own ? C.paper : C.gold, out: C.ink, outW: 3 });
    foot(g, own ? (d[type] === it.id ? "[ESC] back  [←][→] boards / kit" : "[ENTER] use this  [ESC] back  [←][→] boards / kit") : "[ESC] back  [←][→] boards / kit");
  },
  ok(g) {
    const it = this.item(g), type = this.type();
    if (!g.progress.owns(type, it.id)) { g.sfx.play("back"); return; }
    if (g.progress.d[type] === it.id) { g.sfx.play("tick"); return; }
    g.progress.d[type] = it.id; g.progress.save(); g.dress(); g.sfx.play("clack");
  },
  back(g) { g.go("title"); },
};

/* ------------------------------------------------------------------ */

const DIR = { "": "", u: "↑", d: "↓", l: "←", r: "→", ul: "↑ ←", ur: "↑ →", dl: "↓ ←", dr: "↓ →" };
const line = (table, act) => Object.entries(table).filter(([, t], i, all) => all.findIndex(([, q]) => q.name === t.name) === i).map(([k, t]) => ({ name: t.name, pts: t.pts, how: (DIR[k] ? DIR[k] + " " : "") + act }));
const SURF_HOW = { "Drop In": "↓ on a wave", "Late Drop": "at the last second", "Bottom Turn": "low, then up", "Top Turn": "high, then down", "Off the Lip": "hit the top", Snap: "hit it fast", Cutback: "turn back to the foam", Roundhouse: "and off the foam", "Layback 360": "all the way round", Floater: "hold X at the top", Punt: "Space at the top", "Hand Drag": "hold X by the foam", "Hang Five": "hold X, open face", "Hang Ten": "keep holding", "Tube Ride": "the same, when it throws", "Spat Out": "out the front of one", "All the Way In": "ride to the sand" };
const PAGES = [
  { name: "FLIPS", how: "In the air: a direction and [X]. Tap [X] again mid-flip to double it.", rows: () => [...line(FLIPS, "X"), { name: "Double Kickflip", pts: 260, how: "X X" }, { name: "Triple Kickflip", pts: 480, how: "X X X" }, { name: "Double Heelflip", pts: 280, how: "→ X X" }, { name: "Triple Heelflip", pts: 500, how: "→ X X X" }, { name: "360 Shove-It", pts: 220, how: "↓ X X" }, { name: "540 Shove-It", pts: 400, how: "↓ X X X" }] },
  { name: "GRABS", how: "In the air: a direction and keep holding [X], or [K] for a grab on its own. Longer is worth more.", rows: () => line(GRABS, "hold X") },
  { name: "GRINDS", how: "Hold [X] near a rail or ledge, with a direction. Turn sideways first to slide.", rows: () => [...line(GRINDS.along, "hold X"), ...line(GRINDS.across, "sideways")] },
  { name: "LINKS", how: "Jump right as you land, manual or revert: the combo carries on. A rail makes each easy again.", rows: () => [{ name: "Manual", pts: 80, how: "hold X, rolling" }, { name: "Nose Manual", pts: 110, how: "↑ hold X" }, { name: "Revert", pts: 100, how: "X off a ramp" }, { name: "Skitch", pts: 150, how: "hold X by a bumper" }, { name: SLIDES.deck.name, pts: 90, how: "↓ and turn, fast" }, { name: DROPS.cave.name, pts: 90, how: "jump off sand" }, { name: DROPS.bomb.name, pts: 240, how: "from high up" }, ...line(SPECIALS, "X, red"), { name: "Locked Groove", pts: 1200, how: "X on a rail, red" }] },
  { name: "SNOW", how: "Mount Washington. On snow you are strapped in: in the air, a direction and [X] turns all of you over.", rows: () => [...line(SNOW_FLIPS, "X"), ...line(BUTTERS, "hold X, rolling"), { name: SLIDES.snow.name, pts: 110, how: "↓ and turn, fast" }] },
  { name: "SURF", how: "In the sea, at any of the breaks. Turns name themselves. The rest is [X], and the top of the wave.", rows: () => Object.values(SURF).map((t) => ({ name: t.name, pts: t.pts, how: SURF_HOW[t.name] || "" })) },
  { name: "GAPS", gap: true, how: "Places to jump from and land on. Some take a rail.", rows: () => GAP_NAMES.map((n) => ({ name: n, how: "" })) },
];
const BOOK = PAGES.map((p) => ({ ...p, rows: p.rows() }));

export const book = {
  enter(g) { g.sel = 0; },
  count() { return BOOK.length; },
  horizontal: true,
  draw(g) {
    const { ui } = g, { W } = ui, p = BOOK[g.sel], d = g.progress.d;
    head(g, "TRICK BOOK", `${g.progress.trickCount} of ${TRICKS.length} tricks, ${g.progress.gapCount} of ${GAP_NAMES.length} gaps`);
    let x = 24;
    BOOK.forEach((b, i) => { const on = i === g.sel, w = ui.width(b.name, "ui", 11) + 18; ui.rect(x, 68, w, 19, on ? C.rust : C.ink, on ? 1 : 0.85); ui.text(b.name, x + w / 2, 81, { size: 11, align: "center", col: on ? C.white : C.mist, shadow: 0 }); ui.hit("pg" + i, x, 68, w, 19, b.name, () => { g.sel = i; g.sfx.play("move"); }); x += w + 4; });
    ui.keys(p.how, 24, 106, { size: 10, col: C.paper });
    const cols = p.rows.length > 16 ? 3 : 2, per = Math.ceil(p.rows.length / cols), cw = Math.min(290, (W - 48) / cols);
    p.rows.forEach((r, i) => {
      const cx = 24 + Math.floor(i / per) * cw, y = 132 + (i % per) * 19, n = (p.gap ? d.gaps : d.tricks)[r.name];
      ui.rect(cx, y - 13, cw - 6, 18, (i % per) % 2 ? C.ink : C.ink2, 0.88);
      if (n) ui.rect(cx, y - 13, 3, 18, C.aqua);
      ui.text(n || p.gap === undefined ? r.name : "- - -", cx + 9, y, { size: 10, col: n ? C.white : C.grey, shadow: 0, max: cw - 80 });
      ui.how(r.how || (n ? "x" + n : ""), cx + cw - 13, y, n ? C.mist : C.grey);
    });
    foot(g, "[←][→] page  [ESC] back");
  },
  ok() {},
  back(g) { g.go("title"); },
};

export const goals = {
  horizontal: true,
  enter(g) { g.sel = 0; },
  count() { return 2; },
  draw(g) {
    const { ui } = g, { W } = ui, d = g.progress.d;
    ui.rect(0, 0, ui.W, ui.H, "#0c1010", 0.62);
    ui.rect(0, 22, W, 34, C.aquaD, 0.95); ui.rect(0, 56, W, 2, C.rust);
    ["GOALS", "SCORES"].forEach((s, i) => { const on = g.sel === i, x = 24 + i * 112; ui.text(s, x, 49, { face: "big", size: on ? 28 : 20, col: on ? C.white : C.mist }); ui.hit("gt" + i, x - 6, 22, 108, 34, s, () => { if (!on) { g.sel = i; g.sfx.play("move"); } }); });
    const row = (x, y, w, i, col) => ui.rect(x, y - 13, w, 19, col || (i % 2 ? C.ink : C.ink2), 0.9), w = Math.min(292, W / 2 - 30);
    if (!g.sel) {
      ui.text(`${g.progress.goalCount} of ${GOALS.length} done`, W - 24, 44, { size: 10, align: "right", col: C.paper });
      const half = Math.ceil(GOALS.length / 2), step = Math.min(21, (ui.H - 162) / (half - 1)); // clear of the music
      GOALS.forEach((q, i) => { const x = i < half ? 24 : W - 24 - w, y = 88 + (i % half) * step, on = d.goals[q.id]; row(x, y, w, i % half); if (on) ui.tick(x + 8, y - 6, C.gold); else ui.rect(x + 9, y - 6, 7, 7, C.grey, 0.5); ui.text(q.name, x + 26, y + 1, { size: 10, col: on ? C.mist : C.white, shadow: 0, max: w - 32 }); });
    } else {
      const L = 24, R = W - 24 - w;
      g.progress.table().slice(0, 10).forEach((e, i) => { const y = 88 + i * 20; row(L, y, w, i, e.house ? null : C.aquaD); ui.text(i + 1 + ".", L + 24, y + 1, { size: 10, align: "right", col: C.grey, shadow: 0 }); ui.text(e.name, L + 32, y + 1, { size: 10, col: e.house ? C.mist : C.white, shadow: 0 }); ui.text(fmt(e.score), L + w - 8, y + 2, { face: "big", size: 14, align: "right", col: e.house ? C.mist : C.gold }); });
      [["RUNS", fmt(d.runs)], ["BEST SCORE", fmt(d.pb)], ["BEST COMBO", fmt(d.bestCombo)], ["LONGEST GRIND", d.longestGrind.toFixed(1) + " m"], ["PLACES", g.progress.spotCount + " / " + SPOTS.length], ["TRICKS", g.progress.trickCount + " / " + TRICKS.length], ["GAPS", g.progress.gapCount + " / " + GAP_NAMES.length]]
        .forEach(([a, b], i) => { const y = 88 + i * 20; row(R, y, w, i); ui.text(a, R + 9, y + 1, { size: 10, col: C.mist, shadow: 0 }); ui.text(b, R + w - 8, y + 2, { face: "big", size: 15, align: "right", shadow: 1 }); });
    }
    foot(g, "[←][→] goals / scores  [ESC] back");
  },
  ok(g) { g.back(); },
  back(g) { g.go("title"); },
};

/* What the sea is doing, who says so, and a way into it. */
const BEACHES = ["tofino", "ukee"], TAG = { "MADE UP": "rust", MEASURED: "aqua", FORECAST: "gold", "OUR MATHS": "rust", AVERAGE: "mist", "NO DATA": "grey" };
const SIDES = { north: "NORTH", mid: "WEST", south: "SOUTH", east: "EAST" };
export const report = {
  /* Every break on the Island, and the secret ones once you have been. */
  list(g) { return g.park.breaks.filter((b) => !b.secret || has(b.id)); },
  enter(g) { const L = this.list(g); g.sel = Math.max(0, L.findIndex((b) => g.here && b.spot === g.here.id)); if (g.surf.state !== "live") g.surf.ask(); },
  count(g) { return this.list(g).length; },
  side(g) { this.flip(g); },
  flip(g) { if (g.mode === "run" || g.friends.on || g.sk.sea) { g.sfx.play("back"); return; } g.surf.fire(!g.surf.firing); g.sfx.play("ok"); },
  draw(g) {
    const { ui } = g, { W, H } = ui, s = g.surf, L = this.list(g), up = H > W, X = 20, warn = s.warning, surfed = g.progress.d.surfed || {};
    head(g, "SURF REPORT", s.firing ? "a dream day. not real" : s.stamp());
    g.sel = Math.min(g.sel, L.length - 1);
    /* today, or as good as it gets */
    const tw = up ? 128 : 86, th = up ? 34 : 19, tx = W - X - tw * 2 - 4, can = g.mode !== "run" && !g.friends.on && !g.sk.sea;
    ["TODAY", "FIRING"].forEach((t, i) => { const on = !!i === !!s.firing; ui.panel(tx + i * (tw + 4), 66, tw, th, { col: on ? (i ? C.rust : C.aquaD) : C.ink2, a: 1 }); ui.text(t, tx + i * (tw + 4) + tw / 2, 66 + th * 0.76, { face: "big", size: th * 0.7, align: "center", col: on ? C.white : can ? C.mist : C.grey }); ui.hit("day" + i, tx + i * (tw + 4), 62, tw, th + 8, i ? "Firing: every break at its best, made up" : "Today: the real forecast", () => { if (!on) this.flip(g); }); });
    ui.text(`${L.filter((b) => surfed[b.id] && !b.secret).length} OF 17 SURFED`, X, 66 + th * 0.72, { size: up ? 13 : 10, col: C.gold });

    const y0 = 66 + th + 7, foot0 = H - (up ? 70 : 44), lw = up ? W - X * 2 : Math.min(300, W * 0.42), step = Math.min(up ? 33 : 24, (up ? H * 0.52 : foot0 - y0) / L.length), z = Math.min(up ? 19 : 14, step * 0.74);
    L.forEach((b, i) => {
      const w = s.words(b), y = y0 + i * step, on = i === g.sel;
      ui.rect(X, y, lw, step - 1, on ? C.rust : i % 2 ? C.ink : C.ink2, 0.93);
      if (surfed[b.id] || b.secret) ui.tick(X + 7, y + step * 0.5, b.secret ? C.rust : C.gold);
      ui.text(w.name, X + 22, y + step * 0.76, { face: "big", size: z, col: on ? C.white : w.flat ? C.grey : C.paper, max: lw - 118 });
      ui.text(w.flat ? "FLAT" : w.size, X + lw - 44, y + step * 0.76, { face: "big", size: z, align: "right", col: w.flat ? C.grey : C.white });
      ui.text(b.secret ? "?" : SIDES[b.coast], X + lw - 5, y + step * 0.68, { size: up ? 9 : 7.5, align: "right", col: on ? C.white : C.mist, shadow: 0 });
      ui.hit("br" + i, X, y, lw, step, `${w.name}, ${w.town}: ${w.flat ? "flat" : w.size + " every " + w.swell}, ${w.wind}`, () => { if (g.sel === i) this.ok(g); else { g.sel = i; g.sfx.play("move"); } }, { hover: () => { if (!g.input.touched) g.hover(i); } });
    });

    /* the one you are looking at */
    const b = L[g.sel], w = s.words(b), rx = up ? X : X + lw + 12, rw = up ? lw : W - rx - X, k = up ? 1.35 : 1; let y = up ? y0 + L.length * step + 10 : y0;
    ui.panel(rx, y, rw, 92 * k, { a: 0.93 }); ui.rect(rx, y, rw, 20 * k, C.aquaD);
    ui.text(w.name, rx + 9, y + 15 * k, { face: "big", size: 15 * k }); ui.text(w.town.toUpperCase(), rx + rw - 8, y + 13.5 * k, { size: 9 * k, align: "right", col: C.paper, shadow: 0 });
    ui.text(w.flat ? "FLAT" : w.size, rx + 9, y + 52 * k, { face: "big", size: 32 * k, col: s.live || s.firing ? C.white : C.mist });
    const ax = rx + 17 + ui.width(w.flat ? "FLAT" : w.size, "big", 32 * k), aw = rx + rw - ax - 6;
    ui.text("every " + w.swell, ax, y + 35 * k, { size: 10 * k, col: C.paper, shadow: 0, max: aw });
    ui.text(w.face + ", " + w.shape, ax, y + 49 * k, { size: 10 * k, col: C.paper, shadow: 0, max: aw });
    ui.text(/^(no|calm)/.test(w.wind) ? w.wind : "wind " + w.wind, rx + 9, y + 68 * k, { size: 10 * k, col: C.mist, shadow: 0, max: rw - 16 });
    ui.text(w.say || "you know this one", rx + 9, y + 83 * k, { size: 10 * k, col: C.gold, shadow: 0, max: rw - 16 });
    y += 98 * k;
    const bh = up ? 52 : 26, no = g.mode === "run";
    ui.panel(rx, y, rw, bh, { col: no ? C.ink2 : C.rust, a: 1 }); ui.text(no ? "THE CLOCK IS ON" : "PADDLE OUT", rx + rw / 2, y + bh * 0.76, { face: "big", size: bh * 0.7, align: "center", col: no ? C.grey : C.white }); ui.hit("go", rx, y, rw, bh, "Paddle out at " + w.name, () => this.ok(g));
    y += bh + 16;
    if (warn && !s.firing && y < foot0 - 60) { ui.rect(rx, y - 11, rw, 15, C.rust, 0.95); ui.text(warn.toUpperCase() + ", FROM ENVIRONMENT CANADA", rx + 6, y, { size: 8.5, shadow: 0, max: rw - 10 }); y += 18; }
    const rows = s.rows(b), rs = Math.min(up ? 22 : 17, (foot0 - (up ? 24 : 6) - y) / rows.length);
    if (rs > 8) rows.forEach(([tag, a, v, c], i) => {
      ui.rect(rx, y - rs * 0.7, rw, rs - 1, i % 2 ? C.ink : C.ink2, 0.9);
      ui.text(tag, rx + 6, y, { size: 7.5, col: C[TAG[tag]], shadow: 0 }); ui.text(a, rx + 62, y, { size: 8.5, col: C.mist, shadow: 0 });
      ui.text(v, rx + 122, y, { size: 8.5, col: C.white, shadow: 0, max: rw > 380 ? rw * 0.42 : rw - 128 }); if (rw > 380) ui.text(c, rx + rw - 5, y, { size: 7.5, align: "right", col: C.mist, shadow: 0, max: rw * 0.56 - 128 });
      y += rs;
    });
    ["Data: Government of Canada (ECCC, CHS, DFO), NOAA. Shore: OpenStreetMap contributors.", "This is a game. Check a real forecast before you surf."].forEach((t, i) => ui.text(t, up ? rx : 100, up ? foot0 - 8 + i * 10 : 73 + i * 9, { size: up ? 7.5 : 7, col: C.paper, shadow: 0, max: up ? rw : W - 294 }));
    foot(g, (no ? "" : "[ENTER] paddle out  [↑][↓] beach  [←][→] today / firing  ") + "[ESC] back");
  },
  ok(g) { if (g.mode === "run") { g.sfx.play("back"); return; } g.go("surf", [...SPOTS, ...SHORES].find((s) => s.id === this.list(g)[g.sel].spot)); },
  back(g) { if (g.link.id === "surf" && g.from === "title") return g.link.to("/play"); g.up(); },
};

/* The whole coast. Free skate can start from anywhere you have already been, and the beaches are always open. */
export const map = {
  enter(g) { g.sel = Math.max(0, SPOTS.indexOf(g.here)); },
  count() { return SPOTS.length; },
  can(g, s) { return g.mode !== "run" && (!!g.progress.d.spots[s.id] || s === SPOTS[0] || BEACHES.includes(s.id)); },
  dir(g, a) {
    const s = SPOTS[g.sel], [dx, dz] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[a] || [0, 0];
    let best = -1, bd = Infinity;
    SPOTS.forEach((q, i) => { const x = q.go[0] - s.go[0], z = q.go[2] - s.go[2], f = x * dx + z * dz, side = Math.abs(x * dz) + Math.abs(z * dx); if (i !== g.sel && f > 2 && side < f * 3 && f + side * 2 < bd) { bd = f + side * 2; best = i; } });
    if (best >= 0) { g.sel = best; g.sfx.play("move"); }
  },
  draw(g) {
    const { ui } = g, { W, H } = ui, c = ui.x, d = g.progress.d, X = 20, Y = 68, w = Math.min(Math.round((H - 112) * 1.427), W - 190);
    head(g, "THE MAP", `${g.progress.spotCount} of ${SPOTS.length} places`);
    const { h, at } = g.chart.whole(ui, X, Y, w);
    for (const [t, x, z, s, al] of [["VANCOUVER", 70, 285, 10], ["NORTH VAN", 120, -440, 8], ["VANCOUVER ISLAND", -1030, 60, 9], ["STRAIT OF GEORGIA", -640, 180, 8, 0.6]]) { const [a, b] = at(x, z); ui.text(t, a, b, { size: s, align: t === "VANCOUVER ISLAND" ? "left" : "center", col: C.paper, out: C.ink, outW: 3, alpha: al || 1 }); }
    /* Pins are small for a thumb, so anywhere on the map picks the nearest. */
    const choose = (i) => { if (g.sel === i) this.ok(g); else { g.sel = i; g.sfx.play("move"); } };
    ui.hit("chart", X, Y, w, h, "", (e) => {
      const r = e.currentTarget.getBoundingClientRect(), px = X + ((e.clientX - r.left) / r.width) * w, py = Y + ((e.clientY - r.top) / r.height) * h;
      let near = -1, bd = 36;
      SPOTS.forEach((s, i) => { const [a, b] = at(s.go[0], s.go[2]), q = Math.hypot(a - px, b - py); if (q < bd) { bd = q; near = i; } });
      if (near >= 0 && near !== g.sel) choose(near);
    }, { mute: true });
    SPOTS.forEach((s, i) => { const [a, b] = at(s.go[0], s.go[2]), on = i === g.sel; pin(c, a, b, on ? 4.5 : 3, d.spots[s.id], on ? C.white : C.gold); if (on) { c.strokeStyle = C.rust; c.lineWidth = 2; c.beginPath(); c.arc(a, b, 7.5 + Math.sin(g.time * 6), 0, 7); c.stroke(); } ui.hit("sp" + i, a - 7, b - 7, 14, 14, s.n + (d.spots[s.id] ? "" : ", not found yet"), () => choose(i), { hover: () => g.hover(i) }); });
    for (const m of g.friends.mates.all.values()) if (m.here) { const [a, b] = at(m.raw.x, m.raw.z); c.fillStyle = C.ink; c.beginPath(); c.arc(a, b, 5, 0, 7); c.fill(); c.fillStyle = m.col; c.beginPath(); c.arc(a, b, 3.6, 0, 7); c.fill(); ui.text(m.peer.info.n, a, b - 8, { size: 8, align: "center", col: m.col, out: C.ink, outW: 3 }); }
    if (g.mode !== "demo") { const o = g.world.land.position, [a, b] = at(g.draw.x - o.x, g.draw.z - o.z); you(c, a, b, g.sk.f, 6); }

    const s = SPOTS[g.sel], x = X + w + 14, cw = W - x - 16, been = d.spots[s.id], can = this.can(g, s);
    ui.panel(x, Y - 2, cw, h + 4, { a: 0.9 }); ui.rect(x, Y - 2, 3, h + 4, been ? C.gold : C.grey);
    let y = Y + 22;
    for (const t of ui.wrap(s.n, "big", 20, cw - 20)) { ui.text(t, x + 12, y, { face: "big", size: 20, col: been ? C.white : C.mist }); y += 19; }
    for (const t of ui.wrap(g.surf.line(s.id) || s.s, "ui", 10, cw - 20)) { ui.text(t, x + 12, y - 4, { size: 10, col: C.mist, shadow: 0 }); y += 13; }
    ui.tab(been ? "STAMPED" : "NOT FOUND YET", x + 12, y + 2, { bg: been ? C.aquaD : "#48534f", size: 9 });
    y = H - 128;
    for (const t of ui.wrap(can ? (g.mode === "free" ? "Go there now." : "Free skate from here.") : g.mode === "run" ? (been || s === SPOTS[0] ? "The clock is on. You can jump here in free skate." : "The clock is on. Skate there once and free skate can start from here.") : "Skate there once and you can start from here.", "ui", 10, cw - 20)) { ui.text(t, x + 12, y, { size: 10, col: C.paper, shadow: 0 }); y += 13; }
    if (can) { ui.panel(x + 10, H - 104, cw - 20, 28, { col: C.rust, a: 1 }); ui.text("SKATE HERE", x + cw / 2, H - 84, { face: "big", size: 17, align: "center" }); ui.hit("go", x + 10, H - 104, cw - 20, 28, "Skate at " + s.n, () => this.ok(g)); }
    foot(g, (can ? "[ENTER] skate here  " : "") + "[←][→][↑][↓] look around  [ESC] back");
  },
  ok(g) { const s = SPOTS[g.sel]; if (!this.can(g, s)) { g.sfx.play("back"); return; } g.go("free", s); },
  back(g) { g.up(); },
};

const KEYS = [
  ["[←][→] or [A][D]", "steer, spin, balance"],
  ["[↑][↓] or [W][S]", "go and brake"],
  ["[SPACE]", "hold, let go: jump"],
  ["[X] or [J]", "tricks: flip, grab, grind, manual, tow"],
  ["In the sea", "[↓] catch a wave, [X] dive, tube, nose"],
  ["[E]", "through a door, when it says so"],
  ["[H]", "swap tapes: skate, snow, bike"],
  ["[TAB] [R] [ESC]", "map, start over, pause"],
  ["[M] [N] [B]", "music, next track, effects"],
  ["[Z] [K] [SHIFT]", "only flip, only grab, only grind"],
];

/* The same thing for thumbs. */
const TOUCH_KEYS = [
  ["Stick", "steer, spin, balance"], ["Stick up", "go faster"], ["Stick down", "brake, powerslide"], ["JUMP", "hold it, let go"],
  ["TRICK", "flip, grab, grind, manual, tow"], ["TRICK + a way", "a different trick each way"], ["In the sea", "down to catch it, TRICK to dive or tube"], ["Yellow button", "a door to somewhere else"], ["R, II", "start over, pause"],
];

export const options = {
  enter(g) { g.sel = 0; this.sure = false; },
  items(g) {
    const s = g.progress.d.set, pct = (v) => Math.round(v * 100) + "";
    return [
      { label: "MUSIC", val: pct(s.music), bar: s.music, adj: (v) => { s.music = clamp(Math.round((s.music + v * 0.1) * 10) / 10); g.music.setVolume(s.music); } },
      { label: "EFFECTS", val: s.sfxOn ? pct(s.sfx) : "OFF", bar: s.sfxOn ? s.sfx : 0, adj: (v) => { s.sfx = clamp(Math.round((s.sfx + v * 0.1) * 10) / 10); s.sfxOn = s.sfx > 0; g.sfx.setVolume(s.sfx); g.sfx.setOn(s.sfxOn); } },
      { label: "TV SCREEN", val: s.crt ? "ON" : "OFF", adj: () => { s.crt = !s.crt; g.look(); } },
      { label: "CAMERA SHAKE", val: s.shake ? "ON" : "OFF", adj: () => { s.shake = !s.shake; g.look(); } },
      { label: this.sure ? "SURE? PRESS AGAIN" : "ERASE PROGRESS", val: "", press: () => { if (this.sure) { g.progress.clear(); g.dress(); g.look(); this.sure = false; g.sfx.play("slam"); } else this.sure = true; } },
    ];
  },
  count(g) { return this.items(g).length; },
  moved() { this.sure = false; },
  side(g, d) { const it = this.items(g)[g.sel]; if (it.adj) { it.adj(d); g.progress.save(); g.sfx.play("tick"); } },
  draw(g) {
    const { ui } = g, { W } = ui;
    head(g, "OPTIONS", "Saved in this browser");
    this.items(g).forEach((it, i) => {
      const y = 92 + i * 27, on = i === g.sel, w = 214;
      ui.rect(20, y - 17, w, 24, on ? C.aquaD : C.ink, on ? 0.96 : 0.85); if (on) ui.rect(20, y - 17, 3, 24, C.rust);
      ui.text(it.label, 31, y, { size: 11, col: on ? C.white : C.mist, shadow: 0 });
      if (it.bar !== undefined) for (let k = 0; k < 10; k++) ui.rect(136 + k * 6, y - 9, 4, 10, k < Math.round(it.bar * 10) ? (k > 7 ? C.rust : C.aqua) : "#3a4442");
      if (it.val) ui.text(it.val, 20 + w - 9, y, { size: 10, align: "right", shadow: 0 });
      if (it.bar !== undefined) { ui.hit("o-" + i, 20, y - 17, 146, 24, it.label + " down, now " + it.val, () => { g.sel = i; this.side(g, -1); }); ui.hit("o+" + i, 166, y - 17, w - 146, 24, it.label + " up, now " + it.val, () => { g.sel = i; this.side(g, 1); }); }
      else ui.hit("o" + i, 20, y - 17, w, 24, it.label + " " + it.val, () => { g.sel = i; if (it.press) it.press(); else this.side(g, 1); });
    });
    const x = 246, w = Math.min(400, W - x - 20);
    ui.panel(x, 72, w, 220, { a: 0.86 });
    if (g.input.touched) TOUCH_KEYS.forEach(([k, v], i) => { const y = 90 + i * 19; ui.text(k, x + 10, y, { size: 10, col: C.gold, shadow: 0 }); ui.text(v, x + 112, y, { size: 10, col: C.paper, shadow: 0 }); });
    else KEYS.forEach(([k, v], i) => { const y = 90 + i * 19; ui.keys(k, x + 10, y, { size: 9 }); ui.keys(v, x + 112, y, { size: 10, col: C.paper }); });
    foot(g, "[←][→] change  [ESC] back");
  },
  ok(g) { const it = this.items(g)[g.sel]; if (it.press) it.press(); else this.side(g, 1); },
  back(g) { g.up(); },
};

/* ---------------- friends ---------------- */

function button(g, i, id, label, x, y, w, fn, o = {}) {
  const { ui } = g, on = g.sel === i, h = o.h || 30;
  ui.panel(x, y, w, h, { col: o.off ? C.ink : on ? C.rust : C.ink2, a: 1 });
  ui.text(label, x + (o.mid ? w / 2 : 11), y + h / 2 + 7, { face: "big", size: 18, align: o.mid ? "center" : "left", col: o.off ? C.grey : C.white });
  if (o.note) ui.text(o.note, x + w - 10, y + h / 2 + 3, { size: 9, align: "right", col: on ? C.white : C.mist, shadow: 0 });
  ui.hit(id, x, y, w, h, label + (o.note ? ", " + o.note : ""), () => { g.sel = i; fn(); }, { hover: () => g.hover(i) });
}

/* Make a room, or get into someone else's. */
export const friends = {
  enter(g) {
    const f = g.friends;
    f.name();
    this.code = f.invited;
    this.bad = f.full ? "That room is full. Six is the most." : "";
    f.full = false;
    g.sel = this.code ? 3 : 1;
  },
  count() { return 4; },
  moved() { if (document.activeElement && document.activeElement.tagName === "INPUT") document.activeElement.blur(); },
  draw(g) {
    const { ui } = g, { W } = ui, x = 24, w = 284, f = g.friends, link = !!f.invited;
    head(g, "WITH FRIENDS", "two to six riders");
    ui.text("YOUR NAME", x, 82, { size: 10, col: C.mist });
    ui.field("nm", x, 87, w, 30, "Your name", g.progress.d.name, (s) => { f.rename(s); return g.progress.d.name; }, { sel: g.sel === 0, max: 10, empty: "type a name", hover: () => g.hover(0) });
    button(g, 1, "mk", "MAKE A ROOM", x, 131, w, () => this.go(g, ""), { h: 34, note: "you get a link to send" });
    ui.rect(x, 184, w, 1, C.grey, 0.5);
    ui.text(link ? "YOU'RE INVITED" : "GOT A CODE?", x, 203, { size: 10, col: link ? C.gold : C.mist });
    ui.field("cd", x, 208, 156, 34, "Room code", this.code, (s) => { this.bad = ""; return (this.code = cleanCode(s)); }, { sel: g.sel === 2, max: 8, empty: "five letters", hover: () => g.hover(2) });
    button(g, 3, "jn", "JOIN", x + 166, 208, w - 166, () => this.join(g), { h: 34, mid: true });
    if (this.bad) ui.text(this.bad, x, 258, { size: 10, col: C.rust });

    const rx = x + w + 26, rw = Math.min(268, W - rx - 20);
    ui.panel(rx, 72, rw, 196, { a: 0.86 });
    let y = 94;
    for (const [a, b] of [["SKATE TOGETHER", "The whole map, no clock. You see each other's lines."], ["BATTLE", "Anyone can call one. Two minutes, one clock, best score."], ["ANY SCREEN", "Phones, tablets and computers can share a room."]]) {
      ui.text(a, rx + 12, y, { size: 11, col: C.aqua }); y += 14;
      for (const s of ui.wrap(b, "ui", 10, rw - 24)) { ui.text(s, rx + 12, y, { size: 10, col: C.paper, shadow: 0 }); y += 13; }
      y += 9;
    }
    y = 243;
    for (const s of ui.wrap("No account, nothing kept. Riders connect straight to each other, so only share a room with people you know.", "ui", 8, rw - 24)) { ui.text(s, rx + 12, y, { size: 8, col: C.grey, shadow: 0 }); y += 10; }
    foot(g, "[ENTER] choose  [ESC] back");
  },
  go(g, code) { g.friends.join(code); g.go("room"); },
  join(g) { if (goodCode(this.code)) return this.go(g, this.code); this.bad = this.code ? "Codes are five letters long." : "Type the code first."; g.sfx.play("back"); if (!this.code) g.ui.focus("cd"); },
  ok(g) { if (g.sel === 0) g.ui.focus("nm"); else if (g.sel === 1) this.go(g, ""); else if (g.sel === 2) g.ui.focus("cd"); else this.join(g); },
  /* Enter in a text box: a name moves on to the buttons, a code goes straight in. */
  typed(g) { if (g.sel === 2 || this.code) this.join(g); else { g.sel = 1; g.sfx.play("tick"); } },
  back(g) { this.moved(); g.go("title"); },
};

const STATE = { joining: "finding the room", lost: "can't reach the room, trying again" };

export const room = {
  items(g) {
    const f = g.friends, alone = !f.room.peers.size;
    return [
      { label: "SKATE", note: f.watch ? "A BATTLE IS ON" : f.room.list.some((p) => p.info.a) ? "JOIN IN" : "TOGETHER", fn: () => g.go("free") },
      { label: "BATTLE", note: alone ? "NEEDS TWO" : f.watch ? "ONE IS ON" : "2 MINUTES", fn: () => f.call() },
      { label: "SEND THE LINK", note: "", fn: () => { g.sfx.play("ok"); f.share(); } },
      { label: "BOARDS + KIT", fn: () => g.go("boards") },
      { label: "LEAVE", fn: () => { f.leave(); g.go("title"); } },
    ].map((it, i) => ({ ...it, fn: () => { g.sel = i; it.fn(); } }));
  },
  count() { return 5; },
  draw(g) {
    const { ui } = g, { W } = ui, f = g.friends, x = 24, w = Math.min(300, W - 270), rows = f.riders;
    head(g, "ROOM  " + f.code, STATE[f.room.state] || (rows.length === 1 ? "just you so far" : rows.length + " riders"));
    ui.text("WHO'S HERE", x, 82, { size: 10, col: C.mist });
    for (let i = 0; i < MAX; i++) {
      const y = 88 + i * 24, r = rows.sort((a, b) => f.room.seats().indexOf(a.id) - f.room.seats().indexOf(b.id))[i];
      ui.rect(x, y, w, 21, r ? (r.me ? C.aquaD : C.ink2) : C.ink, r ? 0.94 : 0.55);
      if (!r) { ui.text("- - -", x + 14, y + 14, { size: 9, col: C.grey, shadow: 0 }); continue; }
      ui.rect(x, y, 5, 21, r.col);
      ui.text(r.name, x + 14, y + 16, { face: "big", size: 16 });
      const s = r.me ? "you" : r.a === 1 ? (r.sea ? "at sea" : "skating") : r.a === 2 ? "paused" : "in the room";
      ui.text(s, x + w - (r.wins ? 58 : 10), y + 14, { size: 9, align: "right", col: C.mist, shadow: 0 });
      if (r.wins) ui.tab(r.wins + (r.wins === 1 ? " WIN" : " WINS"), x + w - 6, y + 4, { align: "right", size: 9, bg: C.gold, col: C.ink });
    }
    const said = f.shared && g.time - f.shared.t < 2.5, url = f.link.replace(/^https?:\/\/(www\.)?/, "");
    ui.text(said ? f.shared.s : url, x, 248, { size: 10, col: said ? C.gold : C.paper });
    if (rows.length === 1) ui.text("Send the link. Whoever opens it is in.", x, 263, { size: 10, col: C.mist });
    list(g, this.items(g), W - 222, 98, { w: 202, step: 30, size: 20, id: "rm" });
    foot(g, "[ENTER] choose  [ESC] leave");
  },
  ok(g) { this.items(g)[g.sel].fn(); },
  /* One press points at the door, the next goes through it. */
  back(g) { if (g.sel !== 4) { g.sel = 4; return; } this.items(g)[4].fn(); },
};

/* After a battle: who won, kept up to date until the last trick has landed. */
export const standings = {
  horizontal: true,
  items(g) { const f = g.friends; return [["REMATCH", "R", () => f.call()], ["KEEP SKATING", "", () => { f.put(); g.go("free"); }], ["THE ROOM", "ESC", () => { f.put(); g.go("room"); }]]; },
  count() { return 3; },
  draw(g) {
    const { ui } = g, { W, H } = ui, f = g.friends, t = f.table;
    ui.rect(0, 0, W, H, "#0c1010", 0.5);
    if (!t) return;
    const w = Math.min(430, W - 48), x = Math.round(W / 2 - w / 2), top = t.rows.filter((r) => r.place === 1), me = t.rows.find((r) => r.me), solo = t.rows.length < 2;
    const line = !t.settled ? "LAST TRICKS" : solo ? "NOBODY ELSE MADE IT" : top.length > 1 ? "DEAD HEAT" : top[0].me ? "YOU WIN" : top[0].name + " WINS";
    ui.tab("BATTLE  2:00", x, 24, { bg: C.aquaD, size: 10 });
    ui.text(line, x - 2, 74, { face: "big", size: solo && t.settled ? 28 : 40, col: t.settled && me && me.place === 1 && !solo ? C.gold : C.white, out: C.ink, outW: 6 });
    if (!t.settled) ui.text("waiting for " + t.rows.filter((r) => !r.done && !r.out).map((r) => (r.me ? "you" : r.name)).join(", ").toLowerCase(), x, 90, { size: 10, col: C.mist });
    else if (g.result && g.result.pb) ui.text("and a new personal best", x, 92, { face: "pen", size: 15, col: C.rust, out: C.ink, outW: 4 });
    t.rows.forEach((r, i) => {
      const y = 102 + i * 27, q = clamp((g.screenT - 0.15 - i * 0.08) * 6);
      ui.x.save(); ui.x.translate((1 - q) * -30, 0); ui.x.globalAlpha = q;
      ui.rect(x, y, w, 24, r.me ? C.aquaD : i % 2 ? C.ink : C.ink2, 0.94); ui.x.globalAlpha = 1; ui.rect(x, y, 5, 24, r.out ? C.grey : r.col);
      ui.text(r.place + ".", x + 34, y + 18, { face: "big", size: 17, align: "right", col: r.place === 1 ? C.gold : C.mist });
      ui.text(r.name, x + 44, y + 18, { face: "big", size: 17, col: r.out ? C.grey : C.white });
      if (r.wins) ui.text(r.wins + (r.wins === 1 ? " win" : " wins"), x + 168, y + 15, { size: 9, col: C.gold, shadow: 0 });
      ui.text(r.out ? "left early" : r.done ? "best combo " + fmt(r.best) : "still going", x + w - 108, y + 15, { size: 9, align: "right", col: C.mist, shadow: 0 });
      ui.text(fmt(r.score), x + w - 10, y + 18, { face: "big", size: 18, align: "right", col: r.place === 1 ? C.gold : C.white });
      ui.x.restore();
    });
    let bx = x;
    this.items(g).forEach(([label, key, fn], i) => { const bw = [118, 154, 142][i]; button(g, i, "st" + i, label, bx, H - 96, bw, fn); if (key) ui.key(key, bx + bw - (key.length > 1 ? 32 : 21), H - 87); bx += bw + 8; });
  },
  ok(g) { if (g.screenT > 0.55) this.items(g)[g.sel][2](); },
  back(g) { this.items(g)[2][2](); },
};

/* The run itself has no menu. */
export const play = { back() {} };
