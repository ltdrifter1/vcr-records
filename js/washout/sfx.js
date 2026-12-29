/* WASHOUT — what a bike sounds like. WHITEOUT's synth, plus a freehub, brakes, gravel, a
   two-stroke and the whine of a mid-drive. Still nothing recorded. */
import { Sfx } from "../whiteout/sfx.js";

export class BikeSfx extends Sfx {
  unlock() {
    const fresh = !this.ctx; super.unlock(); if (!fresh || !this.ctx) return; const c = this.ctx;
    const osc = (type, f, lp, q = 0.8) => { const o = c.createOscillator(), p = c.createBiquadFilter(), g = c.createGain(); o.type = type; o.frequency.value = f; p.type = "lowpass"; p.frequency.value = lp; p.Q.value = q; g.gain.value = 0; o.connect(p); p.connect(g); g.connect(this.master); o.start(); return { o, p, g }; };
    this.eng = [osc("sawtooth", 90, 900, 2), osc("square", 45, 500), osc("sawtooth", 181, 2400, 3)]; this.whine = osc("triangle", 700, 4000);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); src.buffer = this.noise; src.loop = true; f.type = "bandpass"; f.frequency.value = 1700; f.Q.value = 5; g.gain.value = 0; src.connect(f); f.connect(g); g.connect(this.master); src.start(); this.skid_ = { f, g }; this.tk = 0;
    const r = c.createBufferSource(), rf = c.createBiquadFilter(), rg = c.createGain(); r.buffer = this.noise; r.loop = true; rf.type = "highpass"; rf.frequency.value = 3800; rg.gain.value = 0; r.connect(rf); rf.connect(rg); rg.connect(this.master); r.start(0, 1); this.rain_ = rg;
  }
  hush() { if (!this.eng) return; const t = this.ctx.currentTime; for (const l of [...this.eng, this.whine, this.skid_]) l.g.gain.setTargetAtTime(0, t, 0.04); this.rain_.gain.setTargetAtTime(0, t, 0.1); for (const k in this.loops) this.loops[k].g.gain.setTargetAtTime(0, t, 0.06); }
  /* everything continuous, every frame */
  ride(st, kind, on, dt, o = {}) {
    if (!this.eng) return; const t = this.ctx.currentTime, set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k), gr = st.grounded && st.crash <= 0, moto = kind === "moto", sp = Math.min(1, st.v / (moto ? 30 : 19)), a = on ? 1 : 0;
    this.drive(sp * (moto ? 0.8 : 1), gr ? Math.min(1, Math.abs(st.skid || 0) + (st.wash || 0) * 0.4) * (st.pv ? 0.3 : 0.8) : 0, gr && !st.pv, o.danger || 0, on);
    set(this.loops.glide.g.gain, a * (gr ? (st.pv ? 0.08 : 0.3) * sp * (moto ? 0.5 : 1) : 0)); this.loops.glide.f.frequency.setTargetAtTime(st.pv ? 420 : 210 + 160 * sp, t, 0.1);
    // clutch in at a stop, wide open in the air
    const rp = st.crash > 0 ? 0.08 : gr ? st.rpm || 0 : Math.min(1, (st.rpm || 0) + 0.25), gear = st.v < 6 ? st.v / 6 : st.v < 12 ? 0.45 + (st.v - 6) / 11 : st.v < 20 ? 0.5 + (st.v - 12) / 17 : 0.55 + (st.v - 20) / 24, hz = 62 + 150 * Math.max(0.05, Math.min(1.05, rp * 0.35 + gear * 0.65)) + 7 * Math.sin(t * 31), ev = moto ? a * (0.05 + 0.13 * rp) : 0;
    this.eng.forEach((e, i) => { set(e.o.frequency, hz * [1, 0.5, 2.01][i], 0.05); set(e.g.gain, ev * [1, 0.9, 0.35][i], 0.06); }); set(this.eng[0].p.frequency, 500 + 2300 * rp, 0.08);
    set(this.whine.g.gain, kind === "ebike" && st.pedal && !o.flat ? a * 0.028 : 0, 0.08); set(this.whine.o.frequency, 420 + st.v * 62, 0.08);
    set(this.skid_.g.gain, gr ? a * Math.min(1, Math.abs(st.skid || 0) + (st.brake || 0) * 0.35) * (st.v > 2 ? 1 : 0) * (st.pv ? 0.3 : 0.12) : 0, 0.03); set(this.skid_.f.frequency, st.pv ? 1500 + 300 * Math.sin(t * 23) : 700, 0.03);
    this.rain_.gain.setTargetAtTime(a * (o.rain || 0) * 0.05, t, 0.4);
    // pawls: coast and it ticks, pedal and it goes quiet
    if (!moto && on && !st.pedal && st.v > 1.5 && st.crash <= 0) { this.tk -= dt * st.v * 2.6; if (this.tk <= 0) { this.tk = 1; this._burst("bandpass", 4200, 3600, 0.014, 0.16, 6); } }
  }
  bell() { for (const f of [2350, 3140]) this._tone("sine", f, f, 0.5, 0.1); }
  horn() { for (const f of [185, 233, 277]) this._tone("sawtooth", f, f * 0.98, 0.9, 0.12); }
  growl() { this._voice([[0, 0.7, 62, 300, 900], [0.35, 0.8, 54, 260, 760]], 1.2); this._burst("lowpass", 420, 120, 0.9, 0.5, 1.5); }
  toss() { this._burst("bandpass", 700, 2200, 0.16, 0.4, 2); }
  thud() { this._tone("sine", 160, 70, 0.12, 0.5); this._burst("lowpass", 1400, 400, 0.09, 0.5); }
}
