/* WHITEOUT — the T-bars. People queue two by two, a pair on every bar; you get in line like
   anyone else, or yell "single!" and ride up with whoever is short a partner. LiftWorld is
   the line and the bars, LiftMode is you in it. */
import * as THREE from "../vendor/three.module.min.js";
import { hash2 } from "./world.js";

const PI = Math.PI, GAP = 20, Q0 = 13; // bars every 20 m; you load 13 m up from the wheel, clear of the building
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LANE = 4.8, STEP = 2.05; // the line starts 4.8 m off the lift line and runs away from it
/* one in four or so has something lit */
export const smokes = (id) => id > 0 && hash2(id, 5, 3) < 0.26;
const YES = ["UP HERE!", "YEP! HOP ON", "OVER HERE!", "RIDE WITH ME", "LET'S GO!"];

export const LiftWorld = {
  /* a point q metres up the lift, o metres to its right */
  _liftAt(L, q, o) { return [L.x0 + L.sn * q + L.cs * o, L.d0 + L.cs * q - L.sn * o]; },
  _startLines() {
    this.seq = 0;
    for (const L of this.lifts) {
      if (L.tow) continue;
      L.v = L.rate = L.n.startsWith("Upper") ? 2.7 : 2.4; // the real ride times: four and six minutes
      L.ph = 1e4 + Math.random() * GAP; L.on = new Map(); L.line = []; L.flinch = 0; L.me = -1; L.mine = false; L.i = undefined;
      for (let i = Math.floor((L.ph - Q0) / GAP); L.ph - i * GAP < L.len; i--) if (hash2(i & 1023, 3, 5) < 0.8) L.on.set(i, this._pair());
      for (let i = this._lineLen(L); i > 0; i--) this._join(L, this._pair());
    }
  },
  /* one in three turned up on their own, so there is always a spare seat near the front */
  _pair() { const k = ++this.seq; return { a: k * 2 + 1000, b: k % 3 === 1 ? 0 : k * 2 + 1001, s: 0, wave: 0 }; },
  _join(L, p) { p.s = L.line.length ? Math.max(L.line.length, L.line[L.line.length - 1].s + 1) : 0; L.line.push(p); return p; },
  /* the hill empties into the lot and back again: long lines when the lot is quiet */
  _lineLen(L) { return Math.round(clamp((L.n.startsWith("Upper") ? 7.5 : 10) * (1.15 - 0.75 * (this.level ?? 0.4)), 3, 10)); },
  _spot(L, s, o) { return this._liftAt(L, Q0 + o, LANE + STEP * s); },
  /* how far (x, d) is from the line of people, and where along it */
  lineAt(L, x, d) {
    const X = x - L.x0, D = d - L.d0, q = X * L.sn + D * L.cs, o = X * L.cs - D * L.sn, n = Math.max(1, L.line.length), e = clamp(o, LANE, LANE + STEP * n);
    return Math.hypot(q - Q0, o - e);
  },

  _run(L, dt) { L.v += (L.rate - L.v) * Math.min(1, dt * 5); L.ph += L.v * dt; },
  _queues(dt, t, x, d) {
    const M = this._bm || (this._bm = new THREE.Matrix4()), Q = this._bq || (this._bq = new THREE.Quaternion()), P = this._bp || (this._bp = new THREE.Vector3()), Z = this._bz || (this._bz = new THREE.Vector3()), Y = this._by || (this._by = new THREE.Vector3(0, 1, 0)), C = this.crowd;
    if (!this.seq) this._startLines();
    let n = 0;
    for (const L of this.lifts) {
      if (L.tow) continue;
      const up = Math.atan2(L.sn, L.cs), was = L.i ?? Math.floor((L.ph - Q0) / GAP);
      if (!L.mine) this._run(L, dt);
      const now = Math.floor((L.ph - Q0) / GAP);
      for (let i = was + 1; i <= now; i++) {
        // a bar comes round: whoever is at the front takes it
        const p = L.line[0];
        if (p && p.s < 0.7 && !(p.hold > 0)) { L.line.shift(); L.on.set(i, p); if (p.me || p.b === "me") { L.me = i; L.mate = p.b === "me" ? p.a : 0; } }
        if (L.line.length < this._lineLen(L)) this._join(L, this._pair());
      }
      L.i = now;
      // and people keep skiing down into it
      if ((L.next = (L.next ?? 3) - dt) <= 0) { L.next = 2.5 + 3 * Math.random(); if (L.line.length < this._lineLen(L)) this._join(L, this._pair()); }
      for (const i of L.on.keys()) if (L.ph - i * GAP > L.len) L.on.delete(i);
      L.flinch = Math.max(0, L.flinch - dt);
      L.line.forEach((p, i) => { p.s += clamp(i - p.s, -dt * (2.2 + L.v * 0.12), dt * 2); p.wave = Math.max(0, p.wave - dt); if (p.hold > 0) p.hold -= dt; });
      // everyone in line
      if (Math.hypot(L.x0 - x, L.d0 - d) < 230) {
        const face = up - PI / 2;
        for (const p of L.line) {
          if (p.me) continue;
          const mv = p.s % 1 > 0.05 && p.s % 1 < 0.95, act = L.flinch > 0 ? "flinch" : p.wave > 0 ? "wave" : mv ? "walk" : "", idle = (id) => act || (smokes(id) ? "smoke" : hash2(id, 2, 3) < 0.2 ? "drink" : "stand"), o = { gear: "any" };
          let [px, pd] = this._spot(L, p.s, p.b ? 0.52 : 0); C.add(px, this.heightAt(px, pd), pd, face + 0.25 * (hash2(p.a, 1, 3) - 0.5), p.a, t, idle(p.a), o);
          if (p.b && p.b !== "me") { [px, pd] = this._spot(L, p.s, -0.52); C.add(px, this.heightAt(px, pd), pd, face + 0.25 * (hash2(p.b, 1, 3) - 0.5), p.b, t, idle(p.b), o); }
        }
      }
      // the bars: loaded ones pulled down behind two people, empty ones riding high
      Q.setFromAxisAngle(Y, -up);
      const wire = (q) => { const f = clamp((q / L.len) * (L.pts.length - 1), 0, L.pts.length - 1.001), i = f | 0, a = L.pts[i], b = L.pts[i + 1]; return a[1] + (b[1] - a[1]) * (f - i) - 0.1; };
      for (let i = Math.floor(L.ph / GAP); ; i--) {
        const q = L.ph - i * GAP;
        if (q > L.len || n >= 218) break;
        const [bx, bd] = this._liftAt(L, q, 2), y = wire(q), p = L.on.get(i), gy = this.heightAt(bx, bd);
        this.bars.setMatrixAt(n++, M.compose(P.set(bx, y, -bd), Q, Z.set(1, p ? clamp((y - gy - 0.95) / 5.2, 0.6, 2.4) : 1, 1)));
        if (p && Math.hypot(bx - x, bd - d) < 190) {
          const lat = q < Q0 + 5 ? 2 + (LANE - 2) * (1 - (q - Q0) / 5) : 2, put = (id, o) => { const [px, pd] = this._liftAt(L, q + 0.35, lat + o); C.add(px, this.heightAt(px, pd), pd, up, id, t, smokes(id) ? "ridesmoke" : "ride", { gear: "any" }); };
          if (!p.me) put(p.a, p.b ? -0.42 : 0);
          if (p.b && p.b !== "me") put(p.b, 0.42);
        }
        const r = L.len - q, [cx, cd] = this._liftAt(L, r, -2);
        if (n < 219) this.bars.setMatrixAt(n++, M.compose(P.set(cx, wire(r), -cd), Q, Z.set(1, 1, 1)));
      }
    }
    this.bars.count = n;
    this.bars.instanceMatrix.needsUpdate = true;
  },
};

export const LiftMode = {
  /* Close enough to a line to join it. */
  _liftNear() {
    const st = this.st, W = this.world, run = this.run;
    let l = null, b = 13;
    for (const q of W.lifts) { if (q.tow) { if (Math.hypot(q.x0 - st.x, q.d0 - st.d) < 21) return q; continue; } const e = Math.min(W.lineAt(q, st.x, st.d), Math.hypot(q.x0 - st.x, q.d0 - st.d) - 4); if (e < b) { b = e; l = q; } }
    // the oldest joke on the hill: come in hot, throw it sideways, and they all wear it
    if (l && !this.attract && st.grounded && st.v > 9 && W.lineAt(l, st.x, st.d) < 7.5 && !(run.sprayCd > run.time) && (st.stand > 0.5 || Math.abs(st.steer) > 0.8)) {
      run.sprayCd = run.time + 6; l.flinch = 1.1;
      const [x, d] = W._spot(l, 2, 0), a = Math.atan2(x - st.x, d - st.d);
      this.spray.emit(st.x, st.y + 0.2, -st.d, Math.sin(a) * 9, 4.6, -Math.cos(a) * 9, 46, 6, 0.95);
      this.sfx.whoosh(); this.sfx.crowd(0.7); this._bubble("HEY!!", x, W.heightAt(x, d) + 2.5, d);
      this._award("SPRAYED THE LINEUP", 400, { link: true });
    }
    return l;
  },
  _getInLine(l) {
    const st = this.st, run = this.run, W = this.world;
    this._endChain(false); this._tally();
    run.phase = "line"; run.q = l; run.at = null; run.yell = 0; run.runN = "";
    run.spot = W._join(l, { a: 0, b: 0, me: true, s: 0, wave: 0 });
    run.slide = 0; run.lx = st.x; run.ld = st.d; run.lt = 0;
    st.v = 0; st.steer = 0; st.butter = null; st.bspin = 0; st.bsettle = false; st.sink = 0; st.pre = 0; st.tuck = false; st.lay = 0;
    l.rate = 15; l.me = -1; // the tape runs on a bit while you wait
    this.trail.add(st.x, st.y, -st.d, l.sn, -l.cs, false, 0.1);
    this.ui.zone(l.n.toUpperCase() + " LINE", -1); this.sfx.grab();
  },
  _leaveLine() {
    const run = this.run, l = run.q;
    l.line = l.line.filter((p) => p !== run.spot); l.line.forEach((p) => { if (p.b === "me") p.b = 0; });
    l.rate = l.n.startsWith("Upper") ? 2.7 : 2.4;
    run.phase = "ride"; run.q = null; this.st.v = 2; this.st.th = this.st.ph = Math.atan2(l.sn, l.cs) + PI;
  },
  _lineStep(h) {
    const st = this.st, run = this.run, W = this.world, l = run.q, P = this.pressed;
    run.lt += h; run.slide += h;
    if (l.me >= 0) return this._load(l);
    if (P.down) { this.sfx.ui(); return this._leaveLine(); }
    const ahead = l.line.indexOf(run.spot);
    if ((P.jump || this.acts.lift) && !run.yell && run.lt > 0.15) {
      // SINGLE!
      run.yell = run.time; this.sfx.yell();
      this._bubble("SINGLE!", st.x, st.y + 2.9, st.d, 1.1);
      run.mate = l.line.find((p, i) => !p.b && !p.me && i < ahead) || null;
      if (run.mate) { run.mate.hold = 1.15; run.skip = ahead - l.line.indexOf(run.mate); }
    }
    if (run.yell && !run.spot.gone && run.time - run.yell > 0.4) {
      const m = run.mate;
      run.spot.gone = true;
      if (m && l.line.includes(m)) {
        l.line = l.line.filter((p) => p !== run.spot);
        m.b = "me"; m.wave = 1.6; run.lx = st.x; run.ld = st.d; run.slide = 0;
        const [x, d] = W._spot(l, m.s, 0.5);
        this._bubble(YES[(Math.random() * YES.length) | 0], x, W.heightAt(x, d) + 2.7, d, 1.3); this.sfx.hey();
        run.singles = (run.singles || 0) + 1;
        this._award("SKIPPED THE LINE", 60 + 40 * run.skip, { small: true, link: true });
      } else this._bubble("YOU'RE NEXT", st.x + 1, st.y + 2.7, st.d, 1);
    }
    const m = run.spot.gone && run.mate && run.mate.b === "me" ? run.mate : null, up = Math.atan2(l.sn, l.cs);
    const [tx, td] = m ? W._spot(l, m.s, -0.52) : W._spot(l, run.spot.s, 0), k = clamp(run.slide / 0.7, 0, 1), e = k * k * (3 - 2 * k), side = m ? 2.2 * Math.sin(PI * e) : 0;
    // round the outside of everybody, not through them
    const ox = st.x, od = st.d;
    st.x = run.lx + (tx - run.lx) * e - l.sn * side; st.d = run.ld + (td - run.ld) * e - l.cs * side;
    if (k >= 1) { run.lx = tx; run.ld = td; }
    st.y = W.heightAt(st.x, st.d); st.grounded = true; st.steer = 0; st.slope = 0;
    st.v = Math.min(6, Math.hypot(st.x - ox, st.d - od) / h) * 0.3;
    st.th = st.ph = up - PI / 2;
    this._hint(run.yell ? (m ? "" : "NEXT BAR") : "SPACE  YELL \"SINGLE!\"      S  LEAVE", 0.2);
  },
  _load(l) {
    const st = this.st, run = this.run;
    if (!l.tow && run.phase !== "line") return this._getInLine(l);
    if (run.phase === "line") run.phase = "ride";
    run.at = null;
    this._endChain(false); this._tally();
    run.lift = l; run.liftS = 0; run.liftN = (run.liftN || 0) + 1; run.laps += l.n.startsWith("Lower") ? 1 : 0;
    st.v = 0; st.steer = 0; st.butter = null; st.bspin = 0; st.sink = 0; st.th = st.ph = Math.atan2(l.sn, l.cs);
    this.trail.add(st.x, st.y, -st.d, l.sn, -l.cs, false, 0.1);
    this.ui.zone(l.n.toUpperCase(), -1); this.sfx.grab(); this.ui.ff(true);
    if (!l.tow) { l.rate = (l.len - Q0) / (l.n.startsWith("Upper") ? 4.4 : 6.2); if (!this.attract) this._mateDare(l); }
  },
  /* Real ride times on the clock, with the tape on fast forward: one minute a second. */
  _ride(h) {
    const st = this.st, run = this.run, l = run.lift, W = this.world;
    let k;
    if (l.tow) {
      run.liftS += h / 2.4; k = clamp(run.liftS, 0, 1);
      st.x = l.x0 + (l.x1 - l.x0) * k + l.cs * 2; st.d = l.d0 + (l.d1 - l.d0) * k - l.sn * 2;
    } else {
      l.mine = true; W._run(l, h); // you are on it, so your clock turns it
      const q = l.ph - l.me * GAP, lat = q < Q0 + 5 ? 2 + (LANE - 2) * (1 - (q - Q0) / 5) : 2;
      k = q / (l.len - 1); [st.x, st.d] = W._liftAt(l, Math.min(q, l.len) + 0.35, lat + (l.mate ? 0.42 : 0));
      run.liftS += h; if (run.liftS > 14) k = 1;
    }
    if (l.mate && smokes(l.mate) && k < 0.94 && run.liftS > 0.9 && !this.attract) {
      if (run.pulled !== run.liftN) {
        this._hint("Z  TAKE A PULL", 0.2);
        if (this.pressed.grab) { run.pulled = run.liftN; this._mellow(50); this._bubble(["EASY NOW", "PASS IT BACK", "GOOD, EH"][(Math.random() * 3) | 0], 0, 0, 0, 1.6, true); this._award("PUFF PUFF PASS", 420, { small: true, link: true }); }
      }
    }
    st.y = W.heightAt(st.x, st.d); st.v = 0.1; st.grounded = true; st.steer = 0; st.slope = 0.3; st.bar = 1;
    if (k < 1) return;
    run.lift = null; run.runN = ""; run.outT = 0; st.bar = 0;
    const up = l.n.startsWith("Upper"), p = W.m.park.p;
    if (l.tow) { st.x = p[0][0]; st.d = p[0][1] + 5; st.th = st.ph = Math.atan2(p[1][0] - p[0][0], p[1][1] - p[0][1]); }
    else { l.on.delete(l.me); l.me = -1; l.mine = false; l.rate = l.v = up ? 2.7 : 2.4; st.x = up ? 1744 : 1068; st.d = up ? 2158 : 2072; st.th = st.ph = up ? -1.75 : 2.6; }
    st.v = 4; st.vyS = 0; st.y = W.heightAt(st.x, st.d);
    st.invuln = 1;
    W.reset();
    this.ui.ff(false); this.sfx.ui();
    if (l.tow) { st.v = 9; this.path = [p[1]]; this.pathI = 0; } else { this._route(this._pick()); if (!this.attract) this._suggest(); }
  },
};
