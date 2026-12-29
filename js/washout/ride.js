/* WASHOUT — how it rides. The trick, landing and combo loop is WHITEOUT's; under it is a
   bike: it rolls, it grips, it leans, the brakes work, and a trail will carry you along it
   if you let it. Mixed into the Game in main.js. */
import { BIKES, GRABS } from "./bike.js";
import { TREE, ROCK, LOG, WALL, STUMP, paved, roadish } from "./land.js";
import { COMBO_T } from "./dares.js";
import { fmt } from "../whiteout/ui.js";

export const PI = Math.PI, TAU = PI * 2;
export const GRAV = 20, JUMP_V = 7.3, G_SLOPE = 15, KD = 0.0088;
const STICK = 2.7; // how much of a bump the legs soak up
const SPIN_V = 9.4, FLIP_V = 7.5, BAR_V = 15, WHIP_V = 1.75;
const TWEAK_T = 0.42, BONE_T = 0.8;
const BERM = 27; // what a corner built for it adds to the tyres
const TIMES = ["", "", "DOUBLE ", "TRIPLE ", "QUAD "];
const EASY = ["table", "turn", "can", "sup", "noh", "look", "nac"]; // what X picks for you
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const angDiff = (a, b) => { let d = a - b; while (d > PI) d -= TAU; while (d < -PI) d += TAU; return d; };
const airLeft = (st) => (st.alt < 0 ? 0 : (st.vy + Math.sqrt(Math.max(0, st.vy * st.vy + 2 * GRAV * st.alt))) / GRAV);

export const RideMode = {
  _newRider() {
    return {
      x: 0, d: 0, y: 0, th: 0, ph: 0, v: 5, vy: 0, vyS: 0, grounded: true, air: 0, alt: 0, steer: 0, yaw: 0, lean: 0, slope: 0, nE: 0, nN: 0,
      way: null, wi: 0, dir: 1, ws: 0, wt: 0, on: true, pv: false, kind: "trail", safe: null, safeT: 0,
      spin: 0, flip: 0, spinDir: 1, flipDir: 1, rot: null, rotUsed: false, tickN: 0, w: 0, fw: 0, spinTo: 0, flipTo: 0, spinT: 0,
      barA: 0, barN: 0, barD: 0, cork: 0, whipN: 0, whipDir: 1, whip: 0, whipT: 0, grab: false, grabType: "table", grabT: 0, grabs: {}, grabHold: {}, bone: 0, boneLvl: 0,
      crash: 0, invuln: 0, squash: 0, sketch: 0, bang: 0, pre: 0, popK: 0, jumpBuf: 0, didJump: false, wasArmed: false, saved: false, noU: false, noD: false, upT: 0, dnT: 0,
      man: 0, manA: 0, manT: 0, manD: 0, saves: 0, brake: 0, skid: 0, skidT: 0, tuck: false, pump: 0, load: 0, lay: 0, bermT: 0, wash: 0, pedal: false, rail: null, railCd: 0, throwT: 0, revert: 0, sw: false, x0: 0, d0: 0, rpm: 0,
    };
  },
  _setBike(k) { this.bike = k; this.B = BIKES[k]; this.moto = k === "moto"; this.rider.ride(k); this.rider.gear(this.mode === "town" || this.mode === "island"); },

  /* --- one step of anything with a map under it ------------------------------------------------- */
  _stepRide(h) {
    const st = this.st, run = this.run, K = this.keys;
    if (run.phase === "pick") return this._pickStep();
    if (run.phase === "ff") return this._ffStep(h);
    run.time += h;
    if (st.crash > 0) { this._stepCrash(h); return this.attract ? 0 : this._modeStep(h); }
    this._timers(h); if (this.world.ry !== undefined) this.world.ry = st.y;
    const d0 = st.d, x0 = st.x;
    if (st.rail) this._railStep(h);
    else {
      this._charge(h);
      const raw = (K.right ? 1 : 0) - (K.left ? 1 : 0);
      st.steer += (raw - st.steer) * Math.min(1, h * (raw === 0 ? 12 : this.moto ? 11 : 15));
      if (st.grounded) this._ground(h); else this._airStep(h);
    }
    if (st.crash > 0) return;
    if (!this.attract) {
      const m = Math.hypot(st.x - x0, st.d - d0); run.dist += m;
      run.score += m * (st.v > this.B.sprint * 0.93 ? 2 : 1) * (st.on || !st.grounded ? 1 : 0.4) * (this.mode === "island" ? 0.35 : 1);
      if (st.v > run.topV) run.topV = st.v;
      if (st.grounded && run.chain > 0 && !st.man && !st.rail && (run.comboT -= h) <= 0) this._endChain(false);
    }
    this._collide();
    if (st.crash > 0) return;
    if (this.world.teeters) this._deckStep(h);
    this._where(h);
    if (!this.attract) this._modeStep(h);
  },
  _timers(h) {
    const st = this.st;
    st.invuln = Math.max(0, st.invuln - h); st.squash = Math.max(0, st.squash - h * 3.2); st.bang = Math.max(0, st.bang - h * 1.5); st.sketch = Math.max(0, st.sketch - h * 1.5); st.throwT = Math.max(0, st.throwT - h); st.railCd -= h;
    if (st.revert) { const s = Math.sign(st.revert); st.revert -= s * 8.5 * h; if (st.revert * s <= 0) st.revert = 0; } // came in backwards: the bike comes round
  },

  /* which line on the map is under the wheels, and what it wants you to do next. Gives back a turn rate */
  _track(q) {
    const st = this.st, f = this._f;
    let w = st.way;
    if (w && w.dead) w = st.way = null;
    if (w) { w.find(st.x, st.d, f, st.wi, 30); st.wi = f.i; const at = Math.abs(f.t); if (at > w.hw + 2.4 || (st.dir > 0 ? f.s > w.len - 0.6 : f.s < 0.6)) w = st.way = null; }
    if (q.way && q.way !== w && q.way.kind !== "creek" && Math.abs(q.t) < q.way.hw + 0.6 && (!w || Math.abs(f.t) > w.hw * 0.92)) { w = st.way = q.way; w.find(st.x, st.d, f, q.i, 6); st.wi = f.i; }
    if (!w) { st.ws = st.wt = 0; return 0; }
    st.ws = f.s; st.wt = f.t;
    const c = Math.cos(angDiff(f.th, st.ph)); if (Math.abs(c) > 0.3) st.dir = c > 0 ? 1 : -1;
    if (Math.abs(c) < 0.45) return 0;
    const single = !roadish(w.kind), look = single ? (this.world.teeters ? 2.2 + 0.34 * st.v : 2.6 + 0.42 * st.v) : 5 + 0.75 * st.v, o = w.at(clamp(f.s + st.dir * look, 0, w.len), this._o), keep = single ? f.t * 0.2 : clamp(f.t, -w.hw * 0.62, w.hw * 0.62), tx = o.x + Math.cos(o.th) * keep, td = o.d - Math.sin(o.th) * keep;
    const e = angDiff(Math.atan2(tx - st.x, td - st.d), st.ph), k = (1 - 0.94 * Math.min(1, Math.abs(st.steer))) * (this.mode === "town" ? 0.55 : 1) * clamp((Math.abs(c) - 0.45) * 5, 0, 1);
    return ((2 * Math.max(3, st.v) * Math.sin(clamp(e, -1.2, 1.2))) / look) * k;
  },
  /* feather the brakes for a corner that will not go at this speed */
  _corner(grip) {
    const st = this.st, w = st.way; if (!w || w.N < 6) return 0;
    const step = w.k.st, a = Math.round((0.25 * st.v) / step), b = Math.round(((this.world.teeters ? 1.5 : 1) * st.v + 3) / step); let vs = 99; // the Shore is all switchbacks: look further round them
    for (let i = a; i <= b; i += Math.max(1, Math.round(1.6 / step))) { const j = st.wi + st.dir * i; if (j < 0 || j >= w.N) break; const k = Math.abs(w.Kv[j]); if (k > 0.012) vs = Math.min(vs, Math.sqrt((grip + (k > 0.13 && this.world.teeters ? 0 : BERM * Math.abs(w.B[j]))) / k)); }
    return vs;
  },

  _ground(h) {
    const st = this.st, W = this.world, K = this.keys, P = this.pressed, B = this.B, run = this.run, moto = this.moto;
    let sn = Math.sin(st.ph), cs = Math.cos(st.ph); const e = 0.9;
    const gE = (W.heightAt(st.x + e, st.d) - W.heightAt(st.x - e, st.d)) / (2 * e), gN = (W.heightAt(st.x, st.d + e) - W.heightAt(st.x, st.d - e)) / (2 * e); let ga = clamp(gE * sn + gN * cs, -1.6, 1.6);
    if (W.ry !== undefined) { W.heightAt(st.x, st.d); if (W.on) ga = clamp((W.heightAt(st.x + sn * e, st.d + cs * e) - W.heightAt(st.x - sn * e, st.d - cs * e)) / (2 * e), -0.5, 0.6); } // on boards: along them, not off the sides
    st.slope += (ga - st.slope) * Math.min(1, h * 20);
    W.heightAt(st.x, st.d); const q = W.q, way = q.way, on = !!way && way.kind !== "creek" && Math.abs(q.t) < way.hw + 0.5, pv = on && paved(way.kind);
    st.on = on; st.pv = pv; st.kind = on ? way.kind : "bush";
    const as = this._track(q);
    this._manual(h);
    // --- turning: the bars ask, the tyres answer
    const brake = K.down && !st.man, grip = B.grip * (pv ? 1.2 : on ? 1 : 0.74) * (run.rain ? 0.9 : 1), berm = st.way && on ? st.way.B[st.wi] : 0;
    st.brake += ((brake && st.v > 0.4 ? 1 : 0) - st.brake) * Math.min(1, h * 10);
    st.skid += ((brake && st.v > 4 && Math.abs(st.steer) > 0.3 ? Math.sign(st.steer) : 0) - st.skid) * Math.min(1, h * 9);
    const turn = (B.turn / (1 + st.v / 11)) * (st.man ? 0.5 : 1) * (1 + 0.95 * Math.abs(st.skid)) * (st.tuck ? 0.65 : 1);
    let want = st.steer * turn + as; const lim = ((grip + (berm * want * st.dir > 0 ? BERM * Math.abs(berm) : 0)) * (1 + 0.7 * Math.abs(st.skid))) / Math.max(2.5, st.v), over = Math.max(0, Math.abs(want) - lim);
    if (over > 0) want = Math.sign(want) * lim;
    st.yaw += (want - st.yaw) * Math.min(1, h * 15); st.ph += st.yaw * h; st.th = st.ph; st.wash = Math.min(1, over / 1.1);
    const lat = st.v * st.yaw; st.lean += (clamp(Math.atan(lat / 15), -0.95, 0.95) - st.lean) * Math.min(1, h * 12);
    st.lay += (clamp((Math.abs(lat) - 7.5) / 5, 0, 1) * (st.v > 7 ? 1 : 0) - st.lay) * Math.min(1, h * 7);
    sn = Math.sin(st.ph); cs = Math.cos(st.ph);
    // --- going: legs or throttle, the hill, and everything that takes it back
    const empty = run.batt !== undefined && this.bike === "ebike" && run.batt <= 0, sprint = empty ? 9.5 : B.sprint, push = empty ? 4.4 : B.assist && st.v > B.assist ? 5.2 : B.push, cruise = B.cruise, low = K.tuck && !st.man && !brake;
    st.tuck = low; st.pedal = K.up && !brake && !low && st.v < sprint * 1.05 && !(st.man < 0);
    const climb = empty ? 1.9 : B.climb || 1.35;
    const vs = this._corner(grip), hot = st.v - vs, steep = this.world.teeters ? 2.2 : 1; // into a corner too fast: ease off, whatever the thumb says
    let acc = -G_SLOPE * ga * (ga > 0 ? climb : 1) - (pv ? 0.25 : on ? 0.45 : 1.3 + 0.2 * st.v * (this.moto ? 0.6 : 1)) - KD * B.drag * (low ? 0.6 : 1) * st.v * st.v;
    if (st.pedal) acc += push * Math.max(0, 1 - Math.pow(st.v / (sprint * 1.12), 2)) * (st.man ? 0.7 : 1) * (hot > 0 ? Math.max(0, 1 - hot / (moto ? 1.5 : 4)) : 1);
    else if (!brake && st.v < cruise) acc += Math.min(3.4, (cruise - st.v) * 1.7) * clamp(1 - Math.max(0, ga) * 7, 0, 1);
    if (hot > 0 && !brake) acc -= Math.min(moto ? 12 : (K.up ? 4.5 : 9) * steep, hot * (moto ? 3.6 : (K.up ? 1.5 : 3.4) * steep));
    if (low && ga < -0.03) acc += 1.1;
    if (brake) acc -= (pv ? 13 : 11) * (st.v > 0.5 ? 1 : st.v * 2);
    acc -= Math.min(5, over * 3.2) + Math.abs(st.skid) * 2.4;
    
    if (K.up && st.v < 2.6) acc = Math.max(acc, 6.5); // off, and pushing it
    st.v = Math.max(0, st.v + acc * h);
    if (st.v < 1.4) st.ph += st.steer * 1.7 * h; // turn it round on the spot
    st.rpm += ((K.up ? 0.55 + 0.45 * Math.min(1, st.v / sprint) : 0.12 + 0.3 * Math.min(1, st.v / sprint)) - st.rpm) * Math.min(1, h * 6);
    this._style(h, berm, lat, on);
    // --- up and down
    const nx = st.x + sn * st.v * h, nd = st.d + cs * st.v * h, gh = W.heightAt(nx, nd), vyG = (gh - st.y) / h, bd = W.on || null, lip = bd !== (st.board || null) && Math.abs(gh - st.y) < (bd ? 0.6 : 0.2); st.board = bd;
    if (lip && !(st.jumpBuf > 0)) { st.y = gh; st.vyS = st.slope * st.v; st.load += (0.4 - st.load) * 0.3; } // wheels roll up onto boards, and down off them
    else if (st.jumpBuf > 0) {
      st.jumpBuf = 0; st.vy = Math.max(st.vyS, Math.min(vyG, st.vyS + 6), -12) + JUMP_V * B.pop * st.popK; st.y = Math.max(gh, st.y + st.vy * h); this._takeoff(true);
    } else if ((st.v > 5 || gh < st.y - 0.3) && st.vyS - GRAV * h - vyG > STICK) {
      st.vy = st.vyS - GRAV * h; st.y = Math.max(gh, st.y + st.vy * h); this._takeoff(false); this._lipPop(JUMP_V * B.pop);
    } else {
      st.y = gh; const ld = clamp((vyG - st.vyS) * 0.5, -1, 1); st.load += (ld - st.load) * Math.min(1, h * 16); st.vyS += (vyG - st.vyS) * 0.42;
      if (ld > 0.75 && st.v > 9 && this.run.time > (this._bumpAt || 0)) { this._bumpAt = this.run.time + 0.12; this.sfx.land(0.12); }
    }
    st.x = nx; st.d = nd; st.alt = st.y - gh;
    // the last good place to be put back on
    if (on && st.way && (st.safeT -= h) <= 0) { st.safeT = 0.4; st.safe = { w: st.way, s: st.ws, dir: st.dir, t: roadish(st.way.kind) ? st.wt : 0 }; }
  },
  /* front wheel up and keep it there. Too long and you go over the back: a dab of brake saves it */
  _manual(h) {
    const st = this.st, K = this.keys, P = this.pressed, moto = this.moto;
    if (P.spin && !st.man && st.v > 3 && !st.revert) { st.man = K.down ? -1 : 1; st.manT = st.manD = 0; st.saves = 0; st.manW = 0; this.sfx.whoosh(); }
    if (!st.man) { st.manA = Math.max(0, st.manA - h * 6); return; }
    if (!K.spin || st.v < 1.5) return this._manEnd(false);
    st.manT += h; st.manD += st.v * h; if (K.up) st.manW += h;
    const max = st.man > 0 ? 2.7 : 1.35; if (P.down && st.man > 0 && st.manT > 0.9 && st.saves < 4) { st.saves++; st.manT -= 1.25; this.sfx.click(2); }
    const k = st.manT / max; st.manA += (0.85 + 0.55 * k * k * k - st.manA) * Math.min(1, h * 9); if (k > 0.72) st.sketch = Math.max(st.sketch, 0.4);
    if (k >= 1 && !this.attract) { const m = st.man; st.man = 0; this._crash(m > 0 ? "LOOPED OUT" : "OVER THE BARS", 0); }
  },
  _manEnd(air) {
    const st = this.st, m = st.manD, w = st.manW > st.manT * 0.5 || this.moto, n = st.man > 0 ? (w ? "WHEELIE" : "MANUAL") : this.moto ? "STOPPIE" : "NOSE MANUAL"; st.man = 0;
    if (this.attract || m < 4 || st.manT < 0.35) return;
    const f = this._fresh(n), pts = Math.round((60 + m * (n === "NOSE MANUAL" || n === "STOPPIE" ? 34 : w ? 13 : 20)) * f.k / 10) * 10;
    this._award(n + " " + Math.round(m) + " M", pts, { small: pts < 400, trick: pts >= 400, quality: f.note, link: f.link });
  },
  /* corners taken right and tails thrown out */
  _style(h, berm, lat, on) {
    const st = this.st;
    st.pump = Math.max(0, st.pump - h * 2.6);
    if (on && Math.abs(berm) > 0.16 && st.v > 8 && Math.abs(lat) > 7) st.bermT += h;
    else if (st.bermT > 0) { if (st.bermT > 0.45) { st.v += 1.6; st.pump = 1; this.sfx.whoosh(); this._award("RAILED IT", Math.round((50 + 130 * Math.min(2, st.bermT)) / 10) * 10, { small: true, link: true }); } st.bermT = 0; }
    if (Math.abs(st.skid) > 0.6) st.skidT += h;
    else if (st.skidT > 0) { if (st.skidT > 0.32) this._award(this.moto ? "SLIDE" : "CUTTY", 80, { small: true, link: true }); st.skidT = 0; }
  },

  /* --- hop ------------------------------------------------------------------------------------------ */
  _charge(h) {
    const st = this.st, K = this.keys, P = this.pressed;
    st.jumpBuf -= h;
    if (!st.grounded) { if (P.jump) { st.jumpBuf = 0.13; st.popK = 0.95; } st.pre = 0; return; }
    if (P.jump || (K.jump && !st.pre)) st.pre = Math.max(st.pre, 0.2);
    if (!st.pre) return;
    if (K.jump) { st.pre = Math.min(1, st.pre + h / 0.45); return; }
    st.popK = 0.86 + 0.44 * st.pre + (this.run.hot ? 0.08 : 0);
    const W = this.world, e = 2.6, lip = st.v > 7 && W.heightAt(st.x + Math.sin(st.ph) * e, st.d + Math.cos(st.ph) * e) < st.y + (st.vyS / st.v) * e - 0.25;
    if (lip && st.pre > 0.45) { st.popK += 0.18; if (!this.attract) { this.ui.toast("PERFECT POP", ""); this.sfx.tick(9); } }
    st.pre = 0; st.jumpBuf = 0.13;
  },
  _lipPop(v) { const st = this.st; if (!st.pre) return; st.vy += v * (0.62 + 0.42 * st.pre); st.didJump = true; st.pre = 0; st.jumpBuf = 0; this.sfx.jump(); },
  _takeoff(jumped) {
    const st = this.st;
    if (st.man) this._manEnd(true);
    st.grounded = false; st.air = 0; st.didJump = jumped; st.grabs = {}; st.grabHold = {}; st.x0 = st.x; st.d0 = st.d;
    st.spin = st.flip = st.w = st.fw = st.spinTo = st.flipTo = st.spinT = st.cork = st.whipN = st.barA = st.barN = st.barD = st.whip = st.whipT = st.tickN = st.bone = st.boneLvl = st.bang = st.lay = st.sketch = st.revert = 0;
    st.rot = null; st.rotUsed = false; st.wasArmed = st.saved = st.byC = false; st.brake = st.skid = 0; st.pedal = false; st.manA = 0;
    this.cam.side = st.steer < -0.2 ? -1 : st.steer > 0.2 ? 1 : -this.cam.side;
    st.noU = this.keys.up; st.noD = this.keys.down; // held on the way in: that was riding, not a trick
    if (jumped) this.sfx.jump();
  },

  /* --- in the air ---------------------------------------------------------------------------------- */
  _airStep(h) {
    const st = this.st, W = this.world, K = this.keys;
    st.air += h; st.tuck = false;
    if (st.jumpBuf > 0 && !st.didJump && st.air < 0.15) { st.vy += JUMP_V * 0.85; st.didJump = true; st.jumpBuf = 0; this.sfx.jump(); } // late off the lip still counts
    st.vy -= GRAV * h;
    if (!K.spin && !st.grab) st.ph += st.steer * 0.7 * h;
    // a jump on a trail lands on the trail unless you say otherwise
    if (st.way && !st.way.dead && Math.abs(st.steer) < 0.3) { const f = this._f; st.way.find(st.x, st.d, f, st.wi, 30); st.wi = f.i; st.ws = f.s; const o = st.way.at(clamp(f.s + st.dir * (3 + 0.6 * st.v), 0, st.way.len), this._o), e = angDiff(Math.atan2(o.x - st.x, o.d - st.d), st.ph); if (Math.abs(f.t) < st.way.hw + 2 && Math.abs(e) < 0.7) st.ph += clamp(e * 2.4, -1.1, 1.1) * h; }
    st.th = st.ph; st.lean *= 1 - Math.min(1, h * 5); st.yaw *= 1 - Math.min(1, h * 6);
    const sn = Math.sin(st.ph), cs = Math.cos(st.ph), drift = K.spin || K.flip || st.grab ? 0 : st.steer * 2.6 * h;
    st.x += sn * st.v * h + cs * drift; st.d += cs * st.v * h - sn * drift; st.y += st.vy * h;
    if (W.rails && this._railTry()) return;
    this._tricks(h);
    const gh = W.heightAt(st.x, st.d); st.alt = st.y - gh; if (st.y <= gh) this._land(gh);
  },
  _tricks(h) {
    const st = this.st, K = this.keys, P = this.pressed, moto = this.moto;
    const armed = st.alt > 0.8 || (st.didJump && st.air > 0.09); if (armed) st.wasArmed = true;
    if (!K.up || P.up) st.noU = false; if (!K.down || P.down) st.noD = false;
    const up = K.up && !st.noU, dn = K.down && !st.noD;
    const left = airLeft(st), late = !this.attract && !this.botRun && st.air > 0.28 && left < 0.3;
    // X on its own: a tap is the bars, held it is a style, a different one each time. X with a direction spins or flips
    const way = K.left || K.right || up || dn || K.flip; let tap = false;
    if (st.tk) {
      if (!K.spin) { tap = st.tk < 0.17 && !st.grab; st.tk = 0; }
      else if (way && !st.grab) { st.tk = 0; P.spin = true; }
      else st.tk += h;
    } else if (armed && K.spin && !way && !late && !st.rot && !st.grab && !this.attract && !this.botRun && (P.spin || !st.rotUsed) && Math.abs(st.steer) < 0.35) { st.tk = 1e-4; st.tkN = (st.tkN || 0) + 1; }
    const held = st.tk >= 0.17, xf = K.spin && !st.tk && (up || dn || st.xf); if (!K.spin) st.xf = false;
    const turn = (K.spin && !st.tk) || K.flip || tap;
    if (late && turn && st.rot) { st.saved = true; st.rot = null; st.rotUsed = true; }
    if (armed && turn && !late && !st.rot && (P.spin || P.flip || tap || !st.rotUsed)) {
      st.rotUsed = true;
      if (K.flip || xf) { st.xf = !K.flip; st.rot = "flip"; st.flipDir = up ? 1 : -1; st.byC = !!K.flip; if (K.spin) st.spinDir = K.left ? -1 : K.right ? 1 : st.spinDir; }
      else { st.rot = "spin"; st.spinT = 0; if (K.left) st.spinDir = -1; else if (K.right) st.spinDir = 1; else if (Math.abs(st.steer) > 0.3) st.spinDir = Math.sign(st.steer); }
    }
    if (st.rot === "spin" && P.flip) { st.rot = "flip"; st.flipDir = up ? 1 : -1; st.byC = true; } // X, then C: over as well
    if (st.rot === "flip" && st.byC && !K.flip) st.rot = K.spin ? "spin" : null;
    // a tap on X is the bars, not the bike
    if (st.rot === "spin") st.spinT += h;
    if (tap && !moto && st.rot === "spin") { st.barN++; st.rot = null; this.sfx.whoosh(); }
    if (st.rot === "spin" && !K.spin && st.spinT < 0.17 && !moto && !K.left && !K.right) { st.barN++; st.spinTo = Math.round(st.spin / TAU) * TAU; st.rot = null; this.sfx.whoosh(); }
    // Shift: kick the back end round
    if (armed && P.tuck && !late && !moto && st.whipN - st.cork < 1 && st.whipN < 4) { if (!st.whipN) st.whipDir = K.left ? -1 : K.right ? 1 : st.spinDir; st.whipN++; this.sfx.whoosh(); }
    if (!turn) st.rotUsed = false;
    const ball = st.grab ? 1.18 - 0.4 * st.bone : 1;
    let spinning = (K.spin || tap) && !st.tk && st.rot === "spin", flipping = (K.flip || (K.spin && st.xf)) && st.rot === "flip";
    if (flipping && (K.left || K.right || (st.byC && K.spin))) { spinning = true; if (K.left || K.right) st.spinDir = K.left ? -1 : 1; }
    if (spinning) { st.w += (st.spinDir * SPIN_V * ball * (flipping ? 0.7 : 1) - st.w) * Math.min(1, h * 13); st.spin += st.w * h; st.spinTo = (Math.round(st.spin / PI + st.spinDir * 0.24) || st.spinDir) * PI; }
    else st.spin = this._settle("w", st.spin, st.spinTo, late ? 15 : SPIN_V, h);
    if (flipping) { st.fw += (st.flipDir * FLIP_V * ball - st.fw) * Math.min(1, h * 13); st.flip += st.fw * h; st.flipTo = (Math.round(st.flip / TAU + st.flipDir * 0.12) || (Math.abs(st.flip) + (left - 0.12) * 7.7 > TAU ? st.flipDir : 0)) * TAU; }
    else st.flip = this._settle("fw", st.flip, st.flipTo, late ? 13 : FLIP_V, h);
    if (!turn) st.rot = null;
    if (st.cork < st.whipN) st.cork = Math.min(st.whipN, st.cork + WHIP_V * h * (late ? 1.9 : 1));
    if (st.barN > st.barD) { st.barA += BAR_V * h * (late ? 1.6 : 1); if (st.barA >= TAU) { st.barA = 0; st.barD++; } }
    const n = Math.round(Math.abs(st.spin) / PI) + Math.round(Math.abs(st.flip) / TAU) * 2 + Math.floor(st.cork + 0.02) + st.barD;
    if (n !== st.tickN) { if (n > st.tickN) this.sfx.tick(n); st.tickN = n; }
    if (armed && (K.grab || held) && !st.grab && !(late && left < 0.16)) { st.grab = true; st.grabT = 0; st.grabType = up ? (K.left ? "nac" : K.right ? "nof" : "sup") : dn ? (K.left ? "tob" : K.right ? "look" : "noh") : K.left ? "turn" : K.right ? "can" : held ? EASY[st.tkN % EASY.length] : "table"; this.sfx.grab(); }
    if (st.grab) {
      st.grabT += h; st.bone = clamp((st.grabT - 0.24) / 0.5, 0, 1);
      const lvl = st.grabT >= BONE_T ? 2 : st.grabT >= TWEAK_T ? 1 : 0; if (lvl > st.boneLvl) { st.boneLvl = lvl; this.sfx.tick(3 + lvl * 2); }
      if (!(K.grab || held) || (late && left < 0.13)) { if (st.grabT >= 0.17) { st.grabs[st.grabType] = (st.grabs[st.grabType] || 0) + st.grabT; st.grabHold[st.grabType] = Math.max(st.grabHold[st.grabType] || 0, st.grabT); } st.grab = false; st.bone = 0; st.boneLvl = 0; }
    }
    // lean on it with nothing else going on: a whip
    const sh = armed && !turn && !st.rot && !st.grab && left > 0.16 ? st.steer : 0; st.whip += (sh - st.whip) * Math.min(1, h * 9); if (Math.abs(st.whip) > 0.7) st.whipT += h;
  },
  _settle(k, a, to, max, h) {
    const st = this.st, d = to - a, want = Math.sign(d) * Math.min(max, Math.abs(d) * 9 + 1.2);
    st[k] += (want - st[k]) * Math.min(1, h * 16);
    if (Math.abs(d) <= Math.abs(st[k] * h) + 1e-4) { st[k] = 0; return to; }
    return a + st[k] * h;
  },
  /* What the current air is worth so far. */
  _airWorth(st, final) {
    const names = []; let pts = 0; const moto = this.moto;
    const nFlip = Math.round(Math.abs(st.flip) / TAU), nSpin = Math.round(Math.abs(st.spin) / PI), nWhip = Math.min(4, Math.round(st.cork)), nBar = st.barD + (st.barA > 5 ? 1 : 0), x = (n) => TIMES[n] ?? n + "X ", deg = nSpin * 180;
    if (nFlip) { const b = st.flip < 0; names.push(x(nFlip) + (nSpin === 1 ? (b ? "FLAIR" : "FRONT FLAIR") : b ? "BACKFLIP" : "FRONTFLIP") + (nSpin > 1 ? " " + deg : "")); pts += 380 * nFlip * (nFlip + 1); }
    else if (nSpin) names.push(String(deg));
    if (nSpin) pts += 60 * nSpin * (nSpin + 1);
    if (nWhip) { names.push(x(nWhip) + "TAILWHIP"); pts += 260 * nWhip * (nWhip + 1); }
    if (nBar) { names.push(x(nBar) + "BARSPIN"); pts += 190 * nBar * (nBar + 1); }
    if (st.whipT >= 0.26) { names.push(moto ? "SCRUB" : "WHIP"); pts += 130 + 220 * Math.min(1.2, st.whipT); }
    const live = st.grab && !final ? st.grabType : "", grab = (k, t) => { const hold = Math.max(st.grabHold[k] || 0, k === live ? st.grabT : 0); names.push((hold >= BONE_T ? "STRETCHED " : hold >= TWEAK_T ? "CLICKED " : "") + (moto ? GRABS[k].moto : GRABS[k].name)); pts += GRABS[k].pts + 380 * t + (hold >= BONE_T ? 450 : hold >= TWEAK_T ? 160 : 0); };
    for (const k in st.grabs) grab(k, st.grabs[k] + (k === live ? st.grabT : 0));
    if (live && !(live in st.grabs)) grab(live, st.grabT);
    if (names.length > 1) pts *= 1 + 0.12 * (names.length - 1);
    pts *= this.B.trick;
    const airPts = st.air >= 0.95 ? Math.round((90 * st.air * st.air) / 10) * 10 : 0;
    return { names, pts: Math.round(pts / 10) * 10, airPts, nFlip, nSpin, nWhip, nBar };
  },
  _land(gh) {
    const st = this.st, W = this.world, sn = Math.sin(st.ph), cs = Math.cos(st.ph), ga = (W.heightAt(st.x + sn, st.d + cs) - W.heightAt(st.x - sn, st.d - cs)) / 2;
    const impact = Math.max(0, -(st.vy - ga * st.v)), so = st.spin - Math.round(st.spin / PI) * PI, spinOff = Math.abs(so), flipOff = Math.abs(st.flip - Math.round(st.flip / TAU) * TAU), whipOff = Math.abs(st.cork - Math.round(st.cork)), barOff = st.barA > 0 ? Math.min(st.barA, TAU - st.barA) : 0;
    const worth = this._airWorth(st, true), held = st.grab, spinning = st.rot !== null && (this.keys.spin || this.keys.flip), air = st.air, gap = Math.hypot(st.x - st.x0, st.d - st.d0);
    st.y = gh; st.grounded = true; st.vyS = ga * st.v; st.alt = 0; st.slope = ga; st.grab = false; st.rot = null; st.bone = 0; st.whip = 0; st.tk = 0;
    st.revert = st.spin - Math.round(st.spin / TAU) * TAU; // backwards or short: it comes round under you
    st.spin = st.flip = st.w = st.fw = st.cork = st.whipN = st.barA = st.barN = st.barD = 0; st.squash = Math.min(1, 0.35 + impact / 15);
    W.heightAt(st.x, st.d); if (!this.endless_) { const q = W.q; st.on = !!q.way && Math.abs(q.t) < q.way.hw + 0.5; st.pv = st.on && paved(q.way.kind); }
    if (!st.pv) this.spray.emit(st.x, gh, -st.d, sn * st.v * 0.3, 2, -cs * st.v * 0.3, Math.min(30, 4 + impact * 1.6) | 0, 5, 0.55);
    if (this.attract) { this.sfx.land(Math.min(1, impact / 18)); return; }
    let bail = "";
    if (air < 0.28 || !st.wasArmed) bail = "";
    else if (held) bail = "GET BACK ON BEFORE YOU LAND";
    else if (flipOff > 1) bail = "LANDED UPSIDE DOWN";
    else if (whipOff > 0.22) bail = "BIKE WAS NOT BACK YET";
    else if (barOff > 1.4) bail = "BARS WERE NOT BACK YET";
    else if (spinOff > 1.05) bail = "CAME DOWN SIDEWAYS";
    if (bail) return this._crash(bail, worth.pts + worth.airPts);
    this.cam.shake = Math.max(this.cam.shake, Math.min(0.6, impact / 28));
    const tricked = worth.names.length > 0 && st.wasArmed;
    if (!tricked && !worth.airPts) { if (impact > 2.5) this.sfx.land(Math.min(1, impact / 22) * 0.6); return; }
    const sketchy = spinOff > 0.5 || flipOff > 0.45 || whipOff > 0.1 || barOff > 0.6, clean = !sketchy && !spinning && !st.saved && spinOff < 0.25 && flipOff < 0.25, perfect = clean && tricked && spinOff < 0.08 && flipOff < 0.08 && ga < -0.12 && st.on;
    let q = 1, quality = "", kind = "";
    if (sketchy) { q = 0.6; quality = "SKETCHY"; st.v *= 0.8; st.sketch = 1; }
    else if (perfect) { q = 1.5; quality = "STOMPED"; kind = "perfect"; st.v += 2.2; }
    else if (clean && tricked) { q = 1.25; quality = "CLEAN"; st.v += 1.1; }
    else if (st.saved && tricked) quality = "HELD ON";
    if (!sketchy && tricked && air >= 0.7) { st.bang = air > 1 ? 1 : 0; this.hitstop = perfect ? 0.08 : 0.045; for (const s of [-1, 1]) this.spray.emit(st.x, gh + 0.1, -st.d, cs * s * 5 + sn * st.v * 0.4, 2.6, sn * s * 5 - cs * st.v * 0.4, perfect ? 16 : 9, 3.5, 0.6); }
    let label = worth.names.join(" "), pts = worth.pts;
    if (worth.airPts) { pts += worth.airPts; if (!tricked) label = (air >= 2.4 ? "HUGE AIR" : air >= 1.5 ? "BIG AIR" : "AIR") + " " + air.toFixed(1) + "S"; else if (air >= 1.5) quality = [quality, air >= 2.2 ? "HUGE" : "BIG"].filter(Boolean).join("  "); }
    if (gap >= 14) quality = [quality, Math.round(gap) + " M"].filter(Boolean).join("  ");
    const f = tricked ? this._fresh(label) : { k: 1, note: "", link: false }, seen = !sketchy && pts >= 200 ? this._watched() : "";
    if (seen) { q *= 1.5; f.note = seen; }
    this.lastAir = air; pts = Math.round((pts * q * f.k) / 10) * 10; this.sfx.land(Math.min(1, impact / 20));
    const banked = this._award(label, pts, { quality: [quality, f.note].filter(Boolean).join("  "), kind, trick: tricked, link: f.link });
    this.lastAir = 0; if (perfect) this._heat(0.12); else if (clean && tricked) this._heat(0.05);
    if (perfect || banked >= 4000) this.ui.flash(0.35, 220);
  },

  /* --- skinny logs beside the trail ------------------------------------------------------------------ */
  _railTry() {
    const st = this.st, W = this.world; if (st.rail || st.railCd > 0 || st.vy > 1.5) return false;
    for (const r of W.rails) {
      const dx = st.x - r.x0, dd = st.d - r.d0; if (Math.abs(dx) > 18 || Math.abs(dd) > 18) continue;
      const s = dx * r.sn + dd * r.cs, o = dx * r.cs - dd * r.sn; if (s < -0.8 || s > r.len - 1.5 || Math.abs(o) > 0.95 || Math.cos(st.ph) * r.cs + Math.sin(st.ph) * r.sn < 0.7) continue;
      const y = r.y0 + ((r.y1 - r.y0) * s) / r.len; if (st.y > y + 0.35 || st.y < y - 0.7) continue;
      const w = this._airWorth(st, true); if (Math.abs(st.flip) > 0.8 && Math.abs(st.flip - Math.round(st.flip / TAU) * TAU) > 0.8) return false;
      if (w.names.length && st.wasArmed) { const n = w.names.join(" ") + " ON", f = this._fresh(n); this._award(n, Math.round((w.pts * 1.3 * f.k) / 10) * 10, { trick: true, quality: f.note, link: f.link }); }
      st.rail = { r, s: Math.max(0, s), t: 0 }; Object.assign(st, { spin: 0, flip: 0, w: 0, fw: 0, cork: 0, whipN: 0, barA: 0, barN: 0, barD: 0, rot: null, grab: false, bone: 0, grabs: {}, grabHold: {}, whip: 0, grounded: true, vy: 0, v: clamp(st.v, 6, 14), squash: 0.6, lay: 0, pre: 0 });
      this.sfx.land(0.4); this.sfx.tick(6); return true;
    }
    return false;
  },
  _railStep(h) {
    const st = this.st, q = st.rail, r = q.r; this._charge(h); q.t += h; q.s += st.v * h; st.v = Math.max(5, st.v - 0.8 * h);
    const k = Math.min(1, q.s / r.len); st.x = r.x0 + r.sn * q.s; st.d = r.d0 + r.cs * q.s; st.y = r.y0 + (r.y1 - r.y0) * k; st.th = st.ph = Math.atan2(r.sn, r.cs); st.steer = 0; st.slope = (r.y1 - r.y0) / r.len; st.vyS = st.slope * st.v; st.alt = 0;
    if (((q.t * 12) | 0) !== q.tk) { q.tk = (q.t * 12) | 0; this.sfx.click(1 + (q.tk % 2)); }
    const pop = st.jumpBuf > 0; if (!pop && q.s < r.len) return;
    st.rail = null; st.railCd = 0.35; st.jumpBuf = 0; this._takeoff(pop); st.vy = st.vyS + (pop ? JUMP_V * st.popK : 1.4);
    if (q.t > 0.12) { const f = this._fresh(r.n), end = q.s >= r.len - 1; this._award(r.n, Math.round(((160 + q.s * 38) * (end ? 1.4 : 1) * f.k) / 10) * 10, { trick: true, quality: [end ? "TO THE END" : "", f.note].filter(Boolean).join("  "), link: f.link }); }
  },

  /* --- hitting things ---------------------------------------------------------------------------------- */
  _collide() {
    const st = this.st, W = this.world, live = st.invuln <= 0 && !this.attract, lists = W.near(st.x, st.d, this._near), sn = Math.sin(st.ph), cs = Math.cos(st.ph), t = this.run.time;
    for (let li = 0; li < lists.length; li++) { const a = lists[li]; for (let i = 0; i < a.length; i++) {
      const o = a[i], dx = o.x - st.x, dd = o.d - st.d;
      if (o.t === WALL) {
        const cx = (o.x0 ?? o.x) - st.x, cd = (o.d0 ?? o.d) - st.d, u = -(cx * o.cs + cd * o.sn), v = -(-cx * o.sn + cd * o.cs), ox = o.hx + 0.34, od = o.hd + 0.34, au = Math.abs(u), av = Math.abs(v), top = o.y + o.h;
        if (au > ox + 1.7 || av > od + 1.7) continue;
        if (au < ox && av < od) {
          if (st.y > top - 0.15) { o.flag |= 2; o.ft = t; if (st.y > top + 0.3 || !o.car) continue; }
          if (o.car && st.y > top - 0.5) continue;
          // push it out of the nearest side; hard on and it is a crash, along it and it is a scrape
          const du = ox - au, dv = od - av, U = du < dv, su = Math.sign(u) || 1, sv = Math.sign(v) || 1, nx = U ? su * o.cs : -sv * o.sn, nd = U ? su * o.sn : sv * o.cs, into = -(sn * nx + cs * nd) * st.v, vr = o.live && !o.slow ? 6 : 0;
          st.x += nx * (U ? du : dv); st.d += nd * (U ? du : dv);
          if (into + vr > 5.5) { if (live) return this._crash(o.kd === "log" ? "LOGGING TRUCK" : o.live ? "TRAFFIC" : o.car ? "PARKED IN YOUR WAY" : "WALL", this._pot()); st.v *= 0.3; }
          else if (into > 0.2) { const al = Math.atan2(sn + nx * (into / st.v || 0), cs + nd * (into / st.v || 0)); st.ph = st.th = al; st.v *= 0.96; if (live && into > 2) { st.sketch = 0.6; this.sfx.click(1); } }
        } else if (o.car && live && st.v > 8 && t > (o.nt || 0) && st.y < top) { o.nt = t + 3; this.sfx.whoosh(); this._award(o.live ? "TOO CLOSE" : "NEAR MISS", o.live ? 200 : 60, { small: true, link: !o.live }); }
        continue;
      }
      if (dx > 4 || dx < -4 || dd > 4 || dd < -4) { if (o.flag & 2 && dx * sn + dd * cs < -1) { o.flag &= ~2; if (live && !this.attract) this._award(o.t === STUMP ? "STUMP HOP" : "ROCK HOP", 220, { small: true }); } continue; }
      const r2 = dx * dx + dd * dd, R = o.r + 0.24, hgt = st.y - o.y;
      if (hgt < o.h) {
        if (r2 < R * R) {
          const side = Math.abs(dx * cs - dd * sn) / R, fwd = dx * sn + dd * cs;
          if (fwd < 0 && o.t === TREE) continue;
          if (!live) { const k = R / Math.sqrt(r2 || 0.01); st.x = o.x - dx * k; st.d = o.d - dd * k; continue; }
          if (side > 0.72 || st.v < 3.4) { const k = R / Math.sqrt(r2 || 0.01); st.x = o.x - dx * k; st.d = o.d - dd * k; if (t > (o.nt || 0)) { o.nt = t + 1.2; st.v *= 0.72; st.sketch = 0.9; this.cam.shake = 0.5; this.sfx.click(1); this.sfx.land(0.3); this.ui.toast("CLIPPED IT", ""); } continue; }
          return this._crash(o.t === TREE ? "TREE" : o.t === ROCK ? "ROCK" : "STUMP", this._pot());
        }
        if (o.t === TREE && live && r2 < (R + 0.42) * (R + 0.42) && st.v > 9.5 && t > (o.nt || 0)) { o.nt = t + 6; this.sfx.whoosh(); this._award("NEAR MISS", 80, { small: true, link: true }); }
      } else if (r2 < R * R && o.t !== TREE) o.flag |= 2;
    } }
  },
  _pot() { const st = this.st; if (st.grounded) return 0; const w = this._airWorth(st, false); return w.pts + w.airPts; },
  _crash(why, lost) {
    const st = this.st, run = this.run; if (st.crash > 0 || st.invuln > 0 || this.attract) return;
    st.crash = 0.95; if (run.hot) this.ui.toast("HEATER OUT", ""); run.heat = 0; run.hot = false;
    st.v *= 0.4; Object.assign(st, { grab: false, rot: null, tuck: false, rail: null, pre: 0, man: 0, manA: 0, brake: 0, skid: 0, skidT: 0, bermT: 0, pump: 0, bone: 0, whip: 0, lay: 0, bang: 0, sketch: 0, cork: 0, whipN: 0, barA: 0, barN: 0, barD: 0, w: 0, fw: 0, revert: 0, pedal: false, throwT: 0 });
    run.crashes += 1; if (run.att) run.att.fell = 1;
    const pot = Math.round(lost || 0); this._endChain(true);
    this.ui.pop(why === "SPLASH" ? "SPLASH" : "BAIL", pot > 0 ? "-" + fmt(pot) : "", why === "SPLASH" ? "BIKES DO NOT FLOAT" : why, "bail"); this.ui.pot("", 0); this.sfx.crash(); if (pot > 0) this.sfx.lost();
    this.cam.shake = 1; this.spray.emit(st.x, st.y + 0.4, -st.d, 0, 4, 0, 40, 8, 0.8);
  },
  _stepCrash(h) {
    const st = this.st, W = this.world; st.crash -= h; st.steer *= 1 - Math.min(1, h * 8); st.lean *= 1 - Math.min(1, h * 8);
    const sn = Math.sin(st.ph), cs = Math.cos(st.ph); st.v = Math.max(0, st.v - (st.grounded ? 15 : 3) * h); st.x += sn * st.v * h; st.d += cs * st.v * h;
    const gh = W.heightAt(st.x, st.d); if (!st.grounded) { st.vy -= GRAV * h; st.y += st.vy * h; if (st.y <= gh) { st.y = gh; st.grounded = true; this.sfx.land(0.8); } } else st.y = gh;
    st.alt = st.y - gh; if (st.crash <= 0) { if (st.grounded) this._recover(); else st.crash = 0.05; }
  },
  /* back on, back on the trail, pointed the way you were going */
  _recover() {
    if (this.endless_) return this._recoverEndless();
    const st = this.st, f = st.safe; st.crash = 0;
    if (f && !f.w.dead) { const left = f.dir > 0 ? f.w.len - f.s : f.s; if (left < 14 && f.w.len > 40 && !this.attract) { f.dir = -f.dir; f.s = clamp(f.s, 8, f.w.len - 8); f.t = -f.t; } } // that was the end of the road: face the other way
    if (f && !f.w.dead) this._put(f.w, clamp(f.s - f.dir * 1.5, 0.8, f.w.len - 0.8), f.dir, f.t); else { st.y = this.world.heightAt(st.x, st.d); st.vy = st.vyS = 0; }
    st.v = this.moto ? 7 : 5; st.invuln = 1.6; st.spin = st.flip = 0; st.grabs = {};
  },
  /* set the bike down on a line, this far along it */
  _put(w, s, dir = 1, t = 0) {
    const st = this.st, W = this.world, o = w.at(s, this._o); if (W.ry !== undefined) W.ry = 1e9;
    st.x = o.x + Math.cos(o.th) * t; st.d = o.d - Math.sin(o.th) * t; st.th = st.ph = o.th + (dir < 0 ? PI : 0); st.way = w; st.wi = o.i; st.dir = dir; st.ws = s;
    const e = 1.5; st.y = W.heightAt(st.x, st.d); st.slope = (W.heightAt(st.x + Math.sin(st.ph) * e, st.d + Math.cos(st.ph) * e) - st.y) / e; st.vyS = st.slope * st.v; st.vy = 0; st.grounded = true; st.alt = 0; st.yaw = st.lean = 0; st.man = 0; st.rail = null; st.revert = 0;
    st.safe = { w, s, dir, t };
  },
  _wet(h) {
    const st = this.st, W = this.world; if ((this._wt = (this._wt || 0) + 1) % 5 || st.crash > 0) return;
    let y = -1e9; if (W.wet) y = W.wet(st.x, st.d); else if (W.lakeAt) { y = W.lakeAt(st.x, st.d) || -1e9; if (y < -1e8 && W.base(st.x, st.d) < 0.05) y = 0.02; }
    if (y > -1e8 && st.y < y - 0.35 && !(W.q.way && Math.abs(W.q.t) < W.q.way.hw + 1)) { st.invuln = 0; st.y = y; this._crash("SPLASH", this._pot()); this.sfx.hiss(0.8); }
  },

  /* --- somebody has to hold the handlebars on the title screen ---------------------------------------------- */
  _botRide() {
    const st = this.st, K = this.keys, P = this.pressed; K.left = K.right = K.down = K.tuck = K.jump = false;
    if (this.run.phase === "pick") { P[this.run.menu[0].k] = true; return; }
    K.up = st.grounded && (this.attract ? st.v < (this.moto ? 15 : 8.5) : st.v < this.B.sprint);
    if (!st.grounded) return this._botAir();
    K.spin = K.grab = K.flip = false; const w = st.way;
    if (w && w.fx.length && st.dir > 0 && st.v > 6) for (const f of w.fx) { const q = f.s - st.ws; if (f.k !== "rollers" && q > 0 && q < st.v * 0.5) { K.jump = q > st.v * 0.05; if (!K.jump) this._bj = 1; } }
    if (!w) { // lost: head back to the last trail
      const f = st.safe; if (f && !f.w.dead) { const o = f.w.at(clamp(f.s + f.dir * 6, 0, f.w.len), this._o), e = angDiff(Math.atan2(o.x - st.x, o.d - st.d), st.ph); K.left = e < -0.15; K.right = e > 0.15; if (this.attract && Math.hypot(o.x - st.x, o.d - st.d) > 14) this._recover(); if (this.attract && Math.hypot(o.x - st.x, o.d - st.d) < 7.5 && f.s + f.dir * 6 >= f.w.len) this._attractNext(); }
    }
    if (this.mode === "town" && w && (st.dir > 0 ? st.ws > w.len - 9 : st.ws < 9)) { K.right = true; K.down = st.v > 5; }
  },
  _botAir() {
    const st = this.st, K = this.keys, P = this.pressed, left = airLeft(st);
    if (st.air < 0.03) { this._bg = (Math.random() * 9) | 0; this._bt = Math.random(); }
    K.up = K.down = K.left = K.right = false; const big = left + st.air > 0.95;
    K.spin = big && this._bt < 0.34 && left > 0.42; K.flip = big && this._bt > 0.8 && left > 0.5 && (K.flip || left > 0.8);
    if (K.spin && !st.rot && !st.rotUsed) { P.spin = true; K[Math.random() < 0.5 ? "left" : "right"] = true; } if (K.flip && !st.rot && !st.rotUsed) P.flip = true;
    if (big && this._bt > 0.34 && this._bt < 0.52 && !st.whipN && left > 0.7) P.tuck = true;
    K.grab = !K.flip && st.air > 0.16 && left > 0.26 && this._bt > 0.3 && !(st.whipN > st.cork);
    if (K.grab && !st.grab) { const g = this._bg; K.up = g > 5; K.down = g > 2 && g < 6; K.left = g % 3 === 1; K.right = g % 3 === 2; }
  },
};
