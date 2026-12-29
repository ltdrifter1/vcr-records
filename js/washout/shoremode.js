/* WASHOUT — THE NORTH SHORE as something to do: three mountains in an afternoon, up in a van or
   on an e-bike, and points for staying on the wood. Mixed into the Game in main.js. */
import { BIKES } from "./bike.js";
import { Shore, BOOK, HILLS, ORDER } from "./shore.js";
import { fmt } from "../whiteout/ui.js";

const cap = (s) => String(s).toUpperCase(), pick = (a) => a[(Math.random() * a.length) | 0];
/* what getting to the far end is worth, and whether it is a trick or just nicely done */
const WOOD = { LADDER: [120, 0], "LADDER DROP": [420, 1], "SKY BRIDGE": [1500, 1], "ROLLER COASTER": [800, 1], "LOG RIDE": [450, 1], "TEETER TOTTER": [900, 1] };
const SHORT = { fromme: "FROMME", seymour: "SEYMOUR", cypress: "CYPRESS" };

export const ShoreMode = {
  /* one map for each mountain, made when somebody first goes there */
  _hillAt(id) { return this.shores[id] || (this.shores[id] = new Shore(this.scene, id)); },
  get hillNow() { return this._hillAt(this.hillId); },
  _hillFirst() { const at = (this.link.at || "").toLowerCase(), was = this.store.data.hill; return ORDER.includes(at) ? at : ORDER.includes(was) ? was : "fromme"; },
  _toHill(id) {
    const H = this._hillAt(id); return H.load().then(() => {
      if (this.mode !== "shore" || this.hillId === id) return; const old = this.world; this.hillId = id; this.store.data.hill = id; this.store.save(); this.world = H; H.reset(); H.group.visible = true; if (old !== H) { old.group.visible = false; old.reset(); }
      this.run.wAt = this.run.att = this.run.dk = null; this.run.gB = null; this.st.rail = null; this.ui.zone(HILLS[id]);
    });
  },
  _goHill(id, name) { this._ff(() => this._toHill(id).then(() => { const W = this.world, t = W.trail(name) || W.trails[0]; this._put(t, 1.5); }), this.hillId === id ? 22 : 40); },

  _shoreBegin(attract) {
    const run = this.run, W = this.world; run.clock = 14 * 60; run.done = {}; run.hills = {}; run.batt = 100; run.quiet = false; this._setBike(this.store.data.shoreRide === "ebike" ? "ebike" : "mtb");
    if (!attract) this.link.at = null; const want = this.params.get("trail"), t = (want && W.trails.find((q) => cap(q.n) === cap(want))) || (attract ? pick(W.trails.filter((q) => q.len > 700)) : W.trail({ fromme: "Bobsled", seymour: "John Deer", cypress: "Meat Sweats" }[this.hillId]) || W.trails[0]); this._put(t, 1.5);
  },
  /* the van: two on this mountain, one on another */
  _van() {
    const run = this.run, L = this.store, here = this.hillId, rank = (t) => L.line(t[0]).m * 2 + (run.done[t[0]] ? 5 : 0) + Math.random() * 1.6, K = ["left", "up"], out = [], seen = new Set();
    for (const t of BOOK[here].slice().sort((a, b) => rank(a) - rank(b))) if (!seen.has(t[1]) && t[3] > 380) { seen.add(t[1]); out.push(t); if (out.length === 2) break; }
    const other = ORDER.filter((h) => h !== here).sort((a, b) => (run.hills[a] || 0) - (run.hills[b] || 0))[0], far = BOOK[other].filter((t) => t[3] > 500 && t[1] < 3).sort((a, b) => rank(a) - rank(b))[0];
    this._menu([...out.map((t, i) => ({ k: K[i], n: cap(t[0]), g: t[1], note: fmt(Math.round(t[3] / 10) * 10) + " M", go: () => this._goHill(here, t[0]) })), { k: "right", n: SHORT[other] + ": " + cap(far[0]), g: far[1], note: "", go: () => this._goHill(other, far[0]) }, { k: "down", n: "STAY HERE", go: () => {} }]);
  },
  _shoreStep(h) {
    const run = this.run, st = this.st;
    if (this.bike === "ebike") { if (st.pedal && st.v < this.B.assist) run.batt = Math.max(0, run.batt - st.v * h * (100 / 12000) * (1 + 6 * Math.max(0, st.slope))); if (run.batt <= 15 && !run.low) { run.low = true; this.ui.toast("BATTERY LOW", ""); this.sfx.warn(); } if (run.low && this.world.lot(st.x, st.d, 40)) { run.batt = 100; run.low = false; this.ui.toast("CHARGED AT THE TRUCK", ""); this.sfx.start(); } }
    if (this.acts.swap && st.grounded) { const k = this.bike === "mtb" ? "ebike" : "mtb"; this._setBike(k); this.store.data.shoreRide = k; this.store.save(); this.ui.toast(BIKES[k].name, ""); this.sfx.start(); }
  },
  /* a trail on each of them before dark */
  _peak() {
    const run = this.run, h = this.hillId; if (run.hills[h]) return; run.hills[h] = 1; const n = Object.keys(run.hills).length;
    if (n === 3) this._award("ALL THREE MOUNTAINS", 10000, { kind: "perfect" }); else this.ui.toast(SHORT[h] + " DONE", n + " OF 3");
  },

  /* what is under the wheels when it is not the ground, and whether you made it across */
  _deckStep(h) {
    const st = this.st, run = this.run, W = this.world, w = st.way, was = run.wsWas; run.wsWas = st.ws;
    if (w && w.fx && st.dir > 0 && st.on && st.grounded && was < st.ws && st.ws - was < 3) for (const f of w.fx) if (f.k === "slab" && was < f.s + f.l && st.ws >= f.s + f.l) { const q = this._fresh("ROCK ROLL"); this._award("ROCK ROLL", Math.round((130 + 110 * f.h) * q.k / 10) * 10, { small: true, link: true }); }
    if (!st.grounded || st.rail) return;
    W.ry = st.y; W.heightAt(st.x, st.d); const k = W.on, c = run.dk;
    if (c && k === c.k) {
      c.p = Math.max(c.p, Math.abs(st.ws - c.s)); const n = (st.ws / 0.62) | 0; if (n !== c.n) { c.n = n; this.sfx.click(1 + (n & 1)); }
      if (k.tt) { const over = (st.ws - k.sm) * st.dir > 0.2 ? (st.dir > 0 ? 1 : 0) : st.dir > 0 ? 0 : 1; if (over !== c.over) { if (c.over !== undefined) this.sfx.land(0.5); c.over = over; } k.tip += Math.max(-4.5 * h, Math.min(4.5 * h, over - k.tip)); }
      return;
    }
    if (c) {
      c.k.ride = 0; run.dk = null; const end = st.way === c.k.w && (c.dir > 0 ? st.ws > c.k.s1 - 1.3 : st.ws < c.k.s0 + 1.3), v = WOOD[c.k.n];
      if (!this.attract && v && st.crash <= 0) { if (end && c.p > (c.k.s1 - c.k.s0) * 0.62) { const f = this._fresh(c.k.n); this._award(c.k.n, Math.round((v[0] * f.k) / 10) * 10, { trick: !!v[1], small: v[0] < 700, link: f.link || !v[1], quality: v[0] >= 700 ? f.note : "" }); } else if (!end && c.p > 1.5) this.ui.toast("OFF THE SIDE", ""); }
    }
    if (k) { run.dk = { k, s: st.ws, p: 0, dir: st.dir }; k.ride = 1; if (k.tt) k.tip = st.dir > 0 ? 0 : 1; }
  },
};
