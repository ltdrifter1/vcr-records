/* The Decks: the page around the engine. Fetching records, drawing them,
   hands on the platters, and mixes to and from links. */
(function () {
  "use strict";
  var E = window.CCDecksEngine, OP = E.OP, K = window.CCKeys, M = window.CCMix, P = window.VCRPlayer;
  var root = document.querySelector("[data-decks]");
  var AC = window.AudioContext || window.webkitAudioContext;
  var q = function (s, el) { return (el || document).querySelector(s); };
  var all = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var clock = function (s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  var MIXES = "cc.mixes", RATE = 44100, DEEP = 100;     /* pictures of the sound, a hundred to the second */
  var small = window.matchMedia("(pointer: coarse)").matches;

  var tracks = {}, box = [], ctx = null, node = null, starting = null;
  var pics = {}, given = {}, coming = {};               /* by track */
  var st = null, stAt = 0, wants = [null, null];
  var decks = all(".dk-deck").map(function (el) {
    var d = { el: el, img: {} };
    all("[data-dk]", el).forEach(function (x) { d[x.getAttribute("data-dk")] = x; });
    return d;
  });
  var fader = q("[data-fader]"), say = q("[data-say]"), rec = q("[data-rec]"), mixBox = q("[data-dk-mix]");
  var shared = null, last = null, show = "all", kept = [];

  function tell(t, bad) { say.textContent = t; say.classList.toggle("is-bad", !!bad); }
  function live(i) { return st && st.decks[i]; }
  function post(m, t) { if (node) node.port.postMessage(m, t || []); }
  function act(op, i, v) {
    if (st && st.mix) { tell("The mix is playing. Press Take over to put your hands on it."); return; }
    post({ act: [op, i, v] });
  }

  /* ---- Power ---- */
  function power() {                                     /* call it inside the click, or a phone stays silent */
    if (!AC || !window.AudioWorkletNode || !window.isSecureContext) { tell("This browser cannot run the decks. Try a newer one.", true); return Promise.reject(new Error("no worklet")); }
    if (!ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
      ctx = new AC({ sampleRate: RATE, latencyHint: "interactive" });
      starting = ctx.audioWorklet.addModule("/js/decks/engine.js?v=" + root.getAttribute("data-v")).then(function () {
        node = new AudioWorkletNode(ctx, "club-copy-decks", { numberOfInputs: 0, outputChannelCount: [2] });
        node.connect(ctx.destination);
        node.port.onmessage = heard;
      });
    }
    if (ctx.state !== "running") ctx.resume();
    return starting;
  }
  function heard(e) {
    var m = e.data;
    if (m.state) {
      var was = st;
      st = m.state;
      stAt = m.at;
      var on = st.decks[0].on || st.decks[1].on;
      if (on !== !!window.CC_DECKS_ON) { window.CC_DECKS_ON = on; hush(); if (on && P && P.getState && P.getState().playing) P.pause(); }
      if (st.mix) stock();
      if (!was || was.mix !== st.mix || was.rec !== st.rec || [0, 1].some(function (i) { return was.decks[i].id !== st.decks[i].id || was.decks[i].on !== st.decks[i].on || Math.abs(was.decks[i].pitch - st.decks[i].pitch) > 0.004; })) { faces(); shelf(); }
    } else if (m.mix) recorded(m.mix);
    else if (m.ended) { if (st) st.mix = false; tell("That was the mix. The records are still on the decks: carry on."); mixCard(); }
  }
  /* The desk puts the iPod away while the decks are turning. */
  function hush() {
    var desk = window.CCDesk || (window.CC_FRAMED && window.parent.CCDesk);
    if (desk && desk.hush) desk.hush();
  }
  window.addEventListener("vcr:player", function (e) {
    if (e.detail && e.detail.playing && window.CC_DECKS_ON) stop();
  });
  function stop() {
    if (st && st.mix) post({ take: 1 });
    post({ act: [OP.stop, 0] });
    post({ act: [OP.stop, 1] });
  }
  window.CCDecks = { stop: stop, now: function () {       /* for the Visuals: the record you hear most */
    var i = lead(), s = i >= 0 && st.decks[i], t = s && tracks[s.id];
    if (!t) return null;
    var r = t.release;
    return { decks: true, id: t.id, title: t.title, artist: r.artist, art: "/" + String(r.cover).replace(/^\//, ""), release: r.id, len: s.len, on: s.on, rate: s.rate, pos: Math.max(0, s.pos + s.rate * Math.min(0.2, Math.max(0, ctx.currentTime - stAt))) };
  } };

  /* ---- Records ---- */
  function pull(id) {                                    /* fetch, decode, hand to the engine */
    if (given[id]) return Promise.resolve();
    if (coming[id]) return coming[id];
    var t = tracks[id];
    if (!t) return Promise.reject(new Error("unknown"));
    var said = function (p) { if (wants.indexOf(id) >= 0 || (st && st.asked === id)) tell("Getting " + t.title + (p ? " " + p + "%" : "…")); };
    said();
    coming[id] = fetch("/api/bandcamp-stream?r=" + encodeURIComponent(t.release.id) + "&t=" + encodeURIComponent(id) + "&pipe=1").then(function (r) {
      if (!r.ok || !r.body) throw new Error("stream " + r.status);
      /* A stream says how long it is, or we know: 128 kbit is 16,000 bytes a second. */
      var size = Number(r.headers.get("content-length")) || t.duration * 16000, got = 0, parts = [], read = r.body.getReader();
      return read.read().then(function on(x) {
        if (x.done) return new Blob(parts).arrayBuffer();
        parts.push(x.value);
        got += x.value.length;
        said(Math.min(99, Math.round(got / size * 100)));
        return read.read().then(on);
      });
    }).then(function (buf) {
      var rate = small && t.duration > 420 ? 24000 : RATE;     /* long ones, on a phone: save memory */
      var off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, rate);
      return new Promise(function (ok, no) { var p = off.decodeAudioData(buf, ok, no); if (p && p.then) p.then(ok, no); });
    }).then(function (a) { return press(id, a); }).then(function (pcm) {
      post({ give: id, pcm: pcm.data, rate: pcm.rate, beat: t.beat || null }, [pcm.data.buffer]);
      given[id] = true;
      delete coming[id];
    }).catch(function (err) {
      delete coming[id];
      tell("Could not get " + t.title + ". Try it again, or another one.", true);
      throw err;
    });
    return coming[id];
  }
  /* To 16 bits, half the memory, and a picture of it: the bass and everything. */
  function press(id, a) {
    var n = a.length, L = a.getChannelData(0), R = a.numberOfChannels > 1 ? a.getChannelData(1) : L;
    var out = new Int16Array(n * 2), hop = a.sampleRate / DEEP, bins = Math.ceil(n / hop);
    var top = new Uint8Array(bins), low = new Uint8Array(bins), k = 1 - Math.exp(-2 * Math.PI * 140 / a.sampleRate), l1 = 0, l2 = 0, i = 0;
    return new Promise(function (done) {
      (function some() {
        var end = Math.min(n, i + 1500000);
        for (; i < end; i++) {
          var x = L[i], y = R[i], m = (x + y) / 2, b = i / hop | 0;
          out[i * 2] = x > 1 ? 32767 : x < -1 ? -32767 : x * 32767;
          out[i * 2 + 1] = y > 1 ? 32767 : y < -1 ? -32767 : y * 32767;
          l1 += (m - l1) * k; l2 += (l1 - l2) * k;
          var u = Math.min(255, Math.abs(m) * 255), v = Math.min(255, Math.abs(l2) * 380);
          if (u > top[b]) top[b] = u;
          if (v > low[b]) low[b] = v;
        }
        if (i < n) { setTimeout(some, 0); return; }
        pics[id] = { top: top, low: low, len: n / a.sampleRate };
        done({ data: out, rate: a.sampleRate });
      })();
    });
  }
  function tidy(keep) {
    keep = keep.filter(Boolean);
    Object.keys(given).forEach(function (id) { if (keep.indexOf(id) < 0) { delete given[id]; delete pics[id]; } });
    post({ keep: keep });
  }

  function load(i, id) {
    if (st && st.mix) { act(); return; }
    wants[i] = id;
    decks[i].el.classList.add("is-busy");
    power().then(function () { return pull(id); }).then(function () {
      if (wants[i] !== id) return;
      act(OP.load, i, id);
      var t = tracks[id], c = Math.max(0, t.beat ? t.beat[1] : 0);
      act(OP.cue, i, c * 1000);
      act(OP.seek, i, c * 1000);
      var o = live(1 - i), other = o && tracks[o.id], m = other && K.compare(riding(1 - i), t);
      if (other && t.beat && other.beat && m.rate > 0.84 && m.rate < 1.19) act(OP.sync, i, 1);
      wants[i] = null;
      if (window.innerWidth <= 860) root.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      tidy([id, o && o.id, wants[1 - i]]);
      tell(!other ? t.title + " is on deck " + "AB"[i] + ". Press Play, then find something that fits."
        : !t.beat ? t.title + " has no beat we could measure. This one is by ear."
        : m.rate > 0.84 && m.rate < 1.19 && other.beat ? "Synced. Press Play and it comes in on the bar."
        : other.title + " and " + t.title + " are too far apart to sync.");
    }).catch(function () { if (wants[i] === id) wants[i] = null; }).then(function () { decks[i].el.classList.toggle("is-busy", !!wants[i]); });
  }
  /* A deck's record at the speed it is turning. */
  function riding(i) {
    var d = live(i), t = d && tracks[d.id];
    return t ? { bpm: t.bpm, beat: t.beat, key: t.key, rate: d.pitch } : null;
  }
  function lead() {                                      /* the deck a new record has to fit */
    if (!st) return -1;
    var on = [0, 1].filter(function (i) { return st.decks[i].on; });
    if (on.length === 2) return st.fader < 0.5 ? 0 : 1;
    if (on.length) return on[0];
    return st.decks[0].id ? 0 : st.decks[1].id ? 1 : -1;
  }

  /* ---- What each deck says ---- */
  function faces() {
    decks.forEach(function (d, i) {
      var s = live(i), t = s && tracks[s.id];
      d.el.classList.toggle("is-on", !!(s && s.on));
      if (d.shown !== (s && s.id)) {
        d.shown = s && s.id;
        d.title.textContent = t ? t.title : "Empty";
        d.title.href = t ? t.release.page : "/library";
        d.by.textContent = t ? t.release.artist + ", " + t.release.catalogue : "Pick a record below";
        d.label.hidden = !t;
        if (t) d.label.src = "/" + String(t.release.coverThumb || t.release.cover).replace(/^\//, "");
        d.key.textContent = t && t.key ? K.WHEEL[t.key] + " " + t.key : "";
        over(i);
      }
    });
    rec.setAttribute("aria-pressed", st && st.rec ? "true" : "false");
    rec.disabled = !!(st && st.mix);
    root.classList.toggle("is-mix", !!(st && st.mix));
    if (shared) mixCard();
  }
  function colours() {
    var c = getComputedStyle(document.documentElement), g = function (n, f) { return c.getPropertyValue(n).trim() || f; };
    return { ink: g("--ink", "#000"), page: g("--page", "#fff"), soft: g("--line-2", "#808080"), hair: g("--line", "#d5d5d5") };
  }
  var tint = colours();
  new MutationObserver(function () { tint = colours(); decks.forEach(function (d, i) { over(i); }); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  function fit(c) {
    var r = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return r;
  }
  function over(i) {                                     /* the whole record in a strip */
    var c = decks[i].over, r = fit(c), g = c.getContext("2d"), s = live(i), p = s && pics[s.id];
    g.clearRect(0, 0, c.width, c.height);
    if (!p) return;
    g.fillStyle = tint.soft;
    for (var x = 0; x < c.width; x += 3 * r) {
      var a = Math.floor(x / c.width * p.top.length), b = Math.max(a + 1, Math.floor((x + 3 * r) / c.width * p.top.length)), m = 0;
      for (; a < b; a++) if (p.top[a] > m) m = p.top[a];
      var h = Math.max(r, m / 255 * c.height);
      g.fillRect(x, (c.height - h) / 2, 2 * r, h);
    }
    decks[i].strip = g.getImageData(0, 0, c.width || 1, c.height || 1);
  }

  /* ---- Every frame ---- */
  var waves = all("[data-wave]"), was = [-1, -1];
  function frame() {
    requestAnimationFrame(frame);
    if (!st || document.hidden) return;
    var ago = Math.min(0.2, Math.max(0, ctx.currentTime - stAt));
    st.decks.forEach(function (s, i) {
      var d = decks[i], t = tracks[s.id], pos = Math.max(0, s.pos + s.rate * ago);
      if (!t) { if (was[i] !== -1) { was[i] = -1; var w0 = waves[i]; w0.getContext("2d").clearRect(0, 0, w0.width, w0.height); } return; }
      d.disc.style.transform = "rotate(" + (pos * 200 % 360).toFixed(1) + "deg)";     /* 33 and a third */
      put(d.time, clock(pos) + " / " + clock(s.len));
      var bpm = K.tempo(t);
      put(d.bpm, bpm ? (t.beat ? "" : "~") + (bpm * s.pitch).toFixed(1) + " BPM" : "By ear");
      put(d.pct, (Math.abs(s.pitch - 1) < 0.0005 ? "" : s.pitch > 1 ? "+" : "−") + Math.abs((s.pitch - 1) * 100).toFixed(1) + "%");
      if (document.activeElement !== d.pitch || s.sync) d.pitch.value = Math.round((s.pitch - 1) * 10000);
      press2(q('[data-do="play"]', d.el), s.on);
      q('[data-do="play"]', d.el).classList.toggle("is-armed", s.armed);
      press2(q('[data-do="sync"]', d.el), s.sync);
      all("[data-kill]", d.el).forEach(function (b, n) { press2(b, s.kill[n] < 0.5); });
      if (d.strip && pics[s.id]) {
        var g = d.over.getContext("2d"), x = Math.round(pos / s.len * d.over.width), r = d.over.width / d.over.clientWidth;
        g.putImageData(d.strip, 0, 0);
        g.fillStyle = tint.ink;
        g.fillRect(x - r, 0, 2 * r, d.over.height);
      }
      if (was[i] !== pos + s.pitch) { was[i] = pos + s.pitch; wave(i, t, s, pos); }
    });
    if (st.mix || document.activeElement !== fader) fader.value = Math.round(st.fader * 1000);
    if (st.rec) put(q("span", rec), "Stop " + clock(st.t));
    else put(q("span", rec), "Record a mix");
    if (st.rec && st.t > 3600) post({ finish: 1 });
    if (st.mix) nowOn();
  }
  function put(el, t) { if (el.textContent !== t) el.textContent = t; }
  function press2(b, on) { on = on ? "true" : "false"; if (b.getAttribute("aria-pressed") !== on) b.setAttribute("aria-pressed", on); }

  /* The groove under the needle: four seconds either side, with the beats
     marked, drawn at the speed it is turning so two in time line up. */
  function wave(i, t, s, pos) {
    var c = waves[i], r = fit(c), g = c.getContext("2d"), p = pics[s.id], W = c.width, H = c.height, x;
    g.clearRect(0, 0, W, H);
    if (!p) return;
    var secs = (small ? 5 : 8) * s.pitch, per = secs / W, step = Math.max(1, Math.round(r));
    if (t.beat) {
      var gap = 60 / t.beat[0], n = Math.ceil((pos - secs / 2 - t.beat[1]) / gap);
      for (; ; n++) {
        var at = t.beat[1] + n * gap;
        x = (at - pos) / per + W / 2;
        if (x > W || at > s.len) break;
        if (at < -0.05) continue;
        var bar = n % 4 === 0;
        g.fillStyle = bar ? tint.soft : tint.hair;
        g.fillRect(Math.round(x), 0, bar ? 2 * r : r, H);
      }
    }
    for (var pass = 0; pass < 2; pass++) {
      var src = pass ? p.low : p.top;
      g.fillStyle = pass ? tint.ink : tint.soft;
      for (x = 0; x < W; x += step) {
        var a = Math.floor((pos + (x - W / 2) * per) * DEEP), b = Math.max(a + 1, Math.floor((pos + (x + step - W / 2) * per) * DEEP)), m = 0;
        for (a = Math.max(0, a); a < b && a < src.length; a++) if (src[a] > m) m = src[a];
        if (!m) continue;
        var h = m / 255 * (H - 4 * r);
        if (i) g.fillRect(x, 0, step, h); else g.fillRect(x, H - h, step, h);       /* back to back, kick against kick */
      }
    }
  }

  /* ---- Hands ---- */
  function press3(i, what) {
    var s = live(i), t = s && tracks[s.id];
    if (!t) { tell("Deck " + "AB"[i] + " is empty. Pick a record from the box."); return; }
    power();
    if (what === "play") {
      act(s.on ? OP.stop : OP.play, i);
      if (!s.on && !st.mix && !st.rec) tell(live(1 - i).on ? "Both running. Bring it in with the crossfader." : t.title + " is on. The box below shows what fits it.");
    }
    else if (what === "cue") {
      if (s.on) { act(OP.stop, i); act(OP.seek, i, s.cue * 1000); }
      else { act(OP.cue, i, s.pos * 1000); tell("Cue set at " + clock(s.pos) + "."); }
    } else if (what === "pull") { if (s.on) act(OP.pull, i, 0); else act(OP.seek, i, s.cue * 1000); }
    else if (what === "sync") {
      if (s.sync) { act(OP.sync, i, 0); return; }
      var o = live(1 - i), ot = o && tracks[o.id];
      if (!ot) { tell("Sync needs a record on the other deck."); return; }
      if (!t.beat || !ot.beat) { tell("There is no beat grid for " + (t.beat ? ot : t).title + ". By ear, with the pitch."); return; }
      var r = K.speed(riding(1 - i), t);
      if (r < 0.84 || r > 1.19) { tell(Math.round(K.tempo(t)) + " and " + Math.round(K.tempo(ot) * o.pitch) + " BPM are too far apart to sync."); return; }
      act(OP.sync, i, 1);
    }
  }
  decks.forEach(function (d, i) {
    d.el.addEventListener("click", function (e) {
      var b = e.target.closest("[data-do]"), k = e.target.closest("[data-kill]");
      if (b) press3(i, b.getAttribute("data-do"));
      if (k) { var n = Number(k.getAttribute("data-kill")); act([OP.low, OP.mid, OP.high][n], i, k.getAttribute("aria-pressed") === "true" ? 100 : 0); }
    });
    d.pitch.addEventListener("input", function () { act(OP.pitch, i, 10000 + Number(d.pitch.value)); });
    d.pitch.addEventListener("dblclick", function () { act(OP.pitch, i, 10000); });
    all("[data-bend]", d.el).forEach(function (b) {
      var v = Number(b.getAttribute("data-bend")) * 25, off = function () { if (b._on) { b._on = false; act(OP.nudge, i, 0); } };
      b.addEventListener("pointerdown", function (e) { if (b.setPointerCapture) b.setPointerCapture(e.pointerId); b._on = true; if (live(i) && live(i).sync) act(OP.sync, i, 0); act(OP.nudge, i, v); });
      ["pointerup", "pointercancel", "lostpointercapture", "blur"].forEach(function (n) { b.addEventListener(n, off); });
      b.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && !b._on) { b._on = true; act(OP.nudge, i, v); } });
      b.addEventListener("keyup", off);
      b.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    });
    d.over.addEventListener("click", function (e) {
      var s = live(i), r = d.over.getBoundingClientRect();
      if (s && s.id) act(OP.seek, i, (e.clientX - r.left) / r.width * s.len * 1000);
    });

    /* A finger on the record. How far it turned, over how long, is its speed. */
    var h = null, still = 0;
    var angle = function (e) { var r = d.platter.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
    d.platter.addEventListener("pointerdown", function (e) {
      if (!live(i) || !live(i).id || (st && st.mix)) return;
      e.preventDefault();
      d.platter.setPointerCapture(e.pointerId);
      h = { a: angle(e), t: performance.now(), turn: 0 };
      d.el.classList.add("is-held");
      act(OP.hold, i, 0);
    });
    d.platter.addEventListener("pointermove", function (e) {
      if (!h) return;
      var a = angle(e), t = performance.now(), da = a - h.a;
      if (da > 180) da -= 360; if (da < -180) da += 360;
      h.turn += da; h.a = a;
      if (t - h.t < 24) return;
      act(OP.hold, i, Math.max(-1200, Math.min(1200, h.turn / 200 / ((t - h.t) / 1000) * 100)));
      h.turn = 0; h.t = t;
      clearTimeout(still);
      still = setTimeout(function () { if (h) act(OP.hold, i, 0); }, 60);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (n) {
      d.platter.addEventListener(n, function () {
        if (!h) return;
        h = null;
        clearTimeout(still);
        d.el.classList.remove("is-held");
        act(OP.drop, i);
      });
    });
  });
  var fading = 0;
  fader.addEventListener("input", function () {
    if (fading) return;                                  /* thirty moves a second is plenty */
    fading = setTimeout(function () { fading = 0; act(OP.fader, 0, Number(fader.value)); }, 33);
  });
  fader.addEventListener("change", function () { act(OP.fader, 0, Number(fader.value)); });

  var KEYS = { KeyQ: [0, "play"], KeyW: [0, "cue"], KeyE: [0, "sync"], KeyR: [0, "pull"], KeyU: [1, "play"], KeyI: [1, "cue"], KeyO: [1, "sync"], KeyP: [1, "pull"] };
  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest("input:not([type=range]), textarea, dialog"))) return;
    if (KEYS[e.code]) { e.preventDefault(); if (!e.repeat) press3(KEYS[e.code][0], KEYS[e.code][1]); return; }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !(e.target.closest && e.target.closest("input"))) {
      e.preventDefault();
      if (st) act(OP.fader, 0, Math.max(0, Math.min(1000, Math.round(st.fader * 1000) + (e.key === "ArrowLeft" ? -50 : 50))));
      return;
    }
    if (e.code === "Space" && !(e.target.closest && e.target.closest("button, a, summary"))) {
      e.preventDefault();
      e.stopImmediatePropagation();                      /* not the iPod's, in here */
      var i = lead();
      if (i >= 0) press3(i, "play");
    }
  }, true);

  /* ---- The record box ---- */
  var list = q("[data-list]"), find = q("#dkFind");
  function row(t, c) {
    var li = document.createElement("li");
    li.className = "dk-row" + (c && c.fit === 2 ? " is-fit" : "");
    var img = new Image(40, 40);
    img.loading = "lazy";
    img.alt = "";
    img.src = "/" + String(t.release.coverThumb || t.release.cover).replace(/^\//, "");
    var words = document.createElement("span");
    words.className = "dk-words";
    var b = document.createElement("b"), by = document.createElement("span");
    b.textContent = t.title;
    by.textContent = t.release.artist + ", " + t.release.catalogue;
    words.append(b, by);
    var nums = document.createElement("span");
    nums.className = "dk-nums";
    nums.textContent = [t.bpm || "by ear", t.key ? K.WHEEL[t.key] : ""].filter(Boolean).join("  ");
    var tag = document.createElement("span");
    tag.className = "dk-fit";
    tag.textContent = c ? ["", "In time", "Fits"][c.fit] : "";
    li.append(img, words, tag, nums);
    ["A", "B"].forEach(function (n, i) {
      var k = document.createElement("button");
      k.type = "button";
      k.className = "btn";
      k.textContent = n;
      k.setAttribute("aria-label", "Put " + t.title + " on deck " + n);
      k.disabled = !!(live(i) && live(i).id === t.id);
      k.addEventListener("click", function () { load(i, t.id); });
      li.append(k);
    });
    return li;
  }
  function shelf() {
    var l = lead(), ride = l >= 0 ? riding(l) : null, on = st ? st.decks.map(function (d) { return d.id; }) : [];
    var words = find.value.trim().toLowerCase(), crate = window.CCCrate ? CCCrate.list() : [];
    var set = show === "crate" ? crate.map(function (id) { return tracks[id]; }).filter(Boolean) : box;
    var rows = set.filter(function (t) { return !words || (t.title + " " + t.release.title + " " + t.release.artist + " " + t.release.catalogue + " " + t.release.genre).toLowerCase().indexOf(words) >= 0; })
      .map(function (t) { return { t: t, c: ride && on.indexOf(t.id) < 0 ? K.compare(ride, t) : null }; });
    if (show === "fits") rows = rows.filter(function (x) { return x.c && x.c.fit; });
    if (ride) rows.sort(function (a, b) { return (b.c ? b.c.fit : -1) - (a.c ? a.c.fit : -1) || (a.c ? a.c.cost : 0) - (b.c ? b.c.cost : 0); });
    var focus = document.activeElement && list.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") : null;
    list.textContent = "";
    rows.forEach(function (x) { list.append(row(x.t, x.c)); });
    if (!rows.length) {
      var li = document.createElement("li");
      li.className = "dk-none";
      li.textContent = show === "crate" && !crate.length ? "Your crate is empty. Put tunes in it from any record page."
        : show === "fits" && !ride ? "Put a record on a deck first, and this shows what goes with it." : "Nothing here by that name.";
      list.append(li);
    }
    if (focus) all("button", list).forEach(function (b) { if (b.getAttribute("aria-label") === focus) b.focus({ preventScroll: true }); });
  }
  find.addEventListener("input", shelf);
  function showing(v) {
    show = v;
    all("[data-show]").forEach(function (b) { press2(b, b.getAttribute("data-show") === v); });
    shelf();
  }
  q(".dk-filter").addEventListener("click", function (e) { var b = e.target.closest("[data-show]"); if (b) showing(b.getAttribute("data-show")); });
  window.addEventListener("cc:crate", function () { if (show === "crate") shelf(); });

  /* ---- Mixes ---- */
  rec.addEventListener("click", function () {
    if (st && st.rec) { post({ finish: 1 }); return; }
    if (!st || (!st.decks[0].id && !st.decks[1].id)) { tell("Put a record on a deck first."); return; }
    power().then(function () { post({ record: 1 }); tell("Recording your moves. Press Stop when you are done."); });
  });
  function saved() { try { var a = JSON.parse(localStorage.getItem(MIXES) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function keep(a) { try { localStorage.setItem(MIXES, JSON.stringify(a.slice(0, 30))); } catch (e) {} mine(); }
  function recorded(log) {
    var len = log[log.length - 1][0] / 1000, on = M.tracklist(log, OP);
    if (!on.length || len < 5) { tell("Too short to keep. Play something while it records."); return; }
    shared = { name: "", log: log, mine: true, when: Date.now() };
    M.toText("", log).then(function (text) {
      shared.text = text;
      keep([{ name: "", text: text, len: len, n: on.length, when: shared.when }].concat(saved()));
      tell("Got it. Give it a name and send it.");
      mixCard();
      mixBox.scrollIntoView({ block: "nearest" });
    });
  }
  function address(text) { return location.origin + "/decks#m=" + text; }

  function mixCard() {
    if (!shared) { mixBox.hidden = true; return; }
    var log = shared.log, len = log[log.length - 1][0] / 1000, on = M.tracklist(log, OP), going = !!(st && st.mix);
    var h = document.createElement("h2"), p = document.createElement("p"), keys = document.createElement("div"), ol = document.createElement("ol");
    var key = function (label, fn, solid) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "btn" + (solid ? " btn-solid" : "");
      b.textContent = label;
      b.addEventListener("click", fn);
      keys.append(b);
      return b;
    };
    var typing = q("input", mixBox), held = typing && document.activeElement === typing;
    if (held) return;
    h.textContent = shared.name ? shared.name : shared.mine ? "Your mix" : "A mix on the decks";
    p.textContent = on.length + (on.length === 1 ? " record, " : " records, ") + clock(len);
    keys.className = "lead-keys";
    if (going) { key("Take over", function () { post({ take: 1 }); tell("It is yours. Carry on from here."); }, true); key("Stop", stop); }
    else key(shared.mine ? "Play it back" : "Play the mix", play, true);
    if (!going) key("Share", function () {
      window.CCShare.open({ title: (shared.name || "A mix") + ", on the Club Copy decks", url: address(shared.text), note: "The link holds the moves, so it is long. Paste it whole." });
    });
    if (!going) key("Close", function () { shared = null; mixCard(); if (/^#m=/.test(location.hash)) history.replaceState(null, "", "/decks"); });
    ol.className = "dk-tracks";
    on.forEach(function (x) {
      var t = tracks[x.id], li = document.createElement("li"), time = document.createElement("time"), a = document.createElement("a"), by = document.createElement("span");
      li.setAttribute("data-from", x.at);
      time.textContent = clock(x.at);
      a.textContent = t ? t.title : "A record no longer here";
      if (t) a.href = t.release.page;
      by.textContent = t ? t.release.artist : "";
      li.append(time, a, by);
      var f = t && t.release.formats && t.release.formats.digital;
      if (f && f.sku && Number(f.price) > 0) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-small";
        b.textContent = "Buy $" + (Number(f.price) % 1 ? Number(f.price).toFixed(2) : Number(f.price));
        ["release|" + t.release.id, "sku|" + f.sku, "name|" + t.release.title + ": Digital", "price|" + f.price, "image|/" + String(t.release.cover).replace(/^\//, "")].forEach(function (v) { v = v.split("|"); b.setAttribute(v[0] === "release" ? "data-add-release" : "data-" + v[0], v.slice(1).join("|")); });
        li.append(b);
      }
      ol.append(li);
    });
    mixBox.textContent = "";
    mixBox.append(h, p);
    if (shared.mine && !going) {
      var l = document.createElement("label"), inp = document.createElement("input");
      l.className = "dk-title";
      l.textContent = "Name it ";
      inp.maxLength = 40;
      inp.value = shared.name;
      inp.placeholder = "Sunday, back room";
      inp.addEventListener("change", function () {
        shared.name = inp.value.trim();
        M.toText(shared.name, shared.log).then(function (text) {
          var a = saved(), x = a.filter(function (y) { return y.when === shared.when; })[0];
          shared.text = text;
          if (x) { x.name = shared.name; x.text = text; keep(a); }
          inp.blur();
          mixCard();
        });
      });
      l.append(inp);
      mixBox.append(l);
    }
    mixBox.append(keys, ol);
    mixBox.hidden = false;
    kept = all("li", ol);
  }
  function nowOn() {
    var i = -1;
    kept.forEach(function (li, n) { if (st.t >= Number(li.getAttribute("data-from"))) i = n; });
    kept.forEach(function (li, n) { li.classList.toggle("is-on", n === i); });
    if (!st.asked) put(say, "Playing " + (shared && shared.name ? shared.name : "the mix") + ", " + clock(st.t));
  }
  function play() {
    var lost = shared.log.filter(function (e) { return e[2] === OP.load && !tracks[e[3]]; });
    if (lost.length) { tell("This mix uses a record that is no longer here, so it cannot be played.", true); return; }
    power().then(function () { post({ replay: shared.log }); if (P && P.pause && P.getState().playing) P.pause(); });
  }
  /* While a mix plays: what is on, what it is waiting for, and the next one. */
  function stock() {
    if (!shared) return;
    var next = shared.log.filter(function (e) { return e[2] === OP.load && e[0] / 1000 >= st.t - 0.05; }).map(function (e) { return e[3]; });
    var need = [st.asked].concat(next.slice(0, st.t < 0.1 ? 2 : 1)).filter(Boolean);
    need.forEach(function (id) { if (!given[id] && !coming[id]) pull(id).catch(function () { if (st && st.asked === id) stop(); }); });
    if (last !== st.decks[0].id + "|" + st.decks[1].id) {
      last = st.decks[0].id + "|" + st.decks[1].id;
      tidy(need.concat(st.decks[0].id, st.decks[1].id, next.slice(0, 2)));
    }
  }
  function mine() {
    var a = saved(), ol = q("[data-mixes]");
    q("[data-mine]").hidden = !a.length;
    ol.textContent = "";
    a.forEach(function (x) {
      var li = document.createElement("li"), w = document.createElement("span"), b = document.createElement("b"), s = document.createElement("span");
      li.className = "dk-row dk-row--mix";
      w.className = "dk-words";
      b.textContent = x.name || "Untitled";
      s.textContent = x.n + (x.n === 1 ? " record, " : " records, ") + clock(x.len) + ", " + new Date(x.when).toLocaleDateString(undefined, { day: "numeric", month: "short" });
      w.append(b, s);
      var open = document.createElement("button"), bin = document.createElement("button");
      open.type = bin.type = "button";
      open.className = bin.className = "btn";
      open.textContent = "Open";
      bin.textContent = "Delete";
      open.addEventListener("click", function () {
        M.fromText(x.text).then(function (m) { shared = { name: x.name, log: m.log, text: x.text, mine: true, when: x.when }; mixCard(); mixBox.scrollIntoView({ block: "nearest" }); });
      });
      bin.addEventListener("click", function () {
        if (bin.textContent === "Delete") { bin.textContent = "Sure?"; setTimeout(function () { bin.textContent = "Delete"; }, 2500); return; }
        keep(saved().filter(function (y) { return y.when !== x.when; }));
      });
      li.append(w, open, bin);
      ol.append(li);
    });
  }
  function fromLink() {
    var m = /^#m=([\w-]+)/.exec(location.hash);
    if (!m) return;
    M.fromText(m[1]).then(function (x) {
      shared = { name: x.name, log: x.log, text: m[1] };
      mixCard();
      tell("Somebody left a mix on the decks.");
    }).catch(function () { tell("That mix link is broken. It may have been cut short when it was copied.", true); });
  }
  window.addEventListener("hashchange", fromLink);

  /* A record's own page opens in another window, so the decks keep turning. */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest(".dk a[href]");
    if (!a || !window.CC_FRAMED || window.matchMedia("(max-width: 860px)").matches || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    e.stopPropagation();
    window.parent.CCDesk.go(a.href, {});
  }, true);

  Promise.all([P && P.catalog ? P.catalog() : fetch("/data/catalog.json").then(function (r) { return r.json(); }), fetch("/data/dj.json").then(function (r) { return r.json(); })]).then(function (got) {
    got[0].releases.forEach(function (r) {
      if (!r.page || r.page[0] !== "/") return;
      (r.tracks || []).forEach(function (t) {
        if (!t.bandcampTrackId && !r.bandcampUrl) return;
        var d = got[1][t.id] || {};
        tracks[t.id] = { id: t.id, title: t.title, duration: t.duration, release: r, bpm: t.bpm || d.bpm || null, key: t.key || d.key || null, beat: d.beat || null };
        box.push(tracks[t.id]);
      });
    });
    mine();
    showing(/[?&]box=crate\b/.test(location.search) && window.CCCrate && CCCrate.list().length ? "crate" : "all");
    fromLink();
    frame();
  }).catch(function () { tell("Could not open the record box. Reload to try again.", true); });
  window.addEventListener("resize", function () { was = [-1, -1]; decks.forEach(function (d, i) { over(i); }); });
  window.addEventListener("pagehide", function () { window.CC_DECKS_ON = false; if (ctx) ctx.close().catch(function () {}); });
})();
