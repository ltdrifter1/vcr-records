/* CC-ROM — System 7 desk accessory, 2026 catalogue.
   Catch the records. The music is the label, shuffled. */
(function () {
  "use strict";

  var world = { w: 960, h: 540 };
  var SHIP_R = 20;
  var SHIP_SPEED = 420;
  var BEST_KEY = "cc-rom-best";
  var VOL_KEY = "cc-rom-vol";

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
      var cover = rel.coverThumb || rel.cover || "";
      if (cover && cover.charAt(0) !== "/" && cover.indexOf("://") < 0) cover = "/" + cover;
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
          releaseId: rel.id,
          id: t.id,
          title: t.title || rel.title || "Untitled",
          artist: String(rel.artist || "Club Copy").replace(/L\.T\. Drifta/g, "LT Drifta"),
          catalogue: rel.catalogue || "",
          cover: cover,
          page: rel.page,
          preview: preview,
          src: preferFile && preview ? preview : stream || preview,
        });
      }
    }
    return out;
  }

  function sleevesFrom(tracks) {
    var seen = {};
    var out = [];
    var i;
    for (i = 0; i < tracks.length; i++) {
      var t = tracks[i];
      if (!t.cover || seen[t.cover]) continue;
      seen[t.cover] = 1;
      out.push(t);
    }
    return out;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { shuffle: shuffle, collectTracks: collectTracks, sleevesFrom: sleevesFrom };
  }
  if (typeof document === "undefined") return;

  var canvas = document.getElementById("cromCanvas");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var screen = canvas.parentNode;
  var reduce = false;
  try {
    reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {}

  var scoreEl = document.getElementById("cromScore");
  var waveEl = document.getElementById("cromWave");
  var bestEl = document.getElementById("cromBest");
  var livesEl = document.getElementById("cromLives");
  var alertEl = document.getElementById("cromAlert");
  var alertKicker = document.getElementById("cromAlertKicker");
  var alertTitle = document.getElementById("cromAlertTitle");
  var alertBody = document.getElementById("cromAlertBody");
  var alertNote = document.getElementById("cromAlertNote");
  var alertScore = document.getElementById("cromAlertScore");
  var alertGo = document.getElementById("cromAlertGo");
  var alertAlt = document.getElementById("cromAlertAlt");
  var alertIcon = document.getElementById("cromAlertIcon");
  var artEl = document.getElementById("cromArt");
  var sleeveEl = artEl && artEl.parentNode;
  var lcdCat = document.getElementById("cromLcdCat");
  var lcdTime = document.getElementById("cromLcdTime");
  var lcdTitle = document.getElementById("cromLcdTitle");
  var lcdBy = document.getElementById("cromLcdBy");
  var btnPrev = document.getElementById("cromPrev");
  var btnMusic = document.getElementById("cromMusic");
  var btnNext = document.getElementById("cromNext");
  var btnShuffle = document.getElementById("cromShuffle");
  var volInput = document.getElementById("cromVol");

  var state = "boot";
  var wave = 1;
  var score = 0;
  var lives = 3;
  var best = 0;
  var combo = 0;
  var comboLeft = 0;
  var invuln = 0;
  var flash = 0;
  var shake = 0;
  var clearing = 0;
  var entities = [];
  var floats = [];
  var particles = [];
  var ship = { x: world.w * 0.5, y: world.h * 0.62, r: SHIP_R, spin: 0 };
  var keys = {};
  var aim = null;
  var lastHazard = "bomb";
  var clock = 0;
  var view = { s: 1, ox: 0, oy: 0 };
  var covers = {};
  var sleeves = [];
  var playlist = [];
  var cursor = 0;
  var nowTrack = null;
  var triedFile = false;
  var skips = 0;
  var musicOn = false;
  var wantMusic = false;
  var noteTimer = 0;

  var audio = new Audio();
  audio.preload = "none";
  audio.setAttribute("playsinline", "");
  try { audio.playsInline = true; } catch (err) {}

  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch (err) {}
  var savedVol = 80;
  try {
    var stored = localStorage.getItem(VOL_KEY);
    if (stored != null && stored !== "") savedVol = Math.max(0, Math.min(100, Number(stored)));
  } catch (err) {}
  if (volInput) volInput.value = String(savedVol);
  audio.volume = savedVol / 100;
  paintHud();

  var dither = document.createElement("canvas");
  dither.width = 64;
  dither.height = 64;
  (function paintDither() {
    var g = dither.getContext("2d");
    var cols = ["#ff2bd6", "#3dfff2", "#ffe14a", "#6aa0ff", "#ff5a36"];
    var y, x;
    for (y = 0; y < 64; y += 2) {
      for (x = 0; x < 64; x += 2) {
        var bayer = ((x >> 1) * 3 + (y >> 1) * 5) % 8;
        if (bayer > 3) continue;
        g.fillStyle = cols[(x + y) % cols.length];
        g.fillRect(x, y, 2, 2);
      }
    }
  })();

  function localHost() {
    var host = "";
    try { host = window.location.hostname || ""; } catch (e) {}
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  }

  function hushSitePlayer() {
    try {
      if (window.VCRPlayer && typeof window.VCRPlayer.pause === "function") window.VCRPlayer.pause();
    } catch (e) {}
  }

  function loadCover(src) {
    if (!src || covers[src]) return;
    var img = new Image();
    covers[src] = { img: img, ok: false };
    img.onload = function () { covers[src].ok = true; };
    img.onerror = function () { covers[src].ok = false; };
    img.src = src;
  }

  function deal(previousKey) {
    shuffle(playlist);
    if (playlist.length > 1 && previousKey && playlist[0].key === previousKey) {
      playlist.push(playlist.shift());
    }
    cursor = 0;
  }

  function clockText(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function paintLcd() {
    var t = nowTrack;
    if (lcdCat) lcdCat.textContent = t && t.catalogue ? t.catalogue : "SHUF";
    if (lcdTitle) {
      lcdTitle.textContent = t ? t.title : "Press play";
      lcdTitle.setAttribute("href", t && t.page ? t.page : "/library");
    }
    if (lcdBy && noteTimer <= 0) {
      lcdBy.textContent = t ? t.artist + "  ·  shuffled" : "Club Copy · the catalogue, shuffled";
    }
    if (artEl) {
      if (t && t.cover) {
        artEl.src = t.cover;
        artEl.alt = "";
        if (sleeveEl) sleeveEl.classList.add("is-live");
      } else if (sleeveEl) {
        sleeveEl.classList.remove("is-live");
      }
    }
    if (sleeveEl) sleeveEl.classList.toggle("is-spin", musicOn && !reduce);
    if (btnMusic) {
      btnMusic.setAttribute("aria-pressed", musicOn ? "true" : "false");
      btnMusic.setAttribute("aria-label", musicOn ? "Pause music" : "Play music");
      var mark = btnMusic.querySelector("span");
      if (mark) mark.textContent = musicOn ? "II" : "▶";
    }
  }

  function paintTime() {
    if (!lcdTime) return;
    if (!nowTrack || !musicOn) {
      lcdTime.textContent = nowTrack ? clockText(audio.currentTime) : "–:––";
      return;
    }
    lcdTime.textContent = clockText(audio.currentTime);
  }

  function note(text) {
    if (!lcdBy || !nowTrack) return;
    lcdBy.textContent = text;
    noteTimer = 1.4;
  }

  function loadSrc(src) {
    audio.src = src;
    if (wantMusic) {
      var pending = audio.play();
      if (pending && pending.catch) pending.catch(function () {});
    }
  }

  function arm(track) {
    if (!track) return;
    nowTrack = track;
    triedFile = false;
    paintLcd();
    var src = track.src || track.preview;
    if (!src) {
      advance();
      return;
    }
    loadSrc(src);
  }

  function advance() {
    if (!playlist.length) return;
    skips += 1;
    if (skips > playlist.length + 2) {
      musicOn = false;
      wantMusic = false;
      paintLcd();
      if (lcdBy) lcdBy.textContent = "The catalogue is quiet right now";
      return;
    }
    cursor += 1;
    if (cursor >= playlist.length) {
      var prev = nowTrack && nowTrack.key;
      deal(prev);
    }
    arm(playlist[cursor]);
  }

  function startMusic() {
    wantMusic = true;
    musicOn = true;
    hushSitePlayer();
    if (!playlist.length) {
      paintLcd();
      if (lcdTitle) lcdTitle.textContent = "Loading the catalogue";
      return;
    }
    if (!nowTrack) arm(playlist[0]);
    else if (audio.paused) {
      var pending = audio.play();
      if (pending && pending.catch) pending.catch(function () {});
    }
    paintLcd();
  }

  function pauseMusic() {
    wantMusic = false;
    musicOn = false;
    audio.pause();
    paintLcd();
  }

  function toggleMusic() {
    if (musicOn) pauseMusic();
    else startMusic();
  }

  function stepTrack(dir) {
    if (!playlist.length) {
      wantMusic = true;
      return;
    }
    skips = 0;
    wantMusic = true;
    musicOn = true;
    hushSitePlayer();
    cursor += dir;
    if (cursor < 0) cursor = playlist.length - 1;
    if (cursor >= playlist.length) cursor = 0;
    arm(playlist[cursor]);
  }

  function reshuffle() {
    var prev = nowTrack && nowTrack.key;
    deal(prev);
    skips = 0;
    note("Shuffled");
    if (wantMusic || musicOn) {
      wantMusic = true;
      musicOn = true;
      arm(playlist[0]);
    } else {
      nowTrack = playlist[0] || null;
      paintLcd();
    }
  }

  audio.addEventListener("playing", function () {
    skips = 0;
    musicOn = true;
    paintLcd();
  });
  audio.addEventListener("pause", function () {
    if (wantMusic) return;
    musicOn = false;
    paintLcd();
  });
  audio.addEventListener("ended", function () {
    if (!playlist.length) return;
    skips = 0;
    cursor += 1;
    if (cursor >= playlist.length) deal(nowTrack && nowTrack.key);
    wantMusic = true;
    musicOn = true;
    arm(playlist[cursor]);
  });
  audio.addEventListener("error", function () {
    if (!nowTrack) return;
    if (!triedFile && nowTrack.preview && (audio.src || "").indexOf(nowTrack.preview) === -1) {
      triedFile = true;
      loadSrc(nowTrack.preview);
      return;
    }
    advance();
  });

  fetch("/data/catalog.json")
    .then(function (res) { if (!res.ok) throw new Error("catalog"); return res.json(); })
    .then(function (catalog) {
      playlist = collectTracks(catalog, localHost());
      sleeves = sleevesFrom(playlist);
      var i;
      for (i = 0; i < sleeves.length; i++) loadCover(sleeves[i].cover);
      if (!playlist.length) {
        if (lcdBy) lcdBy.textContent = "No tracks in the catalogue";
        return;
      }
      deal(null);
      nowTrack = null;
      if (wantMusic) arm(playlist[0]);
      else paintLcd();
    })
    .catch(function () {
      if (lcdTitle) lcdTitle.textContent = "Catalogue missing";
      if (lcdBy) lcdBy.textContent = "The music stays quiet";
    });

  if (btnMusic) btnMusic.addEventListener("click", function () { toggleMusic(); });
  if (btnNext) btnNext.addEventListener("click", function () { stepTrack(1); });
  if (btnPrev) btnPrev.addEventListener("click", function () { stepTrack(-1); });
  if (btnShuffle) btnShuffle.addEventListener("click", function () { reshuffle(); });
  if (volInput) {
    volInput.addEventListener("input", function () {
      var v = Math.max(0, Math.min(100, Number(volInput.value) || 0));
      audio.volume = v / 100;
      try { localStorage.setItem(VOL_KEY, String(v)); } catch (e) {}
    });
  }

  function paintHud() {
    if (scoreEl) scoreEl.textContent = String(score);
    if (waveEl) waveEl.textContent = "Wave " + wave;
    if (bestEl) bestEl.textContent = "Best " + best;
    if (livesEl) {
      var marks = livesEl.querySelectorAll("i");
      var n;
      for (n = 0; n < marks.length; n++) marks[n].classList.toggle("is-on", n < lives);
      livesEl.setAttribute("aria-label", lives + (lives === 1 ? " life" : " lives"));
    }
  }

  function rememberBest() {
    if (score > best) {
      best = score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) {}
    }
  }

  function rand(min, max) { return min + Math.random() * (max - min); }

  function awayFromShip() {
    var x, y, guard;
    for (guard = 0; guard < 12; guard++) {
      x = rand(36, world.w - 36);
      y = rand(36, world.h - 36);
      if (Math.hypot(x - ship.x, y - ship.y) > 160) return { x: x, y: y };
    }
    return { x: x, y: y };
  }

  function pushEnt(kind, extra) {
    var at = awayFromShip();
    var ent = {
      kind: kind,
      x: at.x,
      y: at.y,
      vx: rand(-1, 1),
      vy: rand(-1, 1),
      r: 16,
      spin: rand(0, Math.PI * 2),
      w: 92,
      h: 52,
      cover: "",
      title: "",
    };
    var sp = Math.hypot(ent.vx, ent.vy) || 1;
    var speed = kind === "disc" ? rand(28, 62) : kind === "life" ? 36 : rand(50, 90);
    ent.vx = (ent.vx / sp) * speed;
    ent.vy = (ent.vy / sp) * speed;
    if (extra) {
      var k;
      for (k in extra) ent[k] = extra[k];
    }
    entities.push(ent);
  }

  function pickSleeve() {
    if (!sleeves.length) return { cover: "", title: "CC", page: "/library" };
    return sleeves[Math.floor(Math.random() * sleeves.length)];
  }

  function startWave() {
    entities = [];
    clearing = 0;
    var discs = Math.min(8, 3 + wave);
    var bombs = Math.min(6, 1 + Math.floor((wave - 1) * 0.75));
    var windows = Math.min(4, Math.floor(wave / 2));
    var sads = wave >= 4 ? Math.min(3, Math.floor((wave - 2) / 3)) : 0;
    var i;
    for (i = 0; i < discs; i++) {
      var sleeve = pickSleeve();
      pushEnt("disc", { r: 22, cover: sleeve.cover, title: sleeve.title || "Record" });
    }
    for (i = 0; i < bombs; i++) pushEnt("bomb", { r: 15 });
    for (i = 0; i < windows; i++) pushEnt("window", { r: 28, w: 108, h: 58 });
    for (i = 0; i < sads; i++) pushEnt("sad", { r: 16 });
    if (lives < 4 && wave % 3 === 0) pushEnt("life", { r: 14 });
    paintHud();
  }

  function burst(x, y, color) {
    if (reduce) return;
    var i;
    for (i = 0; i < 10; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = rand(40, 160);
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rand(0.25, 0.55),
        max: 0.55,
        color: color || "#fff",
        size: Math.random() < 0.5 ? 3 : 2,
      });
    }
  }

  function floater(x, y, text) {
    floats.push({ x: x, y: y, text: text, life: 0.9 });
    if (floats.length > 8) floats.shift();
  }

  function catchDisc(ent) {
    combo += 1;
    comboLeft = 2.2;
    var pts = 100 + wave * 10 + (combo > 1 ? (combo - 1) * 25 : 0);
    score += pts;
    rememberBest();
    floater(ent.x, ent.y - 10, "+" + pts);
    if (combo > 1) floater(ent.x, ent.y + 12, "×" + combo);
    burst(ent.x, ent.y, "#ffe14a");
    blip(720 + combo * 30, 0.05, "square");
    entities.splice(entities.indexOf(ent), 1);
    if (!entities.some(function (e) { return e.kind === "disc"; })) {
      var bonus = 200 * wave;
      score += bonus;
      rememberBest();
      floater(ship.x, ship.y - 28, "Wave +" + bonus);
      clearing = 1.05;
      blip(520, 0.07, "square");
      setTimeout(function () { blip(780, 0.08, "square"); }, 90);
    }
    paintHud();
  }

  function hurt(kind) {
    if (invuln > 0 || state !== "play" || clearing > 0) return;
    lastHazard = kind;
    lives -= 1;
    combo = 0;
    invuln = 1.35;
    flash = 1;
    shake = 1;
    blip(90, 0.16, "sawtooth");
    paintHud();
    if (lives <= 0) {
      lives = 0;
      paintHud();
      rememberBest();
      state = "over";
      showAlert("over");
    }
  }

  function grantLife(ent) {
    if (lives < 5) lives += 1;
    score += 50;
    rememberBest();
    floater(ent.x, ent.y, "+1");
    burst(ent.x, ent.y, "#3dfff2");
    blip(980, 0.07, "square");
    entities.splice(entities.indexOf(ent), 1);
    paintHud();
  }

  function showAlert(mode) {
    if (!alertEl) return;
    alertEl.hidden = false;
    if (screen) screen.classList.add("is-menu");
    if (alertAlt) alertAlt.hidden = mode !== "over";
    if (mode === "boot") {
      if (alertKicker) alertKicker.textContent = "Desk accessory";
      if (alertTitle) alertTitle.textContent = "CC-ROM";
      if (alertBody) alertBody.textContent = "You are the disc. Catch the records before the desktop gives out. Bombs, sad Macs, and out-of-memory windows cost a life.";
      if (alertNote) {
        alertNote.hidden = false;
        alertNote.textContent = "The catalogue plays underneath, shuffled into a new order every time. Pointer or arrow keys. Space pauses the game. The record keeps going.";
      }
      if (alertScore) alertScore.hidden = true;
      if (alertGo) alertGo.textContent = "Play";
    } else if (mode === "pause") {
      if (alertKicker) alertKicker.textContent = "Paused";
      if (alertTitle) alertTitle.textContent = "The disc is waiting.";
      if (alertBody) alertBody.textContent = "The record is not. Space or Continue puts you back on the desktop.";
      if (alertNote) alertNote.hidden = true;
      if (alertScore) {
        alertScore.hidden = false;
        alertScore.textContent = "Score " + score + "  ·  Best " + best;
      }
      if (alertGo) alertGo.textContent = "Continue";
    } else {
      var why = "A bomb went off.";
      if (lastHazard === "sad") why = "The sad Mac caught the disc.";
      if (lastHazard === "window") why = "There was not enough memory.";
      if (alertKicker) alertKicker.textContent = "Unexpectedly quit";
      if (alertTitle) alertTitle.textContent = "CC-ROM has quit.";
      if (alertBody) alertBody.textContent = why;
      if (alertNote) alertNote.hidden = true;
      if (alertScore) {
        alertScore.hidden = false;
        alertScore.textContent = "Score " + score + "   ·   Wave " + wave + "   ·   Best " + best;
      }
      if (alertGo) alertGo.textContent = "Restart";
    }
    if (alertIcon) {
      alertIcon.innerHTML = mode === "over"
        ? '<svg viewBox="0 0 48 48"><circle cx="24" cy="26" r="14" fill="#111"/><path d="M30 16c6-8 12-6 10 2" fill="none" stroke="#111" stroke-width="2"/><rect x="38" y="12" width="4" height="4" fill="#ffe14a"/></svg>'
        : '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="#111"/><circle cx="24" cy="24" r="5" fill="#ddd"/><path d="M16 14a16 16 0 0 1 18 6" fill="none" stroke="#fff" stroke-width="2" opacity=".7"/></svg>';
    }
  }

  function hideAlert() {
    if (alertEl) alertEl.hidden = true;
    if (screen) screen.classList.remove("is-menu");
  }

  function bootGame() {
    wave = 1;
    score = 0;
    lives = 3;
    combo = 0;
    invuln = 0;
    flash = 0;
    ship.x = world.w * 0.5;
    ship.y = world.h * 0.62;
    aim = null;
    startWave();
    state = "play";
    hideAlert();
    paintHud();
    startMusic();
    try { canvas.focus({ preventScroll: true }); } catch (e) { try { canvas.focus(); } catch (err) {} }
  }

  function onGo() {
    if (state === "boot" || state === "over") bootGame();
    else if (state === "pause") {
      state = "play";
      hideAlert();
    }
  }

  if (alertGo) alertGo.addEventListener("click", onGo);
  showAlert("boot");

  function blip(freq, dur, type) {
    if (reduce) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!blip.ctx) blip.ctx = new AC();
      var o = blip.ctx.createOscillator();
      var g = blip.ctx.createGain();
      o.type = type || "square";
      o.frequency.value = freq;
      g.gain.value = 0.035;
      o.connect(g);
      g.connect(blip.ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, blip.ctx.currentTime + dur);
      o.stop(blip.ctx.currentTime + dur);
    } catch (e) {}
  }

  function toWorld(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var x = ((clientX - rect.left) / rect.width) * canvas.width;
    var y = ((clientY - rect.top) / rect.height) * canvas.height;
    return { x: (x - view.ox) / view.s, y: (y - view.oy) / view.s };
  }

  canvas.tabIndex = 0;
  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "play") return;
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    aim = toWorld(e.clientX, e.clientY);
  });
  canvas.addEventListener("pointermove", function (e) {
    if (state !== "play") return;
    if (e.pointerType !== "mouse" && e.buttons === 0) return;
    aim = toWorld(e.clientX, e.clientY);
  });
  canvas.addEventListener("pointerup", function (e) {
    if (!e.pointerType || e.pointerType !== "mouse") aim = null;
  });
  canvas.addEventListener("pointercancel", function () { aim = null; });

  window.addEventListener("keydown", function (e) {
    var tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable)) return;
    if (e.code === "Space") {
      if (state === "boot" || state === "over") {
        e.preventDefault();
        e.stopPropagation();
        onGo();
        return;
      }
      if (state === "play" || state === "pause") {
        e.preventDefault();
        e.stopPropagation();
        if (state === "play") {
          state = "pause";
          showAlert("pause");
        } else {
          state = "play";
          hideAlert();
        }
        return;
      }
    }
    if (state !== "play" && state !== "pause") return;
    if (e.code === "KeyM") {
      e.preventDefault();
      toggleMusic();
      return;
    }
    if (e.code === "KeyN") {
      e.preventDefault();
      stepTrack(1);
      return;
    }
    var move = e.code === "ArrowLeft" || e.code === "ArrowRight" || e.code === "ArrowUp" || e.code === "ArrowDown" || e.code === "KeyA" || e.code === "KeyD" || e.code === "KeyW" || e.code === "KeyS";
    if (!move) return;
    e.preventDefault();
    e.stopPropagation();
    keys[e.code] = true;
    aim = null;
  }, true);
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });
  window.addEventListener("blur", function () { keys = {}; });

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
    var nextW;
    var nextH;
    if (aspect >= 1) {
      nextH = 540;
      nextW = 540 * aspect;
    } else {
      nextW = 700;
      nextH = 700 / aspect;
    }
    var changed = Math.abs(nextW - world.w) > 1 || Math.abs(nextH - world.h) > 1;
    world.w = nextW;
    world.h = nextH;
    view.s = w / world.w;
    view.ox = 0;
    view.oy = 0;
    if (state === "boot") {
      ship.x = world.w * 0.5;
      ship.y = world.h * 0.62;
    } else if (changed) {
      ship.x = Math.max(SHIP_R, Math.min(world.w - SHIP_R, ship.x));
      ship.y = Math.max(SHIP_R, Math.min(world.h - SHIP_R, ship.y));
    }
  }
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(resize);
    ro.observe(screen || canvas);
  } else {
    window.addEventListener("resize", resize);
  }
  resize();

  function chase(ent, dt, accel, max) {
    var dx = ship.x - ent.x;
    var dy = ship.y - ent.y;
    var dist = Math.hypot(dx, dy) || 1;
    ent.vx += (dx / dist) * accel * dt;
    ent.vy += (dy / dist) * accel * dt;
    var sp = Math.hypot(ent.vx, ent.vy);
    if (sp > max) {
      ent.vx = (ent.vx / sp) * max;
      ent.vy = (ent.vy / sp) * max;
    }
  }

  function bounce(ent) {
    var pad = ent.kind === "window" ? ent.w * 0.5 : ent.r;
    var padY = ent.kind === "window" ? ent.h * 0.5 : ent.r;
    if (ent.x < pad) { ent.x = pad; ent.vx = Math.abs(ent.vx); }
    if (ent.x > world.w - pad) { ent.x = world.w - pad; ent.vx = -Math.abs(ent.vx); }
    if (ent.y < padY + 4) { ent.y = padY + 4; ent.vy = Math.abs(ent.vy); }
    if (ent.y > world.h - padY) { ent.y = world.h - padY; ent.vy = -Math.abs(ent.vy); }
  }

  function hitCircle(ent) {
    var dx = ship.x - ent.x;
    var dy = ship.y - ent.y;
    var rr = ship.r + ent.r - 4;
    return dx * dx + dy * dy < rr * rr;
  }

  function hitWindow(ent) {
    var hx = ent.w * 0.5;
    var hy = ent.h * 0.5;
    var cx = Math.max(ent.x - hx, Math.min(ship.x, ent.x + hx));
    var cy = Math.max(ent.y - hy, Math.min(ship.y, ent.y + hy));
    var dx = ship.x - cx;
    var dy = ship.y - cy;
    return dx * dx + dy * dy < (ship.r - 2) * (ship.r - 2);
  }

  function update(dt) {
    clock += dt;
    ship.spin += dt * (reduce ? 0 : 2.4);
    if (noteTimer > 0) {
      noteTimer -= dt;
      if (noteTimer <= 0 && nowTrack && lcdBy) lcdBy.textContent = nowTrack.artist + "  ·  shuffled";
    }
    if (comboLeft > 0) {
      comboLeft -= dt;
      if (comboLeft <= 0) combo = 0;
    }
    if (invuln > 0) invuln -= dt;
    if (flash > 0) flash = Math.max(0, flash - dt * 1.8);
    if (shake > 0) shake = Math.max(0, shake - dt * 1.6);

    var kx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    var ky = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
    if (kx || ky) {
      var len = Math.hypot(kx, ky) || 1;
      ship.x += (kx / len) * SHIP_SPEED * dt;
      ship.y += (ky / len) * SHIP_SPEED * dt;
    } else if (aim) {
      var dx = aim.x - ship.x;
      var dy = aim.y - ship.y;
      var dist = Math.hypot(dx, dy);
      if (dist > 6) {
        var step = Math.min(dist, SHIP_SPEED * 1.15 * dt);
        ship.x += (dx / dist) * step;
        ship.y += (dy / dist) * step;
      }
    }
    ship.x = Math.max(SHIP_R, Math.min(world.w - SHIP_R, ship.x));
    ship.y = Math.max(SHIP_R, Math.min(world.h - SHIP_R, ship.y));

    if (clearing > 0) {
      clearing -= dt;
      if (clearing <= 0) {
        wave += 1;
        startWave();
      }
      return;
    }

    var i;
    for (i = entities.length - 1; i >= 0; i--) {
      var ent = entities[i];
      ent.spin += dt * (reduce ? 0 : ent.kind === "disc" ? 1.6 : 0.4);
      if (ent.kind === "bomb") chase(ent, dt, 80 + wave * 16, 78 + wave * 9);
      else if (ent.kind === "sad") chase(ent, dt, 120 + wave * 18, 110 + wave * 8);
      ent.x += ent.vx * dt;
      ent.y += ent.vy * dt;
      bounce(ent);
      if (ent.kind === "disc" && hitCircle(ent)) catchDisc(ent);
      else if (ent.kind === "life" && hitCircle(ent)) grantLife(ent);
      else if (ent.kind === "window" && hitWindow(ent)) hurt("window");
      else if ((ent.kind === "bomb" || ent.kind === "sad") && hitCircle(ent)) hurt(ent.kind);
    }

    for (i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (i = floats.length - 1; i >= 0; i--) {
      floats[i].life -= dt;
      floats[i].y -= 18 * dt;
      if (floats[i].life <= 0) floats.splice(i, 1);
    }
  }

  function hex(c) {
    return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  }
  function mix(a, b, t) {
    var pa = hex(a);
    var pb = hex(b);
    var r = Math.round(pa[0] + (pb[0] - pa[0]) * t);
    var g = Math.round(pa[1] + (pb[1] - pa[1]) * t);
    var bl = Math.round(pa[2] + (pb[2] - pa[2]) * t);
    return "rgb(" + r + "," + g + "," + bl + ")";
  }

  function clubAmount() {
    if (state === "boot") return 0.28 + (reduce ? 0 : Math.sin(clock * 0.6) * 0.08);
    return Math.max(0.2, Math.min(1, 0.22 + (wave - 1) * 0.1));
  }

  function drawDisc(x, y, r, cover, spin) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(reduce ? 0 : spin);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    var pic = cover && covers[cover];
    if (pic && pic.ok) ctx.drawImage(pic.img, -r, -r, r * 2, r * 2);
    else {
      ctx.fillStyle = "#d5d5d5";
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.fillStyle = "#111";
      ctx.font = "bold 9px Silom, Geneva, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("CC", 0, 3);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "#111";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = "#eee";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,.8)";
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.34, r * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.38)";
    ctx.fill();
    ctx.restore();
  }

  function drawBomb(ent) {
    ctx.save();
    ctx.translate(ent.x, ent.y);
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(0, 2, ent.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-4, -2, 5, Math.PI * 1.1, Math.PI * 1.7);
    ctx.stroke();
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, -8);
    ctx.quadraticCurveTo(14, -16, 16, -8);
    ctx.stroke();
    ctx.fillStyle = "#ffe14a";
    ctx.fillRect(15, -12, 3, 3);
    ctx.fillStyle = "#fff";
    ctx.fillRect(-6, -1, 2, 2);
    ctx.fillRect(2, -1, 2, 2);
    ctx.restore();
  }

  function drawMac(ent, smile) {
    ctx.save();
    ctx.translate(ent.x, ent.y);
    roundRect(-16, -18, 32, 36, 4, "#e6e2d8", "#111");
    ctx.fillStyle = "#111";
    ctx.fillRect(-11, -12, 22, 16);
    ctx.strokeStyle = smile ? "#7CFF6B" : "#9ad7ff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-4, -6, 1.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4, -6, 1.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    if (smile) ctx.arc(0, -2, 4, 0.15 * Math.PI, 0.85 * Math.PI);
    else ctx.arc(0, 2, 4, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = "#111";
    ctx.fillRect(-10, 8, 20, 2);
    ctx.restore();
  }

  function roundRect(x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.4; ctx.stroke(); }
  }

  function drawWindow(ent) {
    var x = ent.x - ent.w * 0.5;
    var y = ent.y - ent.h * 0.5;
    ctx.fillStyle = "#dedede";
    ctx.fillRect(x, y, ent.w, ent.h);
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x, y, ent.w, ent.h);
    ctx.fillStyle = "#111";
    ctx.fillRect(x, y, ent.w, 12);
    var stripe;
    ctx.fillStyle = "#f2f2f2";
    for (stripe = 0; stripe < ent.w; stripe += 3) ctx.fillRect(x + stripe, y + 2, 1, 8);
    ctx.fillStyle = "#111";
    ctx.font = "11px Silom, Geneva, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("not enough", x + 6, y + 28);
    ctx.fillText("memory", x + 6, y + 42);
  }

  function drawGhosts(fade) {
    if (fade < 0.05) return;
    ctx.save();
    ctx.globalAlpha = fade * 0.55;
    var spots = [[0.08, 0.14], [0.86, 0.16], [0.14, 0.78], [0.84, 0.74], [0.48, 0.12]];
    var i;
    for (i = 0; i < spots.length; i++) {
      var x = spots[i][0] * world.w;
      var y = spots[i][1] * world.h;
      ctx.fillStyle = "#f6d453";
      ctx.strokeStyle = "#111";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y + 8);
      ctx.lineTo(x + 16, y + 8);
      ctx.lineTo(x + 22, y + 16);
      ctx.lineTo(x + 48, y + 16);
      ctx.lineTo(x + 48, y + 44);
      ctx.lineTo(x, y + 44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw() {
    resize();
    var w = canvas.width;
    var h = canvas.height;
    var club = clubAmount();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#05040a";
    ctx.fillRect(0, 0, w, h);
    var jx = shake > 0 && !reduce ? (Math.random() - 0.5) * shake * 10 * view.s : 0;
    var jy = shake > 0 && !reduce ? (Math.random() - 0.5) * shake * 10 * view.s : 0;
    ctx.setTransform(view.s, 0, 0, view.s, view.ox + jx, view.oy + jy);
    ctx.fillStyle = mix("#b7b9be", "#120814", club);
    ctx.fillRect(0, 0, world.w, world.h);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.07 + club * 0.42;
    var tile = 64;
    var shift = reduce ? 0 : Math.floor(clock * 22) % tile;
    var x, y;
    for (y = -tile; y < world.h; y += tile) {
      for (x = -tile; x < world.w; x += tile) ctx.drawImage(dither, x + shift, y + shift * 0.5);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    drawGhosts(1 - club);

    var i;
    for (i = 0; i < entities.length; i++) {
      var ent = entities[i];
      if (ent.kind === "disc") drawDisc(ent.x, ent.y, ent.r, ent.cover, ent.spin);
      else if (ent.kind === "bomb") drawBomb(ent);
      else if (ent.kind === "sad") drawMac(ent, false);
      else if (ent.kind === "life") drawMac(ent, true);
      else if (ent.kind === "window") drawWindow(ent);
    }

    if (!(invuln > 0 && Math.floor(clock * 14) % 2 === 0)) {
      drawDisc(ship.x, ship.y, ship.r + 2, "", ship.spin);
      if (!reduce) {
        var cols = ["#ff2bd6", "#ffe14a", "#3dfff2", "#ffffff"];
        ctx.lineWidth = 3;
        for (i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.strokeStyle = cols[i];
          ctx.arc(ship.x, ship.y, ship.r + 7, ship.spin + i * 1.15, ship.spin + i * 1.15 + 0.7);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(ship.x, ship.y, ship.r + 11, 0, Math.PI * 2);
        ctx.strokeStyle = "#111";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    for (i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.font = "14px Silom, Geneva, sans-serif";
    ctx.textAlign = "center";
    for (i = 0; i < floats.length; i++) {
      ctx.globalAlpha = Math.max(0, floats[i].life);
      ctx.fillStyle = "#fff";
      ctx.fillText(floats[i].text, floats[i].x, floats[i].y);
    }
    ctx.globalAlpha = 1;

    if (clearing > 0) {
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.fillRect(0, 0, world.w, world.h);
      ctx.fillStyle = "#fff";
      ctx.font = "28px Silom, Geneva, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Wave " + wave + " clear", world.w / 2, world.h / 2);
    }

    if (flash > 0) {
      ctx.fillStyle = "rgba(255,255,255," + (flash * 0.82) + ")";
      ctx.fillRect(0, 0, world.w, world.h);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    paintTime();
  }

  var last = 0;
  function frame(now) {
    var dt = last ? Math.min(0.034, (now - last) / 1000) : 0.016;
    last = now;
    if (state === "play") update(dt);
    else {
      clock += dt;
      if (!reduce) ship.spin += dt * 0.8;
    }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  setTimeout(hushSitePlayer, 300);
  setTimeout(hushSitePlayer, 1200);
})();
