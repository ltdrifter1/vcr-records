/* Everything on screen during a run, plus the music strip, which is on screen always. */

import { C, clock, fmt } from "./ui.js";
import { SPOTS } from "./places.js";

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/* What went wrong, in words you can use next time. */
const WHY = { flip: "too low for that flip", grab: "let go of the grab to land", angle: "landed sideways", grind: "lost your balance: steer against it", manual: "lost your balance: up and down against it", foam: "stay ahead of the white water", nose: "lost the nose: up and down against it", splash: "the ocean is not a landing", lost: "that was not a road" };

export class Hud {
  constructor(ui) {
    this.ui = ui;
    this.reset();
    this.feed = [];
    this.toast = 0;
    this.needle = 0;
  }

  reset() {
    this.shown = 0; // score as displayed, chases the real one
    this.bump = 0;
    this.out = null; // the combo that just ended
    this.flash = null; // big centre call
    this.pop = 0;
    this.count = 0;
    this.why = null;
    this.card = null; // the name of where you just arrived
    this.linked = 0; // a quick hop just kept the combo going
  }

  push(tag, text, col) { this.feed.push({ tag, text, col, t: 0 }); if (this.feed.length > 4) this.feed.shift(); }
  call(text, sub, col = C.white, secs = 1.3) { this.flash = { text, sub, col, t: 0, secs }; }

  bank(d) { this.out = { ...d, t: 0, ok: true }; if (d.tier) this.flash = { text: d.tier, col: d.rank < 3 ? C.gold : C.aqua, t: 0, secs: 1.5, tier: true }; }
  lost(d) { this.why = WHY[d.why] ? { text: WHY[d.why], t: 0 } : null; if (d.combo) this.out = { ...d, t: 0, ok: false }; }

  update(dt) {
    for (const f of this.feed) f.t += dt;
    this.feed = this.feed.filter((f) => f.t < 3);
    if (this.out && (this.out.t += dt) > 1.35) this.out = null;
    if (this.flash && (this.flash.t += dt) > this.flash.secs) this.flash = null;
    if (this.why && (this.why.t += dt) > 1.7) this.why = null;
    if (this.card && (this.card.t += dt) > 3) this.card = null;
    this.linked = Math.max(0, this.linked - dt);
    this.bump = Math.max(0, this.bump - dt * 5);
    this.pop = Math.max(0, this.pop - dt * 7);
    this.toast = Math.max(0, this.toast - dt);
  }

  draw(g, dt) {
    const { ui } = this, { W, H } = ui, s = g.score;
    g.friends.mates.tags(ui); // under everything else
    /* score */
    if (this.shown < s.score) { this.shown = Math.min(s.score, this.shown + Math.max(37, (s.score - this.shown) * 9) * dt); this.bump = Math.max(this.bump, 0.35); }
    else this.shown = s.score;
    ui.tab("SCORE", 14, 13, { bg: C.aquaD });
    ui.text(fmt(this.shown), 13, 53 + this.bump, { face: "big", size: 32 + this.bump * 3, out: C.ink, outW: 5 });
    const chase = g.friends.rival(s.score), rival = chase || (g.mode === "run" && !g.friends.racing ? g.progress.nextRival(s.score) : null);
    if (rival) {
      const w = 118, k = clamp(s.score / rival.score);
      /* The gold part is what the combo in the air would add, if you land it. */
      const k2 = clamp((s.score + s.pending) / rival.score), mine = rival.name === "YOUR BEST", win = k2 >= 1;
      ui.rect(14, 61, w, 5, C.ink, 0.8); ui.rect(15 + (w - 2) * k, 62, (w - 2) * (k2 - k), 3, win && Math.floor(g.time * 9) % 2 ? C.white : C.gold); ui.rect(15, 62, (w - 2) * k, 3, C.rust);
      if (chase && chase.behind) ui.text(chase.score > 1 ? "LEADING  " + rival.name + "  BY " + fmt(s.score - chase.score) : "FIRST TO SCORE LEADS", 14, 78, { size: 9, col: C.gold, out: C.ink, outW: 3 });
      else ui.text(win ? (mine ? "LAND IT: NEW BEST" : "LAND IT: PASS " + rival.name) : "NEXT  " + rival.name + "  " + fmt(rival.score), 14, 78, { size: 9, col: win ? C.gold : C.paper, out: C.ink, outW: 3 });
    } else if (g.mode === "run" && !g.friends.racing) ui.text("TOP OF THE BOARD", 14, 66, { size: 9, col: C.gold, out: C.ink, outW: 3 });

    /* clock */
    if (g.mode === "run") {
      const low = g.clock <= 10 && g.clock > 0, beat = low ? 1 - (g.clock % 1) : 0;
      const over = g.clock <= 0;
      ui.text(over ? "LAST TRICK" : clock(g.clock), W - 14, over ? 38 : 47, { face: "big", size: over ? 22 : 36 + (low && !g.free ? (1 - beat) * 7 : 0), align: "right", col: g.free ? (Math.floor(g.time * 2) % 2 ? C.aqua : C.mist) : low || over ? C.rust : C.white, out: C.ink, outW: 5 });
      if (g.progress.d.pb && !g.friends.racing) ui.text("BEST  " + fmt(g.progress.d.pb), W - 15, 62, { size: 9, align: "right", col: C.paper, out: C.ink, outW: 3 });
    } else if (g.mode === "free") {
      ui.tab("FREE SKATE", W - 14, 13, { align: "right", bg: C.green, col: C.ink });
      if (g.friends.on) ui.text("room " + g.friends.code + (g.friends.watch ? "   battle " + clock(g.friends.left) : ""), W - 14, 40, { size: 9, align: "right", col: C.paper, out: C.ink, outW: 3 });
      else ui.text(g.here ? "R: back to " + g.here.n.toLowerCase().replace(/^the /, "") : "no clock", W - 14, 40, { size: 9, align: "right", col: C.paper, out: C.ink, outW: 3 });
    }

    /* records found this run */
    const st = s.stats;
    if (st.records || st.press) for (let i = 0; i < 5; i++) { if (i < st.records) ui.disc(20 + i * 15, 92, 6, g.time * 3 + i, [C.aqua, C.gold, C.rust, C.green, C.paper][i]); else { ui.x.globalAlpha = 0.35; ui.disc(20 + i * 15, 92, 6, 0, C.grey); ui.x.globalAlpha = 1; } }
    if (st.press) ui.disc(98, 92, 7, g.time * 3, C.gold);

    const small = g.input.touched, my = st.records || st.press ? 106 : 90;
    if (g.sk.p.z < 480) g.chart.mini(g, 16, my, small ? 58 : 76); else { const q = small ? 58 : 76; ui.rect(14, my - 2, q + 4, q + 4, C.ink, 0.8); ui.text("OFF THE", 16 + q / 2, my + q / 2 - 2, { size: 9, align: "center", col: C.mist }); ui.text("MAP", 16 + q / 2, my + q / 2 + 11, { size: 9, align: "center", col: C.mist }); }
    ui.hit("mini", 14, my - 2, small ? 62 : 80, small ? 62 : 80, "Open the map", () => g.command("map"));
    this.vu(g, 14, H - 62, dt);
    /* Hills are for numbers. */
    const kmh = g.sk.speed * 3.6;
    if (g.sk.state !== 3 && kmh > 65) { const hot = kmh > 74; ui.text(Math.round(kmh) + "", 96, H - 34, { face: "big", size: hot ? 24 : 20, col: hot ? C.gold : C.white, out: C.ink, outW: 5 }); ui.text("KM/H", 98, H - 24, { size: 8, col: C.paper, out: C.ink, outW: 3 }); }
    this.dare(g, dt);
    this.sea(g, W / 2, H - 20);
    this.combo(g, W / 2, H - 77);
    this.balance(g);
    this.calls(g);
    if (this.why) { const t = this.why.t, a = clamp(t * 9) * clamp((1.7 - t) * 4); ui.text(this.why.text, W / 2, H * 0.36, { face: "pen", size: 17, align: "center", col: C.paper, out: C.ink, outW: 5, alpha: a }); }
    this.place(g, W / 2 - (g.friends.on && g.input.touched ? 30 : 0)); // room for the list
    if (g.hint && !this.out && !this.card && !(this.flash && (g.friends.racing || g.sk.sea))) { ui.panel(W / 2 - g.hintW / 2 - 10, H * 0.2 - 2, g.hintW + 20, 22, { a: 0.78 }); g.hintW = ui.keys(g.hint, W / 2, H * 0.2 + 13, { align: "center" }); }
    /* Thumb buttons have the right-hand edge to themselves: lists go to the left of them. */
    const thumb = g.input.touched, right = thumb ? W - 116 : W - 14, end = g.friends.on ? g.friends.roster(ui, right, thumb ? 22 : g.mode === "run" ? 66 : 54) : 0;
    this.drawFeed(right, Math.max(thumb ? 66 : 84, end + 4));
  }

  /* What somebody has dared you to do, and how long you have. */
  dare(g, dt) {
    const { ui } = this, k = g.dares.cur, won = this.dared, small = g.input.touched, x = 14, y = (g.score.stats.records || g.score.stats.press ? 106 : 90) + (small ? 70 : 90);
    if (won) {
      won.t -= dt; if (won.t <= 0) this.dared = null;
      const p = clamp((1.8 - won.t) * 8); ui.rect(x, y, 150, 31, C.gold, 0.95); ui.text(won.text, x + 8, y + 12, { size: 9, col: C.ink, shadow: 0, max: 136 }); ui.text("+" + fmt(won.pts) + (won.row > 1 ? "   " + won.row + " IN A ROW" : ""), x + 8, y + 26, { face: "big", size: 14 + (1 - p) * 6, col: C.ink, shadow: 0 });
      return;
    }
    if (!k || !g.daring) return;
    const low = k.t < 6;
    ui.panel(x, y, 150, 31, { a: 0.85 }); ui.rect(x, y, 3, 31, C.gold);
    ui.text(k.text, x + 10, y + 13, { size: 9, col: C.white, max: 134 }); ui.text("DARE  +" + fmt(k.pts * Math.min(5, 1 + g.dares.row)), x + 10, y + 25, { size: 8, col: C.gold, shadow: 0 });
    ui.rect(x + 3, y + 29, 147 * clamp(k.t / k.of), 2, low && Math.floor(g.time * 6) % 2 ? C.rust : C.gold);
  }

  /* Lying out the back, the only question is what is next. */
  sea(g, cx, y) {
    const { ui } = this, s = g.sk.sea;
    if (!s || s.mode !== "paddle") return;
    const n = s.brk.next(0.45), w = n && n.w, big = w && w.H > s.brk.c.H * 1.15;
    ui.text(!w ? "FLAT RIGHT NOW" : n.secs > 1 ? `${big ? "BIG ONE" : "NEXT WAVE"}  ${w.H.toFixed(1)} M  IN ${Math.ceil(n.secs)}` : `${w.H.toFixed(1)} M, HERE NOW`, cx, y, { size: 10, align: "center", col: big ? C.gold : C.paper, out: C.ink, outW: 3 });
  }

  /* You are here: drops in at the top, gets stamped if it is new, and goes. */
  place(g, cx) {
    const { ui } = this, k = this.card;
    if (!k) return;
    const w = Math.max(ui.width(k.n, "big", 22), ui.width(k.s, "ui", 9)) + 30, a = clamp(k.t * 7), y = 12 - 54 * (1 - a * (2 - a)) - 54 * clamp((k.t - 2.75) * 4), x = Math.round(cx - w / 2);
    ui.panel(x, y, w, 38, { a: 0.9 }); ui.rect(x, y, 4, 38, k.no ? C.gold : C.aqua);
    ui.text(k.n, cx + 2, y + 21, { face: "big", size: 22, align: "center" });
    ui.text(k.s, cx + 2, y + 32, { size: 9, align: "center", col: C.mist, shadow: 0 });
    if (k.no && k.t > 0.3) {
      const q = clamp((k.t - 0.3) * 9), c = ui.x;
      c.save(); c.translate(x + w - 4, y + 38); c.rotate(-0.12); c.scale(2.4 - q * 1.4, 2.4 - q * 1.4); c.globalAlpha = q;
      const t = "NEW  " + k.no + " / " + SPOTS.length, tw = ui.width(t, "ui", 9) + 10; c.fillStyle = C.rust; c.fillRect(-tw / 2, -7, tw, 14); c.strokeStyle = C.paper; c.lineWidth = 1; c.strokeRect(-tw / 2 + 1.5, -5.5, tw - 3, 11);
      ui.text(t, 0, 3.5, { size: 9, align: "center", shadow: 0 }); c.restore(); c.globalAlpha = 1;
    }
    if (k.pts) ui.text("+" + fmt(k.pts), x + 2, y + 50, { size: 11, col: C.gold, out: C.ink, outW: 3 });
  }

  /* The special meter is a VU meter. In the red is where you want to be. */
  vu(g, x, y, dt) {
    const { ui } = this, c = ui.x, s = g.score, w = 74, h = 46;
    const jump = g.music.level(g.time) * 0.09;
    this.needle += (clamp(s.meter * 0.92 + jump) - this.needle) * Math.min(1, dt * 14);
    ui.panel(x, y, w, h, { col: "#1b2020", a: 0.95 });
    const face = s.red && Math.floor(g.time * 7) % 2 ? "#f0d9a2" : "#ddcfa6";
    ui.rect(x + 3, y + 3, w - 6, h - 15, face);
    c.save(); c.beginPath(); c.rect(x + 3, y + 3, w - 6, h - 15); c.clip();
    const cx = x + w / 2, cy = y + h + 14, R = 47, A0 = -2.28, A1 = -0.86, red = lerp(A0, A1, 0.7);
    c.lineWidth = 1.5; c.strokeStyle = C.ink; c.beginPath(); c.arc(cx, cy, R, A0, red); c.stroke();
    c.lineWidth = 3.5; c.strokeStyle = C.rust; c.beginPath(); c.arc(cx, cy, R + 1, red, A1); c.stroke();
    c.lineWidth = 1; c.strokeStyle = C.ink;
    for (let i = 0; i <= 8; i++) { const a = lerp(A0, A1, i / 8); c.beginPath(); c.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.lineTo(cx + Math.cos(a) * (R + (i % 2 ? 3 : 5)), cy + Math.sin(a) * (R + (i % 2 ? 3 : 5))); c.stroke(); }
    ui.text("VU", x + 8, y + h - 16, { size: 8, col: C.ink, shadow: 0 });
    const a = lerp(A0, A1, this.needle) + (s.red ? Math.sin(g.time * 47) * 0.02 : 0);
    c.strokeStyle = "#111"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * (R + 3), cy + Math.sin(a) * (R + 3)); c.stroke();
    c.restore();
    ui.text(s.red ? "IN THE RED" : "LEVEL", x + w / 2, y + h - 3.5, { size: 8, align: "center", col: s.red ? C.rust : C.grey, shadow: 0 });
    if (s.red) ui.keys("[X] big air: special", x + w + 8, y + h - 4, { size: 9 });
  }

  combo(g, cx, y) {
    const { ui } = this, c = g.score.combo, W = ui.W;
    const max = Math.min(420, W - 210);
    if (c && c.items.length) {
      if (c.mult !== this.count) { this.count = c.mult; this.pop = 1; }
      const base = fmt(c.base), m = "x" + c.mult, size = 24 + this.pop * 5;
      const w1 = ui.width(base, "big", 24), w2 = ui.width(m, "big", 24), x0 = cx - (w1 + w2 + 9) / 2;
      ui.text(base, x0, y, { face: "big", size: 24, out: C.ink, outW: 5 });
      ui.text(m, x0 + w1 + 9, y + this.pop, { face: "big", size, col: c.mult >= 8 ? C.gold : c.mult >= 4 ? C.rust : C.aqua, out: C.ink, outW: 5 });
      this.string(c.items, cx, y + 15, max, -1);
      /* On the ground with a combo: this is how long you have to link it. Gold while a jump will do it. */
      const sk = g.sk;
      if (sk.state === 0 && !sk.manual && sk.linkT > 0) { const lw = 92 * clamp(sk.linkT / (sk.sea ? 2.6 : sk.ride === "foot" ? sk.linkMax : 0.34)); ui.rect(cx - 47, y - 27, 94, 5, C.ink, 0.8); ui.rect(cx - lw / 2, y - 26, lw, 3, sk.sea || sk.ride === "foot" ? C.aqua : sk.canHop ? C.gold : C.grey); }
      else if (this.linked > 0) ui.text("LINKED", cx, y - 22, { size: 10, align: "center", col: C.gold, out: C.ink, outW: 3, alpha: clamp(this.linked * 5) });
    } else if (this.out) {
      const o = this.out, t = o.t;
      if (o.ok) {
        const k = clamp(t * 7), up = Math.max(0, t - 0.75) * 60, a = clamp((1.35 - t) * 3);
        ui.text("+" + fmt(o.total), cx, y - up, { face: "big", size: lerp(40, 28, k), align: "center", col: C.gold, out: C.ink, outW: 6, alpha: a });
        ui.x.globalAlpha = a; this.string(o.combo.items, cx, y + 15 - up * 0.4, max, 1); ui.x.globalAlpha = 1;
      } else {
        const fall = t * t * 46, a = clamp((1.2 - t) * 2.2);
        ui.text(fmt(o.lost), cx, y + fall, { face: "big", size: 26, align: "center", col: C.rust, out: C.ink, outW: 5, alpha: a });
        const w = ui.width(fmt(o.lost), "big", 26) + 14;
        ui.rect(cx - w / 2, y - 9 + fall, w * clamp(t * 9), 3, C.white, a);
        ui.x.globalAlpha = a; this.string(o.combo.items, cx, y + 15 + fall, max, 0); ui.x.globalAlpha = 1;
      }
    } else this.count = 0;
  }

  /* Trick names, newest last. Two lines, then the oldest drop off the front. mode: -1 live, 1 banked, 0 lost */
  string(items, cx, y, max, mode) {
    const { ui } = this, rows = [[]];
    let w = 0;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i], lw = ui.width(it.label.toUpperCase(), "ui", 10) + 15;
      if (w + lw > max) { if (rows.length === 2) break; rows.push([]); w = 0; }
      rows[rows.length - 1].unshift({ it, lw, last: i === items.length - 1, first: i === 0 });
      w += lw;
    }
    rows.reverse().forEach((row, r) => {
      let x = cx - (row.reduce((s, k) => s + k.lw, 0) - 15) / 2;
      const yy = y + r * 12;
      for (const k of row) {
        const col = mode === 0 ? "#b98a7a" : k.it.gap ? C.gold : k.it.kind === "special" ? C.rust : k.last && mode < 0 ? C.white : k.it.k < 0.5 ? C.grey : C.mist;
        ui.text(k.it.label.toUpperCase(), x, yy, { size: 10, col, out: C.ink, outW: 3 });
        if (!k.last) ui.text("+", x + k.lw - 12, yy, { size: 10, col: C.grey, out: C.ink, outW: 3 });
        x += k.lw;
      }
    });
  }

  balance(g) {
    const { ui } = this, sk = g.sk, m = sk.manual || (sk.grind && sk.grind.m);
    if (!m || (m.t < 0.35 && Math.abs(m.bal) < 0.3)) return;
    const { W, H } = ui, c = ui.x, b = clamp(m.bal, -1, 1), hot = Math.abs(b) > 0.62;
    const flash = hot && Math.floor(g.time * 12) % 2;
    if (sk.manual) {
      const x = W / 2 + 74, y = H * 0.5, h = 62;
      ui.rect(x - 4, y - h / 2 - 2, 8, h + 4, C.ink, 0.8);
      ui.rect(x - 2, y - h / 2, 4, h * 0.19, C.rust); ui.rect(x - 2, y + h * 0.31, 4, h * 0.19, C.rust); ui.rect(x - 2, y - h * 0.31, 4, h * 0.62, C.mist);
      const my = y - b * h * 0.5; // up on the stick pushes the marker up
      ui.rect(x - 8, my - 3, 16, 6, C.ink); ui.rect(x - 7, my - 2, 14, 4, flash ? C.rust : C.white);
    } else {
      const x = W / 2, y = H * 0.24, R = 88, span = 0.42;
      c.lineCap = "butt";
      const arc = (a0, a1, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y + R, R, -Math.PI / 2 + a0 * span, -Math.PI / 2 + a1 * span); c.stroke(); };
      c.globalAlpha = 0.8; arc(-1.05, 1.05, C.ink, 9); c.globalAlpha = 1;
      arc(-1, -0.62, C.rust, 4); arc(-0.62, 0.62, C.mist, 4); arc(0.62, 1, C.rust, 4);
      const a = -Math.PI / 2 + b * span;
      c.strokeStyle = C.ink; c.lineWidth = 7; c.beginPath(); c.moveTo(x + Math.cos(a) * (R - 9), y + R + Math.sin(a) * (R - 9)); c.lineTo(x + Math.cos(a) * (R + 9), y + R + Math.sin(a) * (R + 9)); c.stroke();
      c.strokeStyle = flash ? C.rust : C.white; c.lineWidth = 4; c.beginPath(); c.moveTo(x + Math.cos(a) * (R - 8), y + R + Math.sin(a) * (R - 8)); c.lineTo(x + Math.cos(a) * (R + 8), y + R + Math.sin(a) * (R + 8)); c.stroke();
    }
  }

  calls(g) {
    const f = this.flash;
    if (!f) return;
    const { ui } = this, { W, H } = ui, k = clamp(f.t * 9), a = clamp((f.secs - f.t) * 4);
    const size = lerp(f.tier ? 58 : 50, f.tier ? 34 : 30, k), y = H * (g.sk.vert ? 0.16 : 0.24);
    const c = ui.x;
    c.save(); c.translate(W / 2, y); c.rotate(-0.045);
    ui.text(f.text, 0, 0, { face: "big", size, align: "center", col: f.col, out: C.ink, outW: 7, alpha: a });
    if (f.sub) ui.text(f.sub, 0, 17, { size: 11, align: "center", col: C.paper, out: C.ink, outW: 4, alpha: a });
    c.restore();
  }

  drawFeed(x, y) {
    const { ui } = this;
    this.feed.forEach((f, i) => {
      const a = clamp(f.t * 6), b = clamp((3 - f.t) * 4), w = Math.min(190, Math.max(ui.width(f.text, "ui", 10), ui.width(f.tag, "ui", 8)) + 16);
      const xx = x - w * a + (1 - b) * (w + 20), yy = y + i * 29;
      ui.rect(xx, yy, w + 2, 25, C.ink, 0.85); ui.rect(xx, yy, 3, 25, f.col || C.rust);
      ui.text(f.tag, xx + 8, yy + 9, { size: 8, col: f.col || C.rust, shadow: 0 });
      ui.text(f.text, xx + 8, yy + 20, { size: 10, col: C.white, shadow: 0, max: w - 14 });
    });
  }

  /* Bottom right, every screen, every state. */
  strip(g) {
    const { ui } = this, { W, H } = ui, m = g.music, t = m.track, w = 196, h = 36, x = W - w - 12, y = H - h - 12;
    ui.panel(x, y, w, h, { a: 0.9 });
    const img = g.covers.get(t);
    if (img) { ui.x.imageSmoothingEnabled = false; ui.x.drawImage(img, x + 3, y + 3, 30, 30); ui.x.imageSmoothingEnabled = true; }
    else { ui.rect(x + 3, y + 3, 30, 30, C.ink2); ui.disc(x + 18, y + 18, 11, m.state === "playing" ? g.time * 3.4 : 0.4, C.aquaD); }
    const dead = m.state === "dead", on = m.state === "playing";
    const bw = 17, bx = x + w - bw * 3 - 3;
    const tw = bx - x - 41;
    let a = "", b = "";
    if (dead) { a = "NO SIGNAL"; b = "Could not reach the catalogue"; }
    else if (!t) { a = "TUNING IN"; b = "Club Copy radio"; }
    else { a = t.title; b = t.artist; }
    if (m.state === "waiting" && !m.gestured && Math.floor(g.time * 1.6) % 2) b = g.input.touched ? "Tap anywhere for sound" : "Press any key for sound";
    const aw = ui.width(a, "ui", 10);
    /* long titles crawl once, then rest */
    const over = Math.max(0, aw - tw), cyc = over ? (g.time % (6 + over / 16)) : 0, off = over ? clamp((cyc - 2) * 22, 0, over) : 0;
    ui.x.save(); ui.x.beginPath(); ui.x.rect(x + 37, y + 2, tw, 14); ui.x.clip();
    ui.text(a, x + 38 - off, y + 13, { size: 10, col: dead ? C.rust : C.white });
    ui.x.restore();
    ui.text(b, x + 38, y + 24, { size: 9, col: C.mist, max: tw });
    if (t && !dead) {
      const el = m.a.el, d = isFinite(el.duration) && el.duration > 0 ? el.duration : t.duration || 1;
      ui.rect(x + 38, y + 29, tw - 2, 2, C.ink2); ui.rect(x + 38, y + 29, (tw - 2) * clamp(el.currentTime / d), 2, on ? C.aqua : C.grey);
    }
    const c = ui.x, by = y + h / 2;
    c.fillStyle = C.white;
    if (on) { c.fillRect(bx + 5, by - 5, 3, 10); c.fillRect(bx + 10, by - 5, 3, 10); } else ui.arrow(bx + 8, by, "r", 6);
    ui.arrow(bx + bw + 6, by, "r", 5); c.fillStyle = C.white; c.fillRect(bx + bw + 12, by - 5, 2, 10);
    /* sfx lamp */
    const sx = bx + bw * 2;
    ui.text("FX", sx + 9, by + 1, { size: 9, align: "center", col: g.sfx.on ? C.white : C.grey });
    ui.rect(sx + 3, by + 4, 11, 2, g.sfx.on ? C.aqua : C.rustD);
    ui.hit("m-play", bx, y, bw, h, on ? "Pause music (M)" : "Play music (M)", () => g.command("music"));
    ui.hit("m-next", bx + bw, y, bw, h, "Next track (N)", () => g.command("next"));
    ui.hit("m-fx", sx, y, bw, h, g.sfx.on ? "Turn sound effects off (B)" : "Turn sound effects on (B)", () => g.command("sfx"));
    if (t && !dead && t.page) ui.hit("m-page", x, y, bx - x - 2, h, `${t.title} by ${t.artist}. Open the ${t.release.title} release page in a new tab`, null, { href: t.page, blank: true });

    /* Now playing slides up over the strip when a new record starts. */
    if (this.toast > 0 && t && !dead) {
      const k = clamp((5 - this.toast) * 4) * clamp(this.toast * 4), yy = y - 17 * k;
      ui.x.save(); ui.x.beginPath(); ui.x.rect(x, y - 20, w, 20); ui.x.clip();
      ui.rect(x, yy, w, 17, C.aquaD);
      ui.text("NOW PLAYING", x + 5, yy + 12, { size: 9, col: C.white, shadow: 0 });
      ui.text((t.release.catalogue || "") + (t.release.year ? "  " + t.release.year : ""), x + w - 5, yy + 12, { size: 9, col: C.paper, align: "right", shadow: 0 });
      ui.x.restore();
    }
  }
}
