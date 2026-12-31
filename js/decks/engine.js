/* The Decks: two turntables, a mixer and a memory.

   Everything that makes sound is in here, one sample at a time: the platters,
   the kills, the crossfader. It runs as an AudioWorklet in the browser and as
   a plain object in scripts/test-decks.js.

   A mix is kept as the moves that made it (each knob, on the millisecond it
   moved), never as audio. Playing the moves back through the same engine gives
   the same mix, from Club Copy's own streams. So a mix fits in a link. */
(function (root) {
  "use strict";

  /* What a move can be. The numbers are in people's links: add, never renumber. */
  var OP = { load: 0, play: 1, stop: 2, seek: 3, pitch: 4, hold: 5, drop: 6, nudge: 7, sync: 8, low: 9, mid: 10, high: 11, fader: 12, pull: 13, cue: 14, end: 15 };

  /* Low-pass or high-pass, 12 dB an octave. Two in a row make a clean crossover. */
  function Biquad(sr, hz, high) {
    var w = 2 * Math.PI * hz / sr, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al;
    this.b1 = (high ? -(1 + c) : 1 - c) / a0;
    this.b0 = Math.abs(this.b1) / 2;
    this.a1 = -2 * c / a0;
    this.a2 = (1 - al) / a0;
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  Biquad.prototype.run = function (x) {
    var y = this.b0 * x + this.b1 * this.x1 + this.b0 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x;
    this.y2 = this.y1; this.y1 = Math.abs(y) < 1e-18 ? 0 : y;
    return y;
  };
  function Split(sr) {
    var f = function (hz, high) { return [new Biquad(sr, hz, high), new Biquad(sr, hz, high)]; };
    this.lo = f(250, false); this.rest = f(250, true); this.mid = f(2500, false); this.hi = f(2500, true);
  }
  Split.prototype.run = function (x, l, m, h) {
    var r = this.rest[1].run(this.rest[0].run(x));
    return l * this.lo[1].run(this.lo[0].run(x)) + m * this.mid[1].run(this.mid[0].run(r)) + h * this.hi[1].run(this.hi[0].run(r));
  };

  function Deck(sr) {
    this.id = null;          /* track */
    this.pcm = null;         /* Int16, left right left right */
    this.src = sr;           /* its sample rate */
    this.len = 0;            /* seconds */
    this.beat = null;        /* [tempo, first beat] */
    this.pos = 0;            /* seconds */
    this.rate = 0;           /* 1 is 33 and a third */
    this.on = false;
    this.pitch = 1;
    this.sync = false;
    this.cue = 0;
    this.nudge = 0;
    this.held = null;        /* a hand on the record: how fast it is moving */
    this.pull = 0;           /* 1 going back, 2 waiting for the drop */
    this.wait = 0;
    this.armed = 0;          /* samples until a synced start comes in on the bar */
    this.kill = [1, 1, 1];
    this.eq = [1, 1, 1];
    this.split = [new Split(sr), new Split(sr)];
  }

  function Decks(sr) {
    this.sr = sr;
    this.frame = 0;
    this.decks = [new Deck(sr), new Deck(sr)];
    this.fader = 0.5;
    this.gains = [1, 1];
    this.pcm = {};
    this.log = null;         /* the moves, while recording */
    this.t0 = 0;
    this.plan = null;        /* the moves, while playing a mix back */
    this.at = 0;
    this.ready = null;
    this.ended = null;
    this.asked = null;
    this.k = { eq: 1 - Math.exp(-1 / (0.004 * sr)), hand: 1 - Math.exp(-1 / (0.004 * sr)), start: 1 - Math.exp(-1 / (0.05 * sr)), stop: 1 - Math.exp(-1 / (0.18 * sr)), back: 1 - Math.exp(-1 / (0.12 * sr)) };
  }
  var P = Decks.prototype;

  P.give = function (id, pcm, rate, beat) {
    this.pcm[id] = { pcm: pcm, rate: rate, beat: beat || null };
  };
  P.forget = function (keep) {
    for (var id in this.pcm) if (keep.indexOf(id) < 0) delete this.pcm[id];
  };

  /* How fast a deck has to turn to sit in time with the other one, allowing
     half and double time. 0 if there is nothing to follow. */
  function fold(own, other) {
    var best = 0;
    [0.5, 1, 2].forEach(function (m) {
      var r = other * m / own;
      if (!best || Math.abs(Math.log(r)) < Math.abs(Math.log(best.r))) best = { r: r, m: m };
    });
    return best;
  }
  P.match = function (i) {
    var d = this.decks[i], o = this.decks[1 - i];
    if (!d.beat || !o.beat || !o.pcm) return null;
    var f = fold(d.beat[0], o.beat[0] * o.pitch);
    return f.r > 0.84 && f.r < 1.19 ? f : null;
  };
  /* How far out of step, in seconds of this record. Minus is late. */
  P.off = function (i, m) {
    var d = this.decks[i], o = this.decks[1 - i];
    var a = (d.pos - d.beat[1]) * d.beat[0] / 60, b = (o.pos - o.beat[1]) * o.beat[0] / 60 * m, k = 1;
    if (m < 1) { a *= 2; b *= 2; k = 2; }
    var e = a - b;
    return (e - Math.round(e)) / k * 60 / d.beat[0];
  };
  P.snap = function (i) {
    var d = this.decks[i], f = d.sync && this.decks[1 - i].on ? this.match(i) : null;
    if (!f) return false;
    d.pitch = f.r;
    var to = d.pos - this.off(i, f.m);
    if (to < 0) to += 60 / d.beat[0];
    d.pos = to;
    return true;
  };

  /* A synced record comes in with the bar, not just the beat. Files start on
     the one, so bars are counted from there. A press that is a touch late
     goes straight in. */
  P.arm = function (i) {
    var d = this.decks[i], o = this.decks[1 - i], f = d.sync && o.on && !o.armed ? this.match(i) : null;
    d.armed = 0;
    if (!f) return;
    var own = Math.max(Math.ceil(-0.05 - d.beat[1] * d.beat[0] / 60), Math.round((d.pos - d.beat[1]) * d.beat[0] / 60)), beats = (o.pos - o.beat[1]) * o.beat[0] / 60 * f.m;
    var left = (((own - beats) % 4) + 4) % 4, sec = left * 60 / d.beat[0] / f.r;
    if (4 - left > 0.4) d.armed = Math.max(1, Math.round(sec * this.sr));
    d.pos = Math.max(0, d.beat[1] + own * 60 / d.beat[0]);
    if (!d.armed) d.pos += (4 - left) * 60 / d.beat[0];
    d.rate = d.armed ? 0 : f.r;
  };

  /* One move. v is whole numbers, because that is what fits in a link. */
  P.move = function (op, i, v) {
    var d = this.decks[i];
    if (op === OP.load) {
      var t = this.pcm[v];
      if (!t) return false;
      d.id = v; d.pcm = t.pcm; d.src = t.rate; d.len = t.pcm.length / 2 / t.rate; d.beat = t.beat;
      d.pos = 0; d.rate = 0; d.on = false; d.cue = 0; d.held = null; d.pull = 0; d.armed = 0; d.nudge = 0; d.pitch = 1;
      if (d.sync && !this.match(i)) d.sync = false;
      else if (d.sync) d.pitch = this.match(i).r;
    } else if (op === OP.play) {
      if (!d.pcm) return false;
      if (v != null) d.pos = v / 1000;
      d.on = true; d.pull = 0; d.armed = 0;
      this.arm(i);
    } else if (op === OP.stop) { d.on = false; d.pull = 0; d.armed = 0; }
    else if (op === OP.seek) { d.pos = Math.max(0, Math.min(d.len, v / 1000)); if (d.on) this.snap(i); }
    else if (op === OP.pitch) { d.pitch = v / 10000; d.sync = false; }
    else if (op === OP.hold) { d.held = v / 100; d.armed = 0; }
    else if (op === OP.drop) {
      if (v != null) d.pos = v / 1000;
      d.held = null; d.armed = 0;
      if (d.on) { d.rate = d.pitch; this.snap(i); }
    } else if (op === OP.nudge) d.nudge = v / 1000;
    else if (op === OP.sync) {
      d.sync = !!v && !!this.match(i);
      if (d.sync) { this.decks[1 - i].sync = false; d.pitch = this.match(i).r; if (d.on) this.snap(i); }
    } else if (op === OP.low) d.kill[0] = v / 100;
    else if (op === OP.mid) d.kill[1] = v / 100;
    else if (op === OP.high) d.kill[2] = v / 100;
    else if (op === OP.fader) this.fader = v / 1000;
    else if (op === OP.pull) { if (d.pcm && d.on) { d.pull = 1; d.armed = 0; } }
    else if (op === OP.cue) d.cue = Math.max(0, v / 1000);
    return true;
  };

  /* A move made now, by hand. */
  P.act = function (op, i, v) {
    var d = this.decks[i];
    if ((op === OP.play || op === OP.drop) && v == null && d.pcm) v = Math.round(d.pos * 1000);
    if (op !== OP.load && v != null) v = Math.round(v);
    if (this.move(op, i, v) && this.log) this.log.push([Math.round((this.frame - this.t0) / this.sr * 1000), i, op, v == null ? 0 : v]);
  };

  /* Recording starts with everything the way it stands. */
  P.record = function () {
    var self = this;
    this.t0 = this.frame;
    this.log = [[0, 0, OP.fader, Math.round(this.fader * 1000)]];
    this.decks.forEach(function (d, i) {
      if (!d.pcm) return;
      var put = function (op, v) { self.log.push([0, i, op, Math.round(v)]); };
      self.log.push([0, i, OP.load, d.id]);
      put(OP.pitch, d.pitch * 10000);
      put(OP.cue, d.cue * 1000);
      [OP.low, OP.mid, OP.high].forEach(function (op, n) { if (d.kill[n] !== 1) put(op, d.kill[n] * 100); });
      if (d.on && !d.armed) { put(OP.play, d.pos * 1000); put(OP.drop, d.pos * 1000); }   /* already up to speed */
      else put(OP.seek, d.pos * 1000);
    });
    this.decks.forEach(function (d, i) { if (d.sync) self.log.push([0, i, OP.sync, 1]); });
  };
  P.finish = function () {
    var log = this.log;
    this.log = null;
    if (log) log.push([Math.round((this.frame - this.t0) / this.sr * 1000), 0, OP.end, 0]);
    return log;
  };

  P.clear = function () {
    this.decks = [new Deck(this.sr), new Deck(this.sr)];
    this.fader = 0.5;
    this.plan = this.log = null;
    this.asked = null;
  };
  P.replay = function (plan) {
    this.clear();
    this.plan = plan;
    this.at = 0;
    this.t0 = this.frame;
  };

  /* Reading between the samples: eight points and a windowed sinc, so the hats
     keep their top end at any speed. */
  var TAPS = 8, STEPS = 2048, SINC = new Float32Array(TAPS * (STEPS + 1));
  (function () {
    for (var s = 0; s <= STEPS; s++) {
      var sum = 0, t, x, w;
      for (t = 0; t < TAPS; t++) {
        x = t - 3 - s / STEPS;
        w = Math.cos(Math.PI * x / (TAPS + 0.6));
        SINC[s * TAPS + t] = (Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w * w;
        sum += SINC[s * TAPS + t];
      }
      for (t = 0; t < TAPS; t++) SINC[s * TAPS + t] /= sum;
    }
  })();
  /* Hands on: stop following the mix and leave the records turning. */
  P.take = function () { this.plan = null; this.asked = null; };

  function sample(p, ch, n, x) {
    var i = Math.floor(x), row = Math.round((x - i) * STEPS) * TAPS, y = 0, t, at;
    for (t = 0; t < TAPS; t++) {
      at = i - 3 + t;
      if (at >= 0 && at < n) y += p[at * 2 + ch] * SINC[row + t];
    }
    return y / 32768;
  }

  P.run = function (L, R, from, to) {
    var sr = this.sr, k = this.k, i, n, j, d, o;
    for (n = from; n < to; n++) L[n] = R[n] = 0;
    /* In sync, a deck leans a little to stay on the beat, as a hand would.
       Worked out before either record moves, or one is a block ahead. */
    var lean = 0;
    for (i = 0; i < 2; i++) {
      d = this.decks[i]; o = this.decks[1 - i];
      var f = d.pcm && d.sync && d.on && !d.armed && o.on && !o.armed && o.held === null && !o.pull ? this.match(i) : null;
      if (f) { d.pitch = f.r; lean = Math.max(-0.02, Math.min(0.02, -2 * this.off(i, f.m))); }
    }
    for (i = 0; i < 2; i++) {
      d = this.decks[i];
      if (!d.pcm) continue;
      var target = d.on ? d.pitch * (1 + d.nudge + (d.sync ? lean : 0)) : 0, ease = d.on ? k.start : k.stop;
      if (d.held !== null) { target = d.held; ease = k.hand; }
      else if (d.pull === 1) { target = -9; ease = k.back; }
      else if (d.pull === 2) { target = 0; ease = k.hand; }
      else if (d.armed) { target = 0; ease = k.hand; }
      var frames = d.pcm.length / 2, step = d.src / sr;
      var want = i === 0 ? Math.min(1, 2 * (1 - this.fader)) : Math.min(1, 2 * this.fader);
      for (n = from; n < to; n++) {
        d.rate += (target - d.rate) * ease;
        this.gains[i] += (want - this.gains[i]) * k.eq;
        for (j = 0; j < 3; j++) d.eq[j] += (d.kill[j] - d.eq[j]) * k.eq;
        var x = d.pos * d.src, l = 0, r = 0;
        if (Math.abs(d.rate) > 1e-4) {
          /* A record that is barely moving barely sounds. */
          var hush = Math.min(1, Math.abs(d.rate) * 6);
          l = sample(d.pcm, 0, frames, x) * hush;
          r = sample(d.pcm, 1, frames, x) * hush;
        }
        L[n] += d.split[0].run(l, d.eq[0], d.eq[1], d.eq[2]) * this.gains[i];
        R[n] += d.split[1].run(r, d.eq[0], d.eq[1], d.eq[2]) * this.gains[i];
        d.pos += d.rate / sr;
      }
      if (d.armed) {
        d.armed -= to - from;
        if (d.armed <= 0) { d.armed = 0; d.rate = d.pitch; this.snap(i); }
      }
      if (d.pull === 1 && d.pos <= d.cue) { d.pos = d.cue; d.pull = 2; d.wait = 0.45 * sr; }
      else if (d.pull === 2) {
        d.wait -= to - from;
        if (d.wait <= 0) { d.pull = 0; d.pos = d.cue; d.rate = d.pitch; this.snap(i); }
      }
      if (d.pos < 0) { d.pos = 0; if (d.rate < 0) d.rate = 0; }
      if (d.pos >= d.len) { d.pos = d.len; d.on = false; d.rate = 0; d.pull = 0; }
    }
    for (n = from; n < to; n++) {        /* two loud records must not crackle */
      L[n] = soft(L[n] * 0.72); R[n] = soft(R[n] * 0.72);
    }
    this.frame += to - from;
  };
  function soft(x) {
    var a = Math.abs(x);
    if (a <= 0.7) return x;
    return (x < 0 ? -1 : 1) * (0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3));
  }

  /* Fill a block. Moves being played back land on their own sample. While a
     record is still on its way, the mix holds its breath. */
  P.fill = function (L, R) {
    var n = L.length, done = 0;
    while (this.plan && done < n) {
      var e = this.plan[this.at];
      if (!e) { this.plan = null; break; }
      var due = this.t0 + Math.round(e[0] / 1000 * this.sr) - this.frame;
      if (due > n - done) break;
      if (due > 0) { this.run(L, R, done, done + due); done += due; }
      if (e[2] === OP.end) {
        this.plan = null;
        this.decks[0].on = this.decks[1].on = false;
        this.ended = true;
        break;
      }
      if (e[2] === OP.load && !this.pcm[e[3]]) {
        for (var q = done; q < n; q++) L[q] = R[q] = 0;
        this.t0 += n - done;
        this.frame += n - done;
        this.asked = e[3];
        return;
      }
      this.asked = null;
      this.move(e[2], e[1], e[3]);
      this.at++;
    }
    if (done < n) this.run(L, R, done, n);
  };

  P.state = function () {
    return {
      t: (this.frame - this.t0) / this.sr,
      rec: !!this.log, mix: !!this.plan, asked: this.asked, fader: this.fader,
      decks: this.decks.map(function (d) {
        return { id: d.id, pos: d.pos, rate: d.rate, on: d.on, pitch: d.pitch, sync: d.sync, cue: d.cue, kill: d.kill.slice(), pull: d.pull, armed: d.armed > 0, held: d.held !== null, len: d.len };
      })
    };
  };

  var api = { Decks: Decks, OP: OP, fold: fold };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CCDecksEngine = api;

  if (typeof registerProcessor === "function") {
    registerProcessor("club-copy-decks", class extends AudioWorkletProcessor {
      constructor() {
        super();
        var d = this.d = new Decks(sampleRate), port = this.port;
        this.n = 0;
        port.onmessage = function (e) {
          var m = e.data;
          if (m.give) d.give(m.give, m.pcm, m.rate, m.beat);
          else if (m.act) d.act(m.act[0], m.act[1], m.act[2]);
          else if (m.keep) d.forget(m.keep);
          else if (m.record) d.record();
          else if (m.finish) port.postMessage({ mix: d.finish() });
          else if (m.replay) d.replay(m.replay);
          else if (m.take) d.take();
          else if (m.clear) d.clear();
        };
      }
      process(inputs, outputs) {
        var o = outputs[0];
        this.d.fill(o[0], o[1] || o[0]);
        if (this.d.ended) { this.d.ended = null; this.port.postMessage({ ended: true }); }
        if (++this.n % 8 === 0) this.port.postMessage({ state: this.d.state(), at: currentTime });
        return true;
      }
    });
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
