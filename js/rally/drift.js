/* DUSTOUT — what being sideways is worth. Angle times speed, every step, into a pot. The longer
   it hangs the more it multiplies; straighten up clean and it is yours, hit something and it is not. */
import { clamp, wrap } from "./car.js";
import { fmt } from "../whiteout/ui.js";

const NAME = [[0, "SLIDE"], [900, "SIDEWAYS"], [2600, "FULL LOCK"], [6000, "SMOKE SHOW"], [12000, "NO DAYLIGHT"], [22000, "SHUT THE TOWN DOWN"]];
export const LINK = 1.25; // seconds of straight a chain can live through
export class Drift {
  constructor(g) { this.g = g; Object.assign(this, { score: 0, pot: 0, mult: 1, held: 0, on: false, t: 0, run: 0, dir: 0, dirT: 0, turn: 0, longest: 0, wide: 0, best: 0, name: "", near: 0, flick: 0 }); }
  step(h) {
    const c = this.g.car, a = Math.abs(c.beta) * 57.3, on = c.down > 1 && c.v > 5.5 && a > 11 && c.vf > -2 && !c.off;
    if (on) {
      this.on = true; this.held = 1; this.run += h; this.t += h; this.longest = Math.max(this.longest, this.run); if (a < 100) this.wide = Math.max(this.wide, a); const k = Math.min(a, 62) / 45, v = Math.min(c.v, 30) / 14;
      this.pot += 520 * k * v * h * (this.g.gap < 1.3 ? 1.6 : 1); const m = clamp(1 + Math.floor(this.run / 2.2), 1, 8); if (m > this.mult) { this.mult = m; this.g.sfx.blip(m); }
      const d = Math.sign(c.beta); if (d !== this.dir) { if (this.dir && this.dirT > 0.5 && this.pot > 250) { this.flick++; this.gift(this.flick > 1 ? "SWITCH X" + this.flick : "SWITCH", 100 + 40 * Math.min(4, this.flick)); } this.dir = d; this.dirT = 0; this.turn = 0; } this.dirT += h; // how long it hung that way; the swing through straight does not count against it
      this.turn += Math.abs(c.r) * h; if (this.turn > 6.1) { this.turn = 0; this.gift("DONUT", 900); }
      if (this.g.gap < 0.75 && this.g.gap > 0) { this.near += h; if (this.near > 0.12 && !this.kiss) { this.kiss = 1; this.gift("PAINT SWAP", 500); } } else { this.near = 0; if (this.g.gap > 1.6) this.kiss = 0; }
      for (const [p, n] of NAME) if (this.pot * this.mult >= p) this.name = n;
    } else { this.on = false; this.t = 0; if (this.pot > 0) { this.held -= h / LINK; if (this.held <= 0) this.bank(); } }
  }
  /* something extra, into the pot */
  gift(n, p) { if (this.g.state !== "run") return; this.pot += p; this.g.ui.toast(n, "+" + fmt(p * this.mult)); this.g.sfx.blip(5); }
  bank(quiet) { const p = Math.round(this.pot * this.mult); if (p > 40) { this.score += p; this.best = Math.max(this.best, p); if (!quiet && p > 400) { this.g.ui.pop(this.name, fmt(p), this.mult > 1 ? "X" + this.mult : "", p > 12000 ? "big" : ""); this.g.sfx.bank(this.mult, p > 9000); } } this.clear(); }
  hit(k) { if (k < 3.2 || this.pot <= 0) return; this.lose(k > 7 ? "BINNED IT" : "TOUCHED IT"); }
  lose(t) { if (t && this.pot * this.mult > 200) this.g.ui.pop(t, "-" + fmt(this.pot * this.mult), "", "bail"); this.clear(); }
  clear() { this.pot = 0; this.mult = 1; this.held = 0; this.run = 0; this.flick = 0; this.dir = 0; this.dirT = 0; this.turn = 0; this.name = ""; }
}
