/* WHITEOUT — the lodge and the RV park, once you are standing in them. The shotski is a
   timing game, the floor is a rhythm game, and both follow you back out the door: a few
   drinks make everything pay more and the board a lot less sure of itself. */
import { DOOR } from "./lot.js";
import { NestMode } from "./nest.js";

const PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const W0 = (g) => { g.world.nest.visible = false; };
const BEAT = 0.46, BARS = 12;

export const LodgeMode = {
  ...NestMode,
  _enterLodge() {
    const run = this.run, st = this.st, W = this.world;
    this._endChain(false); this._tally(); run.runN = "";
    run.phase = "lodge"; run.shots = run.shots || 0; run.lg = { m: "menu", t: 0 };
    W.room.visible = true; W.lg = { tip: 0, hype: 0, me: "drink", on: false };
    st.v = 0; st.steer = 0; st.tuck = false; st.pre = 0; st.butter = null; st.bspin = 0;
    this.rider.show(false); this.storm.points.visible = false;
    this.ui.flash(0.8, 400); this.ui.zone("THE LODGE", -1); this.sfx.crowd(1);
    this._lodgeMenu();
  },
  /* four o'clock: everybody is already in there */
  _lastCall() {
    const run = this.run, W = this.world;
    run.phase = "lodge"; run.lg = { m: "menu", t: 0 }; run.lift = null;
    W.room.visible = true; W.lg = { tip: 0, hype: 1e9, me: "dance", on: false };
    this.rider.show(false); this.storm.points.visible = false; this.ui.flash(0.8, 500); this.sfx.crowd(1);
  },
  _lodgeMenu() {
    const run = this.run, cut = run.buzz >= 4;
    run.lg.m = "menu"; this.world.lg.on = false; this.world.lg.me = "drink";
    run.menu = [cut ? { k: "left", n: "CUT OFF. HAVE A WATER", go: () => this._water() } : { k: "left", n: "SHOTSKI", go: () => { run.lg = { m: "shot", t: 0, tip: 0 }; this.world.lg.on = true; } },
      { k: "right", n: "HIT THE FLOOR", go: () => { run.lg = { m: "dance", t: 0, n: 0, hit: 0, foot: "" }; this.world.lg.me = "dance"; } }];
    run.menu.push({ k: "up", n: "SLED TO THE RV PARK", go: () => { this._leaveLodge(true); this._rvTop(); } });
    run.menu.push({ k: "down", n: "BACK TO THE T-BAR", go: () => this._leaveLodge() });
  },
  _water() { const run = this.run; run.buzz = Math.max(0, run.buzz - 1.7); run.clock += 3; this.sfx.click(2); this.ui.toast("SMART", "STEADIER"); this._lodgeMenu(); },
  _leaveLodge(quiet) {
    const run = this.run, st = this.st, W = this.world, l = W.lifts.find((q) => q.n.startsWith("Lower")), [x, d] = W._liftAt(l, 11, 25);
    run.menu = null; run.lg = null; run.phase = "ride";
    W.room.visible = false; this.rider.show(true); this.storm.points.visible = true;
    st.x = x; st.d = d; st.y = W.heightAt(x, d); st.v = 3; st.vyS = 0; st.grounded = true; st.th = st.ph = Math.atan2(-l.cs, l.sn); st.invuln = 1;
    this.cam.yaw = st.th; this.cam.y = st.y; this.trail.clear(); W.reset();
    if (!quiet) { this.ui.flash(0.8, 400); if (run.buzz > 0.5) this.ui.toast("LIQUID COURAGE", "X" + this._courage().toFixed(1)); }
  },
  _courage() { return 1 + 0.15 * Math.min(4, this.run.buzz || 0); },
  _lodgeStep(h) {
    const run = this.run, g = run.lg, P = this.pressed, L = this.world.lg;
    L.hype = Math.max(0, L.hype - h);
    if (g.m === "sauna" && run.clock < 960) return this._saunaStep(h);
    if (run.clock >= 960) { W0(this); this._leaveLodge(true); this.st.x = DOOR[0]; this.st.d = DOOR[1]; return; } // last call: the day ends here
    if (g.m === "menu") { for (const o of run.menu || []) if (P[o.k]) { this.sfx.ui(); this.pressed = {}; run.menu = null; o.go(); return; } return; }
    g.t += h;
    this._hint(g.done ? "" : g.m === "shot" ? "SPACE  TIP IT IN THE MIDDLE" : "A  D  A  D  ON THE BEAT", 0.2);
    if (g.m === "shot") {
      if (g.done) {
        g.tip = clamp(g.tip + (g.t < 0.9 ? 1 : -1) * h * 4, 0, 1); L.tip = g.ok ? g.tip : 0.4 * g.tip;
        if (g.t > 1.7) { run.clock += 3; this._lodgeMenu(); if (g.ok && !this.store.data.cain.nest && !run.psst) { run.psst = true; this.ui.popNext("PSST", "", "THERE'S SOMETHING OUT BACK. FOLLOW THE LANTERNS", "perfect"); this.sfx.hey(); } }
        return;
      }
      // the mark swings: tip it when it crosses the middle and all four go down together
      g.x = 0.5 - 0.5 * Math.cos(g.t * (3.1 + 0.5 * run.shots));
      if (!(P.jump || this.acts.lift) || g.t < 0.2) return;
      const off = Math.abs(g.x - 0.5); g.ok = off < 0.17; g.done = true; g.t = 0; run.shots += 1;
      this.sfx.whoosh();
      if (g.ok) { run.buzz = Math.min(5, (run.buzz || 0) + 1); L.hype = 1.5; this._heat(0.35); this.sfx.crowd(1); this._award(off < 0.07 ? "PERFECT SHOTSKI" : "SHOTSKI", off < 0.07 ? 1500 : 800, { quality: "FOUR DOWN AT ONCE", link: true }); }
      else { run.buzz = Math.min(5, (run.buzz || 0) + 0.4); this.ui.pop("SPILLED IT", "", "ALL DOWN THE FRONT OF YOU", "bail"); this.sfx.lost(); }
      return;
    }
    // the floor: left, right, on the beat
    const b = g.t / BEAT, on = Math.abs(b - Math.round(b)), k = P.left ? "left" : P.right ? "right" : "";
    g.x = b % 1;
    if (Math.floor(b) !== g.b) { g.b = Math.floor(b); this.sfx.tick(g.b % 2 ? 2 : 5); }
    if (k) {
      const ok = on < 0.27 && k !== g.foot && Math.round(b) !== g.last;
      if (ok) { g.hit++; g.last = Math.round(b); this._heat(0.035); this.sfx.blip(g.hit); } else this.sfx.lost();
      g.foot = k;
    }
    if (b >= BARS + 0.6) {
      run.clock += 4; L.hype = g.hit >= BARS - 3 ? 1.6 : 0; if (L.hype) this.sfx.crowd(1);
      this._award(g.hit >= BARS - 2 ? "OWNED THE FLOOR" : g.hit >= BARS / 2 ? "GOT DOWN" : "TWO LEFT FEET", 90 * g.hit, { quality: g.hit + " OF " + BARS + " ON THE BEAT", link: true });
      this._lodgeMenu();
    }
  },
  _lodgeCam(dt) {
    if (this.world.nest.visible) return this._nestCam();
    const [x, y, d] = this.world.RO, t = this.t, cam = this.camera, lg = this.run.lg || {}, close = lg.m === "shot" ? 1 : 0;
    this._lz = (this._lz || 0) + (close - (this._lz || 0)) * Math.min(1, dt * 4);
    const z = this._lz;
    cam.position.set(x - 3.6 + 3.2 * z + 1.1 * Math.sin(t * 0.21) * (1 - z), y + 2.3 - 0.3 * z + 0.06 * Math.sin(t * 2.1), -d + 5.9 - 0.9 * z);
    cam.lookAt(x + 0.7 - 0.6 * z, y + 1.35 + 0.1 * z, -d - 1.2);
    cam.rotateZ(Math.sin(t * 1.3) * (0.012 + 0.02 * (this.run.buzz || 0)));
    cam.fov = 66 - 8 * z; cam.updateProjectionMatrix();
  },
  /* --- the RV park: hit it, get towed back up behind the sled, hit it again -------------------------- */
  _rvStep() {
    const st = this.st, W = this.world, run = this.run, [o, s] = W.rvAt(st.x, st.d), F = W.rv;
    if (Math.abs(o) > 16 || s < -26 || s > F.L + 22) { run.rvIn = false; run.rvLine = 0; return; }
    if (st.grounded) run.rvLine = 0;
    if (!run.rvIn) { run.rvIn = true; if (!this.attract) this.ui.zone("THE RV PARK", -1); }
    if (Math.abs(o) < 5 && s < F.L - 14 && Math.cos(st.ph - Math.atan2(F.ux, F.ud)) > 0.7) run.rvLine = 14.5; // packed, and cut to keep you rolling
    if (s > F.L - 9 && st.grounded) {
      this._hint("E  SLED BACK UP: HIT IT AGAIN", 0.2);
      if (this.acts.lift) {
        this.acts.lift = false; run.rvLaps = (run.rvLaps || 0) + 1;
        this._rvTop();
      }
    }
  },
  _rvTop() {
    const st = this.st, W = this.world, run = this.run, F = W.rv, [x, d] = F.at(0, -15);
    run.clock += 2;
    st.x = x; st.d = d; st.y = W.heightAt(x, d); st.v = 12; st.vyS = 0; st.th = st.ph = Math.atan2(F.ux, F.ud); st.invuln = 0.8; st.grounded = true;
    this.cam.yaw = st.th; this.cam.y = st.y; this.trail.clear(); W.reset(); this.ui.flash(0.7, 350); this.sfx.sled();
  },
};
