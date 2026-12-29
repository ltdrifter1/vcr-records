/* WHITEOUT — effects. Everything is synthesised with the Web Audio API:
   wind, edge hiss, thumps, arcade blips and the slide's rumble. The music
   is a plain <audio> element and never passes through this context. */

export class Sfx {
  constructor() {
    this.ctx = null;
    this.vol = 0.7;
    this.loops = null;
  }
  /* Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.vol;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5;
    this.master.connect(comp); comp.connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    const loop = (type, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise; src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(0, Math.random() * 1.5);
      return { f, g };
    };
    this.loops = {
      wind: loop("bandpass", 500, 0.6),
      edge: loop("highpass", 2600, 0.4),
      glide: loop("lowpass", 240, 0.5),
      slide: loop("lowpass", 70, 0.9),
      talk: loop("bandpass", 520, 1.6),
    };
  }
  setVolume(v) {
    this.vol = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }
  /* Continuous beds, driven every frame. All inputs 0..1. */
  drive(speed, carve, grounded, danger, active) {
    if (!this.loops) return;
    const t = this.ctx.currentTime, L = this.loops;
    const on = active ? 1 : 0;
    L.wind.g.gain.setTargetAtTime(on * (0.03 + 0.2 * speed * speed) * (grounded ? 1 : 1.35), t, 0.08);
    L.wind.f.frequency.setTargetAtTime(380 + 1100 * speed, t, 0.1);
    L.edge.g.gain.setTargetAtTime(on * (grounded ? 0.02 * speed + 0.16 * carve * speed : 0), t, 0.04);
    L.glide.g.gain.setTargetAtTime(on * (grounded ? 0.26 * speed : 0), t, 0.05);
    L.slide.g.gain.setTargetAtTime(Math.min(1.4, danger * danger * 1.4), t, 0.15);
    L.slide.f.frequency.setTargetAtTime(55 + 90 * danger, t, 0.2);
  }
  /* A crowd talking over each other, 0..1. */
  murmur(k) {
    if (!this.loops) return;
    const t = this.ctx.currentTime, q = this.loops.talk;
    q.g.gain.setTargetAtTime(k * k * (0.34 + 0.12 * Math.sin(t * 5.1) * Math.sin(t * 2.3)), t, 0.09);
    q.f.frequency.setTargetAtTime(520 + 190 * Math.sin(t * 3.7) + 90 * Math.sin(t * 8.3), t, 0.06);
  }
  /* A voice: a buzz through two formants. seq is [start, length, pitch, formant 1, formant 2]. */
  _voice(seq, gain) {
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime;
    for (const [at, dur, f0, a, b] of seq) {
      const t = t0 + at, o = c.createOscillator(), g = c.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 0.88, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.03); g.gain.setValueAtTime(gain, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      for (const [f, q, k] of [[a, 5, 1], [b, 9, 0.7]]) { const p = c.createBiquadFilter(), v = c.createGain(); p.type = "bandpass"; p.frequency.value = f; p.Q.value = q; v.gain.value = k; o.connect(p); p.connect(v); v.connect(g); }
      g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  yell() { this._burst("highpass", 5200, 4200, 0.1, 0.35, 0.8); this._voice([[0.08, 0.24, 270, 400, 2150], [0.33, 0.34, 235, 480, 950]], 1.5); }
  cough() { for (const t of [0.05, 0.3]) this._burst("bandpass", 900, 420, 0.13, 0.55, 1.6, t); }
  hiss(k) { this._burst("highpass", 3200, 1500, 1.5, 0.55 * k, 0.5); this._burst("bandpass", 700, 240, 0.7, 0.4 * k, 1.2); }
  hey() { this._voice([[0, 0.22, 170 + Math.random() * 90, 560, 1900]], 0.9); }
  /* everybody at once */
  crowd(k) {
    for (let i = 0; i < 6; i++) { const f = 190 + Math.random() * 260; this._voice([[Math.random() * 0.22, 0.5 + Math.random() * 0.6, f, 650 + Math.random() * 200, 1200 + Math.random() * 500]], 0.3 * k); }
    this._burst("bandpass", 1400, 900, 1.1, 0.5 * k, 0.7, 0.05);
  }
  sled() { this._tone("sawtooth", 70, 190, 0.7, 0.2); this._tone("square", 36, 96, 0.7, 0.14); }
  _tone(type, f0, f1, dur, gain, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.03);
  }
  _burst(type, f0, f1, dur, gain, q = 0.7, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.03);
  }
  jump() { this._burst("bandpass", 900, 2600, 0.14, 0.5, 1.2); this._tone("triangle", 150, 330, 0.11, 0.25); }
  land(k) {
    this._tone("sine", 120, 42, 0.22, 0.5 + 0.5 * k);
    this._burst("lowpass", 1800, 300, 0.2 + 0.2 * k, 0.5 + 0.4 * k);
  }
  crash() {
    this._burst("lowpass", 2400, 160, 0.7, 1.0);
    this._tone("sine", 90, 30, 0.4, 0.9);
    this._tone("square", 220, 55, 0.35, 0.12);
    this._burst("bandpass", 500, 200, 0.3, 0.6, 2, 0.18);
  }
  whoosh() { this._burst("bandpass", 500, 3200, 0.2, 0.55, 3); }
  tick(n) { this._tone("square", 660 * Math.pow(1.059, Math.min(n, 14) * 2), 660 * Math.pow(1.059, Math.min(n, 14) * 2), 0.045, 0.08); }
  grab() { this._tone("triangle", 520, 780, 0.07, 0.16); }
  /* The bank: a rising arpeggio that climbs with the multiplier. */
  bank(mult, big) {
    const root = 392 * Math.pow(1.059, Math.min(mult - 1, 12));
    const steps = big ? [0, 4, 7, 12, 16] : [0, 7, 12];
    steps.forEach((s, i) => this._tone("square", root * Math.pow(1.059, s), root * Math.pow(1.059, s), 0.09, 0.11, i * 0.055));
    this._tone("triangle", root / 2, root / 2, 0.22, 0.16);
  }
  blip(n) {
    const f = 520 * Math.pow(1.059, Math.min(n, 16));
    this._tone("square", f, f * 1.5, 0.07, 0.1);
  }
  lost() { this._tone("sawtooth", 300, 70, 0.45, 0.16); }
  ui() { this._tone("square", 880, 880, 0.04, 0.09); this._tone("square", 1320, 1320, 0.05, 0.08, 0.045); }
  start() { [0, 5, 7, 12].forEach((s, i) => this._tone("square", 330 * Math.pow(1.059, s), 330 * Math.pow(1.059, s), 0.1, 0.11, i * 0.07)); }
  best() { [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this._tone("square", 440 * Math.pow(1.059, s), 440 * Math.pow(1.059, s), 0.12, 0.11, i * 0.08)); }
  buried() {
    this._burst("lowpass", 900, 60, 1.6, 1.2);
    this._tone("sine", 70, 28, 1.4, 1.0);
  }
  warn() { this._tone("square", 180, 180, 0.09, 0.14); this._tone("square", 180, 180, 0.09, 0.14, 0.16); }
  /* Transceiver: three rising beeps to send, two falling to switch off. */
  beacon(on) { (on ? [1200, 1500, 2000] : [1500, 1000]).forEach((f, i) => this._tone("square", f, f, 0.07, 0.12, i * 0.13)); }
  ping() { this._tone("square", 2000, 2000, 0.035, 0.028); }
  /* Someone walking in on your signal: the beeps close up. */
  search() { let t = 0.5; for (let i = 0; i < 12; i++) { this._tone("square", 1100 + i * 90, 1100 + i * 90, 0.05, 0.13, t); t += 0.42 * Math.pow(0.8, i) + 0.05; } }
  /* The snowpack settling under you. You feel it more than hear it. */
  whumpf() { this._tone("sine", 74, 26, 0.7, 1.2); this._burst("lowpass", 260, 50, 0.55, 1.1); }
  click(n) { this._burst("highpass", 3000, 1800, 0.04, 0.4, 1); this._tone("square", 300 + n * 70, 300 + n * 70, 0.04, 0.09, 0.02); }
}
