/* Sound effects, synthesised at start-up the way a 1998 sound team would have shipped them: short, mono, 11 kHz, crunchy.
   Separate from the music in every way, so either can be off without the other. */

const RATE = 11025;

export class Sfx {
  constructor({ volume = 0.7, on = true } = {}) {
    this.volume = volume;
    this.on = on;
    this.ctx = null;
    this.buf = {};
    this.last = {};
  }

  /* Must be called from a key press or click. */
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      try { this.ctx = new C({ latencyHint: "interactive" }); } catch (e) { return; }
      this.out = this.ctx.createGain();
      this.out.gain.value = this.on ? this.volume : 0;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 5;
      this.out.connect(comp).connect(this.ctx.destination);
      this.build();
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }

  setOn(v) { this.on = v; this.level(); }
  setVolume(v) { this.volume = v; this.level(); }
  level() { if (this.out) this.out.gain.setTargetAtTime(this.on ? this.volume : 0, this.ctx.currentTime, 0.015); }
  suspend() { if (this.loops) for (const k in this.loops) this.loops[k].g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); }

  /* fn(t, i, noise) -> sample. Quantised to 7 bits for grit. */
  tone(name, secs, fn) {
    const n = Math.floor(secs * RATE), b = this.ctx.createBuffer(1, n, RATE), d = b.getChannelData(0);
    let s = 1234567 + name.length * 77 + name.charCodeAt(0);
    const noise = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < n; i++) d[i] = Math.round(Math.max(-1, Math.min(1, fn(i / RATE, i, noise))) * 64) / 64;
    this.buf[name] = b;
    return b;
  }

  build() {
    const TAU = Math.PI * 2, sin = Math.sin, exp = Math.exp;
    const lp = (k) => { let y = 0; return (x) => (y += (x - y) * k); };
    const bp = (f, q) => { let a = 0, b = 0; const w = 2 * sin((Math.PI * f) / RATE); return (x) => { a += w * b; const h = x - a - q * b; b += w * h; return b; }; };

    { const k = lp(0.55); this.tone("pop", 0.16, (t, i, n) => k(n()) * exp(-t * 90) * 1.5 + sin(TAU * (210 - t * 500) * t) * exp(-t * 34) * 0.9 + (i < 26 ? n() * 0.9 : 0)); }
    { const k = lp(0.35); this.tone("land", 0.22, (t, i, n) => k(n()) * exp(-t * 42) * 1.5 + sin(TAU * (118 - t * 160) * t) * exp(-t * 24) + (t > 0.028 ? k(n()) * exp(-(t - 0.028) * 70) * 0.9 : 0)); }
    { const k = lp(0.28); this.tone("step", 0.13, (t, i, n) => k(n()) * sin(Math.min(1, t / 0.13) * Math.PI) * exp(-t * 18) * 1.5); }
    { const k = lp(0.4); this.tone("slam", 0.5, (t, i, n) => k(n()) * exp(-t * 14) * 1.3 + sin(TAU * (84 - t * 60) * t) * exp(-t * 11) * 0.9 + (t > 0.13 ? k(n()) * exp(-(t - 0.13) * 22) * 0.8 : 0) + (t > 0.27 ? k(n()) * exp(-(t - 0.27) * 30) * 0.5 : 0)); }
    { const k = lp(0.7); this.tone("clatter", 0.7, (t, i, n) => { let v = 0; for (const [a, f] of [[0, 640], [0.09, 520], [0.21, 700], [0.3, 480], [0.46, 610], [0.52, 540]]) if (t > a) v += (sin(TAU * f * (t - a)) * 0.5 + k(n()) * 0.7) * exp(-(t - a) * 60); return v * 0.8; }); }
    { const k = bp(2600, 0.5); this.tone("flick", 0.12, (t, i, n) => k(n()) * sin(Math.min(1, t / 0.12) * Math.PI) * 0.22); }
    { const k = lp(0.6); this.tone("catch", 0.07, (t, i, n) => k(n()) * exp(-t * 120) * 1.1 + sin(TAU * 330 * t) * exp(-t * 80) * 0.5); }
    { const k = bp(1300, 0.7); this.tone("grab", 0.09, (t, i, n) => k(n()) * exp(-t * 50) * 0.8); }
    { this.tone("clank", 0.4, (t, i, n) => (sin(TAU * 523 * t) * 0.4 + sin(TAU * 1187 * t) * 0.34 + sin(TAU * 1901 * t) * 0.26 + sin(TAU * 2790 * t) * 0.16) * exp(-t * 13) + n() * exp(-t * 120) * 0.8); }
    { const k = lp(0.5); this.tone("clack", 0.16, (t, i, n) => k(n()) * exp(-t * 60) * 1.4 + sin(TAU * 260 * t) * exp(-t * 40) * 0.6); }
    { const k = bp(900, 0.4); this.tone("scrape", 0.22, (t, i, n) => k(n()) * exp(-t * 14) * 0.6); }
    { const k = bp(1500, 0.35); this.tone("screech", 0.26, (t, i, n) => k(n()) * sin(Math.min(1, t / 0.26) * Math.PI) * 0.7); }

    const sq = (f, t) => (sin(TAU * f * t) > 0 ? 1 : -1), tri = (f, t) => (2 / Math.PI) * Math.asin(sin(TAU * f * t));
    this.tone("tick", 0.035, (t) => sq(740, t) * exp(-t * 90) * 0.35);
    this.tone("note", 0.2, (t) => (tri(392, t) + tri(784, t) * 0.3) * exp(-t * 19) * 0.5);
    this.tone("move", 0.045, (t) => sq(300, t) * exp(-t * 70) * 0.4);
    this.tone("ok", 0.14, (t) => (t < 0.05 ? sq(392, t) : sq(587, t)) * exp(-t * 16) * 0.36);
    this.tone("back", 0.12, (t) => (t < 0.05 ? sq(330, t) : sq(247, t)) * exp(-t * 20) * 0.36);
    this.tone("bank", 0.34, (t, i, n) => (tri(196, t) + tri(294, t) * 0.8 + tri(392, t) * 0.6) * exp(-t * 11) * 0.42 + n() * exp(-t * 160) * 0.7);
    this.tone("big", 0.8, (t, i, n) => (tri(147, t) + tri(220, t) + tri(294, t) + tri(370, t) * 0.7) * exp(-t * 4.6) * 0.32 + sin(TAU * (90 - t * 50) * t) * exp(-t * 9) * 0.6 + n() * exp(-t * 60) * 0.6);
    this.tone("gap", 0.36, (t) => { const f = [523, 659, 784, 1047][Math.min(3, Math.floor(t / 0.055))]; return tri(f, t) * exp(-Math.max(0, t - 0.16) * 14) * 0.42; });
    this.tone("goal", 0.75, (t) => { const f = [392, 523, 659, 784, 659, 1047][Math.min(5, Math.floor(t / 0.075))]; return (tri(f, t) * 0.5 + sq(f / 2, t) * 0.13) * exp(-Math.max(0, t - 0.4) * 9); });
    this.tone("lost", 0.42, (t) => sq(190 * exp(-t * 2.6), t) * exp(-t * 7) * 0.3);
    { const k = lp(0.35); this.tone("vinyl", 0.5, (t, i, n) => tri(330 + 520 * t * (1 + 0.25 * sin(TAU * 11 * t)), t) * exp(-t * 5) * 0.5 + k(n()) * exp(-t * 9) * 0.35); }
    this.tone("horn", 1.15, (t) => (sq(233, t) + sq(294, t) * 0.8 + sq(349, t) * 0.6) * (t < 0.02 ? t / 0.02 : 1) * exp(-Math.max(0, t - 0.75) * 12) * 0.2);
    this.tone("honk", 0.5, (t) => (sq(311, t) + sq(392, t) * 0.9) * (t < 0.01 ? t / 0.01 : 1) * ((t > 0.16 && t < 0.22) ? 0 : 1) * exp(-Math.max(0, t - 0.42) * 40) * 0.2);
    { const k = lp(0.05); this.tone("ship", 1.9, (t, i, n) => (sq(87.3, t) * 0.5 + sq(110, t) * 0.4 + tri(43.7, t) * 0.7 + k(n()) * 0.5) * Math.min(1, t * 9) * exp(-Math.max(0, t - 1.35) * 7) * 0.32); }
    { const k = lp(0.22), q = bp(1100, 0.5); this.tone("splash", 0.9, (t, i, n) => { const x = n(); return k(x) * exp(-t * 7) * 1.9 + q(x) * Math.min(1, t * 14) * exp(-t * 5) * 0.7; }); }
    { const k = lp(0.45); this.tone("stamp", 0.4, (t, i, n) => k(n()) * exp(-t * 60) * 1.3 + sin(TAU * (96 - t * 120) * t) * exp(-t * 20) + (t > 0.1 ? tri(784, t) * exp(-(t - 0.1) * 13) * 0.4 : 0)); }
    { const k = lp(0.3); this.tone("red", 0.9, (t, i, n) => { const v = tri(110 * (1 + t * 1.6), t) * 0.7 + sq(55 * (1 + t * 1.6), t) * 0.22; return (v + k(n()) * 0.4) * Math.min(1, t * 5) * exp(-Math.max(0, t - 0.6) * 9) * 0.6; }); }

    /* Loops, half a second each, faded across the seam */
    const loop = (name, make) => {
      const f = make(), n = Math.floor(RATE * 0.6), over = 900;
      const raw = [];
      let s = 987654 + name.length * 91;
      const noise = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
      for (let i = 0; i < n + over; i++) raw.push(f(i / RATE, i, noise));
      const b = this.ctx.createBuffer(1, n, RATE), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) { const w = i < over ? i / over : 1; d[i] = Math.round((raw[i] * w + (i < over ? raw[n + i] * (1 - w) : 0)) * 64) / 64; }
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = b; src.loop = true; g.gain.value = 0;
      src.connect(g).connect(this.out); src.start();
      this.loops[name] = { src, g };
    };
    this.loops = {};
    loop("roll", () => { const a = lp(0.16), b = bp(420, 0.6); return (t, i, n) => { const x = n(); return a(x) * 1.5 + b(x) * 0.35; }; });
    loop("ply", () => { const a = bp(190, 0.35), b = lp(0.3); return (t, i, n) => { const x = n(); return a(x) * 0.5 + b(x) * 0.5; }; });
    loop("metal", () => { const a = bp(1450, 0.12), b = bp(2700, 0.12), c = lp(0.5); return (t, i, n) => { const x = n(); return a(x) * 0.13 + b(x) * 0.07 + c(x) * 0.13 + sin(TAU * 980 * t) * 0.04; }; });
    loop("stone", () => { const a = bp(700, 0.4), b = lp(0.7); return (t, i, n) => { const x = n(); return a(x) * 0.4 + b(x) * 0.4; }; });
    loop("wood", () => { const a = bp(430, 0.3), b = lp(0.4); return (t, i, n) => { const x = n(); return a(x) * 0.45 + b(x) * 0.4; }; });
    loop("motor", () => { const a = lp(0.09), b = lp(0.2); return (t, i, n) => { const f = 40, p = (t * f) % 1, q = (t * f * 1.5) % 1; return a((p < 0.3 ? 1 : -0.4) * 1.3 + (q < 0.2 ? 0.8 : -0.2) + n() * 0.7) * 1.1 + b(n()) * 0.12; }; });
    loop("surf", () => { const a = lp(0.07), b = lp(0.3); return (t, i, n) => { const x = n(); return a(x) * 2.1 + b(x) * 0.35; }; });
    loop("hiss", () => { const a = bp(1900, 0.6), b = lp(0.4); return (t, i, n) => { const x = n(); return a(x) * 0.45 + b(x) * 0.25; }; });
    loop("wind", () => { const a = lp(0.05); return (t, i, n) => a(n()) * 2.4; });
  }

  play(name, vol = 1, rate = 1) {
    if (!this.ctx || !this.on || this.ctx.state !== "running" || !this.buf[name]) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] || -1) < 0.02) return;
    this.last[name] = now;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.buf[name];
    s.playbackRate.value = rate;
    g.gain.value = vol;
    s.connect(g).connect(this.out);
    s.start();
  }

  set(name, vol, rate) {
    const l = this.loops && this.loops[name];
    if (!l) return;
    if (l.v === vol && l.r === rate) return;
    l.v = vol; l.r = rate;
    const t = this.ctx.currentTime;
    l.g.gain.setTargetAtTime(vol, t, 0.03);
    if (rate) l.src.playbackRate.setTargetAtTime(rate, t, 0.05);
  }

  /* Continuous sounds from the skater's state, once a frame. */
  ride(sk, live, near, sea) {
    if (!this.loops) return;
    /* The surf, from as far off as the road; loud and close when it is on top of you. */
    this.set("surf", live && sea ? +sea.roar.toFixed(2) : 0, sea ? +sea.rate.toFixed(2) : 1);
    const wet = live && sk.sea && sk.sea.mode === "ride" ? Math.min(1, sk.speed / 11) : 0;
    const snow = live && !sk.sea && sk.state === 0 && sk.ride === "snow" ? Math.min(1, sk.speed / 14) : 0, h = wet || snow; // an edge in snow is the same noise, lower
    this.set("hiss", h ? +(0.05 + h * 0.2 + Math.abs(sk.turn) * h * 0.22).toFixed(2) : 0, +((snow ? 0.45 : 0.7) + h * 0.6).toFixed(2));
    /* A diesel or a flat four, whichever is closest. */
    const m = near && near.d < 40 ? near : null;
    this.set("motor", m && live ? +(0.62 * (1 - m.d / 40) ** 2).toFixed(2) : 0, m ? +((m.car.kind === "van" ? 1.15 : 0.7) + m.car.v * 0.022).toFixed(2) : 0);
    const g = live && sk.state === 0 && !sk.sea && sk.ride !== "foot" && sk.ride !== "snow" && sk.speed > 0.4, v = Math.min(1, sk.speed / 12);
    const ply = g && sk.surf && sk.surf.id === "wood";
    const r = +(0.55 + v * 0.75).toFixed(2), vol = +(Math.pow(v, 1.2) * 0.4).toFixed(2);
    this.set("roll", g && !ply ? vol : 0, r);
    this.set("ply", ply ? +(vol * 1.5).toFixed(2) : 0, r);
    const rail = live && sk.state === 2 ? sk.grind.rail.kind : null;
    const gr = +(0.8 + v * 0.35).toFixed(2);
    const kind = rail === "wood" ? "wood" : rail === "metal" || rail === "coping" ? "metal" : rail ? "stone" : null;
    for (const k of ["metal", "stone", "wood"]) this.set(k, kind === k ? 0.34 : 0, gr);
    const air = live && sk.state === 1 && sk.airT > 0.25;
    this.set("wind", air ? +Math.min(0.4, sk.v.length() * 0.03).toFixed(2) : live && sk.tow ? 0.24 : 0, 1);
  }
}
