/* Listens to the skater, talks to the scoreboard. No DOM. */

import { SCORE_TIERS } from "./config.js";
import { GAPS } from "./map.js";

const STALE = [1, 0.75, 0.5, 0.3, 0.15];
const RED_SECONDS = 15;

/* Landing it is one thing. Each of these is worth a bit more of what you did up there, and two at once is steezy. */
const STYLE = 0.12;
const MARKS = [
  ["SWITCH", (d) => d.back],
  ["TWEAKED", (d) => d.tweak >= 0.4], // held on to it
  ["DEAD STRAIGHT", (d, deg) => deg >= 180 && d.off < 0.3], // all the way round, and no further
  ["HUGE", (d) => d.height >= 1.5 && d.air >= 0.8],
];

/* What goes on the string: which way round he was, how far he went, and what he did. */
const title = (it) => (it.back ? "Switch " : "") + (it.deg ? it.deg + " " : "") + it.name;

export class Score {
  /* say(name, data): tells main.js what to show and play. */
  constructor(sk, say) {
    this.sk = sk;
    this.say = say;
    this.reset();
  }

  reset() {
    this.score = 0;
    this.combo = null;
    this.uses = {};
    this.meter = 0;
    this.red = false;
    this.air = [];
    this.stats = { bestCombo: 0, bestCount: 0, bestName: "", grind: 0, longestGrind: 0, tricks: 0, bails: 0, records: 0, press: false, spots: {}, ferry: 0, air: 0, spin: 0, pipe: 0, skitch: 0, waves: 0, biggest: 0, sand: 0, steeze: 0, gaps: {}, names: {} };
    this.sk.red = false;
  }

  get pending() { return this.combo ? Math.round(this.combo.base) * this.combo.mult : 0; }

  add(name, pts, o = {}) {
    if (!this.combo) this.combo = { items: [], base: 0, mult: 0, names: [] };
    const c = this.combo;
    const n = this.uses[name] || 0;
    const k = o.gap ? 1 : STALE[Math.min(n, STALE.length - 1)];
    this.uses[name] = n + 1;
    const it = { name, label: name, pts: pts * k, rate: (o.rate || 0) * (0.4 + 0.6 * k), kind: o.kind || "", gap: !!o.gap, k };
    c.items.push(it);
    c.mult += 1;
    c.base += it.pts;
    this.fill(0.02);
    return it;
  }

  fill(v) {
    if (this.red) { this.meter = Math.min(1, this.meter + v * 0.5); return; }
    this.meter = Math.min(1, this.meter + v);
    if (this.meter >= 1) { this.red = this.sk.red = true; this.say("red", true); }
  }

  tick(dt) {
    if (!this.red) return;
    this.meter -= dt / RED_SECONDS;
    if (this.meter <= 0) { this.meter = 0; this.red = this.sk.red = false; this.say("red", false); }
  }

  /* Every skater event passes through here first. */
  on(ev, d) {
    const sk = this.sk;
    switch (ev) {
      case "air":
        this.air = []; this.deg = 0;
        break;
      case "trick": {
        const it = this.add(d.name, d.pts, d);
        if (sk.state === 1 && sk.offBack && !sk.sea && d.kind === "flip") { it.back = true; it.label = title(it); }
        if (sk.state === 1 && (d.kind === "flip" || d.kind === "grab" || d.kind === "special")) this.air.push(it);
        this.say("trick", { name: d.name, kind: d.kind, item: it });
        break;
      }
      case "upgrade": {
        const c = this.combo, it = c && c.items[c.items.length - 1];
        if (!it) break;
        const n = this.uses[d.name] || 0;
        this.uses[d.name] = n + 1;
        c.base -= it.pts;
        it.pts = d.pts * STALE[Math.min(n, STALE.length - 1)];
        c.base += it.pts;
        it.name = d.name; it.label = title(it);
        this.say("trick", { name: d.name, kind: "flip", item: it });
        break;
      }
      case "hold": {
        const c = this.combo, it = c && c.items[c.items.length - 1];
        if (it && it.rate) { it.pts += it.rate * d; c.base += it.rate * d; }
        break;
      }
      case "spin": {
        this.stats.spin = Math.max(this.stats.spin, d.deg); this.deg = d.deg;
        const it = this.air[this.air.length - 1];
        if (it) {
          const more = it.pts * (d.deg / 360) + (d.deg / 180) * 40;
          it.pts += more;
          it.deg = d.deg; it.label = title(it);
          this.combo.base += more;
        } else this.add(d.deg + "", (d.deg / 180) * 110, { kind: "spin" });
        this.say("spin", d.deg);
        break;
      }
      case "land":
        this.stats.air = Math.max(this.stats.air, d.height || 0);
        this.gaps(d.from, null, null);
        this.landed = this.air.slice();
        if (d.sketchy && this.combo) { this.combo.base *= 0.85; this.say("sketchy"); } else if (this.combo && !d.wet) this.style(d);
        break;
      case "grindStart":
        if (d.airborne) {
          this.gaps(d.from.p, d.from.rail, d.rail);
          if (d.from.rail && d.from.rail.name !== d.rail.name && !this.gapHit) this.gap("Rail Transfer", 250);
        }
        this.landed = [];
        break;
      case "grindMove":
        this.stats.grind += d;
        if (sk.grind && sk.grind.pipe > this.stats.pipe) this.stats.pipe = sk.grind.pipe;
        this.along(d);
        break;
      case "grindEnd":
        this.stats.longestGrind = Math.max(this.stats.longestGrind, d.travel);
        break;
      case "tow": this.stats.skitch += d; break;
      case "catch-wave": this.stats.waves++; this.stats.biggest = Math.max(this.stats.biggest, d.h); break;
      case "beached": if (d > 3) this.stats.sand++; break;
      case "bank": this.bank(); break;
      case "hop": if (this.combo) this.say("hop", d); break;
      case "bail": this.bail(d); break;
      case "splash": case "lost": this.bail(ev); break;
      default:
    }
  }

  /* How it looked. */
  style(d) {
    const did = this.air.reduce((s, it) => s + it.pts, 0), marks = did ? MARKS.filter(([, ok]) => ok(d, this.deg || 0)).map(([n]) => n) : [];
    if (!marks.length) return;
    const pts = did * STYLE * marks.length;
    this.combo.base += pts;
    this.fill(0.015 * marks.length);
    if (marks.length < 2) return;
    this.stats.steeze++;
    this.say("steeze", { marks, pts: Math.round(pts) });
  }

  /* Long rails: the prize is for how far you ride them, once each. */
  along(d) {
    const g = this.sk.grind;
    if (!g) return;
    const was = g.far || 0;
    g.far = was + d;
    for (const q of GAPS) if (q.metres && q.grindTo === g.rail.name && was < q.metres && g.far >= q.metres) this.gap(q.name, q.pts);
  }

  gaps(from, fromRail, toRail) {
    this.gapHit = null;
    const p = this.sk.p;
    for (const g of GAPS) {
      let ok;
      if (g.metres || (g.air && Math.hypot(p.x - from.x, p.z - from.z) < g.air)) continue;
      if (g.grindTo) ok = !!toRail && toRail.name === g.grindTo && g.a(from);
      else ok = (g.a(from) && g.b(p)) || (g.both && g.b(from) && g.a(p));
      if (ok) { this.gapHit = g; this.gap(g.name, g.pts); return; }
    }
  }

  gap(name, pts) {
    this.stats.gaps[name] = (this.stats.gaps[name] || 0) + 1;
    const it = this.add(name, pts, { gap: true, kind: "gap" });
    this.fill(0.06);
    this.say("gap", { name, pts, item: it, flips: this.air.map((i) => i.name) });
  }

  bank() {
    const c = this.combo;
    this.combo = null;
    this.air = [];
    if (!c || !c.items.length) return;
    const total = Math.round(c.base) * c.mult;
    this.score += total;
    for (const it of c.items) if (!it.gap) { this.stats.tricks++; this.stats.names[it.name] = (this.stats.names[it.name] || 0) + 1; }
    this.stats.bestCount = Math.max(this.stats.bestCount, c.mult);
    if (total > this.stats.bestCombo) { this.stats.bestCombo = total; this.stats.bestName = c.items.map((i) => i.label).join(" + "); }
    this.fill(Math.min(0.34, total / 13000 + c.mult * 0.02));
    const tier = SCORE_TIERS.find(([min]) => total >= min);
    this.say("bank", { total, combo: c, tier: tier ? tier[1] : null, rank: tier ? SCORE_TIERS.indexOf(tier) : 9 });
  }

  bail(why) {
    const c = this.combo;
    this.combo = null;
    this.air = [];
    this.stats.bails++;
    const lost = c ? Math.round(c.base) * c.mult : 0;
    this.meter = 0;
    if (this.red) { this.red = this.sk.red = false; this.say("red", false); }
    this.say("lost", { lost, combo: c, why });
  }

  /* Turning up somewhere pays a little; more the first time ever. */
  visit(fresh) { this.score += fresh ? 1000 : 250; this.fill(0.05); }

  /* 45s are worth points on their own, no combo needed. */
  pickup(kind) {
    if (kind === "press") { this.stats.press = true; this.score += 5000; this.fill(1); return 5000; }
    this.stats.records++;
    const pts = 250 * this.stats.records;
    this.score += pts;
    this.fill(0.08);
    return pts;
  }
}
