/* WHITEOUT — what keeps you coming back: somebody always dares you to do something, and
   landing things in a row puts you on a heater. Works on every mountain. */
export const COMBO_T = 4.2;
const deg = (l) => (/BUTTER/.test(l) ? 0 : Math.max(0, ...(l.match(/\d{3,4}/g) || []).map(Number)));
const GRAB = /INDY|METHOD|STALEFISH|NOSE GRAB|TAIL GRAB|MELON|WEDDLE|JAPAN|ROAST/, FLIP = /WILDCAT|TAMEDOG|RODEO|MISTY/;
/* [what, how, test(label, game)], easy to hard */
const DARES = [
  [["ANY GRAB", "SPACE, THEN HOLD Z", (l) => GRAB.test(l)], ["A 180 OR MORE", "SPACE, THEN TAP X", (l) => deg(l) >= 180], ["A PRESS OR A BUTTER", "HOLD X ON THE SNOW", (l) => /PRESS|BUTTER/.test(l)], ["A LAID OUT CARVE", "FAST, HOLD A OR D", (l) => /LAID OUT/.test(l)]],
  [["A 360", "SPACE, HOLD X", (l) => deg(l) >= 360], ["A FLIP", "SPACE, HOLD C", (l) => FLIP.test(l)], ["A METHOD", "IN THE AIR, Z + A", (l) => /METHOD/.test(l)], ["A TAIL GRAB", "IN THE AIR, Z + S", (l) => /TAIL GRAB/.test(l)], ["1.2 SECONDS OF AIR", "HOLD SPACE, LET GO ON A LIP", (l, g) => g.lastAir >= 1.2 && !/PRESS|BUTTER|CARVE|SLASH/.test(l)]],
  [["A 540", "BIG AIR, HOLD X", (l) => deg(l) >= 540], ["A SPIN WITH A GRAB", "X AND Z TOGETHER", (l) => deg(l) >= 180 && GRAB.test(l)], ["A CORK", "SPINNING, TAP SHIFT", (l) => /CORK/.test(l)], ["A RODEO OR A MISTY", "X AND C TOGETHER", (l) => /RODEO|MISTY/.test(l)], ["A COMBO OF 5", "KEEP LANDING THINGS", (l, g) => g.run.chain >= 5]],
  [["A 720", "HUGE AIR, HOLD X", (l) => deg(l) >= 720], ["A FLIP WITH A GRAB", "C AND Z TOGETHER", (l) => FLIP.test(l) && GRAB.test(l)], ["A DOUBLE ANYTHING", "ROUND TWICE", (l) => /DOUBLE|TRIPLE/.test(l)], ["A BONED GRAB", "HOLD Z LONGER", (l) => /BONED/.test(l)], ["A COMBO OF 9", "KEEP LANDING THINGS", (l, g) => g.run.chain >= 9]],
];

export const DareMode = {
  _newDare(from, x2) {
    const run = this.run, n = run.dareN || 0, lv = Math.min(3, Math.floor(n / 2) + (x2 && n > 0 ? 1 : 0)), set = DARES[lv].filter((q) => q[0] !== run.lastDare), D = this.store.data, first = n === 0 && (D.taught || 0) < DARES[0].length ? DARES[0][D.taught || 0] : null, q = first || set[(Math.random() * set.length) | 0]; // new here: one move at a time, in order
    run.lastDare = q[0];
    run.dare = { t: q[0], how: q[1], ok: q[2], pts: Math.min(12000, (800 + 700 * lv) * (1 + 0.5 * n) * (x2 ? 2 : 1)), from };
    this.ui.dare(run.dare, n); this.sfx.click(5);
    return run.dare;
  },
  /* whoever you rode up with has an idea */
  _mateDare(l) {
    if (!l.mate) return;
    this._newDare("T-BAR PARTNER", true);
    this._bubble("DARE YOU!", 0, 0, 0, 2.4, true); this.sfx.hey();
  },
  _extras(dt, sdt) {
    const run = this.run, riding = !this.cain || (run.phase === "ride" && !run.lift);
    if (riding && this.st.crash <= 0) { this._heatStep(sdt); this._dareTick(sdt); }
    this._bubbles(dt);
    this.ui.heat(run.heat || 0, run.hot);
    for (const k of ["loose", "mellow"]) if (run[k] > 0 && riding && (run[k] -= dt) <= 0) { run[k] = 0; this.ui.toast(k === "loose" ? "COOLED DOWN" : "BACK TO EARTH", ""); }
    this.ui.buff([run.buzz > 0.3 ? "BUZZED X" + (1 + 0.15 * Math.min(4, run.buzz)).toFixed(1) : "", run.loose > 0 ? "LOOSE " + Math.ceil(run.loose) : "", run.mellow > 0 ? "MELLOW " + Math.ceil(run.mellow) : ""].filter(Boolean).join("\n"));
  },
  /* the air slows down and the heater takes its time */
  _mellow(s) {
    const run = this.run, was = run.mellow > 0;
    run.mellow = Math.max(run.mellow || 0, s);
    if (!was) this.ui.toast("MELLOW", "AIR SLOWS DOWN");
    this.sfx.cough();
  },
  /* ride through the cloud behind the bus */
  _circle() {
    const st = this.st, g = this.world.groups.find((q) => q.circle), run = this.run;
    if (!g || run.contact > run.time || Math.hypot(g.x - st.x, g.d - st.d) > 5.5) return;
    run.contact = run.time + 25; this._mellow(30);
    this._bubble("SAFETY BREAK!", g.x, g.y + 2.8, g.d, 1.6);
    this._award("CONTACT HIGH", 420, { small: true, link: true });
  },
  /* land it in front of people and they let you know */
  _watched() {
    if (!this.cain || this.attract) return "";
    const st = this.st, W = this.world, g = W.party(st.x, st.d);
    if (g) { W.cheer(g, 2.4); this.sfx.crowd(1); return g.name ? g.name + " GOES OFF" : "THE LOT SAW THAT"; }
    for (const l of W.lifts) if (!l.tow && l.line.length > 2 && W.lineAt(l, st.x, st.d) < 32) { for (const p of l.line) p.wave = 2; this.sfx.crowd(0.8); return "THE LINEUP SAW THAT"; }
    return "";
  },
  _dareTick(h) {
    const run = this.run;
    if (this.attract) return;
    // stuck on it? they think of something else
    if (run.dare && (run.dare.age = (run.dare.age || 0) + h) > 38 && run.dare.from === "THE FILMER") { run.dare = null; run.dareT = 1.5; this.ui.dare(null); }
    if (run.dare) return;
    run.dareT = (run.dareT ?? 5) - h;
    if (run.dareT <= 0) this._newDare("THE FILMER");
  },
  _dareCheck(label) {
    const run = this.run, d = run.dare;
    if (!d || !d.ok(label, this)) return;
    if (d.t === (DARES[0][this.store.data.taught || 0] || [])[0]) { this.store.data.taught = (this.store.data.taught || 0) + 1; this.store.save(); }
    run.dare = null; run.dareT = 4; run.dareN = (run.dareN || 0) + 1;
    this.ui.dare(null);
    this._heat(0.3);
    this._award("DARE DONE", Math.round(d.pts / 100) * 100, { quality: d.t + (run.dareN > 1 ? "   " + run.dareN + " IN A ROW" : ""), kind: "perfect", dare: true });
    this.sfx.crowd(0.8);
  },
  /* --- the heater: fill it with clean landings, then everything pays double until it cools --------- */
  _heat(k) {
    const run = this.run;
    if (this.attract) return;
    run.heat = Math.min(1, Math.max(0, (run.heat || 0) + (run.hot ? k * 0.45 : k)));
    if (run.heat >= 1 && !run.hot) {
      run.hot = true; run.heaters = (run.heaters || 0) + 1;
      this.ui.popNext("ON A HEATER", "X2", "EVERYTHING PAYS DOUBLE. KEEP IT LIT", "perfect"); this.sfx.best(); this.ui.flash(0.4, 300);
    }
  },
  _heatStep(h) {
    const run = this.run;
    if (!run.heat) return;
    run.heat = Math.max(0, run.heat - h * (run.hot ? 0.075 : 0.012) * (run.mellow > 0 ? 0.6 : 1));
    if (run.hot && run.heat <= 0) { run.hot = false; this.ui.toast("COOLED OFF", ""); }
  },
  /* --- things people say ------------------------------------------------------------------------------- */
  _bubble(t, x, y, d, s = 1.4, mate = false) {
    this.bubs = (this.bubs || []).filter((b) => b.s > 0).slice(-1);
    this.bubs.push({ t, x, y, d, s, mate });
  },
  _bubbles(dt) {
    const out = [], l = this.run.lift;
    for (const b of this.bubs || []) {
      b.s -= dt;
      if (b.s <= 0) continue;
      if (b.own) { b.x = this.st.x; b.d = this.st.d; b.y = this.st.y + 3; }
      if (b.mate) { if (!l) continue; b.x = this.st.x - l.cs * 0.84; b.d = this.st.d + l.sn * 0.84; b.y = this.st.y + 2.8; }
      const v = this._bv.set(b.x, b.y, -b.d).project(this.camera);
      if (v.z < 1) out.push([b.t, Math.min(88, Math.max(12, 50 + v.x * 46)), Math.min(80, Math.max(12, 50 - v.y * 46))]);
    }
    this.ui.bubbles(out);
  },
};
