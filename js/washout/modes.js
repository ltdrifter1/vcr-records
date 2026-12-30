/* WASHOUT — what there is to do. Six modes on four maps:
   day      THE FOREST   the real trail network, named trails, medals, a shuttle, sunset
   shore    THE SHORE    Fromme, Seymour and Cypress, a van between them, wood and rock
   town     TAPE RUN     the village: deliver tapes to front porches against the clock
   night    NIGHT RIDE   a headlamp, a battery, a haul to get home with, and a cat
   endless  ENDLESS      one hill, no bottom, and it is coming down behind you
   island   THE ISLAND   every mapped road on Vancouver Island, on whatever you like */
import { BIKES } from "./bike.js";
import { DROPS, VILLAGE } from "./cumberland.js";
import { C, PAL } from "./kit.js";
import { hash2 } from "../whiteout/world.js";
import { MEDALS, medalAt } from "../whiteout/lines.js";
import { fmt } from "../whiteout/ui.js";
import { clamp, angDiff, PI } from "./ride.js";
import { COMBO_T } from "./dares.js";

export const MODES = ["day", "shore", "town", "night", "endless", "island"];
const CLOSE = 20 * 60, SHIFT = 80, BAG = 6;
const pick = (a) => a[(Math.random() * a.length) | 0], cap = (s) => String(s).toUpperCase();
/* Places on the island that are a way into another tape: where, what it says, where it goes, how close. */
const WAYS = [
  ["Nanaimo", "E  BOAT TO HORSESHOE BAY: SKATE", "/skate?go=1&at=horseshoe", null, 2200],
  ["Mount Cain", "E  UP TO THE T-BARS: SNOW", "/whiteout?mode=day&go=1", null, 700],
  ["Cumberland", "E  THE FOREST TRAILS", "/washout?mode=day&go=1", null, 700],
  ["Tofino", "E  LEAVE IT IN THE SAND: SURF AND SKATE", "/skate?go=1&at=tofino", null, 1100],
  ["Ladysmith", "E  THE RALLY CAR: FIRST AVENUE, SIDEWAYS", "/rally?go=1&mode=drift&at=ladysmith", null, 1100],
  ["Port Renfrew", "E  THE RALLY CAR: GORDON RIVER", "/rally?go=1&mode=rally&at=gordon", null, 1100],
  ["Campbell River", "E  STORIES BEACH: SURF, IF IT IS BLOWING", "/skate?go=1&at=stories", null, 1100],
  ["Holberg", "E  A LONG WALK TO RAFT COVE: SURF", "/skate?go=1&at=raft", null, 1100],
  ["Gold River", "E  THE RALLY CAR: HEBER MAIN", "/rally?go=1&mode=rally&at=heber", null, 1100],
  ["Sayward", "E  THE RALLY CAR: A BRANCH, LAMPS ON", "/rally?go=1&mode=rally&at=abranch", null, 1100],
  ["Sproat Lake", "E  THE RALLY CAR: TAYLOR MAIN", "/rally?go=1&mode=rally&at=taylor", null, 1100],
];
const RIDES = [["left", "moto"], ["up", "mtb"], ["right", "ebike"]];
const THANKS = ["NICE ONE!", "BEAUTY!", "CHEERS!", "ON THE PORCH!", "LEGEND!", "PLAY IT LOUD!", "WHAT AN ARM!"];
const SQUARE = { x: VILLAGE.x, d: VILLAGE.d };

/* the light, by the hour: fog, sun, where it comes from, how much there is */
const LOOK = [
  [0, { fog: C(0xbccbc9), sun: C(0xfff0d0), si: 3.2, sky: C(0xe6eef2), hi: 2.75, dir: [-0.7, 1, 0.45], near: 50, far: 1500 }],
  [0.62, { fog: C(0xb9c0b0), sun: C(0xffe9c4), si: 3.4, sky: C(0xe6ecea), hi: 2.6, dir: [-0.9, 0.75, 0.3], near: 50, far: 1500 }],
  [0.84, { fog: C(0xdcb87c), sun: C(0xffb35c), si: 3.9, sky: C(0xdcd6cc), hi: 2.05, dir: [-1, 0.36, 0.2], near: 40, far: 1300 }],
  [0.95, { fog: C(0xd08a5c), sun: C(0xff8f45), si: 3.3, sky: C(0xc0b4c0), hi: 1.7, dir: [-1, 0.24, 0.12], near: 34, far: 1150 }],
  [1, { fog: C(0x6d6e7c), sun: C(0xe08a5e), si: 1.2, sky: C(0xa8b8d0), hi: 1.4, dir: [-1, 0.2, 0.1], near: 30, far: 1000 }],
], NIGHT = { fog: C(0x0a1119), sun: C(0x9db4d6), si: 0.42, sky: C(0x6a82a4), hi: 0.42, dir: [0.5, 1, -0.4], near: 6, far: 120 }, WET = { fog: C(0x8f9b98), sun: C(0xd7dde0), si: 0.95, sky: C(0xccd6da), hi: 2.35, dir: [-0.3, 1, 0.3], near: 24, far: 700 };

export const ModeMode = {
  /* --- how each one starts ------------------------------------------------------------------------- */
  _begin(attract) {
    const run = this.run, st = this.st, W = this.world, m = this.mode; st.v = 6;
    if (m === "endless") return this._beginEndless();
    run.rain = attract ? 0 : m === "night" ? (Math.random() < 0.4 ? 0.7 : 0) : (m === "day" && Math.random() < 0.22) || (m === "shore" && Math.random() < 0.4) ? 1 : 0;
    if (this.params.has("rain")) run.rain = 1;
    if (m === "island") { this._setBike(this.store.data.ride || "moto"); run.clock = 9 * 60; run.batt = 100; run.new = 0; run.km = {}; if (attract) this._setBike("moto"); return this._islandAt(attract); }
    if (m === "shore") return this._shoreBegin(attract);
    this._setBike("mtb");
    if (m === "day") { run.clock = 14 * 60; run.done = {}; const t = this._first(attract); this._put(t, 1.5); run.quiet = false; }
    else if (m === "night") { run.batt = 100; run.lap = 0; run.crumbs = []; run.catT = 28 + Math.random() * 22; this.lamp.on(true); run.done = {}; this._put(pick(this._nightTrails(0)), 1.5); this._lampFor(); }
    else { // on the main street, bag full
      const w = W.streets.filter((s) => s.o.walk).sort((a, b) => Math.hypot(a.X[a.N >> 1] - SQUARE.x, a.D[a.N >> 1] - SQUARE.d) - Math.hypot(b.X[b.N >> 1] - SQUARE.x, b.D[b.N >> 1] - SQUARE.d))[0]; w.find(SQUARE.x, SQUARE.d, this._f); this._put(w, attract ? w.len * Math.random() : this._f.s, Math.random() < 0.5 ? 1 : -1, 1.2);
      run.bag = BAG; run.left = SHIFT; run.out = 0; run.streak = 0; run.used = {}; run.quiet = true; if (!attract) this._customer();
    }
  },
  _first(attract) { const W = this.world, want = this.params.get("trail"); if (want) { const t = W.trails.find((q) => cap(q.n) === cap(want)); if (t) return t; } return attract ? pick(W.trails.filter((t) => t.len > 450)) : W.trail(pick(DROPS).t) || W.trails[0]; },
  /* close enough to home to have a chance; every lap starts further out */
  _nightTrails(lap) { const far = (t) => Math.hypot(t.X[0] - VILLAGE.x, t.D[0] - VILLAGE.d), L = this.world.trails.filter((t) => t.len > 330), ok = L.filter((t) => far(t) > 900 + 300 * lap && far(t) < 1900 + 500 * lap); return ok.length ? ok : L; },
  /* a full battery is enough to get there if you do not stop to look at the view */
  _lampFor() { this.run.lampT = clamp((Math.hypot(this.st.x - VILLAGE.x, this.st.d - VILLAGE.d) * 1.5) / 8.6, 150, 480); },
  _attractNext() { if (this._an) return; this._an = 1; setTimeout(() => { this._an = 0; if (this.state === "title") this.toTitle(); }, 0); },
  _hello() {
    const m = this.mode, W = this.st.way, r = this.run.rain;
    if (m === "island") return;
    const [t, q] = m === "shore" ? [W.n.toUpperCase(), (r ? "WET ROOTS" : "2:00 PM") + ".  THREE MOUNTAINS BEFORE DARK"] : m === "day" ? ["DROP IN", (W ? cap(W.n) + ".  " : "") + (r ? "GREASY OUT" : "2:00 PM") + ".  RIDE TILL SUNSET"] : m === "town" ? ["TAPE RUN", "RIDE UP CLOSE, PRESS E TO THROW"] : m === "night" ? ["LIGHTS ON", "GET YOUR HAUL TO THE VILLAGE"] : ["DROP IN", "DO NOT STOP"];
    this.ui.pop(t, "", q, "perfect");
  },

  /* --- every step --------------------------------------------------------------------------------- */
  _modeStep(h) {
    const run = this.run, m = this.mode; run.hintT -= h;
    if (m === "day" || m === "shore") this._dayStep(h); else if (m === "town") this._townStep(h); else if (m === "night") this._nightStep(h); else if (m === "island") this._islandStep(h);
  },
  _say(t, s = 3) { this.run.hint = t; this.run.hintT = s; },
  /* which trail or street this is, and whether a run on it has started or finished */
  _where(h) {
    const st = this.st, run = this.run, w = st.on || !st.grounded ? st.way : null; if (this.attract) return;
    if (w !== run.wAt) { run.wAt = w; run.wT = 0; } else run.wT += h;
    if (w && w.n && run.wT > 0.45) { const Z = (run.zn = run.zn || {}), was = Z[w.n] ?? -99; if (run.road !== w.n && run.time - was > 20) this.ui.zone(cap(w.n) + (w.kind === "trail" && w.est ? "" : ""), w.kind === "trail" ? w.g : undefined); run.road = w.n; Z[w.n] = run.time; }
    if (this.mode !== "day" && this.mode !== "night" && this.mode !== "shore") return;
    let a = run.att;
    if (w && w.kind === "trail" && st.dir > 0 && run.wT > 0.2 && st.ws < w.len * 0.35 && (!a || a.w !== w)) { if (a) this._tally(a.p > a.w.len * 0.8); a = run.att = { w, n: w.n, s0: run.score, p: st.ws, off: 0, at: medalAt(w.len), best: this.store.line(w.n).b, t0: run.time }; }
    if (!a) return;
    if (w === a.w) { a.off = 0; a.p = Math.max(a.p, st.ws); } else a.off += h;
    if (a.p > a.w.len - 13 && (w !== a.w || st.ws > a.w.len - 7)) this._tally(true); else if (a.off > 2.6) this._tally(a.p > a.w.len * 0.8);
  },
  _tally(ok) {
    const run = this.run, a = run.att; run.att = null; if (!a || !ok || this.attract) return;
    const L = a.w.len; if (!a.fell && L > 150) this._award("CLEAN RUN", Math.round((200 + L * 0.8) / 10) * 10, { link: true, small: true });
    const pts = Math.round(run.score - a.s0); let m = 0; for (let i = 0; i < 3; i++) if (pts >= a.at[i]) m = i + 1;
    const was = this.store.line(a.n), res = this.store.lineDone(a.n, pts, m); run.done && (run.done[a.n] = 1); run.trails = (run.trails || 0) + 1; if (this.mode === "shore") this._peak(); run.medals = (run.medals || 0) + (m > was.m ? 1 : 0);
    const next = m < 3 ? MEDALS[m + 1] + " " + fmt(a.at[m] - pts) + " AWAY" : "";
    if (m < 3) { const q = 1 - pts / a.at[m]; if (!run.near || q < run.near.q) run.near = { q, n: cap(a.n), m: m + 1, by: a.at[m] - pts }; } else if (run.near && run.near.n === cap(a.n)) run.near = null;
    this.ui.card(cap(a.n), pts, m, res.best && was.b > 0, res.best ? next : "BEST " + fmt(was.b)); if (m > was.m) this.sfx.best(); else if (res.best) this.sfx.start();
  },

  /* --- choices, and getting somewhere else --------------------------------------------------------- */
  _menu(opts) { const run = this.run, st = this.st; this._endChain(false); if (run.att) this._tally(run.att.p > run.att.w.len * 0.8); run.phase = "pick"; run.menu = opts; Object.assign(st, { v: 0, steer: 0, tuck: false, pre: 0, man: 0, manA: 0, pedal: false, brake: 0, skid: 0, lean: 0, lay: 0 }); this.pressed = {}; },
  _pickStep() { const run = this.run, st = this.st; st.y = this.world.heightAt(st.x, st.d); st.v = 0; for (const o of run.menu) if (this.pressed[o.k]) { this.sfx.ui(); this.pressed = {}; run.menu = null; run.phase = "ride"; o.go(); return; } if (this.acts.back && run.canBack) { run.menu = null; run.phase = "ride"; } },
  /* wind the tape on. fn puts you there; it may take a moment */
  _ff(fn, min = 0) { const run = this.run; if (run.phase === "ff") return; if (run.att) this._tally(run.att.p > run.att.w.len * 0.8); this._endChain(false); run.phase = "ff"; run.ffT = 0.85; run.ffMin = min; run.ffGo = fn; this.st.v = 0; this.ui.ff(true); this.sfx.hiss(0.6); },
  _ffStep(h) {
    const run = this.run; if (run.ffWait) return; run.ffT -= h; if (run.clock !== undefined && run.ffMin) run.clock += (run.ffMin * h) / 0.85; if (run.ffT > 0) return;
    run.ffWait = true; Promise.resolve(run.ffGo()).catch((e) => console.warn(e)).then(() => { if (this.run !== run) return; run.ffWait = false; run.phase = "ride"; this._arrive(); });
  },
  _arrive() { const st = this.st; this.world.update(st.x, st.d, 1e9, 0); st.y = this.world.heightAt(st.x, st.d); this.cam.y = st.y; this.cam.yaw = st.ph; this.cam.swing = this.cam.push = 0; this.trail.clear(); this.dust.clear(); this.spray.clear(); this.ui.ff(false); this.ui.flash(0.6, 300); st.invuln = 1.2; st.v = 5; this.pressed = {}; },
  _shuttle() {
    const run = this.run, W = this.world, L = this.store, ok = W.trails.filter((t) => t.z !== "home" && t.len > 180), left = ok.filter((t) => !run.done[t.n]), pool = (left.length > 3 ? left : ok).slice().sort((a, b) => L.line(a.n).m - L.line(b.n).m + (Math.random() - 0.5) * 2.4), out = [], seen = new Set();
    for (const t of pool) { if (seen.has(t.g) && out.length < 3 && pool.some((q) => !seen.has(q.g))) continue; seen.add(t.g); out.push(t); if (out.length === 3) break; }
    const min = this.mode === "day" ? 22 : 0, K = ["left", "up", "right"], opt = out.map((t, i) => ({ k: K[i], n: cap(t.n), g: t.g, note: fmt(Math.round(t.len / 10) * 10) + " M", go: () => this._ff(() => { this._put(t, 1.5); if (this.mode === "night") run.crumbs = []; }, min) }));
    this._menu(opt.concat({ k: "down", n: this.mode === "night" ? "RIDE HOME INSTEAD" : "STAY HERE", go: () => {} }));
  },
  _goTrail(t) { this._ff(() => this._put(t, 1.5), 22); },

  /* --- THE FOREST ----------------------------------------------------------------------------------- */
  _dayStep(h) {
    const run = this.run, st = this.st; run.clock += h;
    if (run.clock >= CLOSE - 60 && !run.called) { run.called = true; this.ui.pop("LAST LIGHT", "", "AN HOUR OF SUN. FINISH AT " + this.world.home.n, "perfect"); this.sfx.warn(); }
    if (run.clock >= CLOSE && st.grounded) { const home = this.world.town_(st.x, st.d); if (run.att) this._tally(run.att.p > run.att.w.len * 0.8); if (home) this._award("HOME FOR SUNSET", 2500, { trick: true }); return this.finish(home ? (this.mode === "shore" ? "SUNSET. TAILGATES DOWN IN THE LOT" : "SUNSET. IN THE VILLAGE WITH EVERYBODY ELSE") : "SUNSET. WALK IT OUT IN THE DARK", true, [["TRAILS", String(run.trails || 0)], ["NEW MEDALS", String(run.medals || 0)], ["DISTANCE", (run.dist / 1000).toFixed(1) + " KM"], ["TOP SPEED", Math.round(run.topV * 3.6) + " KM/H"], ["BEST TRICK", run.bestTrick ? run.bestTrick.name + "  " + fmt(run.bestTrick.pts) : "-"]]); }
    if (this.mode === "shore") this._shoreStep(h);
    if (this.acts.use && st.grounded) return this.mode === "shore" ? this._van() : this._shuttle();
    if (this.acts.back && st.grounded) { const a = run.att, w = a ? a.w : st.way && st.way.kind === "trail" ? st.way : null; if (w) { run.att = null; this._ff(() => this._put(w, 1.5), Math.ceil(4 + (w.len / 60) * 0.8)); } else { st.invuln = 0; this._recover(); } return; }
    if (!run.att && !st.way && st.grounded && run.hintT <= 0 && run.time > 4) this._say(this.mode === "shore" ? "E  VAN     G  MAP     V  E-BIKE" : "E  SHUTTLE     G  TRAIL MAP", 0.5);
  },

  /* --- TAPE RUN ------------------------------------------------------------------------------------- */
  _customer() {
    const run = this.run, st = this.st, W = this.world, near = 90 + run.out * 14, far = 230 + run.out * 45; let L = W.B.filter((b) => (b.k === 0 || b.sh) && !run.used[b.i] && W.town_(b.x, b.d) && W.m.streets[b.s] && W.m.streets[b.s].n).map((b) => ({ b, m: Math.hypot(b.px - st.x, b.pd - st.d) }));
    const ok = L.filter((q) => q.m > near && q.m < far && (q.b.sh || hash2(q.b.i, 3, 3) < 0.5)); const c = ok.length ? pick(ok) : L.sort((a, b) => a.m - b.m)[8]; if (!c) return;
    run.used[c.b.i] = 1; run.cust = { b: c.b, n: c.b.sh ? cap(c.b.sh.n) : cap(W.m.streets[c.b.s].n), x: c.b.px + c.b.fx * 0.6, d: c.b.pd + c.b.fd * 0.6, m: c.m }; run.cust.y = W.heightAt(run.cust.x, run.cust.d);
  },
  _townStep(h) {
    const run = this.run, st = this.st, W = this.world, c = run.cust; run.left -= h;
    if (run.left <= 10 && !run.warned) { run.warned = true; this.sfx.warn(); } else if (run.left > 14) run.warned = false;
    if (run.left <= 0 && st.grounded) return this.finish(run.out ? "SHIFT OVER. " + run.out + (run.out === 1 ? " TAPE" : " TAPES") + " DELIVERED" : "SHIFT OVER. NOBODY GOT A TAPE", run.out > 0, [["DELIVERED", String(run.out)], ["BEST STREAK", String(run.top || 0)], ["BIGGEST COMBO", fmt(run.bestCombo)], ["BEST TRICK", run.bestTrick ? run.bestTrick.name + "  " + fmt(run.bestTrick.pts) : "-"]]);
    if (run.bag <= 0 && !run.flying) { if (Math.hypot(st.x - SQUARE.x, st.d - SQUARE.d) < 9) { run.bag = BAG; run.left += 8; this.ui.toast("BAG FULL", "+8 S"); this.sfx.start(); } else if (run.hintT <= 0) this._say("BAG IS EMPTY. BACK TO THE SQUARE", 0.5); }
    const m = c ? Math.hypot(c.x - st.x, c.d - st.d) : 99, can = c && !c.sent && run.bag > 0 && m < 21; if (can && run.hintT <= 0) this._say("E  THROW", 0.2);
    if (this.acts.back) { st.invuln = 0; this._recover(); }
    if (!this.acts.use && !(this.botRun && can && m < 14)) return;
    if (run.bag <= 0) return; run.bag--; run.flying = (run.flying || 0) + 1; st.throwT = 0.45; this.sfx.toss();
    const sn = Math.sin(st.ph), cs = Math.cos(st.ph), from = [st.x + cs * 0.6, st.y + 1.6, st.d - sn * 0.6];
    if (can) {
      c.sent = true; const air = !st.grounded, notes = [], v = st.v; let q = 1; if (m > 14) { q *= 1.5; notes.push("LONG BOMB"); } if (air) { q *= 2; notes.push("OFF A JUMP"); } if (st.man) { q *= 1.6; notes.push("ON ONE WHEEL"); } if (v > 11.5) { q *= 1.3; notes.push("DRIVE BY"); }
      this.tapes.throw(from, [c.b.px, c.y + 0.3, c.b.pd], 0.24 + m / 30, () => {
        if (this.run !== run || this.state !== "run") return; run.flying--; run.out++; run.streak++; run.top = Math.max(run.top || 0, run.streak); const tm = Math.round((5 + c.m / 9.5) * Math.max(0.62, 1 - run.out * 0.018)); run.left = Math.min(SHIFT, run.left + tm);
        this.sfx.thud(); this._bubble(pick(THANKS), c.b.px, c.y + 2.6, c.b.pd, 1.7); this.sfx.hey(); this._award("DELIVERED", Math.round((350 * q * (1 + 0.12 * Math.min(15, run.streak - 1))) / 10) * 10, { quality: [...notes, run.streak > 1 ? run.streak + " IN A ROW" : "", "+" + tm + " S"].filter(Boolean).join("  "), kind: q > 1.4 ? "perfect" : "" }); this._customer();
      });
    } else { const T = 0.5, x = st.x + sn * (st.v * T + 7), d = st.d + cs * (st.v * T + 7); this.tapes.throw(from, [x, W.heightAt(x, d) + 0.1, d], T, () => { if (this.run !== run) return; run.flying--; this.sfx.thud(); if (run.streak > 1) this.ui.toast("STREAK LOST", ""); run.streak = 0; }); }
  },

  /* --- NIGHT RIDE ----------------------------------------------------------------------------------- */
  _nightStep(h) {
    const run = this.run, st = this.st, W = this.world; run.batt -= h * (100 / run.lampT) * (st.v > 1 ? 1 : 0.6);
    const lost = (head) => { this.cat.show(true); run.score *= 0.2; this.finish(head, false, [["HAUL LEFT BEHIND", fmt(run.score * 4)], ["LAPS", String(run.lap + 1)], ["TRAILS", String(run.trails || 0)], ["BIGGEST COMBO", fmt(run.bestCombo)]]); };
    if (run.batt <= 20 && !run.low) { run.low = true; this.ui.toast("LAMP IS DYING", ""); this.sfx.warn(); }
    if (run.batt <= 0) { this.cat.show(false); return lost("LIGHTS OUT. THE HAUL STAYS ON THE HILL"); }
    const P = run.crumbs, e = P[P.length - 1]; if (!e || Math.hypot(e[0] - st.x, e[1] - st.d) > 0.8) { P.push([st.x, st.d]); if (P.length > 110) P.shift(); }
    const home = W.town_(st.x, st.d) && st.on;
    if (home && !run.home) {
      run.home = true; this._catOff(); const x = 1 + 0.5 * run.lap, y = 1 + 0.5 * (run.lap + 1);
      return this._menu([{ k: "left", n: "BANK IT.  X" + x, go: () => { run.score *= x; this.finish("HOME WITH THE HAUL", true, [["LAPS", String(run.lap + 1) + "  X" + x], ["TRAILS", String(run.trails || 0)], ["BIGGEST COMBO", fmt(run.bestCombo)], ["BEST TRICK", run.bestTrick ? run.bestTrick.name : "-"]]); } }, { k: "right", n: "SPARE BATTERY, ONE MORE LAP.  X" + y, go: () => { run.lap++; run.batt = Math.min(100, run.batt + 60); run.low = false; const t = pick(this._nightTrails(run.lap)); this._ff(() => { run.home = false; run.crumbs = []; run.catT = 16 + Math.random() * 18; this._put(t, 1.5); this._lampFor(); }); } }]);
    }
    if (this.acts.back) { st.invuln = 0; this._recover(); }
    // the cat: it watches for a while, then it runs. Keep moving and it gives up
    const c = run.cat;
    if (!c) { if ((run.catT -= h) <= 0 && st.v > 5 && !home && P.length > 60) { run.cat = { gap: 38, t: 0, seed: Math.random() }; this.sfx.growl(); this.ui.pop("COUGAR", "", "DO NOT SLOW DOWN", "bail"); } return; }
    c.t += h; const vc = 10.2 + 0.1 * c.t + 0.5 * run.lap; c.gap = Math.min(55, c.gap - (vc - st.v * (st.crash > 0 ? 0.3 : 1)) * h);
    if (c.gap < 1.6) return lost("THE CAT GOT YOU");
    if (c.t > 17 || c.gap > 54) { this._award("LOST THE CAT", 1500, { trick: true }); this._catOff(); run.catT = 30 + Math.random() * 30; }
  },
  _catOff() { this.run.cat = null; this.cat.show(false); },

  /* --- THE ISLAND ----------------------------------------------------------------------------------- */
  /* where to put you: through a door, where you left off, or Cumberland */
  _isleStart() { const s = this.store.data.isle, m = this.isle.m, at = (this.link.at || "").toUpperCase(), p = at && (m.starts.find((q) => q.n === at) || m.places.find((q) => q.n.toUpperCase() === at)); return p || (s && s.x ? s : m.starts[0]); },
  _islandWarm() { const I = this.isle, a = this._isleStart(); return I.open(a.x, a.d).then(() => { I.warm = true; }); },
  _islandAt(attract) {
    const a = this._isleStart(); this._dropAt(a.x, a.d, a.th);
    if (attract) return; this.link.at = null; const run = this.run, D = this.store.data, go = (k) => () => { this._setBike(k); D.ride = k; this.store.save(); run.batt = 100; this.st.v = 6; this.ui.pop(BIKES[k].name, "", BIKES[k].line, "perfect"); this._say("G  MAP OF THE ISLAND     V  SWAP RIDES", 7); };
    this._menu([...RIDES.map(([k, b]) => ({ k, n: BIKES[b].name, note: BIKES[b].short, go: go(b) }))]); run.phase = "pick";
  },
  /* onto the nearest road to a spot in island metres. The tiles have to be there already */
  _dropAt(gx, gd, th) {
    const I = this.isle, n = I.snap(gx, gd) || I.snap(gx, gd, () => true); if (!n) return false; const w = n.w.w; if (!w || w.dead) return false;
    const f = this._f; w.find(n.x - I.ox, n.d - I.od, f); const dir = th === undefined || Math.cos(angDiff(f.th, th)) >= 0 ? 1 : -1, stp = w.k.st; let s0 = f.s, bq = 1e9; // the straightest bit of it close by
    for (let o = -120; o <= 120; o += 10) { const s = f.s + o; if (s < 2 || s > w.len - 2) continue; let k = 0; for (let e = -6; e < 55; e += 6) { const i = Math.round((s + dir * e) / stp); k = Math.max(k, i < 0 || i >= w.N ? 0.02 : Math.abs(w.Kv[i])); } const q = k * 90 + Math.abs(o) / 120; if (q < bq) { bq = q; s0 = s; } }
    this._put(w, clamp(s0, 1, w.len - 1), dir, w.hw > 2.5 ? 1.4 * dir : 0); return true;
  },
  _travel(gx, gd, name) { const I = this.isle, st = this.st, bx = st.x + I.ox, bd = st.d + I.od, th = st.ph; this._ff(() => I.place(gx, gd).then((n) => { if (n && this._dropAt(n.x, n.d)) { this.run.wAt = null; if (name) this.ui.zone(cap(name)); return; } this.ui.toast("NO ROAD OUT THERE", ""); return I.open(bx, bd).then(() => this._dropAt(bx, bd, th)); }), 0); },
  _islandStep(h) {
    const run = this.run, st = this.st, I = this.isle, D = this.store.data; run.clock += h * 0.9;
    if (run.clock > 20.6 * 60) { run.clock = 7.5 * 60; this.ui.flash(0.8, 700); this.ui.zone("NEXT MORNING"); }
    const gx = st.x + I.ox, gd = st.d + I.od;
    if (Math.abs(st.x) > 26000 || Math.abs(st.d) > 26000) return this._ff(() => I.open(gx, gd).then(() => this._dropAt(gx, gd, st.ph))); // new tape: keeps the numbers small
    if (this.bike === "ebike") { if (st.pedal && st.v < this.B.assist) run.batt = Math.max(0, run.batt - st.v * h * (100 / 15000) * (1 + 6 * Math.max(0, st.slope))); if (run.batt <= 15 && !run.low) { run.low = true; this.ui.toast("BATTERY LOW", ""); this.sfx.warn(); this._say("CHARGE IT IN ANY TOWN", 4); } }
    if (this.acts.swap && st.grounded) { const go = (k) => () => { this._setBike(k); D.ride = k; this.store.save(); run.batt = Math.max(run.batt, 60); run.low = false; }; return this._menu([...RIDES.map(([k, b]) => ({ k, n: BIKES[b].name, note: BIKES[b].short, go: go(b) }))]); }
    if (this.acts.use && run.door && st.grounded) return this.link.to(run.door[2]);
    if (this.acts.back) { st.invuln = 0; if (st.safe && !st.safe.w.dead) this._recover(); else this._travel(gx, gd); }
    for (const t of I.traffic) if (t.o.x && !t.beep) { const m = Math.hypot(t.o.x - st.x, t.o.d - st.d); if (m < 48 && Math.abs(angDiff(t.o.th, Math.atan2(st.x - t.o.x, st.d - t.o.d))) < 0.35) { t.beep = 1; this.sfx.horn(); } }
    if ((run.pt = (run.pt || 0) - h) > 0) return; run.pt = 0.5;
    const way = WAYS.find((w) => { const p = w[3] || (w[3] = I.m.places.find((q) => q.n === w[0]) || {}); return Math.hypot(p.x - gx, p.d - gd) < w[4]; }) || null; if (way !== run.door) { run.door = way; run.doorT = 14; } if (way && (run.doorT -= 0.5) > 0 && (run.hintT <= 0 || run.hint === way[1])) this._say(way[1], 0.7);
    const km = run.dist - (run.kept || 0); run.kept = run.dist; D.km = (D.km || 0) + km / 1000; D.isle = { x: Math.round(gx), d: Math.round(gd), th: +st.ph.toFixed(2) }; D.found = D.found || {}; let b = null, bm = 1e9;
    for (const p of I.m.places) { const r = p.t === 3 ? p.r + 260 : [2200, 1100, 600][p.t], m = Math.hypot(p.x - gx, p.d - gd) - r; if (p.t < 3 && m < 0 && this.bike === "ebike" && run.batt < 60 && st.grounded) { run.batt = 100; run.low = false; this.ui.toast("CHARGED IN " + cap(p.n), ""); this.sfx.start(); } if (D.found[p.n]) continue; if (m < 0) { D.found[p.n] = 1; run.new++; this.store.save(); const pts = p.t === 3 ? 1200 : [4000, 2000, 1000][p.t]; run.score += pts; this.ui.pop(cap(p.n), "+" + fmt(pts), "PLACES " + Object.keys(D.found).length + " OF " + I.m.places.length, "perfect"); this.sfx.best(); } else if (m < bm) { bm = m; b = p; } }
    run.next = b; if (Math.floor(run.dist / 10000) > (run.tens || 0)) { run.tens = Math.floor(run.dist / 10000); this.ui.toast(run.tens * 10 + " KM", "+500"); run.score += 500; this.store.save(); }
  },
  _islandOver() { const run = this.run, I = this.isle; this.state = "run"; this.ui.screen("hud"); this.finish("RODE " + (run.dist / 1000).toFixed(1) + " KM", true, [["NEW PLACES", String(run.new)], ["ALL PLACES", Object.keys(this.store.data.found || {}).length + " OF " + I.m.places.length], ["ODOMETER", (this.store.data.km || 0).toFixed(1) + " KM"], ["TOP SPEED", Math.round(run.topV * 3.6) + " KM/H"], ["BEST TRICK", run.bestTrick ? run.bestTrick.name + "  " + fmt(run.bestTrick.pts) : "-"]]); },
  /* anything worth keeping if the tab goes away */
  _keep() { if (this.run && !this.attract) this.store.save(); },

  /* --- where next ----------------------------------------------------------------------------------- */
  _goal() {
    const run = this.run, st = this.st, W = this.world, to = (t, x, d) => { const dx = x - st.x, dd = d - st.d; return { t, m: Math.hypot(dx, dd), a: angDiff(Math.atan2(dx, dd), this.cam.yaw) }; };
    if (run.phase !== "ride" || this.endless_) return null;
    if (this.mode === "town") return run.bag <= 0 && !run.flying ? to("THE SQUARE", SQUARE.x, SQUARE.d) : run.cust ? to(run.cust.n, run.cust.x, run.cust.d) : null;
    if (this.mode === "island") return run.next ? to(cap(run.next.n), run.next.x - this.isle.ox, run.next.d - this.isle.od) : null;
    if (this.mode === "night") return run.att ? null : to("THE VILLAGE", VILLAGE.x, VILLAGE.d);
    if (run.att) return null; if (run.clock > CLOSE - 60) return to(W.home.n, W.home.x, W.home.d);
    if (!run.gT || run.time - run.gT > 1 || !run.gB) { run.gT = run.time; let b = null, q = 1e9; for (const t of W.trails) if (!run.done[t.n] && t.len > 180) { const m = Math.hypot(t.X[0] - st.x, t.D[0] - st.d); if (m < q) { q = m; b = t; } } run.gB = b; }
    return run.gB ? to(cap(run.gB.n), run.gB.X[0], run.gB.D[0]) : null;
  },
  _danger() { if (this.attract) return 0; if (this.endless_) return this.state === "over" ? 1 : clamp(1 - (this.st.d - this.run.avD) / 110, 0, 1); if (this.mode === "night") return this.state === "over" ? 0 : this.run.cat ? clamp(1 - this.run.cat.gap / 34, 0, 0.9) : 0; return 0; },

  /* --- light, weather, sound and the display, once a frame ------------------------------------------ */
  _present(dt, sdt) {
    const run = this.run, st = this.st, m = this.mode, end = m === "endless", danger = this._danger(), rain = this.state === "over" ? run.rain : run.rain || 0;
    // the hour
    const L = (this._look = this._look || { fog: C(0), sun: C(0), sky: C(0), dir: [0, 0, 0] }); let A, B, k = 0;
    if (m === "night") A = B = NIGHT; else { const h = m === "day" || m === "shore" ? clamp(((run.clock || 840) - 840) / 360, 0, 1) : m === "island" ? clamp(((run.clock || 540) - 720) / 510, 0, 1) : m === "town" ? 0.7 : 0.25; let i = 0; while (i < LOOK.length - 2 && LOOK[i + 1][0] < h) i++; A = LOOK[i][1]; B = LOOK[i + 1][1]; k = clamp((h - LOOK[i][0]) / (LOOK[i + 1][0] - LOOK[i][0]), 0, 1); }
    const w = m === "night" ? 0 : this.rain.k * 0.85, mix = (n) => { const v = A[n] + (B[n] - A[n]) * k; return v + (WET[n] - v) * w; }; for (const n of ["fog", "sun", "sky"]) L[n].copy(A[n]).lerp(B[n], k).lerp(WET[n], w);
    const [hemi, sun] = this.lights; hemi.color.copy(L.sky); hemi.intensity = mix("hi"); sun.color.copy(L.sun); sun.intensity = mix("si"); for (let i = 0; i < 3; i++) L.dir[i] = A.dir[i] + (B.dir[i] - A.dir[i]) * k; sun.position.set(...L.dir);
    const fog = this.scene.fog; let near = mix("near"), far = mix("far"); if (m === "island") { near *= 4; far *= 11; } if (m === "shore") { near *= 1.4 - 0.7 * w; far *= 7 - 5.8 * w; // dry, you can see downtown. Wet, you can see the next tree
      L.fog.lerp(this._mist || (this._mist = C(0x9fb3ad)), 0.3); L.sky.lerp(this._mist, 0.25); hemi.color.copy(L.sky); } if (end) { near = 60 - 42 * danger; far = 290 - 140 * danger; L.fog.lerp(this._mud || (this._mud = C(0x8a7a64)), danger * 0.7); }
    fog.color.copy(L.fog); fog.near = near; fog.far = far; this.renderer.setClearColor(L.fog, 1); const s = this.backdrop.sky.material.color, F = PAL.fog; s.setRGB(L.fog.r / F.r, L.fog.g / F.g, L.fog.b / F.b);
    this.backdrop.follow(this.camera, this.camera.position.y - (end ? 120 : 60)); this.rain.update(dt, this.camera, rain);
    if (m === "night") { const b = run.batt ?? 100, f = b < 20 && Math.random() < 0.12 * (1 - b / 20) + 0.02 ? 0.25 : 1; this.lamp.at(st, (0.35 + 0.65 * Math.min(1, b / 30)) * f); }
    // who is behind you, what is in the air, where to go
    const c = run.cat; if (c && this.state === "run") { const P = run.crumbs, i = Math.max(0, P.length - 1 - c.gap / 0.8), a = P[Math.floor(i)], b = P[Math.min(P.length - 1, Math.floor(i) + 1)]; if (a && b) { const f = i % 1, x = a[0] + (b[0] - a[0]) * f, d = a[1] + (b[1] - a[1]) * f; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05) c.ph = Math.atan2(b[0] - a[0], b[1] - a[1]); this.cat.show(c.gap < 45); this.cat.at(x, this.world.heightAt(x, d), d, c.ph || 0, 11, sdt); } }
    this.tapes.update(sdt); if (m === "town" && this.state === "run") { const q = run.bag <= 0 && !run.flying ? { x: SQUARE.x, d: SQUARE.d, y: this.world.heightAt(SQUARE.x, SQUARE.d), r: 4 } : run.cust && !run.cust.sent ? run.cust : null; if (q) this.marker.at(q.x, q.y, q.d, this.t, q.r || 1.6, q.r ? 0x9fdcae : 0xe6c35c); else this.marker.show(false); } else if (m === "town") this.marker.show(false);
    if (end) { if (!this.attract) this.slide.update(this.t, this.world, run.avD); if (danger > 0.3 && this.state === "run") for (let i = 0; i < danger * 5; i++) { const o = (Math.random() - 0.5) * 18, b = 2 + Math.random() * 9, sn = Math.sin(st.ph), cs = Math.cos(st.ph); this.spray.emit(st.x - sn * b + cs * o, st.y + Math.random() * 3, -st.d + cs * b + sn * o, sn * (st.v + 16), 1, -cs * (st.v + 16), 1, 3, 0.7); } }
    // the tape
    const u = this.tape.u, ref = end ? 23 * this.world.speedScale(st.d) : this.moto ? 25 : 15; u.uFish.value = this.cam.fish; const rush = this.state === "run" && st.crash <= 0 ? clamp((st.v / ref - 0.62) / 0.6, 0, 1) * (st.grounded ? 1 : 0.55) + (st.tuck ? 0.15 : 0) : 0; u.uRush.value += (rush - u.uRush.value) * Math.min(1, dt * 4);
    u.uChroma.value = 0.7 + 1.6 * this.cam.airB + this.cam.shake * 2.5 + danger * 0.8 + (1 - this.slow) * 2.2; u.uNoise.value = 1 + danger * 1.4 + this.cam.shake * 2 + (m === "night" ? 0.7 : 0) + (run.phase === "ff" ? 5 : 0);
    const wt = this.state === "over" ? (this.result.good ? 0.12 : 0.5) : end ? danger * danger * 0.25 : 0; u.uWhite.value += (wt - u.uWhite.value) * Math.min(1, dt * 3);
    this.sfx.ride(st, this.bike, this.state === "run" && run.phase === "ride", dt, { danger: end ? (this.state === "run" ? clamp(1 - (st.d - run.avD) / 130, 0, 1) : this.state === "over" ? 0.5 : 0) : 0, rain, flat: run.batt <= 0 });
    if (this.state === "run") this._hud(dt);
  },
  _hud(dt) {
    const run = this.run, st = this.st, m = this.mode, D = this.store.data; let big = "", sub = "", gauge = null;
    if (m === "endless") { big = fmt(run.dist) + " M"; sub = Math.floor(run.time / 60) + ":" + String(Math.floor(run.time % 60)).padStart(2, "0"); const g = st.d - run.avD; gauge = { l: "MUDSLIDE", k: g / 200, t: Math.max(0, Math.round(g)) + " M", near: g < 60, warn: g < 45 ? "SLIDE CLOSING" : "" }; }
    else if (m === "day" || m === "shore") { const t = run.clock, h = Math.floor(t / 60); big = (((h + 11) % 12) + 1) + ":" + String(Math.floor(t % 60)).padStart(2, "0") + " PM"; sub = "TRAILS " + (run.trails || 0); if (m === "shore") { sub += "  HILLS " + Object.keys(run.hills || {}).length + "/3"; if (this.bike === "ebike") gauge = { l: "BATTERY", k: run.batt / 100, t: Math.ceil(run.batt) + "%", near: run.batt < 15, warn: "" }; } }
    else if (m === "town") { big = Math.max(0, Math.ceil(run.left)) + " S"; sub = "TAPES " + run.bag; gauge = { l: "SHIFT", k: run.left / SHIFT, t: run.out + " OUT", near: run.left < 10, warn: "" }; }
    else if (m === "night") { big = "HAUL X" + (1 + 0.5 * run.lap); sub = "LAP " + (run.lap + 1); gauge = run.cat ? { l: "COUGAR", k: run.cat.gap / 50, t: Math.max(0, Math.round(run.cat.gap)) + " M", near: true, warn: run.cat.gap < 13 ? "RIGHT BEHIND YOU" : "" } : { l: "LAMP", k: run.batt / 100, t: Math.max(0, Math.ceil(run.batt)) + "%", near: run.batt < 20, warn: "" }; }
    else { big = (run.dist / 1000).toFixed(1) + " KM"; sub = "PLACES " + Object.keys(D.found || {}).length + "/" + this.isle.m.places.length; if (this.bike === "ebike") gauge = { l: "BATTERY", k: run.batt / 100, t: Math.ceil(run.batt) + "%", near: run.batt < 15, warn: "" }; }
    const a = run.att; this.ui.ride({ mode: m, score: run.score, big, sub, kmh: st.v * 3.6, frac: st.v / (m === "endless" ? 29 * this.world.speedScale(st.d) : this.moto ? 33 : 19), chain: run.chain, comboT: st.grounded && !st.man ? run.comboT / COMBO_T : 1, gauge, goal: this._goal(), hint: run.hintT > 0 ? run.hint : "", menu: run.phase === "pick" ? run.menu : null, att: a && run.phase === "ride" ? { n: a.n, p: run.score - a.s0, at: a.at, b: a.best } : null });
    if ((this._mapT = (this._mapT || 0) - dt) <= 0 && m !== "endless") { this._mapT = 0.16; this.ui.mini(this); }
    if (!st.grounded && st.crash <= 0 && st.air > 0.2) { const w = this._airWorth(st, false); this.ui.pot(w.names.join(" + "), w.names.length ? w.pts + w.airPts : 0); } else if (st.man) this.ui.pot((st.man > 0 ? (st.manW > st.manT * 0.5 || this.moto ? "WHEELIE" : "MANUAL") : this.moto ? "STOPPIE" : "NOSE MANUAL") + "  " + Math.round(st.manD) + " M", 0); else this.ui.pot("", 0);
  },
};
