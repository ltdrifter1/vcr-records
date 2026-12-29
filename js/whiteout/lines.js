/* WHITEOUT — the reasons for one more run: every named line keeps your best and a
   medal, backcountry laps pay more each time while the light goes, the skin up is a
   rhythm game, and the park has steel in it. Mixed into Game with tour.js. */
import { fmt } from "./ui.js";

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => { let d = a - b; while (d > PI) d -= TAU; while (d < -PI) d += TAU; return d; };
export const DARK = 990; // half past four
export const MEDALS = ["", "BRONZE", "SILVER", "GOLD"];
/* What a line of this length has to pay for each medal. */
export const medalAt = (len) => [500 + 2 * len, 2000 + 6 * len, 6000 + 14 * len].map((v) => Math.round(v / 100) * 100);
const LAP_KEYS = ["SPLIT IT", "SKINS ON", "JOIN IT"], TO_SKINS = ["SPLIT IT", "SKINS ON", "CLICK IN"], TO_BOARD = ["SKINS OFF", "JOIN IT", "STRAP IN"];

export const LineMode = {
  _bc() { return this.mode === "tour" || this.mode === "abel"; },
  _line(n) { return this.world.m.lines.find((l) => l.n === n); },
  _mult() { return 1 + 0.5 * Math.min(8, this.run.lap || 0); },

  /* --- attempts: what you made on this run, against your best ------------------------------- */
  _attempt(r) {
    const run = this.run, len = Math.round(this.world.medLen[r.n]);
    run.att = { r, n: r.n, s0: run.score, m: 0, off: 0, ok: false, at: medalAt(len), best: this.store.line(r.n).b };
  },
  _tally() {
    const run = this.run, a = run.att;
    run.att = null;
    if (!a || !a.ok || this.attract) return;
    const pts = Math.round(run.score - a.s0);
    let m = 0;
    for (let i = 0; i < 3; i++) if (pts >= a.at[i]) m = i + 1;
    const was = this.store.line(a.n), res = this.store.lineDone(a.n, pts, m);
    run.medals = (run.medals || 0) + (m > was.m ? 1 : 0);
    if (a.r.z) { run.haul += pts; run.drops = (run.drops || 0) + 1; }
    const next = m < 3 ? MEDALS[m + 1] + " " + fmt(a.at[m] - pts) + " AWAY" : "";
    // the one that got away: closest you came to the next medal
    if (m < 3) { const q = 1 - pts / a.at[m]; if (!run.near || q < run.near.q) run.near = { q, n: a.n.toUpperCase(), m: m + 1, by: a.at[m] - pts }; } else if (run.near && run.near.n === a.n.toUpperCase()) run.near = null;
    this.ui.card(a.n.toUpperCase(), pts, m, res.best && was.b > 0, res.best ? next : "BEST " + fmt(was.b));
    if (m > was.m) this.sfx.best(); else if (res.best) this.sfx.start();
  },

  /* --- choices, on two or three keys ----------------------------------------------------------- */
  _menu(opts) {
    const run = this.run, st = this.st;
    this._endChain(false); this._tally();
    run.phase = "pick"; run.menu = opts;
    st.v = 0; st.steer = 0; st.tuck = false; st.butter = null; st.bspin = 0; st.lay = 0; st.pre = 0;
    this.pressed = {};
  },
  _pickStep() {
    const run = this.run, st = this.st;
    st.y = this.world.heightAt(st.x, st.d); st.v = 0; st.sink = 0.1;
    if (this.acts.beacon) this._beacon();
    for (const o of run.menu) if (this.pressed[o.k]) { this.sfx.ui(); this.pressed = {}; run.menu = null; o.go(); return; }
  },
  /* Bottom of a line: go again for more, or take what you have and go home. */
  _bottomMenu() {
    const run = this.run, abel = this.mode === "abel", x = "X" + (1 + 0.5 * Math.min(8, (run.lap || 0) + 1));
    const home = { k: "up", n: "SKIN HOME", go: () => { this.world.setTrack(this._homeTrack()); this._startSteps(TO_SKINS, "skin"); } };
    if (!abel) return this._menu([{ k: "left", n: "ONE MORE LAP " + x, go: () => this._startSteps(LAP_KEYS, () => this._ff(null, 45)) }, home]);
    this._menu([
      { k: "left", n: "DREAM CHUTE " + x, go: () => this._startSteps(LAP_KEYS, () => this._ff(() => this._dropIn("Dream Chute"), 50, this._line("Dream Chute").p[0])) },
      { k: "right", n: "ABEL " + x, go: () => this._startSteps(LAP_KEYS, () => this._ff(() => this._abelMenu(), 70, this._line("Hell").p[0])) }, home]);
  },
  _abelMenu() { this._menu([{ k: "left", n: "HEAVEN", go: () => this._dropIn("Heaven") }, { k: "right", n: "HELL", go: () => this._dropIn("Hell") }]); },
  _homeTrack() {
    if (this.mode === "tour") return "west";
    let b = 1e9, id = "dreamhome";
    for (const k of ["dreamhome", "heavenhome", "hellhome"]) { const [x, d] = this.world.tracks[k][0], q = Math.hypot(x - this.st.x, d - this.st.d); if (q < b) { b = q; id = k; } }
    return id;
  },
  /* The boring part, on fast forward: the clock still pays for it. */
  _ff(then, cost, to) {
    const run = this.run, st = this.st;
    run.phase = "ff"; run.ff = { t: 0, T: 3, x0: st.x, d0: st.d, x1: (to || [1744])[0], d1: (to || [0, 2158])[1], cost, then };
    this.rider.gear(true, "skin");
    this.ui.ff(true); this.sfx.grab();
  },
  _ffStep(h) {
    const run = this.run, st = this.st, f = run.ff, W = this.world;
    f.t += h; run.clock += (f.cost * h) / f.T;
    const k = clamp(f.t / f.T, 0, 1), x = f.x0 + (f.x1 - f.x0) * k, d = f.d0 + (f.d1 - f.d0) * k;
    st.th = st.ph = Math.atan2(f.x1 - f.x0, f.d1 - f.d0);
    st.x = x; st.d = d; st.y = W.heightAt(x, d); st.v = 6; st.grounded = true; st.slope = 0.25; st.steer = 0; st.stride = f.t * 5; st.sink = 0.05;
    if (k < 1) return;
    this.ui.ff(false); run.ff = null;
    run.lap = (run.lap || 0) + 1;
    if (f.then) return f.then();
    // back at the top of the T-bar with the whole bowl to choose from
    this._fresh_slab();
    this.rider.gear(true, "ride");
    Object.assign(run, { phase: "ride", ducked: false, back: false, bowl: false, bottomed: false, runN: "", entry: 0 });
    st.th = st.ph = -1.75; st.v = 5; st.vyS = 0; st.invuln = 1.2; st.sink = 0;
    W.reset();
    this.ui.zone("LAP " + (run.lap + 1) + "   LINES PAY X" + this._mult(), -1);
    this._route("");
  },
  /* A loaded slope remembers: each lap it takes less to set it off. */
  _fresh_slab() { const run = this.run; Object.assign(run, { slabDone: false, whumpf: false, stress: 0, path: [], slabAt: (0.75 + Math.random() * 0.9) * Math.pow(0.8, run.lap || 0) }); },
  _dropIn(name) {
    const run = this.run, st = this.st, W = this.world, p = this._line(name).p;
    this._fresh_slab();
    Object.assign(run, { phase: "ride", bowl: false, bottomed: false, runN: "", att: null });
    this.rider.gear(true, "ride");
    // from the lip, looking down it
    const th = Math.atan2(p[1][0] - p[0][0], p[1][1] - p[0][1]);
    st.x = p[0][0] - Math.sin(th) * 4; st.d = p[0][1] - Math.cos(th) * 4; st.y = W.heightAt(st.x, st.d);
    st.th = st.ph = th; this.cam.yaw = th; this.cam.y = st.y;
    st.v = 5; st.vy = 0; st.vyS = 0; st.grounded = true; st.sink = 0; st.invuln = 1.2;
    this.trail.clear(); W.reset(); W.update(st.x, st.d, 12, this.t);
    this.ui.pop(name.toUpperCase(), "", run.lap ? "LAP " + (run.lap + 1) + ".  LINES PAY X" + this._mult() : "DROP IN", "perfect");
    this.sfx.start();
    this.path = p.slice(1); this.pathI = 0;
  },
  _beacon() {
    const run = this.run;
    run.beacon = !run.beacon;
    this.sfx.beacon(run.beacon);
    if (run.beacon && !run.checked) { run.checked = true; this._award("BEACON CHECK", 300, { small: true, link: true }); } else this.ui.toast(run.beacon ? "BEACON SENDING" : "BEACON OFF", "");
  },

  /* --- skinning: left, right, left, right --------------------------------------------------------
     Alternate A and D in time. Keep the beat and it builds until you are flying up the track. */
  _skin(h) {
    const st = this.st, W = this.world, run = this.run, K = this.keys, P = this.pressed, S = W.skin;
    let n = W.skinNear(st.x, st.d, run.skinI);
    if (n.dist > 6) n = W.skinNear(st.x, st.d);
    if (n.dist > 40 && run.skinI < 4) n = { i: 0, dist: Math.hypot(S[0][0] - st.x, S[0][1] - st.d) }; // walk over to the start of it
    run.skinI = n.i;
    const on = n.dist < 4, t = S[Math.min(S.length - 1, n.i + (on ? 5 : 0))];
    st.th += clamp(angDiff(Math.atan2(t[0] - st.x, t[1] - st.d), st.th), -1, 1) * 9 * h;
    st.ph += angDiff(st.th, st.ph) * Math.min(1, h * 12);
    const sn = Math.sin(st.th), cs = Math.cos(st.th), g = (W.heightAt(st.x + sn * 3, st.d + cs * 3) - W.heightAt(st.x - sn, st.d - cs)) / 4;
    run.beat = (run.beat || 0) + h;
    const step = P.left ? "left" : P.right ? "right" : "";
    if (step) {
      const late = run.beat;
      if (step === run.foot) { run.glide *= 0.5; run.hits = 0; this.sfx.tick(0); }
      else {
        const good = late > 0.17 && late < 0.5;
        run.glide = clamp(run.glide + (good ? 0.085 : 0.02), 0, 1); run.hits = good ? (run.hits || 0) + 1 : 0;
        this.sfx.click(1 + Math.min(8, run.hits));
        if (run.hits && run.hits % 16 === 0) this._award("IN RHYTHM", 150 * Math.min(4, run.hits / 16), { small: true, link: true });
        run.strideTo = (run.strideTo || 0) + 1;
      }
      run.foot = step; run.beat = 0;
    }
    if (run.beat > 0.55) run.glide = Math.max(0, run.glide - h * 0.7);
    const fly = run.glide > 0.88;
    if (fly !== !!run.fly) { run.fly = fly; this.ui.ff(fly); if (fly) { this.sfx.whoosh(); this.ui.toast("FLYING", ""); } }
    if (K.up && run.beat > 0.5) run.strideTo = (run.strideTo || 0) + h * 2; // W just plods
    const v = (run.beat < 0.6 ? 3 + 12 * run.glide + (fly ? 9 : 0) : K.up ? 4.5 : 0) * clamp(1.12 - Math.max(0, g) * 0.7, 0.55, 1.15);
    st.v += (v - st.v) * Math.min(1, h * 6);
    const x0 = st.x, d0 = st.d;
    st.x += sn * st.v * h; st.d += cs * st.v * h;
    // stay in the groove
    if (on) { const c = S[n.i]; st.x += (c[0] - st.x) * Math.min(1, h * 1.5) * 0.5; st.d += (c[1] - st.d) * Math.min(1, h * 1.5) * 0.5; }
    st.y = W.heightAt(st.x, st.d); st.slope = g; st.grounded = true; st.vyS = 0; st.sink = on ? 0.04 : 0.2; st.steer = 0;
    run.stride = (run.stride || 0) + ((run.strideTo || 0) - (run.stride || 0)) * Math.min(1, h * 11); st.stride = run.stride;
    run.skinM += Math.abs(st.v) * h;
    if (run.hintT <= 0) this._hint(run.glide < 0.15 ? "TAP  A  D  A  D  IN TIME" : "", 0.2);
    if (this.acts.beacon) this._beacon();
    if (this.acts.lift) { // cannot be bothered: the clock pays instead
      const to = S[S.length - 1], left = (S.length - n.i) * 1.6, id = W.track;
      this.ui.ff(false); run.fly = false;
      return this._ff(() => { run.lap--; run.skinI = S.length; run.phase = "skin"; if (id.endsWith("home") || id === "west") this._ducked(false); else this._skinTop(); }, Math.round(left / 17), to);
    }
    this._bounds(x0, d0);
    if (run.phase === "skin" && n.i >= S.length - 4 && n.dist < 5) this._skinTop();
  },
  _skinTop() {
    const run = this.run, id = this.world.track;
    this.ui.ff(false); run.fly = false;
    const on = (k) => { this.world.setTrack(k); run.phase = "skin"; run.skinI = -1; run.menu = null; };
    if (id === "dream") {
      this._award("TOP OF THE DREAM", 1000, { quality: "1700 M", link: true });
      this._menu([{ k: "down", n: "DREAM CHUTE", go: () => this._startSteps(TO_BOARD, () => this._dropIn("Dream Chute")) }, { k: "up", n: "ON TO ABEL", go: () => on("abel") }]);
    } else if (id === "abel") {
      this._award("MOUNT ABEL", 2500, { quality: "SKINNED IT", link: true });
      this._menu([{ k: "down", n: "HELL", go: () => this._startSteps(TO_BOARD, () => this._dropIn("Hell")) }, { k: "up", n: "ON TO HEAVEN", go: () => on("top") }]);
    } else if (id === "top") this._startSteps(TO_BOARD, () => this._dropIn("Heaven"));
    else if (!run.back) this._ducked(false);
  },

  /* --- steel ------------------------------------------------------------------------------------ */
  _railTry() {
    const st = this.st, W = this.world;
    if (st.rail || !W.rails || this.run.time < st.railCd || ((st.x < 640 || st.x > 800 || st.d > 1500 || st.d < 1300) && !W.inVillage(st.x, st.d))) return false;
    for (const r of W.rails) {
      const dx = st.x - r.x0, dd = st.d - r.d0, s = dx * r.sn + dd * r.cs, o = dx * r.cs - dd * r.sn;
      if (s < -0.8 || s > r.len - 1.2 || Math.abs(o) > 1.15 || Math.cos(st.ph) * r.cs + Math.sin(st.ph) * r.sn < 0.6) continue;
      const y = r.y0 + ((r.y1 - r.y0) * s) / r.len;
      if (st.grounded ? s > 1.4 : st.vy > 1.5 || st.y > y + 0.35 || st.y < y - 0.75) continue;
      if (st.crash > 0) return false;
      // whatever you spun on with counts, if you brought it round
      const w = this._airWorth(st, true), off = st.spin - Math.round(st.spin / PI) * PI, had = !st.grounded && w.names.length && st.wasArmed;
      if (had && (Math.abs(st.flip - Math.round(st.flip / TAU) * TAU) > 0.8 || st.tip > 0.95)) continue;
      if (had) { const f = this._fresh(w.names.join(" ")); this._award(w.names.join(" ") + " ON", Math.round((w.pts * 1.2 * f.k) / 10) * 10, { trick: true, quality: f.note, link: f.link }); }
      if (!st.grounded && w.nSpin % 2) st.sw = !st.sw;
      st.rail = { r, s: Math.max(0, s), t: 0, slide: 0, side: 0 };
      st.bspin = st.grounded ? 0 : clamp(off, -1.5, 1.5); st.bsettle = false; st.butter = null;
      st.spin = st.flip = st.w = st.fw = st.cork = st.corkN = st.tip = 0; st.rot = null; st.grab = false; st.bone = 0; st.shifty = 0; st.grabs = {}; st.grabHold = {};
      st.grounded = true; st.vy = 0; st.v = Math.max(9, st.v); st.squash = 0.6; st.lay = 0; st.pre = 0; st.cv = 0;
      this.sfx.land(0.4); this.sfx.tick(6);
      return true;
    }
    return false;
  },
  _railStep(h) {
    const st = this.st, run = this.run, K = this.keys, q = st.rail, r = q.r;
    this._charge(h);
    q.t += h; q.s += st.v * h;
    st.v = Math.max(8, st.v - 0.8 * h);
    const want = K.left ? -1 : K.right ? 1 : 0;
    st.bspin += (want * PI * 0.5 - st.bspin) * Math.min(1, h * 13);
    if (want) { q.slide += h; q.side = want; }
    const k = Math.min(1, q.s / r.len);
    st.x = r.x0 + r.sn * q.s; st.d = r.d0 + r.cs * q.s; st.y = r.y0 + (r.y1 - r.y0) * k; st.th = st.ph = Math.atan2(r.sn, r.cs); st.steer = 0;
    st.slope = (r.y1 - r.y0) / r.len; st.vyS = st.slope * st.v; st.alt = 0; st.load = 0.25;
    if ((q.t * 14 | 0) !== q.tk) { q.tk = q.t * 14 | 0; this.sfx.click(3 + (q.tk % 2)); this.spray.emit(st.x, st.y + 0.05, -st.d, -r.sn * 3, 1.5, r.cs * 3, 2, 1.5, 0.3); }
    const pop = st.jumpBuf > 0, spun = this.pressed.spin;
    if (!pop && !spun && q.s < r.len) return;
    const slid = q.slide > 0.18, turn = st.bspin, m = q.s, side = (q.side > 0) === !st.sw;
    st.rail = null; st.railCd = run.time + 0.35; st.jumpBuf = 0;
    this._takeoff(false);
    st.vy = st.vyS + (pop ? 9.6 * 0.8 * st.popK : spun ? 6.5 : 2.4); st.didJump = pop || spun; st.pre = 0;
    st.bspin = 0; st.spin = turn; st.spinTo = 0;
    if (spun) { st.wasArmed = true; st.w = (want || 1) * 6; st.spinDir = want || 1; }
    this.sfx.jump();
    if (q.t > 0.12) { const n = (slid ? (side ? "BS " : "FS ") + "BOARDSLIDE " : "50-50 ") + r.n, f = this._fresh(n); this._award(n, Math.round(((slid ? 260 : 140) + m * (slid ? 42 : 24)) * f.k / 10) * 10, { trick: true, quality: [m >= r.len - 1 ? "TO THE END" : "", f.note].filter(Boolean).join("  "), link: f.link }); }
  },

  /* A brushed tree lets go of everything it was holding. */
  _bomb(o) {
    const top = Math.min(6, (o.top || 5) * 0.45);
    for (let i = 0; i < 3; i++) this.pow.emit(o.x, o.y + top * (0.5 + 0.35 * i), -o.d, 0, -2.5, 0, 9, 3.2, 0.95);
  },
};
