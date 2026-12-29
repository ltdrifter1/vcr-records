/* WASHOUT — dares and the heater. The machinery is WHITEOUT's; what people dare you to do
   on a bike is not. */
import { DareMode, COMBO_T } from "../whiteout/dares.js";
export { COMBO_T };

const FLIP = /BACKFLIP|FRONTFLIP|FLAIR/, GRAB = /TABLETOP|TURNDOWN|CAN CAN|SUPERMAN|NO HANDER|NAC NAC|NO FOOTER|TOBOGGAN|LOOKBACK|BIG WHIP|HEELCLICKER|HART ATTACK/;
const deg = (l) => (/ M$|AIR|GAP/.test(l) ? 0 : Math.max(0, ...(l.match(/\b(180|360|540|720|900|1080|1260|1440)\b/g) || []).map(Number)));
/* [what, how, test(label, game), not on a dirt bike], easy to hard */
const DARES = [
  [["A TABLETOP", "SPACE, THEN HOLD Z", (l) => GRAB.test(l)], ["A MANUAL", "HOLD X, LET GO", (l) => /MANUAL|WHEELIE/.test(l)], ["A 180", "SPACE, X + D", (l) => deg(l) >= 180], ["A SKID", "S AND A OR D", (l) => /CUTTY|SLIDE/.test(l)]],
  [["A BARSPIN", "SPACE, TAP X", (l) => /BARSPIN/.test(l), 1], ["A 360", "SPACE, HOLD X", (l) => deg(l) >= 360], ["A BACKFLIP", "OFF A LIP, HOLD C", (l) => /BACKFLIP|FLAIR/.test(l)], ["A NO HANDER", "IN THE AIR, Z + S", (l) => /NO HANDER/.test(l)], ["1.1 SECONDS OF AIR", "HOLD SPACE, LET GO ON A LIP", (l, g) => g.lastAir >= 1.1], ["A 30 M WHEELIE", "HOLD X AND W", (l) => (/WHEELIE|MANUAL/.test(l) ? +(l.match(/(\d+) M$/) || [0, 0])[1] : 0) >= 30]],
  [["A TAILWHIP", "IN THE AIR, TAP SHIFT", (l) => /TAILWHIP/.test(l), 1], ["A SPIN WITH A TABLE", "X AND Z TOGETHER", (l) => deg(l) >= 180 && GRAB.test(l)], ["A SUPERMAN", "BIG AIR, Z + W", (l) => /SUPERMAN/.test(l)], ["A FLAIR", "C AND X TOGETHER", (l) => /FLAIR/.test(l)], ["A COMBO OF 5", "KEEP LANDING THINGS", (l, g) => g.run.chain >= 5]],
  [["A 540", "HUGE AIR, HOLD X", (l) => deg(l) >= 540], ["A FLIP WITH NO HANDS", "C, Z AND S", (l) => FLIP.test(l) && /NO HANDER/.test(l)], ["A DOUBLE ANYTHING", "ROUND TWICE", (l) => /DOUBLE|TRIPLE/.test(l), 1], ["ANYTHING STRETCHED", "HOLD Z LONGER", (l) => /STRETCHED/.test(l)], ["A 360 TAILWHIP", "HOLD X, TAP SHIFT", (l) => deg(l) >= 360 && /TAILWHIP/.test(l), 1], ["A COMBO OF 9", "KEEP LANDING THINGS", (l, g) => g.run.chain >= 9]],
];

export const BikeDares = {
  ...DareMode,
  _newDare(from, x2) {
    const run = this.run, n = run.dareN || 0, lv = Math.min(3, Math.floor(n / 2) + (x2 && n > 0 ? 1 : 0)), set = DARES[lv].filter((q) => q[0] !== run.lastDare && !(q[3] && this.moto)), D = this.store.data, first = n === 0 && (D.taught || 0) < DARES[0].length ? DARES[0][D.taught || 0] : null, q = first || set[(Math.random() * set.length) | 0];
    run.lastDare = q[0]; run.dare = { t: this.moto ? q[0].replace("MANUAL", "WHEELIE") : q[0], how: q[1], ok: q[2], pts: Math.min(12000, (800 + 700 * lv) * (1 + 0.5 * n) * (x2 ? 2 : 1)), from };
    this.ui.dare(run.dare, n); this.sfx.click(5); return run.dare;
  },
  _dareCheck(label) {
    const run = this.run, d = run.dare; if (!d || !d.ok(label, this)) return;
    if (d.t === (DARES[0][this.store.data.taught || 0] || [])[0]) { this.store.data.taught = (this.store.data.taught || 0) + 1; this.store.save(); }
    run.dare = null; run.dareT = 6; run.dareN = (run.dareN || 0) + 1; this.ui.dare(null); this._heat(0.3);
    this._award("DARE DONE", Math.round(d.pts / 100) * 100, { quality: d.t + (run.dareN > 1 ? "   " + run.dareN + " IN A ROW" : ""), kind: "perfect", dare: true }); this.sfx.crowd(0.8);
  },
  _extras(dt, sdt) {
    const run = this.run, riding = run.phase !== "pick" && run.phase !== "ff";
    if (riding && this.st.crash <= 0) { this._heatStep(sdt); if (!run.quiet) this._dareTick(sdt); }
    this._bubbles(dt); this.ui.heat(run.heat || 0, run.hot);
  },
  /* land it in front of people and they let you know */
  _watched() {
    if (this.endless_ || this.attract || !this.world.party) return "";
    const st = this.st, g = this.world.party(st.x, st.d); if (!g) return "";
    this.world.cheer(g, 2.4); this.sfx.crowd(1); return this.mode === "town" ? "THE BLOCK SAW THAT" : "THEY SAW THAT";
  },
  _bubbles(dt) {
    const out = [];
    for (const b of this.bubs || []) { b.s -= dt; if (b.s <= 0) continue; const v = this._bv.set(b.x, b.y, -b.d).project(this.camera); if (v.z < 1) out.push([b.t, Math.min(88, Math.max(12, 50 + v.x * 46)), Math.min(80, Math.max(12, 50 - v.y * 46))]); }
    this.ui.bubbles(out);
  },
};
