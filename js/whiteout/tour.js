/* WHITEOUT — riding Mount Cain. Three modes on the same mountain:
   DAY   a storm day, ten till four, lapping both T-bars and the park
   TOUR  beacon on, duck the rope, ride the West Bowl, split the board, skin out
   ABEL  out the east rope, along the shelf under Cain, up to Dream Chute and Abel
   Lines, medals, skinning and rails are in lines.js.
   Mixed into Game; the trick system and scoring are the ones in main.js. */
import { OB } from "./world.js";
import { fmt } from "./ui.js";
import { LineMode, DARK } from "./lines.js";
import { LiftMode } from "./lift.js";
import { LodgeMode } from "./lodge.js";
import { DOOR } from "./lot.js";
import { COMBO_T } from "./dares.js";

const PI = Math.PI, TAU = PI * 2;
const G_SLOPE = 15, KD = 0.00775, V_REF = 23, GRAV = 21, JUMP_V = 9.6, STICK = 2.2;
const OPEN = 600, CLOSE = 960; // ten till four, one minute a second
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => { let d = a - b; while (d > PI) d -= TAU; while (d < -PI) d += TAU; return d; };
const TOP = [1744, 2158], BASE = [640, 1326], LODGE = DOOR, EAST = [1836, 2112];
const CELL = 3, CAR = [566, 1319.5]; // the truck you came up in
const KEYCAP = { left: "A", right: "D", up: "W", down: "S" };
const TO_SKINS = ["SPLIT IT", "SKINS ON", "CLICK IN"], TO_BOARD = ["SKINS OFF", "JOIN IT", "STRAP IN"];
/* Lines the autopilot knows: used behind the title and by ?bot. */
const BOWL = [[1700, 2150], [1655, 2185], [1600, 2260], [1500, 2330], [1400, 2390], [1250, 2420], [1100, 2440], [900, 2450], [700, 2460], [530, 2470]];

export const DAY_RUNS = 21;

export const CainMode = {
  ...LineMode, ...LiftMode, ...LodgeMode,
  _cainStart(attract) {
    const W = this.world, st = this.st, run = this.run;
    st.x = TOP[0]; st.d = TOP[1]; st.th = st.ph = this.mode === "abel" ? 2 : -1.75; st.v = attract ? 3 : 10; st.vyS = 0;
    st.y = W.heightAt(st.x, st.d); st.sink = 0;
    this.cam.yaw = st.th; this.cam.y = st.y; this.cam.sl = -0.2;
    if (!this.freshG) this.freshG = new Uint8Array(Math.ceil(W.w / CELL) * Math.ceil(W.l / CELL));
    this.freshG.fill(0);
    Object.assign(run, {
      phase: "ride", vert: 0, runsDone: {}, runK: -1, runM: 0, runLeft: 0, freshM: 0, faceCd: 0, laps: 0, lift: null, outT: 0, stuckT: 0,
      beacon: false, ducked: false, back: false, bowl: false, stress: 0, slabAt: 0.75 + Math.random() * 0.9, whumpf: false, slab: null, path: [], slabDone: false,
      steps: null, glide: 0, beat: 0, skinM: 0, topped: false, haul: 0, lap: 0, drops: 0, att: null, menu: null, ff: null, foot: "", fly: false, hint: "", hintT: 0, clock: OPEN, called: false, asp: {}, entry: 0, skinI: -1,
    });
    W.room.visible = W.nest.visible = false; W.seq = 0; W.villageStart(OPEN); this._lv = this._rw = -1;
    this.rider.gear(this._bc(), "ride");
    W.skinMesh.visible = this._bc();
    W.setTrack(this.mode === "abel" ? "dream" : "west");
    this.trail.clear();
    this.pow.clear();
    this._route(attract && !this._bc() ? "Old Glory" : "Ridge");
  },
  /* --- goals ------------------------------------------------------------------------ */
  _goal() {
    const run = this.run, st = this.st, G = this._comp();
    if (G) return G.type === 1 && G.course ? { t: "FINISH", x: G.course.f[0], d: G.course.f[1] } : null;
    if (this.mode === "day") {
      if (run.lift || run.phase !== "ride") return null;
      if (run.clock >= CLOSE) return { t: "LODGE", x: LODGE[0], d: LODGE[1] };
      const a = this.world.lifts.filter((l) => !l.tow && this.world.heightAt(l.x0, l.d0) < st.y + 12);
      a.sort((p, q) => Math.hypot(p.x0 - st.x, p.d0 - st.d) - Math.hypot(q.x0 - st.x, q.d0 - st.d));
      const l = a[0] || this.world.lifts.find((q) => q.n.startsWith("Lower"));
      return { t: l.n.startsWith("Upper") ? "UPPER T-BAR" : "LOWER T-BAR", x: l.x0, d: l.d0 };
    }
    if (run.phase === "steps" || run.phase === "pick" || run.phase === "ff") return null;
    const S = this.world.skin;
    if (run.phase === "skin") {
      if (run.back) return null;
      const p = S[Math.min(S.length - 1, Math.max(0, run.skinI) + 14)];
      return { t: { dream: "DREAM CHUTE", abel: "MOUNT ABEL", top: "HEAVEN" }[this.world.track] || "IN BOUNDS", x: p[0], d: p[1], m: Math.max(0, S.length - Math.max(0, run.skinI)) * 1.6 };
    }
    if (run.back) return { t: "LODGE", x: LODGE[0], d: LODGE[1] };
    if (run.att && run.att.r.z) { const p = run.att.r.p, e = p[p.length - 1]; return { t: "RUNOUT", x: e[0], d: e[1] }; }
    if (this.mode === "abel") return run.ducked ? (run.drops || run.lap ? null : { t: "UP-TRACK", x: S[0][0], d: S[0][1] }) : { t: "EAST ROPE", x: EAST[0], d: EAST[1] };
    // point at the nearest way in that has not been ridden
    let b = null, q = 1e9;
    for (const l of this.world.m.lines) if (l.z === "west" && !run.runsDone[l.n]) { const e = Math.hypot(l.p[0][0] - st.x, l.p[0][1] - st.d); if (e < q && (run.ducked || l.p[0][0] < st.x + 60)) { q = e; b = l; } }
    if (b && !run.bowl) return { t: b.n.toUpperCase(), x: b.p[0][0], d: b.p[0][1] };
    return { t: "BOWL BOTTOM", x: S[0][0], d: S[0][1] };
  },
  _hint(t, s = 3) { this.run.hint = t; this.run.hintT = s; },

  /* --- one physics step ----------------------------------------------------------------- */
  _stepCain(h) {
    const st = this.st, W = this.world, run = this.run, K = this.keys, P = this.pressed;
    run.time += h;
    run.hintT -= h;
    if (this.mode === "day") {
      run.clock = Math.min(CLOSE + 60, run.clock + h * (run.phase === "lodge" ? 0.25 : 1));
      if (run.clock >= CLOSE && !run.called && !this.attract) { run.called = true; this.ui.pop("LAST CHAIR", "", "4:00  LIFTS CLOSED. RIDE OUT TO THE LODGE", "perfect"); this.sfx.warn(); }
      if (run.clock >= CLOSE + 60 && !this.attract) return this._cainOver("CAUGHT OUT AFTER DARK", 0);
    }
    if (this._bc() && !this.attract) {
      run.clock += h * (run.phase === "skin" ? 0.5 : run.phase === "ff" || run.phase === "pick" ? 0 : 1);
      for (const [t, w] of [[930, "AN HOUR OF LIGHT LEFT"], [965, "DARK IN 25 MINUTES"]]) if (run.clock >= t && (run.warn || 0) < t) { run.warn = t; this.ui.toast(w, ""); this.sfx.warn(); }
      if (run.clock >= DARK) return this._cainOver("CAUGHT OUT AFTER DARK", 0);
    }
    if (run.lift) return this._ride(h);
    if (run.phase === "line") return this._lineStep(h);
    if (run.phase === "lodge") return this._lodgeStep(h);
    if (run.phase === "pick") return this._pickStep();
    if (run.phase === "ff") return this._ffStep(h);
    if (run.slab) { this._slabStep(h); if (this.state !== "run" && !this.attract) return; }
    if (run.phase === "steps") return this._steps(h);
    if (st.crash > 0) return this._stepCrash(h);
    if (run.phase === "skin") return this._skin(h);
    if (st.rail) { this._railStep(h); if (!this.attract) this._where(h, st.v * h); return; }
    st.invuln = Math.max(0, st.invuln - h);
    st.squash = Math.max(0, st.squash - h * 3.2);
    this._charge(h);
    const raw = (K.right ? 1 : 0) - (K.left ? 1 : 0);
    st.steer += (raw - st.steer) * Math.min(1, h * (raw === 0 ? 11 : 17));
    if (run.buzz > 0) {
      // it seemed like a good idea in there
      run.buzz = Math.max(0, run.buzz - h * 0.022);
      if (st.grounded && st.v > 6) st.steer = clamp(st.steer + 1.5 * h * Math.min(4, run.buzz) * Math.sin(run.time * 1.9) * (0.6 + 0.4 * Math.sin(run.time * 0.83)), -1, 1);
    }
    const x0 = st.x, d0 = st.d, y0 = st.y;
    const pow = W.powAt(st.x, st.d);

    if (st.grounded) {
      const drag = this._stance(h, st.v < 5);
      const sn = Math.sin(st.ph), cs = Math.cos(st.ph);
      const gE = (W.heightAt(st.x + 1.6, st.d) - W.heightAt(st.x - 1.6, st.d)) / 3.2, gN = (W.heightAt(st.x, st.d + 1.6) - W.heightAt(st.x, st.d - 1.6)) / 3.2;
      const ga = gE * sn + gN * cs, gl = gE * cs - gN * sn, steep = Math.hypot(gE, gN);
      st.slope = ga; st.steep = steep; st.bank = gl;
      const vf = Math.min(1, st.v / V_REF);
      this._groundStyle(h, vf, st.v / V_REF);
      // steering: quick when slow, long arcs at speed, a touch lazier in deep snow
      const rate = (3.3 - 1.3 * vf) * (st.tuck ? 0.7 : 1) * (st.butter ? 0.45 : 1) * (1 - 0.1 * pow);
      st.th += st.steer * rate * h;
      st.th += clamp(-gl * 0.75, -0.8, 0.8) * h * (1 - 0.6 * Math.abs(st.steer)) * (st.v < 6 ? 1.8 : 1) * (st.duck ? 0 : 1);
      // nose uphill and out of speed: the board swings back round to the fall line
      if (st.v < 3 && !st.duck && steep > 0.07 && ga > -0.05 && !K.up) st.th += Math.sign(angDiff(Math.atan2(-gE, -gN), st.th) || 1) * 2.6 * h;
      const slip = this._edge(h, vf);

      const float = clamp(1 - st.v / 9, 0, 1);
      const glide = 1 + 0.6 * clamp(1 + ga / 0.26, 0, 1); // mellow pitches still run
      let acc = G_SLOPE * -ga * (ga < 0 ? glide : 1) - KD * (1 + 0.95 * pow) * st.v * st.v * drag - 0.25 - 0.15 * pow - pow * float * 0.35 - slip * Math.abs(st.steer) * rate * (st.v / 20);
      if (st.tuck && ga < -0.05) acc += 1.3; // pumping it
      if (ga < -0.04 && st.v < 9) acc += (9 - st.v) * Math.min(1, -ga * 3);
      // the park is cut to be ridden at one speed: it holds you there
      const inPark = W.runAt(st.x, st.d);
      if (inPark >= 0 && W.m.runs[inPark].park && !K.down && Math.cos(st.ph) < -0.5 && st.v < 16.5) acc += (16.5 - st.v) * 1.8;
      if (run.boost > 0) { run.boost -= h; acc += 6.5; } // a race pays tricks in speed
      if (run.draft > 0) acc += 2.2 * run.draft;
      if (run.rvLine > st.v && !K.down) acc += (run.rvLine - st.v) * 2.2;
      // by the rope, S is a duck: stay low and keep sliding
      st.duck = this._bc() && K.down && W.ropeDist(st.x, st.d) < 24;
      if (st.duck) { if (st.v < 5) acc = Math.max(acc, 8); else if (st.v > 9) acc -= 8; }
      else acc -= this._scrub();
      if (st.butter) acc -= 1.2;
      if (K.up && st.v < 4.6 && !K.spin) acc = Math.max(acc, (Math.max(2.2, 4.6 * (1 - Math.max(0, ga))) - st.v) * 6); // one foot out, or boots in the snow
      st.v = Math.max(0, st.v + acc * h);
      st.skate = K.up && st.v < 5;
      st.sink += (pow * (0.12 + 0.24 * float + 0.2 * st.lay + 0.1 * Math.abs(st.steer)) - st.sink) * Math.min(1, h * 8);

      const nx = st.x + sn * st.v * h, nd = st.d + cs * st.v * h, gh = W.heightAt(nx, nd), vyG = (gh - st.y) / h;
      if (st.jumpBuf > 0) {
        st.jumpBuf = 0;
        st.vy = Math.max(st.vyS, W.lipAt(st.x, st.d), Math.min(vyG, st.vyS + 6), -13) + JUMP_V * st.popK * (1 - 0.06 * pow);
        st.y = Math.max(gh, st.y + st.vy * h);
        this._takeoff(true);
      } else if (st.v > 6 && st.vyS - GRAV * h - vyG > STICK) {
        st.vy = Math.max(st.vyS - GRAV * h, W.lipAt(st.x, st.d));
        st.y = Math.max(gh, st.y + st.vy * h);
        this._takeoff(false);
        this._lipPop(JUMP_V);
      } else {
        st.load += (clamp((vyG - st.vyS) * 0.5, -1, 1) - st.load) * Math.min(1, h * 16); // knees soak up the bumps
        st.y = gh; st.vyS += (vyG - st.vyS) * 0.45;
      }
      st.x = nx; st.d = nd; st.alt = st.y - gh;
      if (st.grounded && this._railTry()) return;
      if (st.grounded && !this.attract) this._powder(h, pow, st.v * h);
    } else {
      st.sink *= 1 - Math.min(1, h * 10);
      this._airStep(h);
    }
    if (st.crash > 0) return;
    this._bounds(x0, d0);
    if (st.crash > 0 || this.state !== (this.attract ? "title" : "run")) return;
    this._collideCain();
    if (this.attract) return;
    const drop = y0 - st.y;
    if (drop > 0) run.vert += drop;
    run.score += Math.hypot(st.x - x0, st.d - d0) * (st.v > 0.93 * V_REF ? 2 : 1);
    if (st.v > run.topV) run.topV = st.v;
    if (st.grounded && run.chain > 0 && !st.butter) { run.comboT -= h; if (run.comboT <= 0) this._endChain(false); }
    this._where(h, Math.hypot(st.x - x0, st.d - d0));
  },

  /* First tracks, and the snow coming over your head when you lean on it. */
  _powder(h, pow, m) {
    const st = this.st, run = this.run, W = this.world;
    const k = Math.floor(st.d / CELL) * Math.ceil(W.w / CELL) + Math.floor(st.x / CELL);
    const untouched = pow > 0.6 && !this.freshG[k];
    if (this.freshG[k] !== undefined && pow > 0.6 && m > 0) {
      if (untouched) { this.freshG[k] = 1; run.score += 6; }
      if (untouched || this._lastK === k) run.freshM += m;
      if (untouched) this._lastK = k;
    }
    run.faceCd -= h;
    if (pow > 0.6 && st.v > 13 && Math.abs(st.steer) > 0.85 && run.faceCd <= 0 && (untouched || this._lastK === k)) {
      run.faceT = (run.faceT || 0) + h;
      if (run.faceT > 0.3) { run.faceT = 0; run.faceCd = 1.7; this.white = Math.min(0.55, 0.3 + st.v / 100); this.sfx.whoosh(); this._award("FACE SHOT", 120, { small: true, link: true }); }
    } else run.faceT = 0;
  },

  /* Which run you are on, and ticking them off. */
  _where(h, m) {
    const st = this.st, W = this.world, run = this.run;
    const k = W.runAt(st.x, st.d);
    const n = k >= 0 ? W.m.runs[k].n : "";
    if (n && n !== "Cat Track") {
      if (n !== run.runN) { run.pend = n === run.pendN ? (run.pend || 0) + m : 0; run.pendN = n; if (run.pend > 16 || !run.runN) { this._tally(); run.runN = n; run.runM = 0; run.pend = 0; this._sign(W.m.runs[k]); this._attempt(W.m.runs[k]); } }
      else { run.runM += m; run.pend = 0; }
      if (run.att && run.att.n === n) run.att.off = 0;
      if (run.att && !run.att.ok && run.runN === n) {
        const len = W.runLen[n], r = W.m.runs[k];
        if (run.runM > Math.min(260, len * 0.55)) {
          run.att.ok = true;
          const first = !run.runsDone[n];
          run.runsDone[n] = 1;
          const c = Object.keys(run.runsDone).length;
          if (r.z) this._award(n.toUpperCase(), Math.round((1200 + 2 * len) * this._mult() / 10) * 10, { quality: run.lap ? "LAP " + (run.lap + 1) + " X" + this._mult() : "", link: true });
          else if (first) this._award(n.toUpperCase(), r.park ? 500 : [300, 500, 900][r.d], { quality: this.mode === "day" ? "RUN " + c + " OF " + DAY_RUNS : "", link: true });
          if (!first || this.mode !== "day") return void (this._bc() && this._tour(h));
          if (c === DAY_RUNS) this._award("SKIED THE WHOLE MAP", 25000, { quality: "ALL 21 RUNS", link: true });
        }
      }
    }
    // off the side of it for a while: that is the run over
    if (run.att && n !== run.att.n && st.grounded) { run.att.off += h; if (run.att.off > (run.att.ok ? 1.6 : 6)) { this._tally(); run.runN = ""; } }
    if (this._bc()) this._tour(h);
    else {
      // bottom of a lift: slide in and grab the bar
      const l = this._liftNear(), low = l && l.n.startsWith("Lower"), door = Math.hypot(st.x - DOOR[0], st.d - DOOR[1]) < 15;
      run.at = l && run.clock < CLOSE ? l : null;
      if (run.at) {
        this._hint(run.at.tow ? "E  TOW UP: PARK LAP" : low ? "E  GET IN LINE      T  THE LODGE" : "E  GET IN LINE", 0.2);
        if (this.acts.lift && st.grounded) return this._load(run.at);
        if (low && this.acts.split && st.grounded) return this._enterLodge();
      } else if (door && run.clock < CLOSE) { this._hint("E  INTO THE LODGE", 0.2); if (this.acts.lift && st.grounded) return this._enterLodge(); }
      else if (!this._nestNear()) {
        // your truck, half way along the lot: out on the bike
        if (Math.hypot(st.x - CAR[0], st.d - CAR[1]) < 15 && !this.attract && !this._comp()) { this._hint("E  DRIVE DOWN TO CUMBERLAND: BIKE", 0.2); if (this.acts.lift && st.grounded) return this.link.to("/washout?mode=day&go=1"); }
        else { this._rvStep(); this._circle(); }
      }
      if (run.clock >= CLOSE && Math.hypot(st.x - LODGE[0], st.d - LODGE[1]) < 42) { this._cainOver("LAST ONE OFF THE HILL", 3000); return this._lastCall(); }
    }
    // bogged down on the flat
    run.stuckT = st.v < 1.2 && st.grounded && !run.at ? run.stuckT + h : 0;
    if (run.stuckT > 1.2 && run.hintT <= 0) this._hint("HOLD W TO PUSH", 0.6);
  },
  _sign(r) { this.ui.zone(r.n.toUpperCase(), r.d); },

  /* --- the rope --------------------------------------------------------------------------- */
  _bounds(x0, d0) {
    const st = this.st, W = this.world, run = this.run, K = this.keys;
    if (st.x < 12 || st.d < 12 || st.x > W.w - 12 || st.d > W.l - 12) { st.x = clamp(st.x, 14, W.w - 14); st.d = clamp(st.d, 14, W.l - 14); st.th += 1.6; st.v *= 0.5; if (!this.attract) this._hint("END OF THE MAP", 1.5); }
    const skin = run.phase === "skin";
    if (st.y - W.heightAt(st.x, st.d) < 1.35 && W.crosses(x0, d0, st.x, st.d)) {
      const out = W.inside(x0, d0);
      if (this._bc() && (K.down || skin || this.attract)) {
        run.ropeCd = 1;
        if (!this.attract) this._ducked(out);
      } else {
        st.x = x0; st.d = d0;
        const why = this._bc() ? "HOLD S TO DUCK THE ROPE" : "ROPED OFF. TAKE THE SPLITBOARD";
        if (st.v > 8 && st.invuln <= 0) this._crash(why, 0); else { this._hint(why, 1.4); st.v = 0; }
        // stand back from it, looking along the hill
        W.ropeDist(st.x, st.d);
        const ax = st.x - W.ropeX, ad = st.d - W.ropeD, q = Math.hypot(ax, ad) || 1;
        st.x += (ax / q) * 1.5; st.d += (ad / q) * 1.5; st.y = W.heightAt(st.x, st.d);
        st.th = st.ph = Math.atan2(ax, ad) + 0.9 * Math.sign(angDiff(st.th, Math.atan2(ax, ad)) || 1);
      }
    } else if (this._bc() && !st.grounded && W.crosses(x0, d0, st.x, st.d)) {
      if (!this.attract) { this._award("ROPE HOP", 600, { small: true }); this._ducked(W.inside(x0, d0)); }
    }
    if (this._bc() && !run.ducked && !skin && W.inside(st.x, st.d) && W.ropeDist(st.x, st.d) < 26 && !this.attract) this._hint(run.beacon ? "HOLD S  DUCK THE ROPE" : "E  BEACON ON      HOLD S  DUCK THE ROPE", 0.2);
    // wandered off the bottom on a lift ticket
    if (this.mode === "day" && !this.attract) {
      // Andy's Way runs out past the lodge to the bottom lot: that one is allowed
      const k = W.runAt(st.x, st.d), low = k >= 0 && !W.m.runs[k].z, end = low && W.m.runs[k].n === "Andy's Way" && Math.hypot(st.x - 358.7, st.d - 1362.9) < 45;
      if (end) this._hint("E  CATCH A RIDE BACK UP", 0.2);
      const hitch = end && this.acts.lift;
      run.outT = W.inside(st.x, st.d) || low || W.inVillage(st.x, st.d) ? 0 : run.outT + 1 / 120;
      if (run.outT > 5 || hitch) {
        this._endChain(false); this._tally(); run.runN = "";
        run.outT = 0; run.clock += hitch ? 5 : 10;
        st.x = BASE[0]; st.d = BASE[1] + 14; st.y = W.heightAt(st.x, st.d); st.v = 0; st.grounded = true; st.th = st.ph = 0.6;
        this.ui.flash(1, 700); if (hitch) { this.ui.zone("LODGE", -1); this.sfx.ui(); } else this.ui.pop("TOWED BACK", "", "PATROL FOUND YOU BELOW THE LODGE. -10 MIN", "bail");
      }
    }
  },
  _ducked(out) {
    const run = this.run;
    this.sfx.whoosh();
    if (out && !run.back) {
      if (!run.ducked) this._award("DUCKED THE ROPE", 500, { quality: run.beacon ? "BEACON SENDING" : "BEACON IS OFF", link: true });
      run.ducked = true; run.entry = this.st.x;
      if (!run.beacon) this._hint("E  BEACON ON. NOW.", 6);
      this.ui.zone(this.mode === "abel" ? "EAST BOWL" : "WEST BOWL", 2);
    } else if (!out && run.ducked) {
      if (run.phase === "skin") { run.back = true; this._award("BACK IN BOUNDS", 1000, { quality: this.mode === "abel" ? "SKINNED HOME" : "SKINNED OUT OF THE WEST BOWL", link: true }); this.ui.ff(false); run.fly = false; this._startSteps(TO_BOARD, "ride"); }
      else if (!run.bowl) run.ducked = false;
      else { run.back = true; }
    }
  },

  /* --- the tour ---------------------------------------------------------------------------- */
  /* Off the lift: which run up here has something left in it. */
  _suggest() {
    const run = this.run, W = this.world, top = this.st.y;
    let b = null, bs = 1e9;
    for (const r of W.inRuns) {
      if (r.n === "Cat Track" || r.park || W.heightAt(r.p[0][0], r.p[0][1]) > top + 6 || Math.hypot(r.p[0][0] - this.st.x, r.p[0][1] - this.st.d) > 700) continue;
      const m = this.store.line(r.n).m, s = m * 1000 + (run.runsDone[r.n] ? 400 : 0) + Math.hypot(r.p[0][0] - this.st.x, r.p[0][1] - this.st.d);
      if (s < bs) { bs = s; b = [r, m]; }
    }
    if (b) this.ui.toast("TRY " + b[0].n.toUpperCase(), ["NO MEDAL YET", "FOR SILVER", "FOR GOLD", "BEAT IT"][b[1]]);
  },
  _tour(h) {
    const st = this.st, W = this.world, run = this.run;
    const out = !W.inside(st.x, st.d);
    if (this.acts.beacon || (this.acts.lift && !run.beacon && run.hintT > 0 && /^E  BEACON/.test(run.hint))) this._beacon();
    if (run.back) {
      if (Math.hypot(st.x - LODGE[0], st.d - LODGE[1]) < 46 || Math.hypot(st.x - BASE[0], st.d - BASE[1]) < 36) {
        const left = Math.max(0, DARK - run.clock);
        this._tally();
        this._cainOver(run.drops ? "HOME WITH " + run.drops + (run.drops > 1 ? " LINES" : " LINE") : "HOME BEFORE DARK", Math.round((run.haul + 2000 + left * 15) / 10) * 10);
      }
      return;
    }
    if (!out || !run.ducked) return;
    if (this.mode === "tour" && !run.topped && st.y > 1664) { run.topped = true; this._award("TOPPED OUT", 2500, { quality: "HIKED THE HIGH POINT", link: true }); }
    // name the aspect you are standing on
    if (st.steep > 0.45 && st.x > 850) {
      run.bowl = true;
      const e = 14, a = Math.atan2(W.heightAt(st.x - e, st.d) - W.heightAt(st.x + e, st.d), W.heightAt(st.x, st.d - e) - W.heightAt(st.x, st.d + e)) * 57.3;
      const nm = this.mode === "abel" || run.att ? "" : a < -95 && a > -170 ? "THE DOORS" : a > -62 && a < -10 ? "THE SLIDERS" : "";
      run.aspT = nm && nm === run.aspN ? (run.aspT || 0) + h : 0; run.aspN = nm;
      if (run.aspT > 1.4 && !run.asp[nm]) { run.asp[nm] = 1; this.ui.zone(nm, 2); }
    }
    // the snowpack keeps count
    if (st.x > 700) { const q = run.path[run.path.length - 1]; if (!q || Math.hypot(q[0] - st.x, q[1] - st.d) > 2) run.path.push([st.x, st.d]); }
    if (!run.slabDone && !run.slab) {
      if (st.steep > 0.55 && st.grounded) run.stress += (st.steep - 0.45) * (run.att && run.att.r.z && run.att.r.w < 12 ? 0.3 : 0.2) * h;
      if (run.stress > run.slabAt * 0.55 && !run.whumpf) { run.whumpf = true; this.sfx.whumpf(); this.cam.shake = 0.5; this._hint("WHUMPF", 1.4); }
      if (run.stress > run.slabAt) this._release();
    }
    // out onto the flats: time to change over
    const S = W.skin[0], first = this.mode === "abel" && !run.drops && !run.lap;
    if (run.slab || !st.grounded || st.steep > (first ? 0.95 : 0.42)) return;
    if (first && Math.hypot(st.x - S[0], st.d - S[1]) < 130) {
      this._hint("E  SPLIT THE BOARD", 0.2);
      if (this.acts.split || this.acts.lift) this._startSteps(TO_SKINS, "skin");
    } else if (this.mode === "abel" ? st.y < 1475 || st.v < 5 : st.y < 1236 && st.x < 1020) {
      run.bowl = true;
      this._hint("E  CHANGEOVER", 0.2);
      if (this.acts.split || this.acts.lift) { if (run.att && run.runM > 60) run.att.ok = true; if (!run.bottomed) { run.bottomed = true; this._award(this.mode === "abel" ? "VALLEY FLOOR" : "BOTTOM OF THE BOWL", 1000, { quality: Math.round(run.vert) + " M OF VERT", link: true }); } this._bottomMenu(); }
    }
  },
  _release() {
    const run = this.run, st = this.st;
    let k = run.path.length - 1, m = 0;
    while (k > 0 && m < 42) { m += Math.hypot(run.path[k][0] - run.path[k - 1][0], run.path[k][1] - run.path[k - 1][1]); k--; }
    run.slab = { s: k, v: Math.max(10, st.v * 0.7), t: 0, gap: m }; run.slabDone = true;
    this.slide.mesh.visible = true;
    this.ui.pop("SLAB RELEASE", "", "POINT IT. RIDE OUT TO THE FLATS", "bail");
    this.sfx.whumpf(); this.sfx.warn(); this.cam.shake = 1;
  },
  _slabStep(h) {
    const run = this.run, st = this.st, a = run.slab, W = this.world, P = run.path;
    a.t += h;
    const i = Math.min(P.length - 1, a.s | 0), j = Math.min(P.length - 1, i + 8);
    const run_ = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]) || 1, sl = (W.heightAt(...P[i]) - W.heightAt(...P[j])) / run_;
    a.v += clamp((sl < 0.2 ? 0 : 8 + 26 * Math.min(sl, 0.75)) - a.v, -8 * h, 9 * h); // it runs out of legs on the flat
    a.s += (a.v * h) / 2.05;
    a.x = P[i][0]; a.d = P[i][1]; a.th = Math.atan2(P[j][0] - P[i][0], P[j][1] - P[i][1]);
    a.gap = (P.length - 1 - a.s) * 2.05;
    if (a.gap < 2.5 && a.v > 4) return this._caught();
    if (a.v < 2.5 || a.gap > 190) { run.slab = null; this.slide.mesh.visible = false; this._award("OUTRAN THE SLAB", 3000, { trick: true, quality: "STILL ON TOP" }); }
  },
  _caught() {
    const run = this.run, st = this.st;
    run.slab = null; this.slide.mesh.visible = false;
    this.ui.flash(1, 1600); this.sfx.buried(); this.cam.shake = 1;
    this._endChain(true);
    if (!run.beacon) return this._cainOver("BURIED WITH THE BEACON OFF", 0);
    const lost = Math.round(run.score * 0.3);
    run.score -= lost; run.clock += 40; run.haul = Math.round(run.haul / 2); if (run.att) run.att.s0 = Math.min(run.att.s0, run.score);
    st.v = 0; st.vy = 0; st.grounded = true; st.crash = 0; st.y = this.world.heightAt(st.x, st.d); st.invuln = 2.5; st.grab = false; st.rot = null; st.butter = null; st.bspin = 0; st.lay = 0; st.spin = 0; st.flip = 0;
    this.sfx.search();
    this.ui.pop("DUG OUT", "-" + fmt(lost), "YOUR BEACON WAS SENDING. -40 MIN, HALF THE HAUL", "bail");
  },

  /* --- changing over: a short run of keys ------------------------------------------------------ */
  _startSteps(names, next) {
    const run = this.run, st = this.st, keys = Object.keys(KEYCAP);
    let last = "";
    run.steps = names.map((n) => { let k; do k = keys[(Math.random() * 4) | 0]; while (k === last); last = k; return { n, k }; });
    run.stepI = 0; run.stepT = 0; run.stepBad = 0; run.phase = "steps"; run.next = next; run.menu = null;
    st.v = 0; st.steer = 0; st.tuck = false; st.butter = null; st.bspin = 0; st.lay = 0;
    this.pressed = {};
    this._endChain(false);
  },
  _steps(h) {
    const run = this.run, st = this.st, P = this.pressed;
    run.stepT += h;
    st.y = this.world.heightAt(st.x, st.d); st.v = 0; st.sink = 0.1;
    const s = run.steps[run.stepI];
    for (const k in KEYCAP) {
      if (!P[k]) continue;
      if (k === s.k) { run.stepI++; this.sfx.click(run.stepI); st.squash = 0.5; }
      else { run.stepBad++; run.stepT += 0.6; this.sfx.lost(); }
      break;
    }
    if (run.stepI < run.steps.length) return;
    const t = run.stepT, clean = !run.stepBad && t < 0.75 * run.steps.length, ok = !run.stepBad && t < 1.3 * run.steps.length;
    // quick hands buy daylight
    if (clean) run.clock = Math.max(OPEN, run.clock - 10);
    this._award(clean ? "LIGHTNING CHANGEOVER" : ok ? "CLEAN CHANGEOVER" : "CHANGEOVER", clean ? 1500 : ok ? 800 : 200, { quality: t.toFixed(1) + "S" + (clean ? "  +10 MIN OF LIGHT" : ""), link: true });
    const next = run.next;
    run.steps = null; run.glide = 0; run.beat = 0; run.skinI = -1; run.hits = 0; run.foot = "";
    if (typeof next === "function") return next();
    run.phase = next;
    this.rider.gear(true, run.phase);
    if (run.phase === "skin") { const q = this.world.skin[0]; st.th = Math.atan2(q[0] - st.x, q[1] - st.d); this.ui.zone(this.world.track === "dream" ? "THE SHELF" : "SKIN OUT", -1); this._hint("TAP  A  D  A  D  IN TIME      E  FAST FORWARD", 5); }
    else { const tr = this.world.track; st.v = 3; st.vyS = 0; st.th = st.ph = tr === "west" ? Math.PI + 0.1 : tr === "hellhome" ? -1.75 : -2.3; st.sink = 0; this.ui.zone(tr === "west" ? "RIDGE" : "KOKANEE", 0); this._route("Ridge"); }
  },

  /* --- hitting things ------------------------------------------------------------------------------ */
  _collideCain() {
    const st = this.st, W = this.world, live = st.invuln <= 0;
    const lists = W.near(st.d, this._near, st.x), sn = Math.sin(st.ph), cs = Math.cos(st.ph);
    if (!this.attract && this._bump(live)) return;
    for (const a of lists) for (const o of a) {
      if (o.flag & 4 || o.off) continue;
      const dx = o.x - st.x, dd = o.d - st.d, q = dx * dx + dd * dd, up = st.y - o.y;
      if (o.t === OB.CABIN) {
        const c = Math.cos(o.a), s = Math.sin(o.a), lx = Math.abs(-dx * c - dd * s), ld = Math.abs(dx * s - dd * c);
        // over somebody's home and not through it
        if (o.rig && !st.grounded && up >= o.h && lx < o.hx && ld < o.hd && !(o.flag & 2)) { o.flag |= 2; if (live && !this.attract) this._award("OVER THE " + o.n, o.n === "SCHOOL BUS" ? 3000 : 1200, { trick: true }); }
        if (lx < o.hx + 0.4 && ld < o.hd + 0.4 && up < o.h) {
          if (st.v > 7 && live) return this._crash(o.rig ? "HIT THE " + o.n : "CABIN", this._pot());
          const m = Math.sqrt(q) || 1; st.x -= (dx / m) * 0.5; st.d -= (dd / m) * 0.5; st.v *= 0.9; if (st.grounded) { st.y = W.heightAt(st.x, st.d); st.vyS = 0; }
        }
        continue;
      }
      if (o.flag & 1 && dx * sn + dd * cs < -2.2) { o.flag |= 4; if (live && st.v > 11 && !this.attract) this._award("NEAR MISS", 100, { small: true }); continue; }
      if (up > o.h) continue;
      const rr = o.r + 0.28;
      if (q < rr * rr) {
        if (st.v > 6 && live) return this._crash(o.pole ? "LIFT TOWER" : o.t === OB.ROCK ? "ROCK" : "TREE", this._pot());
        if (st.v <= 6) { const m = Math.sqrt(q) || 1; st.x -= (dx / m) * 0.35; st.d -= (dd / m) * 0.35; if (st.grounded) { st.y = W.heightAt(st.x, st.d); st.vyS = 0; } }
      } else if (q < (o.r + 1.7) ** 2 && !(o.flag & 1) && st.v > 11) { o.flag |= 1; if (live) { this.sfx.whoosh(); if (o.t === OB.TREE && !o.pole) this._bomb(o); } }
    }
  },
  /* things that move: rigs on their way in or out, and people */
  _bump(live) {
    const st = this.st, W = this.world;
    for (const r of W.movers) {
      const dx = st.x - r.x, dd = st.d - r.d;
      if (dx * dx + dd * dd > 60) continue;
      const c = Math.cos(r.a), s = Math.sin(r.a);
      if (Math.abs(dx * c + dd * s) > r.r.L / 2 + 0.4 || Math.abs(dd * c - dx * s) > r.r.W / 2 + 0.4) continue;
      if (st.y > r.y + r.r.H - 0.25) { if (!st.grounded && !(this.run.overCd > this.run.time)) { this.run.overCd = this.run.time + 3; if (live) this._award("OVER A MOVING " + r.n, 2500, { trick: true }); } continue; }
      if (live && st.v > 5) { this._crash("HIT THE " + r.n, this._pot()); return true; }
      const m = Math.hypot(dx, dd) || 1; st.x += (dx / m) * 0.7; st.d += (dd / m) * 0.7;
    }
    const b = W.crowd.near(st.x, st.d, 0.85), at = W.crowd.at;
    if (b < 0 || st.y > at[b + 2] + 1.7) return false;
    const line = W.lifts.find((l) => !l.tow && W.lineAt(l, st.x, st.d) < 4);
    if (line) line.flinch = 1.2;
    if (live && st.v > 13) { this._crash(line ? "TOOK OUT THE LINEUP" : "TOOK OUT THE PARTY", this._pot()); return true; }
    const dx = st.x - at[b], dd = st.d - at[b + 1], m = Math.hypot(dx, dd) || 1;
    st.x += (dx / m) * 0.12; st.d += (dd / m) * 0.12; st.v = Math.min(st.v, 6);
    if (!(this.run.sorryCd > this.run.time)) { this.run.sorryCd = this.run.time + 4; this._bubble("WATCH IT", at[b], at[b + 2] + 2.6, at[b + 1], 1); this.sfx.hey(); }
    return false;
  },
  _recoverCain() {
    const st = this.st, W = this.world;
    st.crash = 0;
    if (this._bc() && this.run.ducked && !this.run.slabDone) this.run.stress += 0.2;
    // up on your feet at the nearest clear spot, pointed down the hill
    let best = [st.x, st.d];
    for (let k = 0; k < 40; k++) {
      const r = k * 0.45, a = k * 2.4, x = st.x + Math.sin(a) * r, d = st.d + Math.cos(a) * r;
      let ok = W.inside(x, d) === W.inside(st.x, st.d);
      if (ok) for (const l of W.near(d, this._near, x)) for (const o of l) if (!o.off && Math.hypot(o.x - x, o.d - d) < o.r + 2) ok = false;
      if (ok) { best = [x, d]; break; }
    }
    st.x = best[0]; st.d = best[1]; st.y = W.heightAt(st.x, st.d);
    const e = 5, gE = W.heightAt(st.x + e, st.d) - W.heightAt(st.x - e, st.d), gN = W.heightAt(st.x, st.d + e) - W.heightAt(st.x, st.d - e);
    if (Math.hypot(gE, gN) > 0.6) st.th = st.ph = Math.atan2(-gE, -gN);
    // and never back into whatever you just hit
    const open = (a) => { for (const q of [4, 8, 12]) { const x = st.x + Math.sin(a) * q, d = st.d + Math.cos(a) * q; for (const l of W.near(d, this._near, x)) for (const o of l) if (!o.off && Math.hypot(o.x - x, o.d - d) < o.r + 1) return false; } return true; };
    for (const a of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, PI]) if (open(st.th + a)) { st.th = st.ph = st.th + a; break; }
    st.v = 6; st.vy = 0; st.vyS = -2; st.grounded = true; st.spin = 0; st.flip = 0; st.grabs = {}; st.invuln = 1.5;
  },

  /* --- finishing --------------------------------------------------------------------------------------- */
  _cainOver(head, bonus) {
    const run = this.run;
    if (this.state !== "run" || this._comp()) return;
    if (this.link.trip) { run.score += bonus || 0; return this._legOver(); }
    this._endChain(false);
    if (run.att) this._tally();
    if (bonus) run.score += bonus;
    this.state = "over"; this.overT = 0;
    const good = bonus > 0, runs = Object.keys(run.runsDone).length;
    this.result = {
      mode: this.mode, good, head, score: Math.round(run.score), combo: Math.round(run.bestCombo), dist: run.vert, time: run.time, trick: run.bestTrick, topKmh: run.topV * 3.6,
      stats: this.mode === "day"
        ? [["RUNS", runs + " OF " + DAY_RUNS], ["VERTICAL", fmt(run.vert) + " M"], ["FRESH TRACKS", fmt(run.freshM) + " M"], ["BEST TRICK", run.bestTrick ? run.bestTrick.name : "-"]]
        : [["LINES", String(run.drops || 0)], [good ? "HAUL, BANKED" : "HAUL, LOST", fmt(run.haul)], ["VERTICAL", fmt(run.vert) + " M"], ["BEST TRICK", run.bestTrick ? run.bestTrick.name : "-"]],
    };
    this.result.near = run.near; this.result.was = this.store.of(this.mode).best;
    this.rec = this.store.record(this.result);
    this.ui.ff(false); this.ui.clearHud(); this.slide.mesh.visible = false; run.slab = null;
    if (!good) { this.sfx.buried(); this.ui.flash(1, 1100); this.cam.shake = 1; this.rider.show(head.startsWith("BURIED") ? false : true); }
    clearTimeout(this._overTimer);
    this._overTimer = setTimeout(() => { if (this.state !== "over") return; this.ui.over(this.result, this.rec); if (this.rec.isBest || good) this.sfx.best(); }, good ? 250 : 700);
  },

  /* --- autopilot --------------------------------------------------------------------------------------- */
  _pick() { const a = ["Old Glory", "Ridge", "Volunteer", "East Side"]; return a[(Math.random() * a.length) | 0]; },
  _route(name) {
    const R = this.world.m.runs, st = this.st, P = [];
    const at = (n, x, d) => R.filter((r) => r.n === n && Math.hypot(r.p[0][0] - x, r.p[0][1] - d) < 45)[0];
    if (this._bc() && !this.run.back) this.path = this.mode === "abel" ? [[1790, 2142], [1826, 2116], [1850, 2110], [1875, 2110]] : this._westPath();
    else {
      if (Math.hypot(st.x - TOP[0], st.d - TOP[1]) < 120) { const r = R.find((q) => q.n === name); P.push(...r.p); }
      else P.push([st.x, st.d]);
      for (let k = 0; k < 8; k++) {
        const [x, d] = P[P.length - 1];
        if (Math.hypot(x - BASE[0], d - BASE[1]) < 60) break;
        const nx = (this.run.laps % 2 ? null : at("The Face", x, d)) || at("Ridge", x, d) || at("The Face", x, d) || at("Kokanee", x, d);
        if (!nx) break;
        P.push(...nx.p);
      }
      P.push(this._bc() ? LODGE : [612.4, 1335.2]);
      this.path = P;
    }
    this.pathI = 0;
  },
  _westPath() {
    const L = this.world.m.lines.filter((l) => l.z === "west"), l = L[(this._wl = (this._wl ?? 3) + 1) % L.length], R = this.world.m.runs.find((q) => q.n === "Ridge" && q.d === 1).p;
    if (l.n === "Main Draw") return BOWL.slice();
    const g = R.concat(this.world.m.runs.find((q) => q.n === "Ridge" && q.d === 0).p.slice(1)).filter((p) => p[0] > l.p[0][0] + 12);
    return g.concat(l.p, [[l.p[l.p.length - 1][0] - 60, l.p[l.p.length - 1][1]], [640, 2440]]);
  },
  _botCain() {
    const st = this.st, K = this.keys, W = this.world, run = this.run;
    for (const k of ["left", "right", "up", "down", "tuck", "spin", "grab", "flip"]) K[k] = false;
    if (run.lift) return;
    if (this.attract && (run.time > 70 || run.phase !== "ride" || (this.pathI >= this.path.length - 1 && run.time > 8 && st.v < 3))) { this._spawn(0); this.st.invuln = 1e9; return; }
    if (run.phase === "steps") { this._bt = (this._bt || 0) + 1; if (this._bt % 14 === 0) this.pressed[run.steps[run.stepI].k] = true; return; }
    if (run.phase === "ff") return;
    if (run.phase === "line") { if (run.lt > 0.6) this.pressed.jump = true; return; }
    if (run.phase === "lodge") { this.pressed.down = true; return; }
    if (run.phase === "pick") { const o = run.menu, home = (run.lap || 0) >= 2 || run.clock > 800, u = o.find((q) => q.n === "SKIN HOME"); this.pressed[(u ? (home ? u : o[Math.random() * (o.length - 1) | 0]) : o[Math.random() * o.length | 0]).k] = true; return; }
    if (run.phase === "skin") { if (run.beat > 0.27) this.pressed[run.foot === "left" ? "right" : "left"] = true; return; }
    if (run.back && !this._backR) { this._backR = true; this._route("Ridge"); let b = 0, m = 1e9; const r = W.m.runs.find((q) => q.n === "Ridge" && q.d === 0).p; r.forEach((q, i) => { const e = Math.hypot(q[0] - st.x, q[1] - st.d); if (e < m) { m = e; b = i; } }); this.path = r.slice(b + 1).concat([LODGE]); this.pathI = 0; }
    if (!run.back) this._backR = false;
    const P = this.path, look = 9 + st.v * 0.55;
    while (this.pathI < P.length - 1 && (Math.hypot(P[this.pathI][0] - st.x, P[this.pathI][1] - st.d) < look || ((P[this.pathI + 1][0] - P[this.pathI][0]) * (st.x - P[this.pathI][0]) + (P[this.pathI + 1][1] - P[this.pathI][1]) * (st.d - P[this.pathI][1]) > 0))) this.pathI++;
    let [tx, td] = P[this.pathI];
    let th = Math.atan2(tx - st.x, td - st.d);
    const sn = Math.sin(st.th), cs = Math.cos(st.th);
    let push = 0;
    const px = st.x + sn * Math.min(18, st.v * 0.6 + 3), pd = st.d + cs * Math.min(18, st.v * 0.6 + 3);
    for (const a of W.near(pd, this._near2, px)) for (const o of a) {
      const f = (o.x - st.x) * sn + (o.d - st.d) * cs, s = (o.x - st.x) * cs - (o.d - st.d) * sn, need = o.r + 1.9;
      if (f > 0 && f < st.v * 0.95 + 5 && Math.abs(s) < need) push += (s > 0 ? -1 : 1) * (need - Math.abs(s)) * (1.4 - f / (st.v + 6));
    }
    const err = angDiff(th, st.th) + push * 0.7;
    K.left = err < -0.07; K.right = err > 0.07;
    K.down = (st.v > 15 && Math.abs(err) > 0.7) || (this._bc() && !run.ducked && W.ropeDist(st.x, st.d) < 14);
    if (st.v < 2.5) { K.up = true; K.down = K.down && this._bc() && !run.ducked; }
    if (!st.grounded) this._botAir(); else K.spin = K.grab = false;
    if (this.attract) return;
    if (this._bc()) { if (!run.beacon && run.time > 1) this.acts.beacon = true; if (run.ducked && !run.back && (this.mode === "tour" ? st.x < 900 : this.pathI >= P.length - 1 || st.v < 2)) this.acts.split = true; }
    else if (run.at && !(run.at.tow && (run.tows = (run.tows || 0) + 1) > 3)) this.acts.lift = true;
  },

  /* --- picture ------------------------------------------------------------------------------------------- */
  _cameraCain(dt) {
    const st = this.st, W = this.world, c = this.cam, cam = this.camera, run = this.run;
    if (run.phase === "lodge") return this._lodgeCam(dt);
    const sf = Math.min(1.35, st.v / V_REF), lift = !!run.lift || run.phase === "ff", walk = run.phase !== "ride";
    let yawT = st.ph;
    if (this.attract) yawT += Math.sin(this.t * 0.17) * 1.1;
    if (run.lift) yawT += Math.PI * 0.86; // look back down the lift line at where you have been
    if (this.state === "over") yawT = c.yaw + 0.5;
    if (run.phase === "steps" || run.phase === "pick") yawT = st.ph + 2.3;
    if (run.phase === "line") yawT = st.ph + 0.75; // over your shoulder, up the line
    c.yaw += angDiff(yawT, c.yaw) * Math.min(1, dt * (this.state === "over" ? 0.5 : lift ? 1.6 : walk ? 2.2 : 3.4));
    const big = !st.grounded && st.alt > 1.4 && st.air > 0.22 && st.crash <= 0;
    c.airB += ((big ? 1 : 0) - c.airB) * Math.min(1, dt * (big ? 4.5 : 7));
    c.y += (st.y - c.y) * Math.min(1, dt * (lift ? 30 : st.grounded ? 12 : 5));
    c.sty += ((1 - this.slow) / 0.45 - c.sty) * Math.min(1, dt * 5);
    const far = this.attract ? 2.5 : this.state === "over" ? 5 : lift ? (run.lift && run.lift.mate ? 2.2 : 5) : walk ? 0.8 : 0;
    const dist = (6.6 + far + 1.9 * sf - 2.0 * c.airB - 1.0 * st.lay - 2.0 * c.sty) * (1 - 0.35 * c.lift);
    const hgt = 2.9 + far * 0.4 + 0.5 * sf - 1.3 * c.airB - 0.7 * st.lay - 1.4 * c.sty + Math.sin(this.t * 2.3) * 0.05;
    const orbit = c.yaw + c.side * (c.airB * 0.75 + c.sty * 0.75);
    const swing = this._clearSwing(orbit, dist, W.near(st.d - Math.cos(orbit) * dist * 0.5, this._nearCam, st.x - Math.sin(orbit) * dist * 0.5));
    c.push += (swing - c.push) * Math.min(1, dt * 7);
    c.lift += ((this._boxed ? 1 : 0) - c.lift) * Math.min(1, dt * (this._boxed ? 6 : 2.5));
    const oc = orbit + c.push, cx = st.x - Math.sin(oc) * dist, cd = st.d - Math.cos(oc) * dist;
    // on a steep pitch the lens is standing uphill of you: follow the slope, not the horizon
    const gc = W.heightAt(cx, cd), rise = gc - W.heightAt(st.x, st.d);
    const cy = Math.max(c.y + hgt + Math.max(0, rise) * 0.85 + c.lift * 6, gc + 1.7);
    const ys = Math.sin(c.yaw), yc = Math.cos(c.yaw), L = 20;
    const slT = clamp((W.heightAt(st.x + ys * L, st.d + yc * L) - W.heightAt(st.x, st.d)) / L, -0.85, 0.6);
    c.sl += (slT - c.sl) * Math.min(1, dt * 3);
    const ahead = 9 * (1 - 0.85 * c.airB) * (1 - 0.8 * c.lift) * (lift ? 1.6 : 1);
    const ty = c.y + 1.2 + c.sl * ahead * 0.8 + (st.y - c.y) * c.airB;
    const danger = this._danger();
    c.shake = Math.max(0, c.shake - dt * 2.6);
    const sh = c.shake * 0.5 + danger * danger * 0.22, shx = (Math.random() - 0.5) * sh, shy = (Math.random() - 0.5) * sh;
    cam.position.set(cx + shx, cy + shy, -cd);
    cam.lookAt(st.x + ys * ahead, ty, -(st.d + yc * ahead));
    if (run.buzz > 0.1) cam.rotateZ(Math.sin(this.t * 1.1) * 0.022 * Math.min(4, run.buzz));
    cam.rotateZ(-st.steer * (0.05 + 0.06 * st.lay) * (st.grounded ? 1 : 0.3) * (walk ? 0.3 : 1) + Math.sin(this.t * 1.7) * 0.011 + Math.sin(this.t * 2.9 + 1) * 0.007 + (Math.random() - 0.5) * sh * 0.05);
    const fovT = 66 + 15 * Math.min(1.2, sf) + (st.tuck ? 6 : 0) - 4 * st.stand + 15 * c.airB + (lift ? 14 : 0) - 14 * c.sty;
    c.fov += (fovT - c.fov) * Math.min(1, dt * 5);
    if (Math.abs(cam.fov - c.fov) > 0.05) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    const fishT = 0.11 + 0.05 * sf + 0.3 * c.airB + 0.16 * c.sty + 0.1 * st.lay + (st.crash > 0 ? 0.25 : 0);
    c.fish += (fishT - c.fish) * Math.min(1, dt * 6);
  },
  /* how lively it is down there, said and heard */
  _scene() {
    const st = this.st, W = this.world, run = this.run, far = Math.hypot(st.x - 600, st.d - 1320), lv = W.level > 0.78 ? 2 : W.level < 0.42 ? 0 : 1, rw = W.wild > 0.72 ? 1 : 0;
    if (far < 230 && lv !== this._lv && run.phase !== "lodge") { if (this._lv >= 0 || lv !== 1) this.ui.toast(["THE LOT'S GONE QUIET", "THE LOT'S FILLING UP", "THE LOT IS GOING OFF"][lv], ""); this._lv = lv; }
    if (run.rvIn && rw !== this._rw) { this.ui.toast(rw ? "PARTY'S ON" : "HAIR OF THE DOG", ""); this._rw = rw; }
    let m = W.nest.visible ? 0.25 : run.phase === "lodge" ? 0.6 + 0.4 * W.level : 0;
    if (!m) for (const g of W.groups) { const q = Math.hypot(g.x - st.x, g.d - st.d); if (q < 75) m = Math.max(m, (1 - q / 75) * Math.min(1, g.k) * (0.5 + 0.1 * Math.min(5, g.P.length / 4))); }
    this.sfx.murmur(m);
  },
  /* Everything per frame that is particular to this mountain. */
  _frameCain(dt, sdt) {
    const st = this.st, W = this.world, run = this.run;
    W.clock = run.clock; W.crowd.eye = this.camera;
    W.update(st.x, st.d, run.lift || run.phase === "ff" || run.fly ? 6 : 2, this.t);
    const sn = Math.sin(st.ph), cs = Math.cos(st.ph), pow = W.powAt(st.x, st.d);
    // storm snow boils off the board all the time, and over your head when you lean
    if (st.grounded && st.crash <= 0 && st.v > 7 && !run.lift && !st.rail && run.phase === "ride") {
      const c = Math.abs(st.steer), side = -Math.sign(st.steer || 1), n = pow * (0.7 + st.v * 0.07 + c * 10 + st.lay * 12) * Math.min(3, dt * 60) * this.slow;
      this.pow.emit(st.x - sn * 0.95, st.y + 0.05, -st.d + cs * 0.95, cs * side * (1.5 + c * 4) + sn * st.v * 0.4, 1.6 + c * 2.6 + st.lay * 2.4, sn * side * (1.5 + c * 4) - cs * st.v * 0.4, (n + Math.random()) | 0, 2.6 + c * 2, 0.75 + 0.35 * c);
    }
    this.pow.update(sdt);
    const deep = pow > 0.6;
    this.trail.add(st.x, W.heightAt(st.x, st.d), -st.d, sn, -cs, st.grounded && st.crash <= 0 && !run.lift && !st.rail && run.phase === "ride", (deep ? 0.24 : 0.1) + Math.abs(st.steer) * 0.16 + st.lay * 0.16);
    this._cameraCain(dt);
    // the storm breathes: it opens up for a minute, then shuts you in
    const gust = 0.5 + 0.5 * Math.sin(this.t * 0.11 + 1) * Math.sin(this.t * 0.043 + 0.6);
    const danger = this._danger(), fog = this.scene.fog;
    this.storm.update(dt, this.camera, 7 + 6 * gust);
    this.white = Math.max(0, (this.white || 0) - dt * 1.5);
    fog.color.copy(this.fogBase).lerp(this.fogWhite, 0.42 + danger * 0.45);
    // and out of bounds the afternoon goes blue on you
    const dusk = this.attract ? 0 : this._bc() ? clamp((run.clock - 850) / (DARK - 850), 0, 1) : clamp((run.clock - 885) / 95, 0, 1);
    if (dusk) fog.color.lerp(this.dusk || (this.dusk = this.fogBase.clone().setHex(0x2c4256)), dusk * 0.72);
    W.dim = dusk;
    this.backdrop.sky.material.color.setRGB(1.4 - 0.98 * dusk, 1.4 - 0.88 * dusk, 1.4 - 0.72 * dusk);
    const inn = run.phase === "lodge";
    this.lights[0].intensity = 2.75 - 1.45 * dusk; this.lights[1].intensity = 1.9 - 1.5 * dusk;
    if (inn && W.nest.visible) { const q = run.lg ? run.lg.x : 0.3; this.lights[0].intensity = 1.7 + 0.12 * Math.sin(this.t * 9); this.lights[1].intensity = 0.75; this.lights[0].color.setRGB(1, 0.72 - 0.22 * q, 0.46 - 0.26 * q); }
    else if (inn) { const b = this.t * 6.6; this.lights[0].intensity = 1.9 + 0.45 * Math.max(0, Math.sin(b)); this.lights[1].intensity = 0.8; this.lights[0].color.setHSL((this.t * 0.07) % 1, 0.5, 0.72); } else this.lights[0].color.setHex(0xe3eaee);
    if (!this.attract) this._scene();
    fog.near = 34 - 16 * danger; fog.far = (340 + 230 * gust) * (1 - 0.45 * danger);
    this.renderer.setClearColor(fog.color, 1);
    this.backdrop.follow(this.camera, this.camera.position.y - 120);
    if (run.slab && run.slab.x) this.slide.at(this.t, W, run.slab.x, run.slab.d, run.slab.th);
    const u = this.tape.u, ff = run.lift || run.phase === "ff" || run.fly ? 1 : 0;
    u.uFish.value = this.cam.fish; this._rush(dt, run.phase === "ride" && !run.lift ? st.v / V_REF : 0);
    u.uChroma.value = 0.7 + 1.6 * this.cam.airB + this.cam.shake * 2.5 + danger * 0.8 + (1 - this.slow) * 2.2 + ff * 1.8;
    u.uNoise.value = 1 + danger * 1.6 + this.cam.shake * 2 + ff * 2.2;
    const whiteT = (this.state === "over" ? 0.45 : danger * danger * 0.3) + this.white;
    u.uWhite.value += (whiteT - u.uWhite.value) * Math.min(1, dt * (this.white > 0 ? 14 : 3));
    const active = this.state === "run";
    this.sfx.drive(run.lift ? 0.5 : clamp(st.v / (V_REF * 1.3), 0, 1) + 0.12 * gust, st.crash > 0 ? 0 : Math.abs(st.steer) * (1 - 0.6 * pow), st.grounded, danger, active);
    if (this.state !== "run") return;
    const goal = this._goal();
    let g = null;
    if (goal) { const dx = goal.x - st.x, dd = goal.d - st.d; g = { t: goal.t, m: goal.m || Math.hypot(dx, dd), a: angDiff(Math.atan2(dx, dd), this.cam.yaw) }; }
    this.ui.cain({
      mode: this.mode, score: run.score, vert: run.vert, kmh: run.lift || run.phase !== "ride" ? 0 : Math.abs(st.v) * 3.6, speedFrac: st.v / (V_REF * 1.27), chain: run.chain, comboT: st.grounded ? run.comboT / COMBO_T : 1,
      clock: run.clock, time: run.time, runs: Object.keys(run.runsDone).length, goal: g, hint: run.steps || run.menu ? "" : run.hintT > 0 ? run.hint : "",
      beacon: this._bc() ? run.beacon : null, haul: run.haul, lap: run.lap, menu: run.menu,
      att: run.att && run.phase === "ride" && !(this._comp() && this._comp().type === 1) ? { n: run.att.n, p: run.score - run.att.s0, at: run.att.at, b: run.att.best } : null, slab: run.slab ? run.slab.gap : -1, blink: this.t,
      step: run.steps ? { n: run.steps[run.stepI].n, k: KEYCAP[run.steps[run.stepI].k], i: run.stepI, of: run.steps.length } : null,
      game: run.lg && run.lg.m !== "menu" ? run.lg : null,
      stride: run.phase === "skin" ? Math.min(1, run.beat / 0.67) : -1, glide: run.glide, foot: run.foot,
    });
    this.ui.map(st.x, st.d, st.ph, W, this.mode);
    if (!st.grounded && st.crash <= 0 && st.air > 0.2) { const w = this._airWorth(st, false); this.ui.pot(w.names.join(" + "), w.names.length ? w.pts + w.airPts : 0); } else this.ui.pot("", 0);
  },
};
