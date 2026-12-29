/* DUSTOUT — what a car sounds like: four cylinders, a turbo, stones in the arches, tyres on
   tar, and somebody reading you the road. All of it synthesised, nothing recorded. */
import { Sfx } from "../whiteout/sfx.js";

export class CarSfx extends Sfx {
  constructor() { super(); this.voice = true; this.said = 0; }
  unlock() {
    const fresh = !this.ctx; super.unlock(); if (!fresh || !this.ctx) return; const c = this.ctx;
    const osc = (type, lp, q = 0.8) => { const o = c.createOscillator(), p = c.createBiquadFilter(), g = c.createGain(); o.type = type; p.type = "lowpass"; p.frequency.value = lp; p.Q.value = q; g.gain.value = 0; o.connect(p); p.connect(g); g.connect(this.master); o.start(); return { o, p, g }; };
    this.eng = [osc("sawtooth", 900, 3), osc("square", 420, 1), osc("sawtooth", 2600, 4), osc("triangle", 6000)]; // block, bottom end, rasp, turbo
    const bed = (type, f, q) => { const s = c.createBufferSource(), p = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; p.type = type; p.frequency.value = f; p.Q.value = q; g.gain.value = 0; s.connect(p); p.connect(g); g.connect(this.master); s.start(0, Math.random()); return { p, g }; };
    this.roar = bed("bandpass", 420, 0.5); this.stones = bed("highpass", 2400, 0.7); this.squeal = bed("bandpass", 1250, 9); this.sq2 = bed("bandpass", 1870, 11); this.rain_ = bed("highpass", 3800, 0.5); this.gas = 0; this.gear = 1; this.tk = 0;
  }
  hush() { if (!this.eng) return; const t = this.ctx.currentTime; for (const l of [...this.eng, this.roar, this.stones, this.squeal, this.sq2, this.rain_]) l.g.gain.setTargetAtTime(0, t, 0.04); for (const k in this.loops) this.loops[k].g.gain.setTargetAtTime(0, t, 0.06); this.quiet(); }
  ride(c, on, dt, o = {}) {
    if (!this.eng) return; const t = this.ctx.currentTime, set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), a = on ? 1 : 0, sp = Math.min(1, c.v / 48), loose = c.down && c.sf.loose, sl = Math.min(1, c.slip), rp = c.rpm, hz = 38 + 128 * rp + 5 * Math.sin(t * 37) * (1 - rp);
    this.drive(sp * 0.8, 0, false, 0, on); this.loops.wind.g.gain.setTargetAtTime(a * 0.16 * sp * sp, t, 0.1);
    [1, 0.5, 2, 9.5].forEach((m, i) => set(this.eng[i].o.frequency, hz * m, 0.03)); const load = 0.35 + 0.65 * c.gas;
    set(this.eng[0].g.gain, a * 0.13 * load); set(this.eng[1].g.gain, a * 0.12 * (0.6 + 0.4 * load)); set(this.eng[2].g.gain, a * 0.05 * load * rp); set(this.eng[3].g.gain, a * 0.012 * c.gas * rp * rp, 0.2); set(this.eng[0].p.frequency, 420 + 2300 * rp * load); set(this.eng[2].p.frequency, 1400 + 3000 * rp);
    set(this.roar.g.gain, a * (loose ? 0.42 : 0.12) * Math.min(1, c.v / 26) * (c.down / 4), 0.05); set(this.roar.p.frequency, loose ? 260 + 420 * sp : 180 + 200 * sp); set(this.stones.g.gain, a * (loose ? 0.05 + 0.22 * sl : 0) * Math.min(1, c.v / 16), 0.04);
    const q = !loose && c.down && c.v > 4 ? Math.max(0, sl - 0.16) * (o.rain ? 0.3 : 1) : 0; set(this.squeal.g.gain, a * Math.min(0.62, q * 1.1), 0.05); set(this.sq2.g.gain, a * Math.min(0.3, q * 0.5), 0.05); set(this.squeal.p.frequency, 1050 + 260 * sl + 50 * Math.sin(t * 19)); set(this.sq2.p.frequency, 1700 + 300 * sl + 60 * Math.sin(t * 27));
    set(this.rain_.g.gain, a * (o.rain || 0) * 0.05, 0.4);
    if (on && c.gear !== this.gear) { if (c.gear > this.gear) { this._burst("bandpass", 1500, 500, 0.05, 0.3, 2); this._tone("sine", 120, 60, 0.07, 0.25); } this.gear = c.gear; }
    if (on && this.gas > 0.6 && c.gas < 0.4 && rp > 0.5) { this._burst("highpass", 5200, 2600, 0.17, 0.12, 1); this.crack(2); if (o.pop) o.pop(); } this.gas = c.gas; // lift: the turbo sneezes and the pipe cracks
  }
  crack(n) { for (let i = 0; i < n; i++) setTimeout(() => { this._burst("bandpass", 700 + Math.random() * 500, 200, 0.05, 0.6, 1); }, 40 + i * 90 + Math.random() * 40); }
  smack(k) { this._tone("sine", 150, 46, 0.16, 0.5 + 0.5 * k); this._burst("lowpass", 1900, 300, 0.14 + 0.2 * k, 0.5 + 0.5 * k); if (k > 0.5) this._burst("bandpass", 2600, 900, 0.3, 0.3, 3); }
  thump(k) { this._tone("sine", 90, 40, 0.16, 0.3 + 0.6 * k); this._burst("lowpass", 700, 160, 0.12, 0.3 + 0.4 * k); }
  beep(go) { this._tone("square", go ? 1180 : 590, go ? 1180 : 590, go ? 0.5 : 0.14, 0.14); }
  /* the other seat. Whatever voice the machine has, over an intercom's worth of volume */
  say(text) {
    const s = typeof speechSynthesis !== "undefined" ? speechSynthesis : null; if (!s || !this.voice || this.vol <= 0) return; if (this.pick === undefined) { const L = s.getVoices().filter((v) => /^en/i.test(v.lang)); if (L.length) this.pick = L.find((v) => /GB|IE|CA/i.test(v.lang)) || L[0]; }
    const u = new SpeechSynthesisUtterance(text); if (this.pick) u.voice = this.pick; u.rate = 1.38; u.pitch = 0.95; u.volume = Math.min(1, this.vol * 1.25); if (s.pending) s.cancel(); s.speak(u); this.said++;
  }
  quiet() { if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }
}
