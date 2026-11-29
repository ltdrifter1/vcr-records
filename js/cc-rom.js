/* CC-ROM — System 7 desk accessory, 2026 screen.
   Dodge the bombs. Catch the happy Macs. One life. */
(function () {
  "use strict";

  var BEST_KEY = "cc-rom-best";
  var SOUND_KEY = "cc-rom-sound";

  function shuffle(list) {
    var i, j, tmp;
    for (i = list.length - 1; i > 0; i--) {
      j = Math.floor(Math.random() * (i + 1));
      tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function collectTracks(catalog, preferFile) {
    var out = [];
    var releases = (catalog && catalog.releases) || [];
    var i, j;
    for (i = 0; i < releases.length; i++) {
      var rel = releases[i];
      if (!rel || !rel.page || String(rel.page).charAt(0) !== "/") continue;
      var tracks = rel.tracks || [];
      for (j = 0; j < tracks.length; j++) {
        var t = tracks[j];
        if (!t) continue;
        var preview = t.preview ? (String(t.preview).charAt(0) === "/" ? String(t.preview) : "/" + t.preview) : "";
        var stream = t.bandcampTrackId
          ? "/api/bandcamp-stream?r=" + encodeURIComponent(rel.id) + "&t=" + encodeURIComponent(t.id) + "&pipe=1"
          : "";
        if (!stream && !preview) continue;
        out.push({
          key: rel.id + ":" + t.id,
          preview: preview,
          src: preferFile && preview ? preview : stream || preview,
        });
      }
    }
    return out;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { shuffle: shuffle, collectTracks: collectTracks };
  }
  if (typeof document === "undefined") return;

  var canvas = document.getElementById("cromCanvas");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var screen = canvas.parentNode;
  var reduce = false;
  try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  var scoreEl = document.getElementById("cromScore");
  var bestEl = document.getElementById("cromBest");
  var comboEl = document.getElementById("cromCombo");
  var soundBtn = document.getElementById("cromSound");
  var alertEl = document.getElementById("cromAlert");
  var alertIcon = document.getElementById("cromAlertIcon");
  var alertTitle = document.getElementById("cromAlertTitle");
  var alertBody = document.getElementById("cromAlertBody");
  var alertScore = document.getElementById("cromAlertScore");
  var alertKeys = document.getElementById("cromAlertKeys");
  var alertGo = document.getElementById("cromAlertGo");

  var ICON_MAC = '<svg viewBox="0 0 48 48"><rect x="9" y="3" width="30" height="38" rx="4" fill="#e6e2d8" stroke="#000" stroke-width="2"/><rect x="14" y="8" width="20" height="16" fill="#111"/><circle cx="20" cy="14" r="1.6" fill="#7CFF6B"/><circle cx="28" cy="14" r="1.6" fill="#7CFF6B"/><path d="M19 18q5 4 10 0" fill="none" stroke="#7CFF6B" stroke-width="1.6"/><rect x="16" y="31" width="16" height="2" fill="#111"/><rect x="12" y="41" width="24" height="4" fill="#bbb" stroke="#000" stroke-width="1.5"/></svg>';
  var ICON_BOMB = '<svg viewBox="0 0 48 48"><circle cx="22" cy="28" r="15" fill="#111"/><path d="M14 22a9 9 0 0 1 8-5" fill="none" stroke="#fff" stroke-width="2"/><path d="M31 16q6-9 12-4" fill="none" stroke="#111" stroke-width="2.5"/><path d="M42 6l2 4 4 1-4 2-1 4-2-4-4-1 4-2z" fill="#ffb800" stroke="#000" stroke-width=".8"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 48 48"><rect x="4" y="4" width="40" height="40" rx="6" fill="#ddd" stroke="#000" stroke-width="2"/><rect x="15" y="13" width="6" height="22" fill="#111"/><rect x="27" y="13" width="6" height="22" fill="#111"/></svg>';

  var world = { w: 960, h: 540 };
  var view = { s: 1 };
  var state = "menu";
  var t = 0;
  var clock = 0;
  var score = 0;
  var best = 0;
  var combo = 0;
  var level = 1;
  var shield = false;
  var invuln = 0;
  var slow = 0;
  var shake = 0;
  var flash = 0;
  var deadAt = 0;
  var deadShown = false;
  var newBest = false;
  var spawnIn = 0.6;
  var player = { x: 480, tx: 480, y: 480, w: 46, h: 46, tilt: 0 };
  var items = [];
  var parts = [];
  var pops = [];
  var trail = [];
  var streaks = [];
  var keys = {};
  var drag = null;
  var soundOn = true;
  var shown = { score: -1, best: -1, combo: -1 };

  try { best = Math.floor(Number(localStorage.getItem(BEST_KEY)) || 0); } catch (e) {}
  try { soundOn = localStorage.getItem(SOUND_KEY) !== "0"; } catch (e) {}

  var i0;
  for (i0 = 0; i0 < 36; i0++) streaks.push({ x: Math.random(), y: Math.random(), len: 6 + Math.random() * 18 });

  var desk = document.createElement("canvas");
  desk.width = 4;
  desk.height = 4;
  (function () {
    var g = desk.getContext("2d");
    g.fillStyle = "#c6c7cb";
    g.fillRect(0, 0, 4, 4);
    g.fillStyle = "#a9abb0";
    g.fillRect(0, 0, 1, 1);
    g.fillRect(2, 2, 1, 1);
  })();
  var deskPattern = ctx.createPattern(desk, "repeat");

  var neon = document.createElement("canvas");
  neon.width = 64;
  neon.height = 64;
  (function () {
    var g = neon.getContext("2d");
    var cols = ["#ff2bd6", "#3dfff2", "#ffe14a", "#6a5cff"];
    var x, y;
    for (y = 0; y < 64; y += 2) {
      for (x = 0; x < 64; x += 2) {
        if (((x >> 1) * 3 + (y >> 1) * 5) % 8 > 2) continue;
        g.fillStyle = cols[((x >> 3) + (y >> 3)) % cols.length];
        g.fillRect(x, y, 2, 2);
      }
    }
  })();
  var neonPattern = ctx.createPattern(neon, "repeat");

  /* Sound --------------------------------------------------------------- */

  var actx = null;
  function sfx(freq, dur, type, vol, slideTo) {
    if (!soundOn) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!actx) actx = new AC();
      if (actx.state === "suspended") actx.resume();
      var o = actx.createOscillator();
      var g = actx.createGain();
      var now = actx.currentTime;
      o.type = type || "square";
      o.frequency.setValueAtTime(freq, now);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      g.gain.setValueAtTime(vol || 0.04, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g);
      g.connect(actx.destination);
      o.start(now);
      o.stop(now + dur + 0.02);
    } catch (e) {}
  }

  var bed = [];
  var bedAt = 0;
  var bedErrs = 0;
  var bedFile = false;
  var bedWanted = false;
  var bedAudio = null;

  function localHost() {
    var host = "";
    try { host = window.location.hostname || ""; } catch (e) {}
    return host === "localhost" || host === "127.0.0.1";
  }
  function hushSitePlayer() {
    try { if (window.VCRPlayer && window.VCRPlayer.pause) window.VCRPlayer.pause(); } catch (e) {}
  }
  function bedPlay() {
    if (!bedAudio) return;
    var p = bedAudio.play();
    if (p && p.catch) p.catch(function () {});
  }
  function bedLoad() {
    var tr = bed[bedAt];
    if (!tr || !bedAudio) return;
    bedFile = false;
    bedAudio.src = tr.src;
    bedPlay();
  }
  function bedNext() {
    bedAt += 1;
    if (bedAt >= bed.length) {
      var last = bed[bed.length - 1];
      shuffle(bed);
      if (bed.length > 1 && bed[0] === last) bed.push(bed.shift());
      bedAt = 0;
    }
    bedLoad();
  }
  function bedOn() {
    bedWanted = true;
    if (!soundOn || !bed.length) return;
    hushSitePlayer();
    if (!bedAudio) {
      bedAudio = new Audio();
      bedAudio.volume = 0.5;
      bedAudio.setAttribute("playsinline", "");
      bedAudio.addEventListener("ended", bedNext);
      bedAudio.addEventListener("playing", function () { bedErrs = 0; });
      bedAudio.addEventListener("error", function () {
        var tr = bed[bedAt];
        if (tr && !bedFile && tr.preview && String(bedAudio.src).indexOf(tr.preview) < 0) {
          bedFile = true;
          bedAudio.src = tr.preview;
          bedPlay();
          return;
        }
        bedErrs += 1;
        if (bedErrs < bed.length) bedNext();
      });
      bedLoad();
    } else if (bedAudio.paused) bedPlay();
  }
  function bedOff() {
    if (bedAudio) bedAudio.pause();
  }

  fetch("/data/catalog.json")
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (catalog) {
      bed = shuffle(collectTracks(catalog, localHost()));
      if (bedWanted) bedOn();
    })
    .catch(function () {});

  function paintSound() {
    if (soundBtn) soundBtn.setAttribute("aria-pressed", soundOn ? "true" : "false");
  }
  paintSound();
  if (soundBtn) {
    soundBtn.addEventListener("click", function () {
      soundOn = !soundOn;
      try { localStorage.setItem(SOUND_KEY, soundOn ? "1" : "0"); } catch (e) {}
      paintSound();
      if (soundOn) {
        if (bedWanted) bedOn();
      } else bedOff();
      soundBtn.blur();
    });
  }

  /* Rules --------------------------------------------------------------- */

  function rand(a, b) { return a + Math.random() * (b - a); }
  function fallSpeed() { return Math.min(760, 240 + t * 7.5); }
  function spawnGap() { return Math.max(0.2, 0.72 - t * 0.011); }

  function spawn() {
    var r = Math.random();
    var macShare = Math.max(0.32, 0.48 - t * 0.004);
    var kind = r < 0.035 && !shield ? "apple" : r < macShare ? "mac" : "bomb";
    var sp = fallSpeed() * (kind === "bomb" ? rand(0.92, 1.28) : rand(0.8, 1.02));
    var it = {
      kind: kind,
      x: rand(28, world.w - 28),
      y: -30,
      r: kind === "apple" ? 16 : 18,
      vy: sp,
      vx: 0,
      spin: rand(0, 6),
      near: false,
    };
    if (kind === "bomb" && level >= 3 && Math.random() < 0.28) it.vx = rand(-1, 1) * (40 + level * 12);
    items.push(it);
  }

  function pop(x, y, text, color, big) {
    pops.push({ x: x, y: y, text: text, color: color || "#fff", life: big ? 1.1 : 0.7, max: big ? 1.1 : 0.7, big: !!big });
    if (pops.length > 10) pops.shift();
  }

  function burst(x, y, colors, n, power) {
    if (reduce) n = Math.min(n, 6);
    var i;
    for (i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = rand(60, power || 260);
      parts.push({
        x: x, y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 40,
        life: rand(0.35, 0.8),
        max: 0.8,
        color: colors[i % colors.length],
        size: Math.random() < 0.5 ? 4 : 3,
      });
    }
    if (parts.length > 260) parts.splice(0, parts.length - 260);
  }

  function rememberBest() {
    var s = Math.floor(score);
    newBest = s > best && s > 0;
    if (s > best) {
      best = s;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) {}
    }
  }

  function startRun() {
    t = 0;
    score = 0;
    combo = 0;
    level = 1;
    shield = false;
    invuln = 0;
    slow = 0;
    shake = 0;
    flash = 0;
    spawnIn = 0.5;
    items = [];
    parts = [];
    pops = [];
    trail = [];
    player.x = player.tx = world.w / 2;
    state = "play";
    hideAlert();
    bedOn();
    sfx(523, 0.08, "square", 0.04);
    setTimeout(function () { sfx(784, 0.1, "square", 0.04); }, 70);
    try { canvas.focus({ preventScroll: true }); } catch (e) {}
  }

  function die() {
    state = "dead";
    deadAt = clock;
    deadShown = false;
    rememberBest();
    shake = 1;
    flash = 1;
    burst(player.x, player.y, ["#fff", "#ffe14a", "#ff2bd6", "#3dfff2", "#111"], 46, 420);
    sfx(160, 0.5, "sawtooth", 0.08, 40);
  }

  function catchMac(it) {
    combo += 1;
    var m = Math.min(combo, 20);
    var pts = 10 * m;
    score += pts;
    pop(it.x, it.y - 16, "+" + pts, m >= 5 ? "#ffe14a" : "#fff", m >= 10);
    burst(it.x, it.y, ["#7CFF6B", "#fff", "#3dfff2"], 10, 200);
    sfx(440 * Math.pow(2, Math.min(combo, 24) / 12), 0.07, "square", 0.04);
    if (combo === 5 || combo === 10 || combo === 20) {
      pop(world.w / 2, world.h * 0.32, "COMBO ×" + combo, "#ff2bd6", true);
      flash = 0.25;
    }
  }

  function grabApple(it) {
    shield = true;
    score += 50;
    pop(it.x, it.y - 16, "SHIELD", "#3dfff2", true);
    burst(it.x, it.y, ["#61bb46", "#fdb827", "#f5821f", "#e03a3e", "#963d97", "#009ddc"], 18, 260);
    sfx(660, 0.14, "triangle", 0.06, 1320);
  }

  function hitBomb(it) {
    if (invuln > 0) return false;
    burst(it.x, it.y, ["#fff", "#ffe14a", "#111"], 20, 300);
    if (shield) {
      shield = false;
      invuln = 0.7;
      shake = 0.6;
      flash = 0.5;
      pop(player.x, player.y - 40, "SAVED", "#3dfff2", true);
      sfx(220, 0.25, "square", 0.06, 90);
      return true;
    }
    die();
    return true;
  }

  function update(real) {
    if (slow > 0) slow -= real;
    var dt = real * (slow > 0 ? 0.42 : 1);
    t += dt;
    var lv = 1 + Math.floor(t / 15);
    if (lv > level) {
      level = lv;
      pop(world.w / 2, world.h * 0.42, "LEVEL " + level, "#fff", true);
      flash = 0.35;
      sfx(392, 0.09, "square", 0.05);
      setTimeout(function () { sfx(523, 0.09, "square", 0.05); }, 80);
      setTimeout(function () { sfx(784, 0.14, "square", 0.05); }, 160);
    }
    score += dt * (8 + level * 2);

    var dir = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    if (dir) player.tx += dir * 700 * real;
    player.tx = Math.max(player.w / 2, Math.min(world.w - player.w / 2, player.tx));
    var px = player.x;
    player.x += (player.tx - player.x) * Math.min(1, real * 18);
    player.tilt = Math.max(-0.35, Math.min(0.35, (player.x - px) * 0.025));
    trail.push({ x: player.x, y: player.y });
    if (trail.length > 9) trail.shift();
    if (invuln > 0) invuln -= real;

    spawnIn -= dt;
    if (spawnIn <= 0) {
      spawn();
      if (level >= 4 && Math.random() < 0.22 + level * 0.02) spawn();
      spawnIn = spawnGap() * rand(0.7, 1.2);
    }

    var i;
    for (i = items.length - 1; i >= 0; i--) {
      var it = items[i];
      it.y += it.vy * dt;
      it.x += it.vx * dt;
      if (it.x < it.r || it.x > world.w - it.r) {
        it.vx = -it.vx;
        it.x = Math.max(it.r, Math.min(world.w - it.r, it.x));
      }
      it.spin += dt * 3;
      var dx = it.x - player.x;
      var dy = it.y - player.y;
      var hit = Math.abs(dx) < player.w * 0.5 + it.r * 0.68 && Math.abs(dy) < player.h * 0.5 + it.r * 0.68;
      if (hit) {
        if (it.kind === "mac") { catchMac(it); items.splice(i, 1); continue; }
        if (it.kind === "apple") { grabApple(it); items.splice(i, 1); continue; }
        if (hitBomb(it)) {
          items.splice(i, 1);
          if (state !== "play") return;
          continue;
        }
      }
      if (it.kind === "bomb" && !it.near && dy > player.h * 0.5 && Math.abs(dx) < player.w * 0.5 + it.r + 16) {
        it.near = true;
        var bonus = 5 * level;
        score += bonus;
        pop(it.x, player.y - 34, "CLOSE +" + bonus, "#ff2bd6");
        slow = 0.2;
        sfx(1200, 0.05, "square", 0.025, 1800);
      }
      if (it.y > world.h + 40) {
        if (it.kind === "mac" && combo > 0) {
          if (combo >= 3) pop(it.x, world.h - 20, "combo lost", "#bbb");
          combo = 0;
        }
        items.splice(i, 1);
      }
    }
  }

  function tick(real, speed) {
    var i;
    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= real;
      p.vy += 520 * real;
      p.x += p.vx * real;
      p.y += p.vy * real;
      if (p.life <= 0) parts.splice(i, 1);
    }
    for (i = pops.length - 1; i >= 0; i--) {
      pops[i].life -= real;
      pops[i].y -= (pops[i].big ? 12 : 30) * real;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }
    var drift = reduce ? 0 : speed * real;
    for (i = 0; i < streaks.length; i++) {
      streaks[i].y += (drift * (0.5 + (i % 3) * 0.25)) / world.h;
      if (streaks[i].y > 1.05) {
        streaks[i].y = -0.05;
        streaks[i].x = Math.random();
      }
    }
    if (flash > 0) flash = Math.max(0, flash - real * 2.2);
    if (shake > 0) shake = Math.max(0, shake - real * 2);
  }

  /* HUD + dialogs ------------------------------------------------------- */

  function paintHud() {
    var s = Math.floor(score);
    if (s !== shown.score) { shown.score = s; if (scoreEl) scoreEl.textContent = String(s); }
    if (best !== shown.best) { shown.best = best; if (bestEl) bestEl.textContent = String(best); }
    var c = combo > 1 ? Math.min(combo, 20) : 0;
    if (c !== shown.combo) {
      shown.combo = c;
      if (comboEl) {
        comboEl.textContent = c ? "×" + c : "";
        comboEl.classList.toggle("is-hot", c >= 5);
      }
    }
  }

  function showAlert(mode) {
    if (!alertEl) return;
    alertEl.hidden = false;
    if (screen) screen.classList.add("is-menu");
    if (mode === "menu") {
      alertIcon.innerHTML = ICON_MAC;
      alertTitle.textContent = "CC-ROM";
      alertBody.textContent = "Dodge the bombs. Catch the happy Macs.";
      alertScore.hidden = best <= 0;
      alertScore.innerHTML = "Best <b>" + best + "</b>";
      alertKeys.textContent = "Pointer or ← → to move · Space to start";
      alertGo.textContent = "Start";
    } else if (mode === "pause") {
      alertIcon.innerHTML = ICON_PAUSE;
      alertTitle.textContent = "Paused";
      alertBody.textContent = "Take a breath.";
      alertScore.hidden = false;
      alertScore.innerHTML = "Score <b>" + Math.floor(score) + "</b>";
      alertKeys.textContent = "Space to resume";
      alertGo.textContent = "Resume";
    } else {
      alertIcon.innerHTML = ICON_BOMB;
      alertTitle.textContent = "Sorry, a system error occurred.";
      alertBody.textContent = newBest ? "New best. The desktop will remember." : "Bomb. Error type " + (1 + Math.floor(score) % 28) + ".";
      alertScore.hidden = false;
      alertScore.innerHTML = "Score <b>" + Math.floor(score) + "</b> · Best " + best;
      alertKeys.textContent = "Space to restart";
      alertGo.textContent = "Restart";
    }
  }

  function hideAlert() {
    if (alertEl) alertEl.hidden = true;
    if (screen) screen.classList.remove("is-menu");
  }

  function go() {
    if (state === "menu") startRun();
    else if (state === "dead" && clock - deadAt > 0.6) startRun();
    else if (state === "pause") { state = "play"; hideAlert(); }
  }
  function pause() {
    if (state !== "play") return;
    state = "pause";
    keys = {};
    showAlert("pause");
  }

  if (alertGo) alertGo.addEventListener("click", go);
  showAlert("menu");
  paintHud();

  /* Input --------------------------------------------------------------- */

  function worldX(clientX) {
    var rect = canvas.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * world.w;
  }

  canvas.tabIndex = 0;
  canvas.addEventListener("pointerdown", function (e) {
    if (state === "menu" || state === "dead") {
      go();
      return;
    }
    if (state !== "play") return;
    if (e.pointerType !== "mouse") {
      drag = { x: worldX(e.clientX), tx: player.tx };
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener("pointermove", function (e) {
    if (state !== "play") return;
    if (e.pointerType === "mouse") player.tx = worldX(e.clientX);
    else if (drag) player.tx = drag.tx + (worldX(e.clientX) - drag.x) * 1.35;
  });
  canvas.addEventListener("pointerup", function () { drag = null; });
  canvas.addEventListener("pointercancel", function () { drag = null; });

  window.addEventListener("keydown", function (e) {
    var tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable)) return;
    if (e.code === "Space" || e.code === "Enter") {
      if (e.target && e.target.closest && e.target.closest("#nav, #navDrawer") && e.code === "Enter") return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (state === "play") pause();
      else go();
      return;
    }
    if (e.code === "Escape" && state === "play") {
      pause();
      return;
    }
    var move = e.code === "ArrowLeft" || e.code === "ArrowRight" || e.code === "KeyA" || e.code === "KeyD";
    if (!move || state !== "play") return;
    e.preventDefault();
    e.stopPropagation();
    keys[e.code] = true;
  }, true);
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });
  window.addEventListener("blur", function () { keys = {}; pause(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) pause(); });

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(2, Math.floor(rect.width * dpr));
    var h = Math.max(2, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    var aspect = w / h;
    if (aspect >= 1) {
      world.h = 540;
      world.w = 540 * aspect;
    } else {
      world.w = 420;
      world.h = 420 / aspect;
    }
    view.s = w / world.w;
    player.y = world.h - 52;
    player.tx = Math.max(player.w / 2, Math.min(world.w - player.w / 2, player.tx));
    if (state === "menu") player.x = player.tx = world.w / 2;
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(screen || canvas);
  else window.addEventListener("resize", resize);
  resize();

  /* Drawing ------------------------------------------------------------- */

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBomb(it) {
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(0, 2, it.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.7)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-3, -1, it.r * 0.55, Math.PI * 1.1, Math.PI * 1.55);
    ctx.stroke();
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(it.r * 0.45, -it.r * 0.6);
    ctx.quadraticCurveTo(it.r * 0.9, -it.r * 1.25, it.r * 1.1, -it.r * 0.8);
    ctx.stroke();
    var f = reduce ? 1 : 0.6 + Math.random() * 0.6;
    ctx.fillStyle = Math.random() < 0.5 ? "#ffe14a" : "#ff7a1a";
    ctx.beginPath();
    ctx.arc(it.r * 1.12, -it.r * 0.82, 3.2 * f, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMac(it) {
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(reduce ? 0 : Math.sin(it.spin) * 0.18);
    rr(-15, -18, 30, 36, 4);
    ctx.fillStyle = "#e9e5da";
    ctx.fill();
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#111";
    ctx.fillRect(-10, -13, 20, 15);
    ctx.fillStyle = "#7CFF6B";
    ctx.fillRect(-5, -9, 2, 2);
    ctx.fillRect(3, -9, 2, 2);
    ctx.strokeStyle = "#7CFF6B";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.quadraticCurveTo(0, -1, 4, -4);
    ctx.stroke();
    ctx.fillStyle = "#111";
    ctx.fillRect(-8, 8, 16, 2);
    ctx.restore();
  }

  var STRIPES = ["#61bb46", "#fdb827", "#f5821f", "#e03a3e", "#963d97", "#009ddc"];
  function drawApple(it) {
    var r = it.r;
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.shadowColor = "#3dfff2";
    ctx.shadowBlur = reduce ? 0 : 16;
    ctx.beginPath();
    ctx.arc(-r * 0.36, 0, r * 0.72, 0, Math.PI * 2);
    ctx.arc(r * 0.36, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.save();
    ctx.clip();
    var h = (r * 1.5) / STRIPES.length;
    var i;
    for (i = 0; i < STRIPES.length; i++) {
      ctx.fillStyle = STRIPES[i];
      ctx.fillRect(-r * 1.2, -r * 0.75 + i * h, r * 2.4, h + 0.5);
    }
    ctx.restore();
    ctx.fillStyle = "#61bb46";
    ctx.beginPath();
    ctx.ellipse(r * 0.18, -r * 1.0, r * 0.22, r * 0.4, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFloppy(x, y, alpha, glow) {
    var w = player.w;
    var h = player.h;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(player.tilt);
    if (glow && !reduce) {
      ctx.shadowColor = "hsl(" + Math.floor((clock * 120) % 360) + ",100%,60%)";
      ctx.shadowBlur = 22;
    }
    rr(-w / 2, -h / 2, w, h, 4);
    ctx.fillStyle = "#1c1f2a";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#c9ccd2";
    ctx.fillRect(-w * 0.24, -h / 2 + 2, w * 0.48, h * 0.34);
    ctx.fillStyle = "#1c1f2a";
    ctx.fillRect(w * 0.04, -h / 2 + 5, w * 0.1, h * 0.22);
    ctx.fillStyle = "#f3f1ea";
    ctx.fillRect(-w * 0.36, h * 0.0, w * 0.72, h * 0.42);
    ctx.fillStyle = "#ff2bd6";
    ctx.fillRect(-w * 0.36, h * 0.0, w * 0.72, 3);
    ctx.fillStyle = "#3dfff2";
    ctx.fillRect(-w * 0.36, h * 0.0 + 3, w * 0.72, 2);
    ctx.fillStyle = "#111";
    ctx.font = "10px Silom, Chicago, Geneva, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CC", 0, h * 0.33);
    ctx.restore();
  }

  function draw() {
    resize();
    var w = canvas.width;
    var h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#05040a";
    ctx.fillRect(0, 0, w, h);
    var jx = shake > 0 && !reduce ? (Math.random() - 0.5) * shake * 14 * view.s : 0;
    var jy = shake > 0 && !reduce ? (Math.random() - 0.5) * shake * 14 * view.s : 0;
    ctx.setTransform(view.s, 0, 0, view.s, jx, jy);

    var heat = state === "menu" ? 0 : Math.min(1, (level - 1) / 6);
    ctx.fillStyle = deskPattern || "#c6c7cb";
    ctx.fillRect(0, 0, world.w, world.h);
    if (heat > 0) {
      ctx.fillStyle = "rgba(14,6,22," + (0.2 + heat * 0.62) + ")";
      ctx.fillRect(0, 0, world.w, world.h);
      ctx.globalAlpha = 0.05 + heat * 0.2;
      ctx.save();
      if (!reduce) ctx.translate(0, (clock * 30) % 64);
      ctx.fillStyle = neonPattern;
      ctx.fillRect(0, -64, world.w, world.h + 128);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    var i;
    ctx.strokeStyle = heat > 0.15 ? "rgba(61,255,242,.35)" : "rgba(0,0,0,.14)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (i = 0; i < streaks.length; i++) {
      var sx = streaks[i].x * world.w;
      var sy = streaks[i].y * world.h;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy + streaks[i].len * (1 + heat * 2));
    }
    ctx.stroke();

    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.kind === "bomb") drawBomb(it);
      else if (it.kind === "mac") drawMac(it);
      else drawApple(it);
    }

    if (state !== "dead") {
      if (!reduce && state === "play") {
        for (i = 0; i < trail.length - 1; i++) {
          var a = ((i + 1) / trail.length) * 0.35;
          var tw = player.w * (0.5 + (i / trail.length) * 0.5);
          ctx.fillStyle = i % 2 ? "rgba(255,43,214," + a + ")" : "rgba(61,255,242," + a + ")";
          ctx.fillRect(trail[i].x - tw / 2, trail[i].y - player.h * 0.35, tw, player.h * 0.7);
        }
      }
      var blink = invuln > 0 && Math.floor(clock * 16) % 2 === 0;
      if (!blink) drawFloppy(player.x, player.y, 1, true);
      if (shield) {
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.w * 0.78, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(61,255,242," + (0.55 + Math.sin(clock * 8) * 0.25) + ")";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }

    for (i = 0; i < parts.length; i++) {
      var p = parts[i];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = "center";
    for (i = 0; i < pops.length; i++) {
      var q = pops[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, q.life / q.max * 1.6));
      ctx.font = (q.big ? "30px" : "15px") + " Silom, Chicago, Geneva, sans-serif";
      ctx.lineWidth = q.big ? 5 : 3;
      ctx.strokeStyle = "#000";
      ctx.strokeText(q.text, q.x, q.y);
      ctx.fillStyle = q.color;
      ctx.fillText(q.text, q.x, q.y);
    }
    ctx.globalAlpha = 1;

    if (slow > 0 && !reduce) {
      ctx.fillStyle = "rgba(255,43,214,.07)";
      ctx.fillRect(0, 0, world.w, world.h);
    }
    if (flash > 0) {
      ctx.fillStyle = "rgba(255,255,255," + flash * 0.75 + ")";
      ctx.fillRect(0, 0, world.w, world.h);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  var last = 0;
  function frame(now) {
    var real = last ? Math.min(0.033, (now - last) / 1000) : 0.016;
    last = now;
    clock += real;
    if (state === "play") {
      update(real);
      tick(real, fallSpeed());
      paintHud();
    } else {
      tick(real, state === "menu" ? 120 : 0);
      if (state === "dead" && !deadShown && clock - deadAt > 0.6) {
        deadShown = true;
        paintHud();
        showAlert("dead");
      }
    }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
